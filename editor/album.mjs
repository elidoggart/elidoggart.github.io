import {element as el,confirmRemoval} from './form.mjs';
import {at} from './canvas.mjs';
import {chooseImage} from './image-picker.mjs';

// One grid per gallery. Edits share the same history and autosave as inline text.
export function openAlbum({getData,path,index,name,uploadImage,changed,settle,refresh,status,icon}){
 const data=getData(),gallery=at(data,path);
 if(gallery?.type!=='gallery')return;
 let active=index,drag=-1,dirty=false;
 const images=gallery.images;
 const src=image=>uploadImage.url(data.media.find(m=>m.id===image.media).src);
 const modal=el('dialog',{class:'album','aria-labelledby':'album-title'});
 const grid=el('div',{class:'album-grid','aria-label':'Photo order'});
 const pane=el('div',{class:'album-pane'});
 const count=el('span',{class:'album-count','aria-live':'polite'});
 const add=el('button',{type:'button',onclick:()=>pick(false)},icon('plus'),'Add photo');
 const done=el('button',{type:'button',text:'Done',class:'primary',onclick:()=>modal.close()});
 modal.append(el('header',{},el('h2',{id:'album-title',text:name}),count,add,done),
  el('div',{class:'album-work'},el('div',{class:'album-sort'},el('p',{class:'help',text:'Drag to reorder or select a photo to edit it.'}),grid),pane));
 const update=()=>{dirty=true;changed({repaint:false});};
 function move(from,to){
  if(from===to||from<0||to<0||from>=images.length||to>=images.length)return;
  settle();images.splice(to,0,...images.splice(from,1));active=to;update();draw(true);
 }
 async function pick(replace){
  try{
   const result=await chooseImage({media:data.media,sections:data.sections,current:replace?images[active]:null,uploadImage,replace});
   if(!result||data!==getData()||!modal.open)return;
   settle();
   if(!data.media.some(m=>m.id===result.media.id))data.media.push(result.media);
   if(replace)images[active]=result.image;
   else{
    result.image.linked=gallery.layout==='photos'||result.image.linked;
    images.push(result.image);active=images.length-1;
   }
   update();draw(true);
  }catch(e){status(e.message,true);}
 }
 function details(){
  const image=images[active];
  const left=el('button',{'aria-label':'Move earlier',title:'Move earlier',disabled:!active,onclick:()=>move(active,active-1)},icon('up'));
  const right=el('button',{'aria-label':'Move later',title:'Move later',disabled:active===images.length-1,onclick:()=>move(active,active+1)},icon('down'));
  const label=el('strong',{text:'Photo '+(active+1)+' of '+images.length});
  const preview=el('img',{src:src(image),alt:image.alt});
  function field(key,label,length){
   const input=el(key==='linkLabel'?'input':'textarea',{rows:2,maxlength:length,'aria-label':label,required:key==='alt'});
   input.value=image[key];
   input.oninput=()=>{
    image[key]=input.value;update();
    if(key==='alt'){
     preview.alt=input.value;
     const tile=grid.children[active];tile.title=input.value;tile.classList.toggle('missing',!input.value.trim());
    }
   };
   input.onblur=settle;
   return el('label',{class:'field'},el('span',{text:label}),input);
  }
  const linked=el('input',{type:'checkbox'});linked.checked=image.linked;
  linked.onchange=()=>{settle();image.linked=linked.checked;update();};
  const options=el('details',{},el('summary',{text:'Link options'}),
    el('label',{class:'field'},linked,' Open full-size image'),field('linkLabel','Link description',1200));
  const replace=el('button',{text:'Replace',onclick:()=>pick(true)});
  const remove=el('button',{text:'Remove',class:'danger',disabled:images.length<=1,onclick:async()=>{
   if(!await confirmRemoval('this photo','It will be removed from the gallery. The original will stay in your image library.'))return;
   settle();images.splice(active,1);active=Math.min(active,images.length-1);update();draw(true);
  }});
  pane.replaceChildren(el('div',{class:'album-index'},label,left,right),preview,
   el('div',{class:'album-actions'},replace,remove),
   field('alt','Image description (alt text)',1000),field('caption','Caption',2000),field('credit','Credit',2000),options);
  pane.scrollTop=0;
 }
 function draw(focus=false){
  count.textContent=images.length+' photos';add.disabled=images.length>=100;
  grid.replaceChildren();
  images.forEach((image,i)=>{
   const tile=el('button',{type:'button','aria-pressed':String(i===active),title:image.alt,draggable:'true',
    'aria-label':'Photo '+(i+1)+' — '+image.alt,class:image.alt.trim()?'':'missing'},
    el('img',{src:src(image),alt:'',draggable:'false',decoding:'async'}),el('span',{text:String(i+1)}));
   tile.onclick=()=>{
    active=i;[...grid.children].forEach((t,j)=>t.setAttribute('aria-pressed',String(j===i)));
    details();
   };
   tile.onkeydown=e=>{
    if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(i,i+(e.key==='ArrowLeft'?-1:1));}
   };
   tile.ondragstart=e=>{
    drag=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));tile.classList.add('dragging');
   };
   tile.ondragover=e=>{if(drag>=0){e.preventDefault();e.dataTransfer.dropEffect='move';tile.classList.add('drop');}};
   tile.ondragleave=()=>tile.classList.remove('drop');
   tile.ondrop=e=>{e.preventDefault();tile.classList.remove('drop');move(drag,i);drag=-1;};
   tile.ondragend=()=>{drag=-1;for(const t of grid.children)t.classList.remove('dragging','drop');};
   grid.append(tile);
  });
  details();
  if(focus)grid.children[active].focus({preventScroll:true});
  grid.children[active].scrollIntoView({block:'nearest'});
 }
 modal.onclose=()=>{modal.remove();settle();if(dirty)refresh();};
 document.body.append(modal);modal.autofocus=true;modal.showModal();modal.focus({preventScroll:true});draw();
}
