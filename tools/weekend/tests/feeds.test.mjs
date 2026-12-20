import test from 'node:test';
import assert from 'node:assert/strict';
import {estimatedSnow,recentReport,snowSource} from '../lib/snow.mjs';
import {extract} from '../../../scripts/weekend-reports.mjs';
import {localShows,geohash} from '../../../scripts/weekend-events.mjs';
import {rank,weekends} from '../lib/planner.mjs';

const now=Date.parse('2026-12-12T00:25:00Z');
test('rolling snow totals end with the last complete hour and do not include forecasts',()=>{
  const end=Math.floor(now/3600000)*3600;
  const time=Array.from({length:170},(_,i)=>end+(i-168)*3600);
  const snowfall=time.map(()=>0);
  snowfall[1]=4;snowfall[120]=2;snowfall[121]=1;snowfall[144]=1;snowfall[145]=2;snowfall[168]=1;snowfall[169]=14;
  const point={hourly:{time,snowfall},elevation:400};
  const result=estimatedSnow(point,now);
  assert.deepEqual([result[24],result[48],result[168]],[3,5,11]);
  snowfall[1]=null;
  assert.equal(estimatedSnow(point,now)[168],undefined);
  snowfall[168]=null;
  assert.equal(estimatedSnow(point,now),null);
});
test('resort totals take precedence, including zero, until they expire',()=>{
  const official={asOf:new Date(now-3600000).toISOString(),24:0,48:0,168:3};
  const model={24:4,48:5,168:7};
  const resort={kind:'downhill',name:'Stowe'};
  assert.equal(snowSource(resort,official,model,now).values[24],0);
  assert.equal(snowSource(resort,official,model,now+86400000).values,model);
  assert.equal(recentReport(official,now-7200000),false);
  assert.equal(snowSource({...resort,kind:'touring'},official,model,now).reported,false);
});
test('the timestamp on the snow table controls freshness',()=>{
  const sample='0in 24 HOUR SNOWFALL 1in 48 HOUR SNOWFALL 3in 7 DAY SNOWFALL 12in BASE DEPTH 17in CURRENT SEASON Updated December 11, 2026 at 4:06 PM EST';
  assert.equal(extract('Stowe',sample,now)[168],3);
  assert.equal(extract('Stowe',sample.replace('11,','02,'),now),undefined);
  assert.equal(extract('Killington','Snow Report Updated November 29, 2026 5:45 AM 24 Hour 0" 48 Hour 0" 7 Day 0" Daily Report December 11, 2026 3:55 PM',now),undefined);
  assert.equal(extract('Sugarbush','Mountain Report Updated 5 minutes ago Last 24 Hour: 0" Last 48 Hour: 1"',now)[48],1);
});
test('snow sorting distinguishes no report from zero and best match favors recent snow',()=>{
  const a={kind:'touring',mi:10,days:[{score:80}],snow:{values:{48:0}}};
  const b={...a,mi:26,snow:{values:{48:6}}};
  const c={...a,mi:5,snow:null};
  assert.deepEqual(rank([a,b,c],'snow'),[b,a,c]);
  assert.deepEqual(rank([a,b,c],'best'),[b,a,c]);
  assert.equal(b.days[0].score,80);
});
test('live music requests use the chosen weekend, skip cancellations and return only public fields',async()=>{
  assert.equal(geohash(42.6,-5.6).slice(0,5),'ezs42');
  const dates=weekends()[0];
  const query=new URLSearchParams({start:dates[0],limit:150,lat:41.76,lon:-72.67});
  const event={id:'123',name:'Sample show',url:'https://www.ticketmaster.com/event/123',
    dates:{start:{localDate:dates[1],localTime:'20:30:00'}},
    _embedded:{venues:[{name:'Room',city:{name:'Hartford'},state:{stateCode:'CT'},location:{latitude:'41.76',longitude:'-72.68'}}]}};
  const get=async url=>{
    const params=new URL(url).searchParams;
    assert.equal(params.get('radius'),'150');
    assert.equal(params.get('classificationName'),'music');
    assert.match(params.get('localStartDateTime'),new RegExp(dates[1]));
    return {ok:true,json:()=>({_embedded:{events:[event,{...event,url:'javascript:void(0)'},
      {...event,dates:{...event.dates,status:{code:'cancelled'}}},
      {...event,dates:{start:{localDate:'2021-01-01'}}}]}})};
  };
  assert.deepEqual(await localShows(query,null,get),[]);
  const events=await localShows(query,'unit-test-key',get);
  assert.equal(events.length,1);
  assert.equal(events[0].time,'8:30 pm');
  assert.equal(events[0].town,'Hartford, CT');
  assert.equal(JSON.stringify(events).includes('unit-test-key'),false);
});

