import test from 'node:test';import assert from 'node:assert/strict';
import {StillGame,ROOMS,MODES,WEAPONS,MELEE,isFirearm,roomTimeScore,segmentBox,segmentSphere,roomBounds,stageConnection,transformPoint} from '../still-engine.js';
import {validStillScores,saveStillScore,readStillScores} from '../still-scores.js';
const leave=g=>{Object.assign(g.player,{x:g.room.exit.x,z:g.room.exit.z+(g.room.exit.travel??2.6)+.06,y:1.5});g.next();};
const run=(g,seconds,input={})=>{for(let t=0;t<seconds;t+=1/120)g.step(1/120,input)};
function empty(){const g=new StillGame();g.start();Object.defineProperty(g,'room',{configurable:true,get:()=>({size:18,start:[0,-6,0],cover:[{x:-5,z:0,w:2,d:2,h:1.1}],solids:[{x:-5,z:0,w:2,d:2,h:1.1}],enemies:[{x:7,z:7,type:'gun'}],items:[{x:.75,z:-4.15,y:.88,kind:'mug'}],waves:[],exit:{x:0,z:9,kind:'door',label:'NEXT'}})});g.loadRoom();Object.assign(g.player,{held:'gun',ammo:3,reserve:3});g.enemies=[{...g.enemies[0],x:7,z:7,fire:100,alive:true}];return g}
test('world advances at 2.5% while still and full speed while moving',()=>{const a=empty(),b=empty();run(a,1);run(b,1,{x:1});assert(Math.abs(a.simTime-.025)<.001);assert(Math.abs(b.simTime-1)<.02);assert(b.player.x>3.5);assert.equal(a.player.x,0)});
test('looking advances time less than walking; pause freezes all state',()=>{const g=empty();run(g,1,{turn:1});assert(g.simTime>.1&&g.simTime<.5);g.pause();const state=JSON.stringify(g);run(g,2,{x:1,fire:true});assert.equal(JSON.stringify(g),state);g.resume();assert.equal(g.state,'playing')});
test('swept collision catches fast shots through thin cover and targets',()=>{assert.equal(segmentBox({x:0,y:1,z:0},{x:0,y:1,z:10},{x:0,z:5,w:2,d:.2,h:2}),.49000000000000005);assert(segmentSphere({x:0,y:1,z:0},{x:0,y:1,z:10},{x:0,y:1,z:5},.2)<.5)});
test('shots kill enemies and award a room bonus only once',()=>{const g=empty();g.enemies[0].x=0;g.enemies[0].z=-2;g.player.yaw=0;g.fire();run(g,1.3,{z:1});assert.equal(g.kills,1);assert.equal(g.state,'playing');assert(g.exitUnlocked);leave(g);const score=g.score;run(g,2);assert.equal(g.score,score);assert(score>=1050)});
test('cover intercepts a shot before the enemy',()=>{const g=empty();g.player.x=-5;g.player.z=-4;g.player.pitch=-.15;g.enemies[0].x=-5;g.enemies[0].z=3;g.fire();run(g,.7,{x:.01});assert.equal(g.kills,0);assert.equal(g.bullets.filter(b=>b.owner==='player').length,0)});
test('reload is possible at rest and intentionally advances time',()=>{const g=empty();g.player.ammo=0;g.reload();run(g,2);assert.equal(g.player.ammo,3);assert.equal(g.player.reserve,0);assert.equal(g.player.reload,0);assert(g.simTime>1)});
test('throwing leaves empty hands and never creates replacement ammo',()=>{const g=empty();assert(g.fire(true));assert.equal(g.player.ammo,0);assert.equal(g.player.held,null);assert.equal(g.bullets[0].type,'throw');run(g,3);assert.equal(g.player.ammo,0);assert.equal(g.player.held,null)});
test('melee needs range and line of sight',()=>{const g=empty();g.enemies[0].x=0;g.enemies[0].z=g.player.z+1.1;g.melee();assert.equal(g.kills,1);const far=empty();far.melee();assert.equal(far.kills,0)});
test('retry rolls room scoring back and keeps lost lives',()=>{const g=empty();g.points=600;g.kills=2;g.totalShots=3;g.die();assert.equal(g.lives,2);g.retry();assert.equal(g.points,0);assert.equal(g.kills,0);assert.equal(g.totalShots,0);assert.equal(g.lives,2);assert.equal(g.state,'playing')});
test('third hit ends run and a fresh run resets all counters',()=>{const g=empty();for(let i=0;i<3;i++){g.die();if(i<2)g.retry()}assert.equal(g.state,'dead');assert.equal(g.lives,0);g.retry();assert.equal(g.lives,3);assert.equal(g.level,0);assert.equal(g.score,0)});
test('last room completes instead of indexing past level data',()=>{const g=empty();g.level=ROOMS.length-1;g.loadRoom();g.pendingWaves=[];g.enemies.forEach(e=>e.alive=false);g.step(.01);run(g,1);assert.equal(g.state,'playing');leave(g);assert.equal(g.state,'won');g.next();assert.equal(g.level,ROOMS.length-1)});
test('all spawn positions fit the arena and avoid solid cover',()=>{for(let n=0;n<ROOMS.length;n++){const g=new StillGame();g.level=n;g.loadRoom();assert(!g.blocked(g.player.x,g.player.z),`player room ${n+1}`);for(const e of [...g.enemies,...g.pendingWaves.flat()])assert(!g.blocked(e.x,e.z),`enemy ${e.id} room ${n+1}`)}});
test('hard mode has faster bullets, faster enemies, and more frequent shots',()=>{assert(MODES.hard.speed>MODES.medium.speed);assert(MODES.hard.interval<MODES.medium.interval);assert(MODES.hard.move>MODES.medium.move);const g=empty();g.points=100;g.mode='hard';assert.equal(g.score,250)});
test('local leaderboard validates, sorts, caps and isolates records',()=>{const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},entry={initials:'ELI',score:1234,room:4,difficulty:'medium',complete:false};assert(saveStillScore(storage,entry).ok);assert.deepEqual(readStillScores(storage),[entry]);assert.equal(validStillScores([{...entry,initials:'<x>'},{...entry,score:NaN},{...entry,room:99}]).length,0);assert.equal(validStillScores(Array.from({length:15},(_,i)=>({...entry,score:i}))).length,10);assert.equal(readStillScores({getItem(){throw Error()}}).length,0);assert.equal(saveStillScore({getItem(){return '[]'},setItem(){throw Error()}},entry).ok,false)});

