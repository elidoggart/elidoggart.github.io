import {createPlayer,soundPatch} from './player.js';
import {modules,ports,initialCables,defaultNotes,validateCable,parsePatch} from './model.js';
import {RackEngine} from './engine.js';
import {layouts} from './layout.js';
import {presets} from './presets.js';
import {listPatches,savePatch,deletePatch} from './library.js';
const $=s=>document.querySelector(s);let cables=initialCables.map(c=>[...c]),notes=[...defaultNotes],engine,selected=null,playing=false,step=0,nextStep=0,starting=null,transpose=0;
const values=Object.fromEntries(modules.flatMap(m=>m.knobs.map(k=>[`${m.id}.${k.id}`,k.value])));
let switches={'clutch-source':false,'friends-wave':false,'friends-mode':false,'input-mode':false},route='direct',sampleBytes=null,sampleName='',savedPatches=[],sequenceLength=10,stepLengths=Array(10).fill(1);
const status=text=>$('#status').textContent=text;
const pos=(x,y)=>`left:${x}%;top:${y}%`;
function knobHTML(m,layout){const k=m.knobs.find(k=>k.id===layout.id);return `<label class="knob face-control" style="${pos(layout.x,layout.y)};--diameter:${layout.size}cqh"><input type="range" data-control="${m.id}.${k.id}" aria-label="${m.name} ${k.label}" title="${m.name} · ${k.label}" min="${k.min}" max="${k.max}" step="${k.step}" value="${k.value}"><i></i><span>${k.label}</span><output>${k.value}</output></label>`;}
function portHTML(m,p){const id=`${m.id}.${p.id}`,port=ports[id],d=port.direction;return `<div class="socket-wrap face-control ${d}" style="${pos(p.x,p.y)}${m.id==='hendrik'&&['headphones','instrument'].includes(p.id)?';--jack-size:8cqh':''}"><button class="socket ${d} ${port.type}" data-port="${id}" aria-label="${m.name} ${p.id} ${d==='out'?'output':'input'}" aria-pressed="false" title="${m.name} · ${p.label||p.id} · ${d}"><i></i></button><span>${p.label||p.id.toUpperCase()}</span></div>`;}
function artwork(m,l){return `<svg class="panel-art" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${(l.bands||[]).map(b=>`<rect class="panel-band" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`).join('')}${(l.lines||[]).map(d=>`<path d="${d}"/>`).join('')}${(l.rings||[]).map(([x,y,r])=>`<ellipse cx="${x}" cy="${y}" rx="${r*255/(m.hp*10)*.55}" ry="${r*.55}"/>`).join('')}</svg>`;}
function touchHTML(){return `<output class="note-display" aria-label="Selected note">48</output><span class="touch-title">TOUCH<br>SENSING<br>NOTE<br>MEMORY</span><button class="transpose-plate up" data-transpose="12" aria-label="Transpose up one octave" title="Octave up"></button><button class="transpose-plate down" data-transpose="-12" aria-label="Transpose down one octave" title="Octave down"></button><div class="pads">${defaultNotes.map((n,i)=>`<button class="pad" data-note="${i}" aria-label="Play note ${i+1}" title="${'ASDFGHJKL;'[i]} · ${n} semitones"><span>${'ASDFGHJKL;'[i]}</span></button>`).join('')}</div>`;}
$('#modules').innerHTML=modules.map(m=>{const l=layouts[m.id];return `<section class="module ${l.tone}" data-module="${m.id}" style="--hp:${m.hp}" aria-label="${m.name}">${artwork(m,l)}<h2>${l.title}</h2><span class="screw tl" aria-hidden="true"></span><span class="screw tr" aria-hidden="true"></span><span class="screw bl" aria-hidden="true"></span><span class="screw br" aria-hidden="true"></span>${l.knobs.map(k=>knobHTML(m,k)).join('')}${l.ports.map(p=>portHTML(m,p)).join('')}${(l.buttons||[]).map(b=>`<button class="panel-button face-control ${b.colour||''} ${b.toggle?'switch':''}" style="${pos(b.x,b.y)};--diameter:${b.size}cqh" data-action="${b.id}" aria-label="${m.name} ${b.label}" ${b.toggle?'aria-pressed="false"':''} title="${m.name} · ${b.label}"><i></i><span>${b.label}</span></button>`).join('')}${(l.leds||[]).map(led=>`<i class="led" data-led="${m.id}.${led.id}" style="${pos(led.x,led.y)}" aria-hidden="true"></i>`).join('')}${l.touch?touchHTML():''}${m.id==='morph'?'<label class="reel-slot" title="Load an audio reel"><input id="sample" aria-label="Load sample" type="file" accept="audio/*"><span>REEL</span></label>':''}${l.vertical?`<span class="vertical-label">${l.vertical}</span>`:''}</section>`;}).join('');
$('#note-editor').replaceChildren(...notes.map((note,index)=>{
 const step=document.createElement('fieldset');
 const legend=document.createElement('legend');
 const label='Step '+(index+1);
 legend.textContent=label;
 const pitch=document.createElement('input');
 Object.assign(pitch,{className:'pad-note',type:'number',min:'0',max:'24',defaultValue:String(note)});
 pitch.dataset.step=index;
 pitch.setAttribute('aria-label',label+' semitones');
 const lengthLabel=document.createElement('span');
 lengthLabel.textContent='Length';
 const duration=document.createElement('input');
 Object.assign(duration,{type:'number',min:'1',max:'16',defaultValue:'1'});
 duration.dataset.length=index;
 duration.setAttribute('aria-label',label+' duration');
 step.append(legend,pitch,lengthLabel,duration);
 return step;
}));
function refreshKnob(input){const {min,max,value}=input;input.parentElement.style.setProperty('--angle',`${-140+(value-min)/(max-min)*280}deg`);input.parentElement.querySelector('output').textContent=Number(value).toFixed(Number(input.step)<1?2:0);}
for(const input of document.querySelectorAll('[data-control]')){refreshKnob(input);input.addEventListener('input',()=>{values[input.dataset.control]=+input.value;refreshKnob(input);engine?.set(input.dataset.control,+input.value);player.sync();});input.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();input.focus();input.setPointerCapture(e.pointerId);const y=e.clientY,start=+input.value;const move=e=>{input.value=start+(y-e.clientY)*(input.max-input.min)/180;input.dispatchEvent(new Event('input'));};const end=()=>{input.removeEventListener('pointermove',move);input.removeEventListener('pointerup',end);input.removeEventListener('pointercancel',end);};input.addEventListener('pointermove',move);input.addEventListener('pointerup',end);input.addEventListener('pointercancel',end);});}
function drawCables(){const rect=$('#rack').getBoundingClientRect();const colours=['#b84848','#6b8773','#647f9a','#b38d52'];$('#cables').innerHTML=cables.map(([a,b],i)=>{const ar=$(`[data-port="${a}"]`).getBoundingClientRect(),br=$(`[data-port="${b}"]`).getBoundingClientRect();const x=a==='op1.out'?24:ar.x+ar.width/2-rect.x,y=a==='op1.out'?0:ar.y+ar.height/2-rect.y,xx=br.x+br.width/2-rect.x,yy=br.y+br.height/2-rect.y;const bend=Math.min(rect.height-22,Math.max(y,yy)+45+Math.abs(x-xx)*.08);return `<path data-cable="${i}" stroke="${colours[i%4]}" d="M${x},${y} C${x},${bend} ${xx},${bend} ${xx},${yy}"/>`;}).join('');}
function updatePatch(){engine?.patch(cables);for(const el of document.querySelectorAll('[data-port]')){el.classList.toggle('connected',cables.some(c=>c.includes(el.dataset.port)));}$('#count').textContent=`${cables.length} cables`;$('#connection-list').replaceChildren(...cables.map(([a,b],i)=>{const li=document.createElement('li'),button=document.createElement('button');button.textContent=`${a} → ${b} ×`;button.setAttribute('aria-label',`Unplug ${a} to ${b}`);button.onclick=()=>removeCable(i);li.append(button);return li;}));drawCables();}
function removeCable(i){cables.splice(i,1);updatePatch();status('Cable unplugged.');}
function selectPort(id){selected=id;for(const el of document.querySelectorAll('[data-port]')){const active=el.dataset.port===id;el.classList.toggle('selected',active);el.setAttribute('aria-pressed',String(active));}}
document.addEventListener('click',e=>{const id=e.target.closest('[data-port]')?.dataset.port;if(!id)return;if(!selected){selectPort(id);status(`Selected ${id}. Choose an ${ports[id].direction==='out'?'input':'output'}.`);return;}if(selected===id){selectPort(null);status('Connection cancelled.');return;}const result=validateCable(selected,id,cables);if(typeof result==='string'){status(result);return;}cables.push(result);selectPort(null);updatePatch();status(`Connected ${result[0]} → ${result[1]}.`);});
$('#cables').addEventListener('click',e=>{if(e.target.dataset.cable!==undefined)removeCable(+e.target.dataset.cable);});new ResizeObserver(drawCables).observe($('#rack'));
function start(){
 if(engine?.ctx.state==='running')return Promise.resolve(true);
 if(!starting)starting=startAudio().finally(()=>starting=null);
 return starting;
}
async function startAudio(){try{if(!engine){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio is not supported in this browser.');engine=new RackEngine(new C({latencyHint:'interactive',sampleRate:44100}));for(const [k,v]of Object.entries(values))engine.set(k,v);engine.patch(cables);engine.switches(switches);engine.route(route);engine.onClock=()=>{if(playing){playNote(step);step=(step+1)%sequenceLength;}};engine.onReset=()=>step=0;engine.onRecord=()=>status('REC gate received. Use the reel slot to load audio.');}await engine.ctx.resume();$('#power').textContent='Pause audio';$('#power').setAttribute('aria-pressed','true');status('Audio on. Play a key or start the loop.');return true;}catch(e){status(`Could not start audio: ${e.message}`);return false;}}
function stopSequence(){playing=false;$('#sequence').setAttribute('aria-pressed','false');$('#sequence').textContent='▶ Play loop';player.highlight(null);}
let generation=0;
async function pause(){generation++;stopSequence();$('#op1-frame').contentWindow.arcadePortable?.stop();if(engine)await engine.ctx.suspend();$('#power').textContent='Start audio';$('#power').setAttribute('aria-pressed','false');$('#pitch').textContent='–';status('Sound stopped. Play a key to start again.');}
$('#power').onclick=()=>engine?.ctx.state==='running'?pause():start();$('#mute').onclick=pause;
function playNote(i){engine.note(notes[i]+transpose);$('.note-display').textContent=String(Math.round(values['friends.pitch']+notes[i]+transpose)).padStart(2,'0');player.highlight(i);}
async function audition(i){
 const request=generation;
 if(await start()&&request===generation)playNote(i);
}
for(const p of document.querySelectorAll('.pad'))p.onclick=()=>audition(+p.dataset.note);
for(const input of document.querySelectorAll('[data-step]'))input.addEventListener('change',()=>{const n=Math.round(Number(input.value));notes[+input.dataset.step]=Math.max(0,Math.min(24,Number.isFinite(n)?n:0));input.value=notes[+input.dataset.step];player.sync();});
async function loop(){
 if(playing){stopSequence();status('Loop stopped.');return;}
 const request=generation;
 if(!await start()||request!==generation)return;
 playing=true;step=0;nextStep=engine.ctx.currentTime;
 $('#sequence').setAttribute('aria-pressed','true');$('#sequence').textContent='■ Stop loop';
 status('Loop playing. Adjust the sliders or choose Edit loop to change the notes.');
}
$('#sequence').onclick=loop;
const scheduler=setInterval(()=>{if(playing&&engine?.ctx.state==='running'&&!engine.patched('touch.clock')&&engine.ctx.currentTime>=nextStep){const length=stepLengths[step];playNote(step);step=(step+1)%sequenceLength;nextStep+=length*30/values['touch.tempo'];if(nextStep<engine.ctx.currentTime)nextStep=engine.ctx.currentTime+length*30/values['touch.tempo'];}},20);
addEventListener('keydown',async e=>{if(e.code==='Escape'){selectPort(null);return;}if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||!$('#op1-view').hidden||e.target.matches('textarea,input:not([type=range]),select:not(#sound)'))return;
 if(e.code==='Space'&&!e.target.closest('button,a,select')){e.preventDefault();loop();return;}
 const i='asdfghjkl;'.indexOf(e.key.toLowerCase());if(i>=0){e.preventDefault();audition(i);}});
$('#cable-toggle').onclick=()=>{const hidden=$('#rack').classList.toggle('hide-cables');$('#cable-toggle').setAttribute('aria-pressed',String(!hidden));$('#cable-toggle').textContent=hidden?'Cables off':'Cables on';};
$('#clear').onclick=()=>{cables=[];selectPort(null);updatePatch();status('Rack unpatched. Connect a voice to the output to begin.');};
function applyPatch(p,voice='custom'){stopSequence();$('#sound').value=voice;$('#reset-sound').textContent=voice==='custom'?'Use soft keys':'Reset sound';selectPort(null);cables=p.cables.map(c=>[...c]);notes=[...p.notes];transpose=p.transpose;sequenceLength=p.sequenceLength;stepLengths=[...p.stepLengths];$('#sequence-length').value=sequenceLength;for(const input of document.querySelectorAll('[data-length]'))input.value=stepLengths[+input.dataset.length];switches={...p.switches};route=p.route;$('#op1-route').value=route;engine?.route(route);for(const b of document.querySelectorAll('[data-action][aria-pressed]'))b.setAttribute('aria-pressed',String(switches[b.dataset.action]));Object.assign(values,p.values);for(const input of document.querySelectorAll('[data-control]')){input.value=values[input.dataset.control];refreshKnob(input);engine?.set(input.dataset.control,+input.value);player.sync();}for(const input of document.querySelectorAll('[data-step]'))input.value=notes[+input.dataset.step];updatePatch();engine?.switches(switches);player.sync();$('#pitch').textContent='–';}
const player=createPlayer({
 play:audition,drawCables,read:()=>({notes,transpose,values,sequenceLength,stepLengths}),
 changeSound:id=>{
  const p=soundPatch(id),wasPlaying=playing;
  // A timbre change should never wipe an edited melody or alter loudness.
  Object.assign(p,{notes,transpose,sequenceLength,stepLengths});
  for(const control of ['touch.tempo','hendrik.volume'])p.values[control]=values[control];
  applyPatch(p,id);
  status('Play a key or start the loop.');
  if(wasPlaying)loop();
 }
});
applyPatch(soundPatch('keys'),'keys');
$('#reset').onclick=()=>{applyPatch(soundPatch('starter'),'starter');status('Starter patch restored.');};
$('#save').onclick=()=>{const blob=new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='modular-patch.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Patch saved. Samples are kept separately.');};
$('#open').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>100000)throw Error('Patch file is too large');const p=parsePatch(JSON.parse(await file.text()));applyPatch(p);status('Patch opened. Load its sample separately if needed.');}catch(err){status(`Could not open patch: ${err.message}`);}finally{e.target.value='';}};
$('#sample').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>20*1024*1024)throw Error('Choose a sample under 20 MB.');if(!await start())return;const bytes=await file.arrayBuffer();await engine.loadSample(bytes.slice(0));sampleBytes=bytes;sampleName=file.name;$('#sample-name').textContent=`${file.name} · ${engine.buffer.duration.toFixed(1)} s`;status('Sample loaded. Move Slide to travel through it.');}catch(err){status(`Could not load sample: ${err.message}`);}finally{e.target.value='';}};
const canvas=$('#scope'),ctx=canvas.getContext('2d'),wave=new Uint8Array(256);function animate(){const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.strokeStyle='#ffc59e';ctx.lineWidth=1.6;ctx.beginPath();
if(engine&&engine.ctx.state==='running'){
 engine.analyser.getByteTimeDomainData(wave);
 wave.forEach((v,i)=>{const x=i/255*w,y=h/2+Math.max(-25,Math.min(25,(v-128)*2));i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
}else{ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);}
ctx.stroke();for(const lamp of document.querySelectorAll('.led')){const id=lamp.dataset.led;let on=false;if(engine?.ctx.state==='running'){if(id.startsWith('ochd.')){const i=+id.slice(-1);on=Math.sin(engine.ctx.currentTime*values['ochd.rate']*Math.PI*2/(1+(i-1)*.73))>0;}else if(id.startsWith('friends.'))on=playing;else if(id==='contour.env')on=playing;else if(id==='morph.eos')on=!!engine.buffer;else if(id==='hendrik.modular')on=true;}lamp.classList.toggle('lit',on);}requestAnimationFrame(animate);}animate();updatePatch();
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});addEventListener('pagehide',()=>{clearInterval(scheduler);engine?.close();engine=undefined;});
addEventListener('pageshow',e=>{if(e.persisted)location.reload();});

