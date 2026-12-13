import test from 'node:test';
import assert from 'node:assert/strict';
import {readTerrain} from '../../../scripts/weekend-lifts.mjs';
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
  const data=await readTerrain(false,async url=>({ok:!url.includes('/colorado/'),text:async()=>html}));
  assert.deepEqual(data.missing,['colorado']);
  assert.deepEqual(Object.keys(data.closed),['vermont/mount-snow']);
  await assert.rejects(readTerrain(false,async()=>({ok:false})),/No verified/);
});