test('clearing unlocks a physical exit; only crossing it advances the stage',()=>{const g=new StillGame();g.start();assert.equal(g.next(),false);g.pendingWaves=[];g.enemies.forEach(e=>e.alive=false);g.step(.01);assert(g.exitUnlocked);assert.equal(g.state,'playing');assert.equal(g.next(),false);const real=g.roomRealTime;g.pause();run(g,2);assert.equal(g.roomRealTime,real);g.resume();run(g,1);assert(g.roomRealTime>real);assert.equal(g.level,0);leave(g);assert.equal(g.level,1);assert.equal(g.state,'playing');assert.equal(g.splits.length,1);assert.equal(g.roomRealTime,0);});

test('kill method and accuracy cannot add points to the time score',()=>{const g=empty();g.levelShots=1;g.enemies[0].x=0;g.enemies[0].z=g.player.z+1.1;g.melee();g.step(.01);assert.equal(g.levelHits,0);assert.equal(g.points,0);const expected=roomTimeScore(g.roomTime,g.roomRealTime);leave(g);assert.equal(g.points,expected)});

test('retired games are kept in source but omitted from the arcade and deployment',async()=>{
 const {readFile}=await import('node:fs/promises');
 const load=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const index=await load('index.html');
 assert.doesNotMatch(index,/(?:still|doom)\.(?:html|svg)/);
 assert.match(await load('still.html'),/still\.js/);
 const old=await load('doom.html');
 assert(old.includes('url=still.html'));assert(!old.includes('doom-runtime.js'));
 const {shipArcadeFile}=await import('../../scripts/arcade-files.mjs');
 for(const path of ['still.html','still.css','still-engine.js','art/still.svg','doom.html','doom1.wad','doom-runtime.wasm','doom-source.zip'])assert.equal(shipArcadeFile(path),false);
 for(const path of ['space.html','tanks.html','reaction.html','equation.html','instrument.html','modular.html','art/modular.svg'])assert.equal(shipArcadeFile(path),true);
});