import {snowByDay} from '../lib/snow.mjs';
import {localHours} from '../lib/services.mjs';
import {confirmedResort,passMatches} from '../lib/resorts.mjs';
import {openTerrain,closedTerrain,readTerrain} from '../../../scripts/weekend-lifts.mjs';
import {normalizeShows} from '../../../scripts/weekend-events.mjs';

test('arrivals use forecast snow up to 9 am mountain time, while today uses observations',()=>{
  const today='2026-12-11',tomorrow='2026-12-12',later='2026-12-15';
  const dates=[today,tomorrow,later];
  const time=Array.from({length:144},(_,i)=>Date.parse('2026-12-11T00:00Z')/1000+i*3600);
  const snowfall=time.map(()=>0.25);
  const hourly=localHours({hourly:{time,snowfall},timezone:'America/New_York'});
  const report={recent:{48:7}};
  const snow=()=>snowByDay(report,hourly,dates,today,now);
  const nine=hourly.time.indexOf(later+'T09:00');
  assert.equal(new Date(time[nine]*1000).toISOString(),'2026-12-15T14:00:00.000Z');
  snowfall[nine+1]=9;
  snowfall[nine-48]=9;
  snowfall[nine]=1;
  assert.equal(snow()[today].amount,7);
  assert.deepEqual(snow()[tomorrow],{date:tomorrow,forecast:true,hours:13,amount:3.3});
  assert.deepEqual(snow()[later],{date:later,forecast:true,hours:48,amount:12.8});
  snowfall[nine-1]=null;
  assert.equal(snow()[later].amount,null);
  assert.equal(snowByDay(report,null,dates,today,now)[tomorrow].amount,null);
  const missing={mi:2,snow:{...report,focus:snow()[later]}};
  const dry={mi:50,snow:{...report,focus:{forecast:true,amount:0}}};
  assert.deepEqual(rank([missing,dry],'snow'),[dry,missing]);
});
test('snow windows remain 48 real hours across daylight saving time',()=>{
  const time=Array.from({length:96},(_,i)=>Date.parse('2027-03-12T00:00Z')/1000+i*3600);
  const hourly=localHours({hourly:{time,snowfall:time.map(()=>0.5)},timezone:'America/Denver'});
  const date='2027-03-14';
  const forecast=snowByDay({},hourly,[date],'2027-03-11',Date.parse('2027-03-11T12:00Z'))[date];
  assert.equal(forecast.amount,24);
  assert.equal(new Date(time[hourly.time.indexOf(date+'T09:00')]*1000).getUTCHours(),15);
});
test('season snow uses a dated resort total first, then the model since October 1',()=>{
  const end=Date.parse('2026-10-05T00:00:00Z');
  const time=Array.from({length:190},(_,i)=>end/1000+(i-180)*3600);
  const model=estimatedSnow({hourly:{time,snowfall:time.map(()=>0.25)}},end);
  assert.equal(model.season,24);
  const current={asOf:new Date(end).toISOString(),48:5,season:40};
  const resort={name:'Stowe',kind:'downhill'};
  assert.equal(snowSource(resort,current,model,end).season.season,40);
  assert.equal(snowSource(resort,{...current,season:undefined},model,end).season.season,24);
  assert.equal(snowSource(resort,current,model,end+90000000).season.season,24);
});
test('open terrain matches labeled columns, requires open runs and expires',()=>{
  const headers=['Name','Base','3 Day Snow Forecast','Lifts Open','Runs Open','3 Day Snowfall'];
  const row=(path,runs)=>'<tr><td><a href="/'+path+'/skireport">Mountain</a></td>'+
    '<td>12-24"</td><td>4.5"</td><td>4/5</td><td>'+runs+'</td><td>2"</td></tr>';
  const table=rows=>'<table><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr>'+rows+'</table>';
  const runs=openTerrain('<h2>Open</h2>'+table(row('vermont/stowe-mountain-resort','2/15')+row('vermont/mount-snow','0/13'))+
    '<h2>Projected Opening</h2>'+table(row('vermont/sugarbush','5/20')));
  assert.deepEqual(runs,{'vermont/stowe-mountain-resort':{runs:[2,15],lifts:[4,5],base:'12-24',past:2,next:4.5}});
  const status={runs,checked:new Date(now).toISOString()};
  const p={kind:'downhill',name:'Stowe'};
  const active=confirmedResort(p,status,now);
  assert.ok(passMatches(active,[])&&passMatches(active,['Epic']));
  assert.ok(!passMatches(active,['Ikon'])&&!passMatches(active,['Indy']));
  assert.equal(confirmedResort(p,status,now+36*3600000),null);
  assert.equal(confirmedResort({...p,name:'Mount Snow'},status,now),null);
});
test('resort tables read split counts and ignore sort icons without merging adjacent numbers',()=>{
  const html='<h2>Open</h2><table><tr><th scope="col">Name</th>'+
    '<th scope="col"><span>Runs Open<svg><title>Sort</title></svg></span></th></tr>'+
    '<tr><td><a href="/vermont/stowe-mountain-resort/skireport">Stowe</a></td><td>2<!-- --> / <span>15</span></td></tr>'+
    '<tr><td><a href="/vermont/mount-snow/skireport">Snow</a></td><td>1<span>2</span>/15</td></tr></table>';
  const runs=openTerrain(html);
  assert.deepEqual(Object.keys(runs),['vermont/stowe-mountain-resort']);
  assert.deepEqual(runs['vermont/stowe-mountain-resort'].runs,[2,15]);
});

