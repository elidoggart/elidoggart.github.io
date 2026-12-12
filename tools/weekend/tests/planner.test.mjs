import test from 'node:test';
import assert from 'node:assert/strict';
import {indoorVenues} from '../lib/indoor-venues.mjs';
import {activities,concerts,example,forests,outdoors} from '../lib/places.mjs';
import {activityRate,tripScore,outdoorOptions,selectedClimbs,climbTypes,candidates,drive,duration,miles,rank,summarize,weatherScore,weekends} from '../lib/planner.mjs';
import {allowedDates,dateOptions,grade} from '../lib/planner.mjs';
import {emptyTaste,matchActivity,rankInside} from '../lib/inside.mjs';
import {parseLocation} from '../lib/services.mjs';
import {festivalsFor} from '../lib/festivals.mjs';

const checked='2026-12-11T13:00:00Z',now=Date.parse(checked);
const snapshot={checked,runs:{'vermont/stratton-mountain':{runs:[10,99]},'colorado/vail':{runs:[17,103]}}};
test('weekends include the current Saturday and Sunday, including across the year',()=>{
  for(const today of ['2026-12-11','2026-12-12','2026-12-13']){
    assert.deepEqual(weekends(today)[0],['2026-12-12','2026-12-13']);
  }
  assert.deepEqual(weekends('2026-12-14')[0],['2026-12-19','2026-12-20']);
  assert.deepEqual(weekends('2022-12-30')[0],['2022-12-31','2023-01-01']);
});
test('U.S. town and ZIP lookups keep the state separate',()=>{
  for(const search of ['New Haven, CT','New Haven ct','New Haven, Connecticut']){
    assert.deepEqual(parseLocation(search),{name:'New Haven',region:'Connecticut'});
  }
  assert.equal(parseLocation('06040').name,'06040');
  assert.equal(parseLocation('Salt Lake City').name,'Salt Lake City');
});
test('drives convert meters and seconds and fall back only for missing routes',()=>{
  assert.deepEqual(drive(10,16093.44,1080),{mi:10,minutes:18,estimate:false});
  assert.deepEqual(drive(10,null,null),{mi:13,minutes:17,estimate:true});
  assert.equal(drive(0,0,0).estimate,false);
  assert.equal(duration(62),'1h 2m');
  assert.ok(Math.abs(miles({lat:0,lon:0},{lat:1,lon:0})-69)<0.2);
});
test('catalog coordinates, activity tags and IDs are valid',()=>{
  const list=[...outdoors,...indoorVenues,...concerts,...forests];
  assert.equal(new Set(list.map(p=>p.id)).size,list.length);
  for(const row of list){
    assert.ok(row.lat>17&&row.lat<72&&row.lon< -60&&row.lon> -180);
    assert.ok(activities[row.kind]&&row.name);
    assert.equal(new URL(row.url).protocol,'https:');
  }
});
test('concerts only appear on the dates listed, including a Sunday search',()=>{
  const dates=weekends('2026-12-11')[0];
  const rows=candidates(example,dates,150,'2026-12-11',[],snapshot,now);
  const festivals=festivalsFor({origin:example,dates,limit:150},'2026-12-11');
  assert.deepEqual(new Set([...rows,...festivals].map(p=>p.kind)),new Set(Object.keys(activities)));
  assert.ok(rows.filter(r=>r.date).every(r=>dates.includes(r.date)));
  const sunday=candidates(example,dates,150,'2026-12-13');
  assert.ok(sunday.some(r=>r.date==='2026-12-13'));
  assert.ok(!sunday.some(r=>r.date==='2026-12-12'));
  const next=candidates(example,weekends('2027-03-01')[0],150,'2027-03-01');
  assert.ok(!next.some(r=>r.date));
});
test('national forest inventory supports multiple activities outside New England',()=>{
  const rows=candidates({lat:39.74,lon:-104.99},weekends('2026-12-11')[0],150,'2026-12-11',[],snapshot,now);
  assert.equal(new Set(rows.map(p=>p.kind)).size,5);
  assert.ok(rows.filter(p=>p.kind==='bike').length>15);
  assert.ok(rows.filter(p=>p.kind==='pack').length>15);
  assert.ok(rows.some(p=>p.kind==='climb'));
  assert.ok(rows.every(r=>r.forest&&r.air<=152));
});
test('weather preferences reward ski snow and penalize wet rock, wind and cold nights',()=>{
  const base={temp:27,low:18,wind:6,gust:10,chance:75,codes:[73],snow:2};
  const score=(kind,data={})=>weatherScore(kind,{...base,...data}).score;
  assert.ok(score('touring')>score('climb'));
  assert.ok(score('downhill')>score('downhill',{codes:[63],snow:0}));
  assert.ok(score('downhill')>score('downhill',{gust:44}));
  assert.equal(score('pack',{low:44,temp:51,chance:0,snow:0,codes:[0]}),score('pack',{low:22,temp:51,chance:0,snow:0,codes:[0]}));
  assert.ok(score('bike',{codes:[95],temp:65,chance:0})<=20);
  assert.equal(score('bike',{temp:-100}),0);
});
test('hourly forecast uses local time windows and does not score missing observations',()=>{
  const day='2026-12-12';
  const hours=Array.from({length:24},(_,i)=>day+'T'+String(i).padStart(2,'0')+':00');
  const series=value=>hours.map(()=>value);
  const data={time:hours,temperature_2m:hours.map((_,i)=>i<17?50:30),wind_speed_10m:series(5),
    wind_gusts_10m:series(8),precipitation_probability:series(0),weather_code:series(1),snowfall:series(0)};
  assert.equal(summarize(data,'pack',day).temp,50);
  assert.equal(summarize(data,'music',day),null);
  data.precipitation_probability[11]=null;
  assert.equal(summarize(data,'pack',day),null);
  assert.equal(summarize(data,'gym',day),null);
  assert.equal(summarize(null,'climb',day),null);
});
test('best match keeps every destination and ranks each by its strongest day',()=>{
  const first={kind:'bike',days:[{score:94},{score:60}]};
  const second={kind:'bike',days:[{score:80},{score:90}]};
  const hike={kind:'pack',days:[{score:85},null]};
  const rows=[hike,first,second];
  assert.deepEqual(rank(rows,'best'),[first,second,hike]);
  assert.deepEqual(rank(rows,'0'),[first,hike,second]);
  assert.deepEqual(rank(rows,'1'),[second,first,hike]);
});