test('both clocks reduce score, with world time weighted more heavily',()=>{assert.equal(roomTimeScore(0,0),10000);assert.equal(roomTimeScore(10,0),5000);assert(roomTimeScore(0,10)<10000);assert(roomTimeScore(10,0)<roomTimeScore(0,10));const still=empty(),moving=empty();run(still,1);run(moving,1,{x:1});assert(Math.abs(still.roomRealTime-moving.roomRealTime)<1e-9);assert(still.roomValue>moving.roomValue)});
test('real clock counts active elapsed time even when a rendering frame is slow',()=>{const g=empty();g.step(.4);assert.equal(g.roomRealTime,.4);assert(g.roomTime<.01);const before=g.roomRealTime;g.pause();g.step(5);assert.equal(g.roomRealTime,before)});
test('failed room attempts retain both time penalties but reset items and banked score',()=>{const g=empty();run(g,1,{x:1});const world=g.roomTime,real=g.roomRealTime;g.items=[];g.die();run(g,5);g.retry();assert.equal(g.roomTime,world);assert.equal(g.roomRealTime,real);assert.equal(g.totalRealTime,real);assert.equal(g.items.length,g.room.items.length);assert.equal(g.player.held,null);g.pendingWaves=[];g.enemies.forEach(e=>e.alive=false);g.step(.01);assert(g.exitUnlocked);run(g,1);const total=g.totalRealTime;leave(g);assert.equal(g.roomTime,0);assert.equal(g.roomRealTime,0);assert.equal(g.totalRealTime,total)});
test('five authored stages never hand out firearms; openings offer a disarm or throwable',()=>{assert.equal(ROOMS.length,5);for(let i=0;i<ROOMS.length;i++){const g=new StillGame();g.level=i;g.loadRoom();g.state='playing';assert.equal(g.player.held,null);assert(!g.items.some(item=>item.kind==='gun'));assert(g.nearbyItem()||g.enemies.some(e=>Math.hypot(e.x-g.player.x,e.z-g.player.z)<2),`opening ${i+1}`)}});
test('pickup requires distance, forward view and line of sight',()=>{const g=empty();g.player.held=null;g.items=[{kind:'bottle',x:0,z:-4.5,y:.1}];assert(g.nearbyItem());g.player.yaw=Math.PI;assert.equal(g.nearbyItem(),null);g.player.yaw=0;g.items[0].z=2;assert.equal(g.nearbyItem(),null);g.player.x=-5;g.player.z=-1.5;g.items=[{kind:'bottle',x:-5,z:.4,y:.1}];assert.equal(g.nearbyItem(),null)});
test('swapping keeps the old weapon and its ammo, never duplicates a pickup',()=>{const g=empty();g.items=[{id:'m',kind:'mug',x:0,z:-4.5,y:.1}];g.interact();assert.equal(g.player.held,'mug');assert.equal(g.items.length,1);assert.equal(g.items[0].kind,'gun');assert.equal(g.items[0].ammo,3);assert.equal(g.items[0].reserve,3)});
test('empty guns still throw and throwable objects shatter enemies',()=>{const g=empty();g.player.ammo=0;assert(g.fire(true));const mug=empty();mug.player.held='mug';mug.player.ammo=0;mug.enemies[0].x=0;mug.enemies[0].z=-2;assert(mug.fire());run(mug,.6,{z:1});assert.equal(mug.kills,1);assert(mug.items.some(i=>i.id==='enemy-0'&&i.kind==='gun'));assert.equal(mug.player.held,null)});
test('finite reserve cannot be refilled by repeatedly reloading',()=>{const g=empty();g.player.ammo=0;g.player.reserve=2;g.reload();run(g,2);assert.equal(g.player.ammo,2);assert.equal(g.player.reserve,0);g.player.ammo=0;g.reload();run(g,2);assert.equal(g.player.ammo,0)});
test('new time leaderboard does not mix in scores earned under the kill rules',()=>{const old={initials:'OLD',score:999999,room:12,difficulty:'hard',complete:true};assert.deepEqual(readStillScores({getItem:key=>key==='still-highscores-v1'?JSON.stringify([old]):null}),[])});

test('pickup recovery finishes during its own time pulse so the next action works at rest',()=>{const g=new StillGame();g.start();g.level=1;g.loadRoom();g.interact();run(g,.2);assert.equal(g.player.cool,0);assert(g.fire(true));run(g,.4);assert.equal(g.player.cool,0)});
test('raised solids stop shots through their surface but leave space underneath',()=>{const box={x:0,z:3,w:2,d:1,y:.9,h:.1};assert.equal(segmentBox({x:0,y:.5,z:0},{x:0,y:.5,z:6},box),null);assert.notEqual(segmentBox({x:0,y:.95,z:0},{x:0,y:.95,z:6},box),null)});

test('reinforcements delay completion, warn before acting, and keep unique drops',()=>{const g=new StillGame();g.start();g.level=1;g.loadRoom();g.enemies.forEach(e=>g.kill(e,'melee'));g.step(.01);assert.equal(g.state,'playing');assert.equal(g.wave,1);const arrivals=g.enemies.filter(e=>e.alive);assert.equal(arrivals.length,2);assert(arrivals.every(e=>e.enter>0));assert.equal(new Set(g.enemies.map(e=>e.id)).size,g.enemies.length);arrivals.forEach(e=>g.kill(e,'melee'));g.step(.01);run(g,1);assert(g.exitUnlocked);assert.equal(g.state,'playing');assert.equal(new Set(g.items.map(e=>e.id)).size,g.items.length)});
test('reinforcement entry relocates away from a camping player',()=>{const g=new StillGame();g.start();g.level=1;g.loadRoom();g.player.x=-4;g.player.z=5;g.enemies.forEach(e=>g.kill(e,'melee'));g.step(.01);assert(g.enemies.filter(e=>e.alive).every(e=>Math.hypot(e.x-g.player.x,e.z-g.player.z)>=3));});
test('campaign leaderboard accepts the final room and excludes the shorter campaign',()=>{const entry={initials:'NEW',score:5000,room:ROOMS.length,difficulty:'medium',complete:true};assert.equal(validStillScores([entry]).length,1);assert.deepEqual(readStillScores({getItem:key=>key==='still-time-highscores-v2'?JSON.stringify([entry]):null}),[])});
test('opening requires an aimed throw or an approach, never an immediate free disarm',()=>{const g=new StillGame();g.start();g.melee();assert.equal(g.kills,0);assert.equal(g.player.held,null);run(g,.3);g.interact();run(g,.2);assert.equal(g.player.held,'bottle');const e=g.enemies[0];g.player.yaw=Math.atan2(e.x-g.player.x,e.z-g.player.z);g.fire(true);run(g,4);assert.equal(g.kills,1);assert(g.items.some(i=>i.kind==='gun'));assert.equal(g.player.held,null);assert(!isFirearm(g.nearbyItem()?.kind));assert(g.pendingWaves.length>0)});
test('no room permits a standing opening punch to grant a gun',()=>{for(let level=0;level<ROOMS.length;level++){const g=new StillGame();g.level=level;g.loadRoom();g.state='playing';g.melee();assert.equal(g.kills,0,`room ${level+1}`);assert(!g.items.some(i=>i.kind==='gun'))}});
test('every enemy entry has a traversable route from the player',()=>{for(let level=0;level<ROOMS.length;level++){const g=new StillGame();g.level=level;g.loadRoom();const step=.5,key=(x,z)=>`${x},${z}`,start=[Math.round(g.player.x/step),Math.round(g.player.z/step)],queue=[start],visited=new Set([key(...start)]);for(let i=0;i<queue.length;i++){const [x,z]=queue[i];for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz,k=key(a,b);if(!visited.has(k)&&!g.blocked(a*step,b*step,.34)){visited.add(k);queue.push([a,b])}}}for(const e of [...g.enemies,...g.pendingWaves.flat()])assert(queue.some(([x,z])=>Math.hypot(x*step-e.x,z*step-e.z)<.8),`unreachable entry in room ${level+1}`)}});
test('final encounter must exhaust every wave before winning and retry restores waves',()=>{const g=new StillGame();g.start();g.level=ROOMS.length-1;g.loadRoom();const count=g.pendingWaves.length;g.enemies.forEach(e=>g.kill(e,'melee'));g.step(.01);g.die();g.retry();assert.equal(g.pendingWaves.length,count);for(let i=0;i<=count;i++){g.enemies.forEach(e=>g.kill(e,'melee'));g.step(.01);assert.equal(g.state,'playing');assert.equal(g.exitUnlocked,i===count)}run(g,1);assert.equal(g.state,'playing');leave(g);assert.equal(g.state,'won')});


