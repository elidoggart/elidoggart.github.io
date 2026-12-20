import test from 'node:test';
import assert from 'node:assert/strict';
import {readTerrain,terrainReader} from '../../../scripts/weekend-lifts.mjs';
import {refreshSkiData} from '../../../scripts/weekend-refresh.mjs';
import {newerStatus,statusLifetime,currentStatus} from '../lib/terrain.mjs';
import snapshot from '../lib/open.json' with {type:'json'};

const hour=3600000;
const now=Date.parse(snapshot.checked)+72*hour;
const ago=h=>new Date(now-h*hour).toISOString();
const last={checked:ago(3),runs:{'vermont/mount-snow':{runs:[1,10]}}};
const totals={Stowe:{asOf:ago(8),48:3},Sugarbush:{asOf:ago(25),48:2}};
const previous=async file=>file==='open.json'?last:totals;

test('scheduled checks replace the deployed report while ordinary builds reuse a recent check',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const next={checked:ago(0),runs:{},closed:{'vermont/mount-snow':{reason:'Closed'}}};
  const terrain=t.mock.fn(async()=>next);
  const snow=t.mock.fn(async()=>({Stowe:{asOf:ago(2),48:0}}));
  const run=scheduled=>refreshSkiData({previous,terrain,snow,scheduled});
  assert.deepEqual(await run(false),{status:last,readings:{Stowe:totals.Stowe}});
  assert.equal(terrain.mock.callCount(),0);
  assert.equal(snow.mock.callCount(),0);
  assert.deepEqual(await run(true),{status:next,readings:{Stowe:{asOf:ago(2),48:0}}});
  assert.equal(terrain.mock.callCount(),1);
  assert.equal(snow.mock.callCount(),1);
});

test('outages preserve measurement times and an empty or future report cannot displace a real one',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const offline=async()=>{throw Error('offline')};
  const result=await refreshSkiData({previous,terrain:offline,snow:offline,scheduled:true,warn:()=>{}});
  assert.deepEqual(result,{status:last,readings:{Stowe:totals.Stowe}});
  assert.equal(newerStatus(last,{checked:ago(0),runs:{}}),last);
  assert.equal(newerStatus(last,{...last,checked:ago(-1)}),last);
  assert.equal(currentStatus(result.status.checked,Date.parse(last.checked)+statusLifetime),false);
});

test('one unavailable region leaves verified areas visible, but a total outage cannot advance the clock',async()=>{
  const html='<h2>Closed</h2><table><tr><td><a href="/vermont/mount-snow/skireport">Snow</a></td></tr></table>';
  const data=await readTerrain(false,async url=>({ok:!url.includes('/colorado/'),text:async()=>html}),async()=>{});
  assert.deepEqual(data.missing,['colorado']);
  assert.deepEqual(Object.keys(data.closed),['vermont/mount-snow']);
  await assert.rejects(readTerrain(false,async()=>({ok:false}),async()=>{}),/No verified/);
});

test('region requests finish reading before the two second pause, including after a failed request',async()=>{
  const events=[];
  const fetcher=async url=>{
    events.push('start');
    if(url.includes('/colorado/'))throw Error('timeout');
    return {ok:true,text:async()=>{
      events.push('read');
      return '<h2>Closed</h2><table><tr><td><a href="/vermont/stowe/skireport">Area</a></td></tr></table>';
    }};
  };
  const result=await readTerrain(false,fetcher,async ms=>{events.push(ms)});
  assert.deepEqual(result.missing,['colorado']);
  const expected=[];
  for(let i=0;i<10;i++){
    if(i)expected.push(2000);
    expected.push('start');
    if(i!==3)expected.push('read');
  }
  assert.deepEqual(events,expected);
});