test('ranking prioritizes available shows and leaves scores alone',()=>{
  const a={kind:'music',date:'2026-12-12',days:[{score:96},null],mi:10};
  const b={...a,soldOut:true,days:[{score:100},null]};
  const c={kind:'bike',days:[{score:90},{score:84}],mi:5};
  const d={...c,days:[{score:91},{score:89}],mi:60};
  const list=[b,a,c,d];
  assert.deepEqual(rankInside([b,a],'match'),[a,b]);
  assert.deepEqual(rank(list,'drive'),[c,a,d,b]);
  assert.deepEqual(rank(list,'1'),[d,c,a,b]);
  assert.equal(c.days[0].score,90);
});

test('choose up to five dates three calendar months ahead across years and leap days',()=>{
  const start='2026-12-28',days=dateOptions(start);
  assert.equal(days.length,91);
  assert.equal(days.at(-1),'2027-03-28');
  assert.equal(dateOptions('2027-11-30').at(-1),'2028-02-29');
  assert.equal(dateOptions('2026-11-30').at(-1),'2027-02-28');
  assert.equal(dateOptions('2027-01-31').at(-1),'2027-04-30');
  assert.deepEqual(allowedDates([days[6],days[0],days[3],days[6],'2026-12-20','2027-03-29'],start),
    [start,'2026-12-31','2027-01-03']);
  assert.deepEqual(allowedDates(days,start),days.slice(0,5));
  assert.deepEqual(allowedDates([days[90],days[15]],start),[days[15],days[90]]);
});
test('temperature swings and different outdoor activities change the icon grade',()=>{
  const mild={temp:58,low:49,wind:5,gust:8,chance:0,codes:[0],snow:0};
  const rating=(kind,data)=>grade(weatherScore(kind,{...mild,...data}).score);
  assert.equal(rating('climb'),'Good');
  assert.equal(rating('downhill'),'Poor');
  assert.equal(rating('downhill',{temp:24}),'Good');
  assert.equal(rating('climb',{hourlyTemps:[26,90]}),'Poor');
});
test('concerts balance distance and popularity while other indoor matches stay preference-based',()=>{
  const show={name:'Space Wizard',kind:'music',mi:25};
  const preference={artists:'space wizard',music:['Jazz'],gym:['Bouldering']};
  const score=p=>matchActivity({...show,...p},emptyTaste).match;
  assert.equal(score({mi:50}),50);
  assert.equal(score({mi:50,listeners:1000}),55);
  assert.ok(score({mi:25})>score({mi:100}));
  assert.ok(score({listeners:10000})>score({listeners:100}));
  const small={town:'Hartford, CT',venue:'Webster Underground'};
  assert.ok(score(small)<score({...small,venue:'The Webster'}));
  assert.equal(score({...small,town:'Elsewhere, CT'}),score({}));
  assert.equal(score({...small,listeners:1000}),score({listeners:1000}));
  assert.equal(matchActivity(show,preference).match,83);
  assert.equal(matchActivity({...show,mi:100},preference).match,67);
  assert.equal(matchActivity({...show,name:'The 8-Bit Big Band'},preference).match,68);
  assert.equal(matchActivity({...show,mi:0,listeners:500000},preference).match,100);
  assert.equal(matchActivity({...show,kind:'gym',mi:50},preference).match,95);
  assert.equal(matchActivity({...show,kind:'gym',styles:['Rope climbing']},preference).match,0);
});