test('all four weapons are earned, and drops preserve their identity and limited ammunition',()=>{const seen=new Set();for(let level=0;level<ROOMS.length;level++){const g=new StillGame();g.level=level;g.loadRoom();assert(!g.items.some(i=>isFirearm(i.kind)));for(const e of g.enemies.filter(e=>e.type==='gun')){g.kill(e);const item=g.items.find(i=>i.id==='enemy-'+e.id);seen.add(item.kind);assert.equal(item.kind,e.weapon);assert.equal(item.ammo,e.dropAmmo??WEAPONS[item.kind].ammo);assert.equal(item.reserve,0)}}assert.deepEqual([...seen].sort(),Object.keys(WEAPONS).sort())});
test('shotgun makes a symmetric five-pellet fan from one shell; SMG trades accuracy for rate',()=>{const g=empty();g.player.held='shotgun';g.player.ammo=2;g.fire();assert.equal(g.player.ammo,1);assert.equal(g.bullets.length,5);assert.equal(g.bullets[2].vx,0);assert(Math.abs(g.bullets[0].vx+g.bullets[4].vx)<1e-10);assert.equal(g.totalShots,1);assert(!g.fire());const smg=empty();smg.player.held='smg';smg.player.ammo=6;smg.fire();assert(smg.player.cool<WEAPONS.gun.cool);assert.notEqual(smg.bullets[0].vx,0)});
test('rifle pierces two aligned enemies but stops at the second or solid cover',()=>{const g=empty();g.player.held='rifle';g.player.ammo=2;g.enemies=[0,1,2].map((id)=>({...g.enemies[0],id,x:0,z:-4+id*.8,fire:100}));g.fire();run(g,.2,{x:.01});assert.equal(g.kills,2);assert(g.enemies[2].alive);const wall=empty();wall.player.held='rifle';wall.player.x=-5;wall.player.pitch=-.15;wall.enemies[0].x=-5;wall.enemies[0].z=3;wall.fire();run(wall,.8);assert.equal(wall.kills,0)});
test('every firearm reloads to its own capacity and can be thrown and recovered without creating ammo',()=>{for(const kind of Object.keys(WEAPONS)){const g=empty();g.player.held=kind;g.player.ammo=0;g.player.reserve=20;g.reload();run(g,4);assert.equal(g.player.ammo,WEAPONS[kind].capacity);assert.equal(g.player.reserve,20-WEAPONS[kind].capacity);g.player.pitch=-.4;g.fire(true);run(g,5,{x:.01});const drop=g.items.find(i=>i.id.startsWith('thrown-'));assert(drop);assert.equal(drop.kind,kind);assert.equal(drop.ammo,WEAPONS[kind].capacity);assert.equal(drop.reserve,20-WEAPONS[kind].capacity)}});
test('fatal bullet records original muzzle and exact impact; death replay freezes combat and clocks',()=>{const g=empty();const origin={x:0,y:1.3,z:-3};g.bullets=[{id:1,...origin,origin:{...origin},vx:0,vy:0,vz:-10,owner:'enemy',type:'shot',age:0,path:[],closest:99,attacker:9}];g.actionTime=1;run(g,.5,{x:.01});assert.equal(g.state,'dead');assert.equal(g.death.kind,'shot');assert.deepEqual(g.death.origin,origin);assert(Math.abs(g.death.impact.z-(g.player.z+.21))<1e-8);assert.equal(g.death.attacker,9);const clock=g.roomTime,real=g.roomRealTime,bullets=JSON.stringify(g.bullets),x=g.player.x;run(g,2,{x:1,fire:true});assert(g.death.age>1.6);assert.equal(g.roomTime,clock);assert.equal(g.roomRealTime,real);assert.equal(JSON.stringify(g.bullets),bullets);assert.equal(g.player.x,x);g.retry();assert.equal(g.death,null)});
test('fatal fist records the attacker, and cannot hit through solid cover',()=>{const g=empty();g.enemies=[{...g.enemies[0],type:'rush',x:0,z:g.player.z+.6}];g.step(.01);assert.equal(g.death.kind,'fist');assert.equal(g.death.origin.z,g.enemies[0].z);const wall=empty();const wallRoom=wall.room;Object.defineProperty(wall,'room',{get:()=>({...wallRoom,solids:[{x:-5,z:0,w:2,d:2,h:3}]})});wall.player.x=-5;wall.player.z=-1.6;wall.enemies=[{...wall.enemies[0],type:'rush',x:-5,z:-.9}];wall.step(.01);assert.equal(wall.state,'playing')});
test('all reinforcements walk inward through a clear perimeter opening before attacking',()=>{for(let level=0;level<ROOMS.length;level++){const g=new StillGame();g.start();g.level=level;g.loadRoom();while(g.pendingWaves.length){g.reinforce();const arriving=g.enemies.filter(e=>e.enter>0);for(const e of arriving){assert(g.room.doors.includes(e.door));assert(Math.abs(e.x)>roomBounds(g.room).x||Math.abs(e.z)>roomBounds(g.room).z);assert(!g.blocked(e.door.x,e.door.z));for(let i=0;i<=10;i++){const t=i/10,x=e.door.ox+(e.door.x-e.door.ox)*t,z=e.door.oz+(e.door.z-e.door.oz)*t;assert(!g.room.cover.some(b=>Math.abs(x-b.x)<b.w/2+.32&&Math.abs(z-b.z)<b.d/2+.32))}e.enter=0;}}}});
test('doorway arrivals move visibly over time and do not shoot during entry',()=>{const g=new StillGame();g.start();g.enemies.forEach(e=>e.alive=false);g.reinforce();const e=g.enemies.find(e=>e.alive),start={x:e.x,z:e.z};g.player.x=0;g.player.z=0;g.actionTime=2;run(g,.55,{x:.01,reload:false});assert(e.enter>0);assert(Math.hypot(e.x-start.x,e.z-start.z)>0);assert.equal(g.bullets.length,0);run(g,.6,{x:.01});assert.equal(e.enter,0);assert(Math.hypot(e.x-e.door.x,e.z-e.door.z)<.15)});