test('only explicit closure sections flag a mountain and projected openings remain estimates',()=>{
  const row=(slug,cell='')=>'<tr><td><a href="/vermont/'+slug+'/skireport">Mountain</a></td><td></td><td>'+cell+'</td></tr>';
  const html='<h2>Open</h2><h2>Weekends Only</h2><table>'+row('bromley-mountain','0/6')+'</table>'+
    '<h2>Closed</h2><table><th>Projected Opening</th>'+row('mount-snow','Dec 19')+'</table>'+
    '<h2>Temporarily Closed</h2><table>'+row('stowe-mountain-resort','1/12')+'</table>'+
    '<h2>No Report Available</h2><table>'+row('pico','0/10')+'</table>'+
    '<h2>Projected Opening</h2><table>'+row('killington','Dec 20')+'</table>';
  const closed=closedTerrain(html);
  assert.deepEqual(closed,{
    'vermont/mount-snow':{reason:'Closed',projected:'Dec 19'},
    'vermont/stowe-mountain-resort':{reason:'Temporarily closed',projected:null}
  });
  const p={kind:'downhill',name:'Stowe'},snapshot={checked:new Date(now).toISOString(),runs:{},closed};
  const resort=confirmedResort(p,snapshot,now);
  assert.equal(resort.closed,true);
  assert.equal(resort.openRuns,null);
  assert.equal(passMatches(resort,['Epic']),true);
  assert.equal(passMatches(resort,['Indy']),false);
  assert.equal(confirmedResort(p,snapshot,now+36*3600000),null);
});

test('a regional closure overrides a national open report and vice versa',async()=>{
  const section=(title,slug)=>'<h2>'+title+'</h2><table><tr><th scope="col">Name</th><th scope="col">Runs Open</th></tr>'+
    '<tr><td><a href="/vermont/'+slug+'/skireport">Area</a></td><td>2/8</td></tr></table>';
  const result=await readTerrain(false,async url=>({ok:true,text:async()=>url.includes('united-states')?
    section('Open','stowe')+section('Closed','mount-snow'):url.includes('new-england')?
    section('Closed','stowe')+section('Open','mount-snow'):'<h2>Closed</h2><table></table>'}),async()=>{});
  assert.deepEqual(Object.keys(result.closed),['vermont/stowe']);
  assert.deepEqual(Object.keys(result.runs),['vermont/mount-snow']);
});