test('concerts within 15 miles compete on popularity while shortest drive keeps real miles',()=>{
  const show=(mi,listeners=1000)=>matchActivity({kind:'music',name:'Concert',mi,listeners},emptyTaste);
  const local=[15,14.9,8,1,0].map(mi=>show(mi));
  for(const p of local){
    assert.equal(p.rating.distancePoints,38);
    assert.equal(p.match,68);
  }
  assert.deepEqual(rankInside(local,'match'),local);
  assert.deepEqual(rankInside(local,'drive').map(p=>p.mi),[0,1,8,14.9,15]);
  const near=show(1),popular=show(15,2000);
  assert.deepEqual(rankInside([near,popular],'match'),[popular,near]);
  assert.equal(show(17).rating.distancePoints,37);
  assert.equal(show(50).rating.distancePoints,25);
  assert.equal(show(undefined).rating.distancePoints,25);
  assert.equal(show(0,100000).match,88);
});

test('concert totals add the whole points shown for drive and popularity',()=>{
  const show={kind:'music',name:'Concert',mi:99,town:'Boston, MA',venue:'MGM Music Hall at Fenway Park'};
  for(const [listeners,points] of [[undefined,45],[2900,35]]){
    const {match,rating}=matchActivity({...show,listeners},emptyTaste);
    assert.equal(match,17+points);
    assert.equal(rating.distancePoints,17);
    assert.equal(rating.popularityPoints,points);
  }
});

import {boston,coordinates,pointKey} from '../lib/geo.mjs';
import {regionalMountains,indyMountains,confirmedResort,passMatches} from '../lib/resorts.mjs';
import {inRegion,parseIndy} from '../../../scripts/weekend-indy.mjs';

test('regional mountain bike rides have distinct pins and all in-range rides are considered',()=>{
  const areas=outdoors.filter(p=>p.kind==='bike');
  assert.ok(areas.length>=129);
  assert.equal(new Set(areas.map(pointKey)).size,areas.length);
  const rides=limit=>candidates(boston,[],limit,'2026-12-11',[],snapshot,now).filter(p=>p.kind==='bike');
  const region=rides(500);
  assert.deepEqual(new Set(region.filter(p=>!p.forest).map(p=>p.id)),new Set(areas.map(p=>p.id)));
  for(const name of ['Vietnam Trails','George C. Waldo State Park','Cady Hill Forest','Bear Brook State Park',
    'Lincoln Woods State Park','Carrabassett Valley Trails']){
    assert.equal(region.filter(p=>p.id==='bike-'+name).length,1);
  }
  for(const site of region.filter(p=>p.forest)){
    assert.ok(areas.every(area=>miles(area,site)>=1.5));
  }
  const nearby=rides(25);
  assert.match(nearby.find(p=>p.name==='Lynn Woods').accessNote,/winter/);
  assert.match(region.find(p=>p.name==='Wompatuck State Park').trailhead,/Grove Street/);
  assert.ok(nearby.every(p=>p.air<=27));
});