test('music bends sustained voices through two octaves without restarting the phrase',async()=>{const {StillMusic}=await import('../still-music.js');const music=new StillMusic(),calls=[];music.context={currentTime:4};music.pitch=null;music.pitchedVoices.add({detune:{setTargetAtTime:(...args)=>calls.push(args)}});music.step=37;for(const timeScale of [.025,.5125,1])music.update({state:'playing',timeScale,level:0,bullets:[]},false);assert.deepEqual(calls.map(c=>Math.round(c[0])||0),[-1200,0,1200]);assert(calls.every(c=>c[1]===4&&c[2]===.16));assert.equal(music.step,37);music.update({state:'playing',timeScale:1,level:0,bullets:[]},false);assert.equal(calls.length,3)});
test('muting clears both playing and pitch-tracked voices',async()=>{const {StillMusic}=await import('../still-music.js');const music=new StillMusic();let stopped=0;const voice={stop:()=>stopped++};music.voices.add(voice);music.pitchedVoices.add(voice);music.enabled=true;music.mute();assert.equal(stopped,1);assert.equal(music.voices.size,0);assert.equal(music.pitchedVoices.size,0);assert.equal(music.enabled,false)});


test('defeated enemies fling weapons toward the player with an arc and preserve ammunition',()=>{for(const kind of Object.keys(WEAPONS)){const g=empty();g.player.x=0;g.player.z=-6;const e=g.enemies[0];Object.assign(e,{x:0,z:3,weapon:kind});g.kill(e);const item=g.items.find(i=>i.id==='enemy-'+e.id);assert(item.flight);assert(item.vz<0);assert(item.vy>0);const start=item.y;g.animateItems(.1);assert(item.y>start);assert(Math.hypot(item.vx,item.vz)<=1.375);for(let i=0;i<170;i++)g.animateItems(.01);assert(!item.flight);assert.equal(item.y,.06);assert(Math.abs(item.z-.8)<.03);assert.equal(item.ammo,WEAPONS[kind].ammo);assert.equal(item.reserve,WEAPONS[kind].reserve);}});
test('flying weapons stop at cover and cannot pass through partitions',()=>{const g=empty(),room=g.room;Object.defineProperty(g,'room',{get:()=>({...room,solids:[{x:0,z:2,w:4,d:.2,h:3}]})});Object.assign(g.enemies[0],{x:0,z:3});g.kill(g.enemies[0]);const item=g.items.find(i=>i.flight);for(let i=0;i<240;i++)g.animateItems(.01);assert(item.z>2.1);assert(!item.flight);assert.equal(item.y,.06)});
test('a flying gun can be caught once without automatic equipping or duplicate drops',()=>{const g=empty();Object.assign(g.enemies[0],{x:0,z:-4.5,weapon:'shotgun'});g.player.held=null;g.kill(g.enemies[0]);assert.equal(g.player.held,null);assert(g.nearbyItem().flight);g.interact();assert.equal(g.player.held,'shotgun');assert.equal(g.player.ammo,2);assert(!g.items.some(i=>i.id==='enemy-0'));g.kill(g.enemies[0]);assert(!g.items.some(i=>i.id==='enemy-0'))});
test('weapon flight follows world time and freezes with pause or death',()=>{const slow=empty(),fast=empty();for(const g of [slow,fast]){g.enemies.push({...g.enemies[0],id:1,x:6,z:6});Object.assign(g.enemies[0],{x:0,z:3});g.kill(g.enemies[0]);}fast.actionTime=1;run(slow,.2);run(fast,.2);const a=slow.items.find(i=>i.flight),b=fast.items.find(i=>i.flight);assert(b.z<a.z);slow.pause();const before=JSON.stringify(slow.items);run(slow,1);assert.equal(JSON.stringify(slow.items),before);slow.resume();slow.die();run(slow,1);assert.equal(JSON.stringify(slow.items),before)});

