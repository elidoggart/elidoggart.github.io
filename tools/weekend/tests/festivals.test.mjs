import test from 'node:test';
import assert from 'node:assert/strict';
import {festivalCalendar} from '../lib/festival-calendar.mjs';
import {festivalsFor,personalFestival,settings} from '../lib/festivals.mjs';
import {matchActivity,emptyTaste,indoor,rankInside} from '../lib/inside.mjs';
import {example} from '../lib/places.mjs';

const events=(dates,personal=[])=>festivalsFor({origin:example,dates,limit:1000},'2026-12-12',personal);
const local={id:'personal-example',name:'Winter Parade',town:'Hartford, CT',lat:41.76,lon:-72.67,
  style:'Public art',setting:'Outdoors',start:'2026-12-19',end:'2026-12-20'};
test('each featured event has one ID, a source, published dates and a setting',()=>{
  assert.equal(new Set(festivalCalendar.map(p=>p.id)).size,festivalCalendar.length);
  for(const p of festivalCalendar){
    assert.match(p.id,/^festival-/);
    assert.equal(new URL(p.url).protocol,'https:');
    assert.ok(p.note&&p.style&&p.time&&p.town&&p.venue&&settings.includes(p.setting));
    assert.ok(p.lat>30&&p.lat<52&&p.lon< -60&&p.lon> -90);
    assert.ok(Boolean(p.dates?.length)!==Boolean(p.start));
    if(p.dates)assert.deepEqual(p.dates,[...new Set(p.dates)].sort());
    if(p.end)assert.ok(p.end>=p.start);
    for(const date of [...(p.dates||[p.start,p.end||p.start]),...(p.except||[]),...Object.keys(p.changes||{})]){
      assert.equal(new Date(date).toISOString().slice(0,10),date);
    }
    assert.ok(!p.annual);
  }
});

test('an edition shows once with only matching dates, respecting holidays and daily hours',()=>{
  const rows=events(['2026-12-18','2026-12-17','2026-12-11','2026-12-14','2026-12-17']);
  assert.ok(rows.every(p=>indoor(p)&&!p.days.length));
  const candle=rows.filter(p=>p.id==='festival-sturbridge-candlelight');
  assert.equal(candle.length,1);
  assert.deepEqual(candle[0].eventDays,[{date:'2026-12-17',time:'4–8 pm'},{date:'2026-12-18',time:'2–8 pm'}]);
  const zoo=events(['2026-12-24','2026-12-25','2026-12-26']).find(p=>p.id==='festival-zoo-lights');
  assert.equal(zoo.date,'2026-12-26');
  assert.equal(zoo.eventDays.length,1);
  assert.ok(!events(['2027-12-31']).length);
  assert.equal(festivalsFor({origin:{lat:0,lon:0},limit:100,dates:['2026-12-31']},'2026-12-12').length,0);
});

test('festival matches favor limited runs, interests and shorter drives without weather',()=>{
  const rows=events(['2026-12-31']);
  const fire=rows.find(p=>p.name.startsWith('WaterFire'));
  const zoo=rows.find(p=>p.id==='festival-zoo-lights');
  const match=(p,mi,taste=emptyTaste)=>matchActivity({...p,mi},taste);
  const interested=match(fire,60,{...emptyTaste,festival:['Public art']});
  assert.equal(interested.match,match(fire,60).match+15);
  assert.ok(match(fire,60).match>match(zoo,60).match);
  assert.ok(match(fire,60).match>match(fire,120).match);
  assert.equal(rankInside([match(zoo,60),interested],'match')[0].id,fire.id);
});

test('personal events repeat only by choice, keep the original first date and reject invalid fields',()=>{
  const once=personalFestival(local);
  const annual=personalFestival({...local,annual:true,window:[9,17],jambase:true});
  assert.ok(!annual.jambase&&!annual.window);
  assert.equal(events(['2027-12-19'],[once]).length,0);
  assert.deepEqual(events(['2027-12-19','2027-12-20','2027-12-21'],[annual])[0].eventDays.map(d=>d.date),
    ['2027-12-19','2027-12-20']);
  assert.equal(events(['2026-12-12'],[annual]).some(p=>p.personal),false);
  for(const patch of [{id:'festival-mystic-lanterns'},{url:'javascript:alert(1)'},{start:'2026-02-30'},{end:'2026-12-18'},
    {annual:true,end:'2027-01-02'},{lat:91},{name:'   '},{town:''}]){
    assert.equal(personalFestival({...local,...patch}),null);
  }
});