test('AMC ski tours have distinct trailheads and keep both White Mountain forest listings in range',()=>{
  const routes=candidates(boston,[],1000,'2026-12-11',[],snapshot,now).filter(p=>p.kind==='touring');
  const names=['Mount Cardigan','Sargent Mountain','Zealand Falls Hut','Greeley Ponds',
    'Jackrabbit Ski Trail','Thunderbolt Ski Trail','Avalanche Pass and Lake Colden'];
  const tours=routes.filter(p=>names.includes(p.name));
  assert.deepEqual(tours.map(p=>p.name).sort(),names.sort());
  assert.equal(new Set(tours.map(pointKey)).size,names.length);
  for(const p of tours){
    assert.ok(p.trailhead);
    assert.equal(new URL(p.url).hostname,'www.outdoors.org');
  }
  assert.match(tours.find(p=>p.name==='Zealand Falls Hut').trailhead,/302 winter parking/);
  assert.ok(routes.some(p=>p.name==='Black Mountain Ski Trailhead'));
  assert.ok(routes.some(p=>p.name==='Doublehead Trailhead'));
});

test('likely rain heavily penalizes skiing and climbing and still leaves a visible result',()=>{
  for(const kind of ['climb','downhill','touring']){
    const ideal={temp:kind==='climb'?56:25,wind:5,gust:10,chance:0,codes:[0],snow:0};
    const dry=weatherScore(kind,ideal);
    const rainy=weatherScore(kind,{...ideal,temp:kind==='climb'?56:36,chance:65,codes:[61]});
    const possible=weatherScore(kind,{...ideal,temp:kind==='climb'?56:36,chance:60,codes:[3]});
    assert.equal(grade(rainy.score),'Poor');
    assert.ok(rainy.score<10&&possible.score<15);
    const wet={kind,days:[rainy],mi:1},far={kind,days:[dry],mi:300};
    const other={kind:'bike',days:[{score:57}],mi:180};
    assert.deepEqual(rank([wet,other],'best'),[other,wet]);
    assert.deepEqual(rank([wet,far],'best'),[far,wet]);
    assert.deepEqual(rank([wet,far],'0'),[far,wet]);
    if(kind!=='climb')assert.equal(grade(weatherScore(kind,{...ideal,codes:[73],snow:4,chance:95}).score),'Good');
  }
});
test('coordinate entry allows exact starting points and rejects invalid positions',()=>{
  assert.equal(coordinates('Boston, MA'),null);
  assert.equal(coordinates('01234'),null);
  assert.throws(()=>coordinates('95.2, 12'));
  assert.throws(()=>coordinates('48, -201.3'));
  assert.deepEqual(coordinates('42.3, -71.0589'),coordinates('42.3 -71.0589'));
  assert.notEqual(pointKey(boston),pointKey({...boston,lat:42.36}));
});
test('regional directory has one listing per ski area, including every regional Indy partner',()=>{
  const ids=new Set(regionalMountains.map(p=>p.id));
  assert.equal(ids.size,regionalMountains.length);
  assert.ok(regionalMountains.length>=450);
  assert.ok(regionalMountains.every(p=>miles(boston,p)<=1000&&new URL(p.url).protocol==='https:'));
  assert.ok(indyMountains.length>=101);
  assert.ok(indyMountains.every(p=>ids.has(p.id)&&inRegion(p)));
  for(const pass of ['Epic','Ikon','Indy']){
    assert.ok(regionalMountains.filter(p=>passMatches(p,[pass])).length>15);
  }
  for(const [name,pass] of [['Tremblant','Ikon'],['Mount Sunapee','Epic'],['Mont Blanc','Indy'],['Bretton Woods Ski Area',undefined]]){
    const p=regionalMountains.find(p=>p.name===name);
    assert.equal(p.pass,pass);
    assert.equal(confirmedResort(p,{checked,runs:{}},now),null);
    const available=confirmedResort(p,{checked,runs:{[p.reportPath]:{runs:[1,15]}}},now);
    assert.equal(available.pass,pass);
  }
});
test('Indy extraction treats cross-country-only partners and the Boston radius separately',()=>{
  const sample='<select id="category"><option value=".term-20">Alpine</option><option value=".term-21">Cross Country</option></select>';
  const card=(term,slug,lng)=>'<a class="term-'+term+'" data-location="POINT ('+lng+' 43)" data-isallied="true" href="/our-resorts/'+slug+'"><span class="location">Town</span><span class="label">A &amp; B</span></a>';
  const rows=parseIndy(sample+card(20,'near',-71)+card(21,'xc',-72)+card(20,'far',-115));
  assert.deepEqual(rows.filter(inRegion).map(p=>p.slug),['near']);
  assert.equal(rows[0].name,'A & B');
  assert.ok(rows[0].allied);
});

