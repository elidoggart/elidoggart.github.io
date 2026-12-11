import test from 'node:test';import assert from 'node:assert/strict';
import {modules,initialCables,defaultNotes,parsePatch,validateCable} from '../modular/model.js';
test('reference rack has the ten modules in physical order and a valid starter patch',()=>{assert.deepEqual(modules.map(m=>m.id),['woggle','ochd','clutch','propust','friends','contour','optomix','morph','touch','hendrik']);assert.equal(modules.reduce((n,m)=>n+m.hp,0),104);assert.equal(parsePatch({version:1,cables:initialCables,notes:defaultNotes}).cables.length,7);});
test('patching rejects duplicate cables, invalid directions, audio to CV and feedback',()=>{assert.match(validateCable('friends.mix','friends.voice1',[]),/output/);assert.match(validateCable('friends.mix','contour.gate',[]),/voltage/);assert.match(validateCable(...initialCables[0],initialCables),/already/);assert.match(validateCable('propust.out','clutch.in',[['clutch.out','propust.in']]),/Feedback/);assert.deepEqual(validateCable('hendrik.in','friends.mix',[]),['friends.mix','hendrik.in']);});
test('malformed files fail atomically; settings and notes survive roundtrip',()=>{const p=parsePatch({version:1,cables:initialCables,notes:defaultNotes,values:{'friends.pitch':60}});assert.deepEqual(parsePatch(JSON.parse(JSON.stringify(p))),p);for(const value of [NaN,Infinity,1000,-5])assert.throws(()=>parsePatch({...p,values:{'friends.pitch':value}}));assert.throws(()=>parsePatch({...p,notes:[0]}));assert.throws(()=>parsePatch({...p,cables:[['unknown','hendrik.in']]}));});

test('switches, transpose and external routing roundtrip with old-file defaults',()=>{const old=parsePatch({version:1,cables:initialCables,notes:defaultNotes});assert.equal(old.route,'direct');assert.equal(old.switches['friends-mode'],false);const patch=parsePatch({...old,cables:[['op1.out','morph.in'],['morph.out','hendrik.in']],route:'rack',transpose:12,switches:{'friends-wave':true}});assert.deepEqual(parsePatch(JSON.parse(JSON.stringify(patch))),patch);assert.throws(()=>parsePatch({...old,switches:{'friends-mode':'yes'}}));assert.throws(()=>parsePatch({...old,route:'bad'}));});
test('sequence rhythm validates and preserves a four-step phrase',()=>{const p=parsePatch({version:1,cables:initialCables,notes:defaultNotes,sequenceLength:4,stepLengths:[7,9,7,9,1,1,1,1,1,1]});assert.deepEqual(parsePatch(JSON.parse(JSON.stringify(p))),p);for(const sequenceLength of [0,11,NaN,1.5])assert.throws(()=>parsePatch({...p,sequenceLength}));assert.throws(()=>parsePatch({...p,stepLengths:[7,9]}));});

import {soundPatch} from '../modular/player.js';
import {RackEngine} from '../modular/engine.js';

test('quick sounds are distinct playable patches and the original rack is recoverable',()=>{
 const original=parsePatch({version:1,cables:initialCables,notes:defaultNotes});
 assert.deepEqual(soundPatch('starter'),original);
 const patches=['keys','pluck','glass','brass'].map(soundPatch);
 assert.equal(new Set(patches.map(p=>JSON.stringify(p.values))).size,4);
 for(const patch of patches){
  assert.deepEqual(parsePatch(patch),patch);
  assert.deepEqual(patch.cables,initialCables);
  assert.ok(patch.values['hendrik.volume']>0);
 }
});

test('rapid key taps retrigger a patched envelope without triggering an unpatched one',()=>{
 let count=0;
 const rack={
  ctx:{currentTime:0},links:[{a:'touch.gate',b:'contour.gate'}],
  pitch:{offset:{setValueAtTime(){}}},pressure:{offset:{setTargetAtTime(){}}},
  meters:{'contour.gate':{high:false}},pulse(){},envelope(){count++}
 };
 for(const time of [0,.03,.055]){rack.ctx.currentTime=time;RackEngine.prototype.note.call(rack,2)}
 assert.equal(count,3);
 assert.equal(rack.meters['contour.gate'].high,true);
 rack.links=[{a:'woggle.pulse',b:'contour.gate'}];
 RackEngine.prototype.note.call(rack,0);
 assert.equal(count,3);
});