test('a closed resort stays visible below bad weather in all sorts',()=>{
  const closed={kind:'downhill',closed:true,mi:1,days:[{score:100}],snow:{focus:{amount:15}}};
  const open={kind:'downhill',mi:150,days:[{score:2}],snow:{focus:{amount:0}}};
  const rainy={kind:'climb',mi:100,days:[{score:5}]};
  for(const key of ['drive','snow','best','0']){
    assert.equal(rank([closed,rainy,open],key).at(-1),closed);
  }
  assert.deepEqual(rank([closed],'best'),[closed]);
  assert.deepEqual(rank([closed,open],'best'),[open,closed]);
});

test('shows between selected days stay out of nonconsecutive searches',()=>{
  const dates=['2026-12-12','2026-12-19'];
  const events=[dates[0],'2026-12-13',dates[1]].map(date=>({name:'Sample',id:date,url:'https://www.ticketmaster.com/event/123',
    dates:{start:{localDate:date}},_embedded:{venues:[{name:'Room',location:{latitude:'41.76',longitude:'-72.68'}}]}}));
  assert.deepEqual(normalizeShows({_embedded:{events}},dates).map(e=>e.date),dates);
});

import {terrainReader} from '../../../scripts/weekend-lifts.mjs';
test('on-demand refresh shares a request, keeps dated fallback and retries later',async()=>{
  const before={checked:new Date(now).toISOString(),runs:{}};
  const after={checked:new Date(now+9*3600000).toISOString(),runs:{}};
  let calls=0;
  const read=terrainReader(before,async()=>{
    if(++calls===1)throw Error('offline');
    return after;
  });
  assert.equal(await read(now),before);
  assert.equal(calls,0);
  assert.equal(await read(now+8*3600000-1),before);
  assert.equal(calls,0);
  assert.equal(await read(now+8*3600000),before);
  assert.equal(await read(now+8*3600000+3000),before);
  const result=await Promise.all([read(now+9*3600000),read(now+9*3600000)]);
  assert.deepEqual(result,[after,after]);
  assert.equal(calls,2);
});

test('grouped resort tables separate closures, skip ambiguous rows and never turn seven days into 72h',()=>{
  const group=name=>'<tr><th scope="rowgroup" colSpan="7"><span></span>'+name+'<span>2</span></th></tr>';
  const row=(slug,runs,info='')=>'<tr><td><a href="/vermont/'+slug+'/skireport">'+slug+'</a><div>'+info+'</div></td>'+
    '<td></td><td><div><span>0&quot;</span></div></td><td>12&quot;</td><td>8–20&quot;</td><td>5 / 12</td><td>'+runs+'</td></tr>';
  const html='<h2>Resorts in Vermont</h2><table><thead><tr>'+
    ['Resort','Pass','Last 3 days','Next 7 days','Snow depth','Lifts','Runs'].map(label=>
      '<th aria-sort="none"><button>'+label+'<svg><title>Sort</title></svg></button></th>').join('')+
    '</tr></thead><tbody>'+group('Open')+row('stowe','16 / 126')+
    '<tr><td colspan="7">Base 8–20&quot; Lifts 5 / 12 Runs 16 / 126</td></tr>'+
    row('unknown','– / 18')+row('zero','0 / 18')+row('invalid','19 / 18')+
    group('Weekends only')+row('weekends','1 / 18')+
    group('Temporarily closed')+row('pico','1 / 10')+
    group('Closed')+row('bromley','– / 18','Opens Dec 26 <span>· Indy Pass</span>')+
    group('No report yet')+row('missing','– / 12')+'</tbody></table>';
  assert.deepEqual(openTerrain(html),{'vermont/stowe':{runs:[16,126],lifts:[5,12],past:0,next:null,base:'8-20'}});
  assert.deepEqual(closedTerrain(html),{
    'vermont/pico':{reason:'Temporarily closed',projected:null},
    'vermont/bromley':{reason:'Closed',projected:'Dec 26'}
  });
});