test('short weather labels use the activity range, including hot and cold extremes',()=>{
  const tag=(kind,temp,extra={})=>weatherScore(kind,{temp,low:48,wind:5,gust:10,chance:0,codes:[0],snow:0,...extra}).label;
  assert.deepEqual([38,47,48,65,66,75].map(t=>tag('climb',t)),['Cold','Cool','Good','Good','Warm','Hot']);
  assert.equal(tag('downhill',25),'Good');
  assert.equal(tag('climb',25),'Cold');
  assert.equal(tag('pack',55,{low:24}),'Good');
  assert.equal(tag('bike',58,{wind:26}),'Windy');
  assert.equal(tag('climb',56,{codes:[45]}),'Foggy');
  assert.equal(tag('climb',58,{hourlyTemps:[30,65,65,65,65]}),'Cold');
});

test('rain takes precedence over hot or cold weather without mistaking ski snow for rain',()=>{
  const check=(temp,chance,codes,kind='climb',snow=0)=>weatherScore(kind,{temp,low:30,wind:5,gust:7,chance,codes,snow}).label;
  assert.equal(check(59,10,[1]),'Good');
  for(const temp of [36,85]){
    assert.equal(check(temp,25,[3]),'Damp');
    assert.equal(check(temp,49,[3]),'Damp');
    assert.equal(check(temp,50,[3]),'Wet');
    assert.equal(check(temp,10,[51]),'Damp');
    assert.equal(check(temp,10,[61]),'Wet');
    assert.equal(check(temp,80,[95]),'Storm');
    assert.equal(check(temp,80,[66]),'Icy');
  }
  assert.equal(check(25,95,[73],'downhill',3),'Good');
  assert.equal(check(24,80,[73,61],'downhill',2),'Wet');
  assert.equal(check(38,80,[3],'bike'),'Wet');
  assert.equal(check(85,35,[3],'pack'),'Damp');
});

test('hourly tags use the rain probability for the rainy hours, independent of snow probability',()=>{
  const date='2026-12-12',series=v=>Array(8).fill(v);
  const hourly={time:series(0).map((_,i)=>date+'T'+String(i+9).padStart(2,'0')+':00'),
    temperature_2m:series(25),wind_speed_10m:series(5),wind_gusts_10m:series(10),
    weather_code:series(73),snowfall:series(0.5),precipitation_probability:series(95)};
  assert.equal(summarize(hourly,'downhill',date).label,'Good');
  hourly.snowfall[6]=0;
  hourly.temperature_2m[6]=38;
  hourly.weather_code[6]=3;
  hourly.precipitation_probability[6]=30;
  assert.equal(summarize(hourly,'downhill',date).label,'Damp');
  hourly.precipitation_probability[6]=80;
  assert.equal(summarize(hourly,'downhill',date).label,'Wet');
});

