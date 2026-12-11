import {parsePatch, initialCables, defaultNotes} from './model.js';

const sounds = {
  keys: { 'friends.shape':.42, 'friends.spread':.01, 'contour.attack':.01, 'contour.decay':.68, 'morph.morph':.2 },
  pluck: { 'friends.shape':.5, 'friends.spread':0, 'contour.attack':.005, 'contour.decay':.18, 'morph.morph':.08 },
  glass: { 'friends.shape':.18, 'friends.spread':1, 'contour.decay':1.2, 'morph.morph':.44 },
  brass: { 'friends.shape':.8, 'friends.spread':.02, 'contour.attack':.075, 'contour.decay':.52, 'morph.morph':.12 },
};
export function soundPatch(id){
  const values = id==='starter' ? {} : {
    'hendrik.mix':0,'hendrik.volume':.6,'morph.mix':.15,'optomix.level1':.8,...sounds[id]
  };
  return parsePatch({version:1,cables:initialCables,notes:defaultNotes,values});
}
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const pitch = n => names[n%12]+(Math.floor(n/12)-1);
const keyboard = 'ASDFGHJKL;';
const $ = selector => document.querySelector(selector);
const sliders = [
  ['friends.shape','Tone',v=>v<.33?'Sine':v<.66?'Tri':'Saw'],
  ['contour.decay','Decay',v=>v.toFixed(2)+'s'],
  ['morph.morph','Echo',v=>Math.round(v*100)+'%'],
  ['touch.tempo','Tempo',v=>v+' BPM'],
  ['hendrik.volume','Volume',v=>Math.round(v*100)+'%']
];

export function createPlayer({play,changeSound,read,drawCables}){
  const keys=[], controls=[], pitches=[];
  const picker=$('#sound');
  const choose=()=>changeSound(picker.value);
  picker.onchange=choose;
  $('#reset-sound').onclick=()=>{
    if(picker.value==='custom')picker.value='keys';
    choose();
  };
  for(const [param,title,format] of sliders){
    const knob=$('[data-control="'+param+'"]');
    const label=document.createElement('label'), slider=document.createElement('input'), value=document.createElement('output');
    label.append(title, value, slider);
    slider.type='range';slider.setAttribute('aria-label',title);
    for(const field of ['min','max','step'])slider[field]=knob[field];
    slider.oninput=()=>{knob.value=slider.value;knob.dispatchEvent(new Event('input',{bubbles:true}));};
    controls.push(()=>{slider.value=knob.value;value.textContent=format(+knob.value);slider.setAttribute('aria-valuetext',value.textContent);});
    $('#sliders').append(label);
  }
  const pad=$('#keys');
  for(let i=0;i<10;i++){
    const key=document.createElement('button'), name=document.createElement('span'), hint=document.createElement('kbd');
    key.className='play-key';key.dataset.key=i;hint.textContent=keyboard[i];key.append(name,hint);
    key.onclick=e=>{if(e.detail===0)play(i);};
    keys.push(key);pad.append(key);
    const menu=document.createElement('select');
    menu.setAttribute('aria-label','Step '+(i+1)+' pitch');
    const note=$('[data-step="'+i+'"]');
    menu.onchange=()=>{note.value=menu.value;note.dispatchEvent(new Event('change'));play(i);};
    note.hidden=true;note.after(menu);pitches.push(menu);
  }
  // Capture drags on the keyboard, so touch and mouse can slide across notes.
  const pointers=new Map();
  const drag=e=>{
    if(!pointers.has(e.pointerId))return;
    const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('.play-key');
    if(key&&key!==pointers.get(e.pointerId)){pointers.set(e.pointerId,key);play(+key.dataset.key);}
  };
  pad.onpointerdown=e=>{
    if(e.button!==0||!e.target.closest('.play-key'))return;
    e.preventDefault();pad.setPointerCapture(e.pointerId);pointers.set(e.pointerId,null);drag(e);
  };
  pad.onpointermove=drag;
  pad.onlostpointercapture=e=>pointers.delete(e.pointerId);
  function sync(){
    const {notes,transpose,values,sequenceLength,stepLengths}=read();
    const base=Math.round(values['friends.pitch'])+transpose;
    controls.forEach(update=>update());
    $('#octave').textContent=(transpose>0?'+':'')+transpose/12;
    for(const b of document.querySelectorAll('[data-transpose]'))b.disabled=Math.abs(transpose+Number(b.dataset.transpose))>24;
    keys.forEach((key,i)=>{
      const name=pitch(base+notes[i]);
      key.firstChild.textContent=name;
      key.setAttribute('aria-label','Play '+name+' ('+keyboard[i]+')');
      const menu=pitches[i];
      if(+menu.dataset.base!==base){
        menu.replaceChildren(...Array.from({length:25},(_,j)=>new Option(pitch(base+j),j)));
        menu.dataset.base=base;
      }
      menu.value=notes[i];
      const field=menu.closest('fieldset');field.classList.toggle('outside',i>=sequenceLength);
      field.querySelector('[data-length]').value=stepLengths[i];
    });
  }
  let timer;
  function highlight(index){
    clearTimeout(timer);
    keys.forEach((key,i)=>key.classList.toggle('active',i===index));
    document.querySelectorAll('#note-editor fieldset').forEach((field,i)=>field.classList.toggle('playing',i===index));
    document.querySelectorAll('.pad').forEach((key,i)=>key.classList.toggle('active',i===index));
    if(index!=null){
      $('#pitch').textContent=keys[index].firstChild.textContent;
      timer=setTimeout(()=>highlight(null),210);
    }
  }
  const panels=[...document.querySelectorAll('[data-panel]')];
  function openPanel(id){
    panels.forEach(b=>{
      const open=b.dataset.panel===id;
      b.setAttribute('aria-expanded',String(open));$('#'+b.dataset.panel).hidden=!open;
    });
    if(id==='panel-rack')requestAnimationFrame(drawCables);
  }
  for(const b of panels)b.onclick=()=>openPanel(b.getAttribute('aria-expanded')==='true'?null:b.dataset.panel);
  if(matchMedia('(max-width:650px)').matches)openPanel(null);
  return {sync,highlight};
}