for(const b of document.querySelectorAll('[data-transpose]'))b.onclick=()=>{transpose=Math.max(-24,Math.min(24,transpose+Number(b.dataset.transpose)));player.sync();status(`Transpose ${transpose>0?'+':''}${transpose} semitones.`);};
for(const b of document.querySelectorAll('[data-action]'))b.onclick=async()=>{
 const action=b.dataset.action;if(action==='reel'){$('#sample').click();return;}if(!await start())return;
 if(action==='disturb')engine.disturb();
 if(action==='splice'||action==='shift'){engine.splice();status(`Reel splice ${engine.slice+1}.`);}
 if(Object.hasOwn(switches,action)){switches[action]=!switches[action];b.setAttribute('aria-pressed',String(switches[action]));engine.switches(switches);}
};

function snapshot(){return parsePatch({version:1,cables,notes,values,switches,transpose,route,sequenceLength,stepLengths});}
function collapse(){const view=$('#op1-view');$('#op1-frame').contentWindow.arcadePortable?.release();view.hidden=true;document.body.classList.remove('op1-expanded');$('main').querySelectorAll(':scope > :not(#op1-view)').forEach(el=>el.inert=false);$('.game-header').inert=false;$('.game-footer').inert=false;$('#expand-op1').setAttribute('aria-expanded','false');$('#expand-op1').focus();}
window.arcadeStudio={context:async()=>{if(!await start())throw Error('Studio audio could not start');return engine.ctx;},input:()=>engine.op1Input,collapse};
$('#op1-frame').src=$('#op1-frame').dataset.src;
$('#expand-op1').onclick=()=>{$('#op1-view').hidden=false;document.body.classList.add('op1-expanded');$('main').querySelectorAll(':scope > :not(#op1-view)').forEach(el=>el.inert=true);$('.game-header').inert=true;$('.game-footer').inert=true;$('#expand-op1').setAttribute('aria-expanded','true');$('#back-rack').focus();};
$('#back-rack').onclick=collapse;$('#op1-mute').onclick=pause;
addEventListener('keydown',e=>{if(!$('#op1-view').hidden&&e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();collapse();}},true);
$('#op1-route').onchange=()=>{route=$('#op1-route').value;engine?.route(route);status(route==='rack'?'BU-1 feeds its OUT socket. Patch it to Morphagene, Optomix or Hendrikson.':'BU-1 plays directly to the speakers.');};
function selectedEntry(){return [...presets,...savedPatches].find(p=>p.id===$('#patch-select').value);}
function describePatch(){const p=selectedEntry();$('#patch-description').textContent=p?.description||'Your saved rack patch.';$('#patch-source').hidden=!p?.source;if(p?.source)$('#patch-source').href=p.source;$('#delete-preset').disabled=!savedPatches.some(p=>p.id===$('#patch-select').value);}
async function refreshLibrary(selected){savedPatches=await listPatches();const select=$('#patch-select');select.replaceChildren();for(const [title,entries]of [['Factory studies',presets],['Your patches',savedPatches]]){const group=document.createElement('optgroup');group.label=title;for(const p of entries){const o=document.createElement('option');o.value=p.id;o.textContent=p.name;group.append(o);}select.append(group);}if(selected)select.value=selected;describePatch();}
$('#patch-select').onchange=describePatch;
$('#load-preset').onclick=async()=>{const entry=selectedEntry();if(!entry)return;try{const patch=parsePatch(entry.patch);if(entry.sampleBytes){if(!await start())return;await engine.loadSample(entry.sampleBytes.slice(0));}else engine?.clearSample();sampleBytes=entry.sampleBytes||null;sampleName=entry.sampleName||'';$('#sample-name').textContent=sampleName||'No sample loaded';applyPatch(patch);status('Loaded '+entry.name+'. '+(entry.id==='op1'?'Open the BU-1 to play.':'Play a key or start the loop.'));}catch(e){status('Could not load patch: '+e.message);}};
$('#library-save').onsubmit=async e=>{e.preventDefault();const name=$('#patch-name').value.trim();if(!name){status('Give this patch a name.');return;}const button=e.submitter;button.disabled=true;try{const id=crypto.randomUUID();await savePatch({id,name,patch:snapshot(),sampleBytes,sampleName,description:'Saved rack patch'+(sampleName?' · Reel: '+sampleName:'')});await refreshLibrary(id);status('Saved “'+name+'” to this browser’s library.');}catch{status('Could not save to browser storage. Download your patch and keep the reel separately.');}finally{button.disabled=false;}};
$('#delete-preset').onclick=async()=>{const id=$('#patch-select').value;if(!savedPatches.some(p=>p.id===id))return;try{await deletePatch(id);await refreshLibrary();status('Saved patch deleted. The current rack is unchanged.');}catch{status('Could not delete the saved patch.');}};
refreshLibrary().catch(()=>{const select=$('#patch-select');for(const p of presets){const o=document.createElement('option');o.value=p.id;o.textContent=p.name;select.append(o);}describePatch();status('Browser library unavailable. Factory patches and file downloads still work.');});

$('#sequence-length').onchange=e=>{sequenceLength=Math.max(1,Math.min(10,Math.round(+e.target.value)||10));e.target.value=sequenceLength;step=0;player.sync();};
for(const input of document.querySelectorAll('[data-length]'))input.onchange=()=>{const length=Math.max(1,Math.min(16,Math.round(+input.value)||1));stepLengths[+input.dataset.length]=length;input.value=length;};