test('rain changes the label and shade while keeping the activity temperature color',()=>{
  const check=(temp,chance,codes=[3],kind='climb',snow=0)=>weatherScore(kind,{temp,low:48,wind:5,gust:10,chance,codes,snow});
  for(const [temp,band] of [[36,'Cold'],[44,'Cool'],[58,'Good'],[69,'Warm'],[80,'Hot']]){
    for(const [chance,shade] of [[0,'Dry'],[25,'Damp'],[49,'Damp'],[50,'Wet'],[85,'Wet']]){
      const day=check(temp,chance);
      assert.equal(day.tempBand,band);
      assert.equal(day.wetness,shade);
      assert.equal(day.label,shade==='Dry'?band:shade);
    }
  }
  assert.equal(check(30,10,[51]).wetness,'Damp');
  assert.equal(check(40,5,[61]).wetness,'Wet');
  assert.equal(check(25,75,[66]).wetness,'Wet');
  assert.equal(check(80,95,[95]).label,'Storm');
  const powder=check(25,98,[73],'downhill',5);
  assert.deepEqual([powder.tempBand,powder.wetness,powder.condition],['Good','Dry','Snow']);
  const snow=check(25,98,[73],'climb',5);
  assert.deepEqual([snow.tempBand,snow.wetness,snow.label],['Cold','Dry','Snow']);
  const mix=check(25,90,[61,73],'downhill',3);
  assert.deepEqual([mix.tempBand,mix.wetness,mix.label],['Good','Wet','Wet']);
});

test('regional hiking entries include peaks and cite tent permissions independently of mileage',()=>{
  assert.equal(activities.pack,'Hiking');
  const hikes=outdoors.filter(p=>p.kind==='pack');
  const rows=candidates(boston,[],500,'2026-12-11',[],snapshot,now).filter(p=>p.kind==='pack');
  assert.ok(hikes.length>=30);
  assert.ok(hikes.every(p=>p.peak&&p.trailhead&&p.trails?.miles>0&&rows.some(q=>q.id===p.id)));
  assert.equal(new Set(hikes.map(pointKey)).size,hikes.length);
  const find=name=>hikes.find(p=>p.name===name);
  assert.equal(find('Sleeping Giant').trails.miles,40);
  assert.ok(!find('Sleeping Giant').camp);
  assert.ok(!find('Mount Washington State Forest').camp);
  assert.equal(find('Green Mountain National Forest').trails.miles,350);
  assert.match(find('Green Mountain National Forest').camp.note,/Stratton Pond/);
  for(const name of ['Franconia Ridge','Presidential Range']){
    assert.ok(find(name).trails.mapped);
    assert.equal(new URL(find(name).camp.source).hostname,'www.outdoors.org');
  }
  for(const p of hikes.filter(p=>p.camp))assert.ok(p.camp.note&&new URL(p.camp.source).protocol==='https:');
  assert.ok(!rows.some(p=>p.name==='Appalachia Trailhead'));
  assert.ok(outdoors.filter(p=>p.kind==='bike'&&p.trails?.miles>0).length>=110);
  assert.ok(outdoors.filter(p=>p.kind==='touring').every(p=>p.trails?.miles>0));
  for(const p of [...outdoors,...forests].filter(p=>p.trails)){
    assert.ok(Number.isFinite(p.trails.miles)&&p.trails.miles>0);
    if(p.trails.source)assert.equal(new URL(p.trails.source).protocol,'https:');
  }
});

test('only activity per drive hour changes the outdoor trip score and it does so uniformly',()=>{
  const day={score:72},base={name:'Local',kind:'bike',days:[day],mi:15,minutes:60,trails:{miles:10}};
  assert.equal(activityRate(base).points,0);
  for(const kind of ['pack','climb','bike','downhill']){
    const same={...base,kind,mi:200,minutes:120,trails:{miles:20},openRuns:20,totalRuns:300,routes:{count:300,topRope:100,boulder:100}};
    const bigger={...same,name:'Larger',trails:{miles:40},openRuns:40,routes:{count:480,topRope:100,boulder:300}};
    assert.equal(tripScore(same,day),72);
    assert.equal(activityRate(bigger).perHour,kind==='climb'?200:20);
    assert.equal(tripScore(bigger,day),72+4/3);
    assert.equal(tripScore({...same,minutes:0},day),76);
    assert.equal(tripScore({...same,minutes:undefined},day),72);
    assert.equal(tripScore({...same,trails:null,openRuns:null,routes:null},day),72);
    assert.equal(tripScore(bigger,{score:5,likelyRain:true}),5);
    assert.equal(tripScore(bigger,{score:15,label:'Storm'}),15);
    for(const key of ['best','0'])assert.equal(rank([same,bigger],key)[0],bigger);
    assert.equal(rank([base,bigger],'drive')[0],base);
    assert.equal(rank([base,{...bigger,days:[null]}],'best')[0],base);
  }
  assert.equal(tripScore({...base,kind:'climb',minutes:300,mi:200},day),72);
  assert.equal(day.score,72);
});