test('melee weapons swing without throwing, respect reach and recover on world time',()=>{for(const kind of Object.keys(MELEE)){const g=empty();g.player.held=kind;Object.assign(g.enemies[0],{x:0,z:g.player.z-MELEE[kind].reach});g.fire();assert.equal(g.kills,0);assert.equal(g.player.held,kind);assert.equal(g.bullets.length,0);assert.equal(g.player.cool,MELEE[kind].cool);g.enemies[0].z=g.player.z+MELEE[kind].reach-.05;g.fire();assert.equal(g.kills,0);g.player.cool=0;g.fire();assert.equal(g.kills,1);assert.equal(g.player.held,kind);}});
test('axe cleaves two targets while baton hits one; walls block melee',()=>{for(const kind of ['axe','baton']){const g=empty();g.player.held=kind;g.enemies=[-.3,.3,.5].map((x,id)=>({...g.enemies[0],id,x,z:-4.5}));g.fire();assert.equal(g.kills,kind==='axe'?2:1);}const g=empty();g.player.held='baton';g.player.x=-5;g.player.z=-1.6;Object.assign(g.enemies[0],{x:-5,z:0});g.fire();assert.equal(g.kills,0);});
test('melee weapons can be thrown, recovered and dropped by rushing enemies',()=>{for(const kind of Object.keys(MELEE)){const g=empty();g.player.held=kind;g.player.pitch=-.4;g.fire(true);assert.equal(g.player.held,null);run(g,5,{x:.01});assert(g.items.some(i=>i.id.startsWith('thrown-')&&i.kind===kind));const h=empty();Object.assign(h.enemies[0],{type:'rush',weapon:kind});h.kill(h.enemies[0]);assert(h.items.some(i=>i.kind===kind&&i.flight));}assert(ROOMS[0].items.some(i=>i.kind==='baton'));assert.deepEqual([...new Set(ROOMS.flatMap(r=>r.items).filter(i=>MELEE[i.kind]).map(i=>i.kind))].sort(),Object.keys(MELEE).sort());});