test('a rate limit stops the batch and later deployments honor Retry-After without extending the report',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const fetcher=t.mock.fn(async url=>url.includes('/united-states/')?
    new Response('<h2>Closed</h2><table><tr><td><a href="/vermont/stowe/skireport">Area</a></td></tr></table>'):
    new Response('',{status:429,headers:{'Retry-After':String(40*3600)}}));
  const terrain=()=>readTerrain(false,fetcher,async()=>{});
  const warnings=[];
  const options={scheduled:true,previous,terrain,snow:async()=>({}),warn:m=>warnings.push(m)};
  const {status}=await refreshSkiData(options);
  assert.equal(fetcher.mock.callCount(),2);
  assert.match(warnings[0],/429/);
  assert.deepEqual(status,{...last,retryAt:now+40*hour});
  const replay={...options,previous:async file=>file==='open.json'?status:{}};
  t.mock.timers.tick(37*hour);
  const paused=await refreshSkiData(replay);
  assert.deepEqual(paused.status,status);
  assert.equal(currentStatus(paused.status.checked),false);
  assert.equal(fetcher.mock.callCount(),2);
  t.mock.timers.tick(3*hour);
  const fresh={...last,checked:new Date(Date.now()).toISOString()};
  assert.deepEqual((await refreshSkiData({...replay,terrain:async()=>fresh})).status,fresh);
});

test('a missing or invalid Retry-After pauses for eight hours and a longer HTTP date takes precedence',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const later=Math.ceil((now+12*hour)/1000)*1000;
  for(const [value,until] of [[null,now+8*hour],['bad date',now+8*hour],['3',now+8*hour],[new Date(later).toUTCString(),later]]){
    const fetcher=t.mock.fn(async()=>new Response('',{status:429,headers:value?{'Retry-After':value}:{}}));
    await assert.rejects(readTerrain(false,fetcher,async()=>{}),{retryAt:until});
    assert.equal(fetcher.mock.callCount(),1);
  }
});

test('local preview requests also wait through a service pause',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const stale={...last,checked:ago(10)};
  const fetcher=t.mock.fn(async()=>new Response('',{status:503,headers:{'Retry-After':'43200'}}));
  const read=terrainReader(stale,()=>readTerrain(false,fetcher,async()=>{}));
  assert.equal(await read(),stale);
  t.mock.timers.tick(12*hour-1);
  assert.equal(await read(),stale);
  assert.equal(fetcher.mock.callCount(),1);
  t.mock.timers.tick(1);
  assert.equal(await read(),stale);
  assert.equal(fetcher.mock.callCount(),2);
});

test('a later build fills only the missing national page and preserves the regional results and dates',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const partial={...last,missing:['united-states'],closed:{'vermont/stowe':{reason:'Closed',projected:null}}};
  const fetcher=t.mock.fn(async()=>new Response('<h2>Closed</h2><table>'+
    '<tr><td><a href="/vermont/mount-snow/skireport">Snow</a></td></tr>'+
    '<tr><td><a href="/utah/alta/skireport">Alta</a></td></tr></table>'));
  const snow=t.mock.fn(async()=>({}));
  const {status}=await refreshSkiData({previous:async file=>file==='open.json'?partial:totals,snow,
    terrain:report=>readTerrain(false,fetcher,async()=>{},report)});
  assert.equal(fetcher.mock.callCount(),1);
  assert.equal(fetcher.mock.calls[0].arguments[0],'https://www.onthesnow.com/united-states/skireport');
  assert.equal(snow.mock.callCount(),0);
  assert.equal(status.checked,partial.checked);
  assert.equal(status.missing,undefined);
  assert.deepEqual(status.runs,partial.runs);
  assert.deepEqual(Object.keys(status.closed),['vermont/stowe','utah/alta']);
  assert.equal(newerStatus(status,partial),status);
  assert.equal(newerStatus(partial,status),status);
});

test('a failed gap fill is attempted only once, after a delay, and never during a cooldown',async t=>{
  t.mock.timers.enable({apis:['Date'],now});
  const fetcher=t.mock.fn(async()=>new Response('',{status:502}));
  const warnings=[];
  const run=report=>refreshSkiData({previous:async file=>file==='open.json'?report:totals,
    terrain:partial=>readTerrain(false,fetcher,async()=>{},partial),snow:async()=>({}),warn:w=>warnings.push(w)});
  const partial={...last,missing:['colorado']};
  await run({...partial,checked:ago(0)});
  await run({...partial,retryAt:now+hour});
  assert.equal(fetcher.mock.callCount(),0);
  const {status}=await run(partial);
  assert.equal(status.checked,partial.checked);
  assert.match(warnings[0],/colorado \(HTTP 502\)/);
  await run(status);
  assert.equal(fetcher.mock.callCount(),1);
});