test('only hiking and biking cap mileage at 100 before dividing by drive hours',()=>{
  const day={score:75};
  for(const kind of ['pack','bike']){
    const place=(miles,minutes=120)=>({kind,minutes,trails:{miles},days:[day]});
    const large=place(350),atCap=place(100),small=place(90,90);
    assert.equal(activityRate(place(99)).perHour,49.5);
    assert.equal(activityRate(atCap).perHour,50);
    assert.equal(activityRate(large).perHour,50);
    assert.equal(activityRate(place(350,30)).perHour,200);
    assert.equal(tripScore(large,day),tripScore(atCap,day));
    assert.equal(large.trails.miles,350);
    assert.equal(activityRate(large).capped,true);
    assert.equal(activityRate(atCap).capped,false);
    assert.equal(activityRate(place(350,0)).points,4);
    assert.equal(activityRate(place(null)),null);
    for(const by of ['best','0'])assert.equal(rank([large,small],by)[0],small);
    assert.equal(rank([{...large,days:[null]},{...small,days:[null]}],'best')[0].minutes,90);
  }
  assert.equal(activityRate({kind:'downhill',minutes:120,openRuns:350}).perHour,175);
  assert.equal(activityRate({kind:'climb',minutes:120,routes:{topRope:150,boulder:200}}).perHour,175);
  assert.equal(activityRate({kind:'touring',minutes:120,trails:{miles:350}}),null);
});

test('regional crags have sourced climb counts and indoor gyms get no adjustment',()=>{
  const crags=outdoors.filter(p=>p.kind==='climb');
  assert.equal(crags.length,18);
  assert.ok(crags.every(p=>p.routes?.count>0));
  for(const p of [...outdoors,...forests].filter(p=>p.routes)){
    assert.equal(p.kind,'climb');
    assert.ok(Number.isInteger(p.routes.count)&&p.routes.count>0);
    assert.equal(new URL(p.routes.source).protocol,'https:');
  }
  assert.ok(crags.find(p=>p.name==='Lincoln Woods').routes.boulder>1000);
  assert.equal(crags.find(p=>p.name==='Chatfield Hollow').routes.scope,'Main Wall');
  const crag={...crags[0],minutes:60};
  assert.ok(activityRate({...crag,minutes:30}).points>activityRate(crag).points);
  assert.equal(activityRate({...crag,kind:'gym'}),null);
  assert.equal(activityRate({...crag,routes:null}),null);
});

test('new regional trailheads are discoverable by sport without a climbing cutoff or duplicate Farley',()=>{
  const rows=candidates(example,[],500,'2026-12-11',[],snapshot,now);
  const expected={
    bike:['Lake Placid / Wilmington','Leominster State Forest','Pachaug State Forest','Craftsbury Outdoor Center','Groton Town Forest'],
    touring:['Gulf of Slides','Baldface','Rumford Whitecap','Mount Mansfield'],
    climb:['Pawtuckaway','Lynn Woods','Cape Ann','Whitehorse Ledge','Cannon Cliff','Smugglers’ Notch','Adirondacks']
  };
  for(const [kind,names] of Object.entries(expected)){
    for(const name of names){
      const places=rows.filter(p=>p.kind===kind&&p.name===name);
      assert.equal(places.length,1,name);
      const [p]=places;
      assert.ok(Number.isFinite(p.air)&&p.air<500);
      assert.equal(new URL(p.url).protocol,'https:');
      if(kind==='climb'){
        assert.ok(p.routes.topRope>=0&&p.routes.boulder>=0);
        assert.ok(selectedClimbs(p)>0);
      }else assert.ok(p.trails.miles>0);
    }
  }
  assert.deepEqual(new Set(rows.filter(p=>p.kind==='climb'&&!p.forest).map(p=>p.id)),
    new Set(outdoors.filter(p=>p.kind==='climb').map(p=>p.id)));
  const farley=rows.filter(p=>p.name==='Farley Ledges');
  assert.equal(farley.length,1);
  assert.equal(farley[0].routes.count,400);
  assert.equal(selectedClimbs(farley[0]),null);
  assert.match(farley[0].trailhead,/Northfield Mountain/);
  const bouldering=outdoorOptions(rows,['boulder'],false);
  assert.ok(!bouldering.some(p=>p.name==='Cannon Cliff'));
  assert.equal(selectedClimbs(bouldering.find(p=>p.id==='climb-Lynn Woods')),1364);
  assert.ok(bouldering.some(p=>p.name==='Farley Ledges'));
  const nearby=candidates(example,[],25,'2026-12-11',[],snapshot,now);
  assert.ok(!nearby.some(p=>p.id==='climb-Adirondacks'));
});