test('office route has physical exits, side boarding and a cockpit destination',()=>{
 assert.deepEqual(ROOMS.map(r=>r.name),['Cubicle area','Break room','Reception','Roof','Helicopter']);
 assert.deepEqual(ROOMS.map(r=>r.exit.kind),['door','door','elevator','boarding','cockpit']);
 assert.equal(ROOMS[4].entrance.side,'west');
 for(let level=0;level<5;level++){const g=new StillGame();g.level=level;g.loadRoom();const z=g.room.exit.z;assert(!g.blocked(0,z-.7));assert(g.blocked(0,z+.2));g.exitUnlocked=true;assert(!g.blocked(0,z+.2));}
});
test('walking off the cleared roof boards the side door, with no jump or fall',()=>{
 const roof=()=>{const g=new StillGame();g.start();g.level=3;g.loadRoom();g.enemies=[];g.pendingWaves=[];g.exitUnlocked=true;Object.assign(g.player,{x:0,z:g.room.exit.z-.7,yaw:0});return g;};
 const g=roof();run(g,.8,{z:1});assert.equal(g.level,4);assert.equal(g.state,'playing');assert.equal(g.player.y,1.5);assert.equal(g.splits.length,1);assert(g.player.x>-3.2&&g.player.x<-1.5);assert(Math.abs(g.player.z-g.room.entrance.z)<.1);
 const locked=roof();locked.exitUnlocked=false;locked.enemies=[{id:99,x:5,z:5,alive:true,phase:0,fire:100,type:'gun',angle:0}];run(locked,.8,{z:1,jump:true});assert.equal(locked.level,3);assert(locked.player.z<11);assert.equal(locked.player.y,1.5);
});
test('five stage splits reconcile to totals, stop at the cockpit and reset for a fresh run',()=>{const g=new StillGame();g.start();for(let level=0;level<5;level++){assert.equal(g.level,level);g.enemies=[];g.pendingWaves=[];run(g,1);assert(g.exitUnlocked);run(g,.25,{x:1});leave(g);}assert.equal(g.state,'won');assert.equal(g.splits.length,5);for(const [key,total] of [['world','totalTime'],['real','totalRealTime']])assert(Math.abs(g.splits.reduce((sum,s)=>sum+s[key],0)-g[total])<1e-8);const snapshot=JSON.stringify(g);run(g,10,{z:1,fire:true,jump:true});g.next();assert.equal(JSON.stringify(g),snapshot);g.start();assert.equal(g.splits.length,0);assert.equal(g.totalTime,0);assert.equal(g.totalRealTime,0);});
test('enemy legs alternate, knees flex and gait stops when stationary',async()=>{const {enemyPose}=await import('../still-render.js');const pose=enemyPose({id:0,gait:1,phase:Math.PI/2,recoil:0});assert(pose.legs[0].foot*pose.legs[1].foot<0);assert(pose.legs.some(l=>l.lift>.1));const idle=enemyPose({id:0,gait:0,phase:2,recoil:0});assert(idle.legs.every(l=>l.foot===0&&l.lift===0));const g=empty();g.enemies[0].x=0;g.enemies[0].z=-3;g.enemies[0].phase=0;run(g,.5);assert.equal(g.enemies[0].phase,0);g.enemies[0].z=5;run(g,.5,{x:1});assert(g.enemies[0].phase>0);const phase=g.enemies[0].phase;g.pause();run(g,1);assert.equal(g.enemies[0].phase,phase);});
test('office records do not mix with the old 24-room campaign',()=>{const entry={initials:'OLD',score:99999,room:5,difficulty:'hard',complete:true};assert.deepEqual(readStillScores({getItem:key=>key==='still-campaign-highscores-v3'?JSON.stringify([entry]):null}),[]);});

test('difficulty changes guard counts, reinforcement pressure, warning time and armor',()=>{
 for(let level=0;level<ROOMS.length;level++){
  const games=['easy','medium','hard'].map(mode=>{const g=new StillGame(mode);g.start();g.level=level;g.loadRoom();return g;});
  const count=g=>g.enemies.length+g.pendingWaves.flat().length;
  assert(count(games[0])<count(games[1]));assert(count(games[1])<count(games[2]));
  assert.equal(games[0].pendingWaves.length,0);
  assert.deepEqual(games[0].enemies.map(e=>e.weapon),games[1].enemies.slice(0,2).map(e=>e.weapon));
  assert(games[2].enemies.filter(e=>e.type==='gun').every(e=>e.armor===1));
  for(const g of games)for(const e of [...g.enemies,...g.pendingWaves.flat()])assert(!g.blocked(e.x,e.z),`${g.mode} ${g.room.name} guard ${e.x},${e.z}`);
 }
 assert(MODES.easy.windup>MODES.medium.windup&&MODES.medium.windup>MODES.hard.windup);
});
test('hard chest plates stop one body shot; a second shot, headshot, rifle or disarm defeats the guard',()=>{
 const target=()=>{const g=empty();g.mode='hard';Object.assign(g.enemies[0],{x:0,z:-3,armor:1});return g;};
 const g=target();g.fire();run(g,.4);assert(g.enemies[0].alive);assert.equal(g.enemies[0].armor,0);assert.equal(g.kills,0);
 g.player.cool=0;g.fire();run(g,.4);assert(!g.enemies[0].alive);assert.equal(g.kills,1);
 const head=target();head.player.pitch=Math.atan2(.22,3);head.fire();run(head,.4);assert.equal(head.kills,1);
 const rifle=target();rifle.player.held='rifle';rifle.fire();run(rifle,.4);assert.equal(rifle.kills,1);
 const disarm=target();disarm.enemies[0].z=-5;disarm.melee();assert.equal(disarm.kills,1);
 const easy=target();easy.mode='easy';easy.enemies[0].armor=0;easy.fire();run(easy,.4);assert.equal(easy.kills,1);
});
test('door crossings preserve position, facing, held weapon and ammunition in the connected scene',()=>{
 for(let level=0;level<4;level++){
  const g=new StillGame();g.start();g.level=level;g.loadRoom();g.exitUnlocked=true;
  Object.assign(g.player,{x:.15,z:g.room.exit.z+g.room.exit.travel+.06,yaw:.12,pitch:.08,held:'shotgun',ammo:1,reserve:2});
  const old={...g.player},link=stageConnection(level);assert(g.next());
  const mapped=transformPoint(g.player,link);
  assert(Math.hypot(mapped.x-old.x,mapped.z-old.z)<1e-9);
  assert(Math.abs(g.player.yaw+link.yaw-old.yaw)<1e-9);
  assert.equal(g.player.pitch,old.pitch);assert.equal(g.player.held,'shotgun');assert.equal(g.player.ammo,1);assert.equal(g.player.reserve,2);
  assert(g.previousRoom);assert(!g.blocked(g.player.x,g.player.z));
 }
});
test('only the current cleared exit receives a red frame and arrow',async()=>{
 const {drawExit}=await import('../still-scenes.js');
 for(const r of ROOMS){
  for(const open of [false,true]){
   const colors=[],v={sceneOpen:open,sceneActive:true,box:(...args)=>colors.push(args[6]),line:(a,b,color)=>colors.push(color),face:(points,color)=>colors.push(color)};
   drawExit(v,r);assert.equal(colors.includes('#c73136'),open,r.name);
  }
 }
});
test('roof reinforcements use the roof-access corridor and helicopter guards begin inside the cabin',()=>{
 const roof=ROOMS[3],cabin=ROOMS[4];
 for(const e of roof.waves.flat()){assert.equal(e.door.side,roof.entrance.side);assert.equal(e.door.offset,roof.entrance.offset);}
 assert.equal(cabin.waves.length,0);
 for(const e of cabin.enemies){assert(Math.abs(e.x)<cabin.halfWidth);assert(Math.abs(e.z)<cabin.size/2);}
});

test('the opening bottle earns a one-shot pistol; catching it brings pressure before the room is cleared',()=>{
 const g=new StillGame();g.start();
 g.interact();assert.equal(g.player.held,'bottle');run(g,.2);
 const first=g.enemies[0];g.player.yaw=Math.atan2(first.x-g.player.x,first.z-g.player.z);
 assert(g.fire(true));run(g,4);assert(!first.alive);
 assert.equal(g.wave,0);assert(g.enemies.some(e=>e.alive));
 Object.assign(g.player,{x:1.6,z:-4.6});
 const drop=g.items.find(i=>i.id==='enemy-0');
 g.player.yaw=Math.atan2(drop.x-g.player.x,drop.z-g.player.z);
 g.interact();assert.equal(g.player.held,'gun');assert.equal(g.player.ammo,1);
 g.step(.01);assert.equal(g.wave,1);assert(g.enemies.some(e=>e.enter>0));assert(!g.exitUnlocked);
 run(g,.2);assert(g.fire());assert.equal(g.player.ammo,0);
 run(g,.4);assert(g.fire(true));assert.equal(g.player.held,null);
});

test('reception rewards earning the rifle and lining up the far pair with its single round',()=>{
 const g=new StillGame();g.start();g.level=2;g.loadRoom();
 g.interact();assert.equal(g.player.held,'stapler');run(g,.2);
 const first=g.enemies[0];g.player.yaw=Math.atan2(first.x-g.player.x,first.z-g.player.z);
 assert(g.fire(true));run(g,4);assert(!first.alive);
 Object.assign(g.player,{x:2,z:-5});
 const drop=g.items.find(i=>i.id==='enemy-0');g.player.yaw=Math.atan2(drop.x-g.player.x,drop.z-g.player.z);
 g.interact();assert.equal(g.player.held,'rifle');assert.equal(g.player.ammo,1);
 run(g,.2);Object.assign(g.player,{x:5.8,z:0,yaw:0,pitch:0});
 assert(g.fire());run(g,.8);
 assert(!g.enemies[1].alive);assert(!g.enemies[2].alive);assert.equal(g.player.ammo,0);
 assert.equal(g.wave,1);assert(!g.exitUnlocked);
});

test('holding guards defend their lane while flankers close in; no enemy has an enforced kill order',()=>{
 const g=new StillGame('hard');g.start();
 const holder=g.enemies[1],flanker=g.enemies.at(-1),before={x:holder.x,z:holder.z},distance=Math.hypot(flanker.x-g.player.x,flanker.z-g.player.z);
 // Advance enough world time to observe tactics, before the first shot.
 g.actionTime=.5;run(g,.4);
 assert.deepEqual({x:holder.x,z:holder.z},before);
 assert(Math.hypot(flanker.x-g.player.x,flanker.z-g.player.z)<distance);
 assert(g.enemies[0].alive);g.hitEnemy(holder,'shot',true,'gun');assert(!holder.alive);
 assert(g.enemies[0].alive);
});

test('roof pursuit starts on the first takedown and retries restore triggers, ammo and patrols',()=>{
 const g=new StillGame();g.start();g.level=3;g.loadRoom();
 g.kill(g.enemies[0],'melee');g.step(.01);
 assert.equal(g.wave,1);assert(g.enemies[1].alive);assert(g.enemies.some(e=>e.enter>0));
 g.roomGunPickups=2;g.die();g.retry();
 assert.equal(g.roomGunPickups,0);assert.equal(g.wave,0);assert.equal(g.pendingWaves.length,1);
 g.step(.01);assert.equal(g.wave,0);
 g.kill(g.enemies[0],'melee');g.step(.01);assert.equal(g.wave,1);
 const easy=new StillGame('easy');easy.start();easy.kill(easy.enemies[0],'melee');
 assert.equal(easy.items.find(i=>i.id==='enemy-0').ammo,2);
 easy.step(.01);assert.equal(easy.wave,0);
});