test('rock climbing filters recalculate the score, hide verified zeroes and leave unknown counts neutral',()=>{
  const row=name=>({...outdoors.find(p=>p.name===name),minutes:60,days:[{score:80}]});
  const crags=['Quincy Quarries','Lincoln Woods','Pinnacle Rock','Farley Ledges'].map(row);
  const rope=outdoorOptions(crags,['topRope'],false);
  const rock=outdoorOptions(crags,['boulder'],false);
  const both=outdoorOptions(crags,climbTypes,false);
  assert.equal(selectedClimbs(both[0]),202);
  assert.equal(activityRate(rope[0]).perHour,179);
  assert.equal(activityRate(rock[0]).perHour,23);
  assert.equal(rank(rope,'best')[0].name,'Quincy Quarries');
  assert.equal(rank(rock,'best')[0].name,'Lincoln Woods');
  assert.equal(rank(rope,'0')[0].name,'Quincy Quarries');
  assert.ok(!rock.some(p=>p.name==='Pinnacle Rock'));
  assert.equal(activityRate(both[3]),null);
  assert.equal(outdoorOptions(crags,[],false).length,0);
  assert.equal(crags[0].climbTypes,undefined);
  assert.equal(tripScore(both[0],{score:2,likelyRain:true}),2);
});

test('backpacking excludes explicit prohibitions without requiring a positive camping record',()=>{
  const rows=outdoors.filter(p=>p.kind==='pack');
  const filtered=outdoorOptions(rows,climbTypes,true);
  assert.ok(filtered.some(p=>p.name==='Green Mountain National Forest'&&p.camp));
  assert.ok(filtered.some(p=>p.name==='Blue Hills Reservation'));
  assert.ok(filtered.some(p=>!p.camp));
  assert.ok(!filtered.some(p=>p.name==='Sleeping Giant'||p.name==='Acadia National Park'));
  for(const p of rows.filter(p=>p.noBackpacking)){
    assert.equal(new URL(p.noBackpacking.source).protocol,'https:');
    assert.ok(!p.camp);
  }
  assert.deepEqual(outdoorOptions(rows,climbTypes,false),rows);
  assert.equal(outdoorOptions([{kind:'bike',noBackpacking:true}],climbTypes,true).length,1);
});

test('touring retains snow and weather scoring independent of trail miles and driving time',()=>{
  const day={date:'Sat',score:73};
  const tour={kind:'touring',minutes:300,trails:{miles:1},days:[day],snow:{byDate:{Sat:{amount:7}}}};
  assert.equal(activityRate(tour),null);
  assert.equal(tripScore(tour,day),80);
  assert.equal(tripScore({...tour,minutes:5,trails:{miles:500}},day),80);
  assert.equal(tripScore(tour,{...day,likelyRain:true}),73);
  tour.snow.byDate.Sat.cover={thin:true};
  assert.equal(tripScore(tour,day),73*.25);
});

test('ski snow follows the same date as the weather, separate from weather-only sorting',()=>{
  const days=[{date:'Sat',score:85},{date:'Sun',score:79}];
  const p={kind:'downhill',name:'Snow',days,snow:{byDate:{Sat:{amount:0},Sun:{amount:15}}}};
  const q={kind:'downhill',name:'Clear',days:[{score:89},{score:88}]};
  assert.equal(tripScore(p,days[0]),85);
  assert.equal(tripScore(p,days[1]),91);
  assert.equal(rank([p,q],'best')[0],p);
  assert.equal(rank([p,q],'weather')[0],q);
  assert.equal(rank([p,q],'0')[0],q);
  assert.equal(rank([p,q],'1')[0],p);
});
