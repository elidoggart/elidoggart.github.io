import {element as el} from './form.mjs';
import {at} from './canvas.mjs';
import {linkedText} from '../lib/render.mjs';
import {validateLocalDraft} from '../lib/schema.mjs';
import {adjustLinks,fieldText,linksFor,setLinks,safeTextURL,isLinkLine} from '../lib/text-links.mjs';

function describe(data,node){
 const path=node?.dataset.editPath;
 if(!path||node.matches('a')||['site.email','site.phone'].includes(path))return null;
 const split=path.lastIndexOf('.'),prefix=path.slice(0,split),field=path.slice(split+1);
 const owner=at(data,prefix);
 if(!owner||typeof fieldText(owner,field)!=='string')return null;
 return {prefix,owner,field,node};
}
function writeField(owner,field,value){
 const index=field.match(/^items\[(\d+)\]$/);
 if(index)owner.items[Number(index[1])]=value;else owner[field]=value;
}
function offsets(node){
 const sel=node.ownerDocument.getSelection();
 if(!sel?.rangeCount)return null;
 const r=sel.getRangeAt(0);
 if(!node.contains(r.commonAncestorContainer))return null;
 const prefix=r.cloneRange();prefix.selectNodeContents(node);prefix.setEnd(r.startContainer,r.startOffset);
 const start=prefix.toString().length;
 return {start,end:start+r.toString().length};
}
function normalURL(input){
 const raw=input.trim();
 if(/^[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(raw))return 'https://'+raw;
 if(/^[^\s@:]+@[^\s@]+$/.test(raw))return 'mailto:'+raw;
 return raw;
}
function dialog({text,url,newTab,existing,row,index,total,submit}){
 const box=el('dialog',{class:'link-dialog','aria-labelledby':'link-title'});
 const label=el('input',{type:'text','aria-label':'Link text',maxlength:10000,value:text,required:true,placeholder:'Text to display'});
 const address=el('input',{type:'text','aria-label':'Destination',inputmode:'url',spellcheck:'false',autocapitalize:'off',autocomplete:'off',
  maxlength:2048,required:true,value:url,placeholder:'https://example.com or /tools/'});
 const newWindow=el('input',{type:'checkbox'});newWindow.checked=newTab;
 const error=el('p',{class:'link-error',role:'alert',hidden:true});
 const fail=message=>{error.textContent=message;error.hidden=false;};
 const field=(title,input)=>el('label',{class:'field'},el('span',{text:title}),input);
 const form=el('form',{novalidate:true},el('h2',{id:'link-title',text:existing?'Edit link':'Add link'}),
  field('Link text',label),field('Destination',address),
  el('label',{class:'check-link'},newWindow,'Open in a new tab'));
 const order=el('select',{'aria-label':'Position'});
 if(row&&existing&&total>1){
  for(let i=0;i<total;i++)order.append(el('option',{value:String(i),text:(i+1)+' of '+total}));
  order.value=String(index);form.append(field('Position',order));
 }
 const finish=(action='apply')=>{
  const dest=normalURL(address.value);
  if(action==='apply'){
   if(!label.value.trim()){fail('Enter the words you want to link.');label.focus();return;}
   if(!safeTextURL(dest)){fail('Enter a website, an internal path like /tools/, an email address or a telephone link.');address.focus();return;}
  }
  const message=submit({action,label:label.value,url:dest,newTab:newWindow.checked,to:Number(order.value||0)});
  if(message)fail(message);else box.close();
 };
 const actions=el('div',{class:'link-actions'});
 if(existing){
  actions.append(el('button',{type:'button',text:'Unlink',title:'Keep the text and remove its link',onclick:()=>finish('unlink')}));
  if(row)actions.append(el('button',{type:'button',text:'Delete',title:'Delete the linked text',class:'danger',onclick:()=>finish('delete')}));
 }
 actions.append(el('button',{class:'link-cancel',type:'button',text:'Cancel',onclick:()=>box.close()}),
   el('button',{class:'primary',type:'submit',text:existing?'Save link':'Add link'}));
 form.append(error,actions);form.onsubmit=e=>{e.preventDefault();finish();};
 box.append(form);box.onclose=()=>box.remove();document.body.append(box);
 const first=text?address:label;first.autofocus=true;box.showModal();first.focus();first.select();
}

// An ordinary paragraph made solely of links has one extra convenience:
// it can be rearranged as a group while keeping each label and URL together.
function reorder(value,links,from,to){
 const parts=links.map(link=>({link,label:value.slice(link.start,link.end)}));
 const [old]=parts.splice(from,1);if(to!==null)parts.splice(to,0,old);
 let text='';
 const ordered=parts.map(({link,label})=>{
  if(text)text+=' ';
  const start=text.length;text+=label;return {...link,start,end:text.length};
 });
 return {text,ordered};
}
export function createTextLinks({api,getData,changed,settle,refresh,status}){
 const button=document.querySelector('#text-link'),add=document.querySelector('#add-linked');
 let doc,current,range,before;
 const fieldFor=node=>describe(getData(),node);
 function activate(node){
  if(current!==node)range=null;
  current=fieldFor(node)?node:null;
  button.hidden=!current;
  if(current)range=offsets(current)||range;
 }
 function addParagraph(page,linked){
  const data=getData(),section=data.sections[page];
  const target=section?{path:'sections['+page+'].blocks',index:section.blocks?.length||0}:api().blockTarget();
  if(!target||target.index>=100)return;
  const insert=block=>{
   if(data!==getData())return 'The draft changed. Try again.';
   const path=target.path+'['+target.index+']';
   api().mutate(()=>{
    if(section)section.blocks??=[];
    at(data,target.path).splice(target.index,0,block);
   },{path,kind:'block'});
   api().revealSelection();
  };
  const block={type:'text',style:'body',text:''};
  if(!linked)return insert(block);
  dialog({text:'',url:'',newTab:false,submit:({url,label,newTab})=>{
   block.text=label;
   block.inlineLinks=[{field:'text',start:0,end:label.length,url,newTab}];
   return insert(block);
  }});
 }
 function edit(node,{clicked,append=false}={}){
  const info=fieldFor(node);if(!info)return;
  const {owner,field,prefix}=info,original=fieldText(owner,field),links=linksFor(owner,field);
  let {start,end}=append?{start:original.length,end:original.length}:(offsets(node)||range||{start:original.length,end:original.length});
  if(start>end||end>original.length)return;
  const index=clicked!==undefined?clicked:links.findIndex(l=>start<l.end&&end>l.start);
  const existing=links[index],row=field==='text'&&isLinkLine(owner);
  if(existing){
   if(clicked===undefined&&(start<existing.start||end>existing.end)){
    status('Select text outside an existing link, or click a link to edit it.',true);return;
   }
   start=existing.start;end=existing.end;
  }else if(start<end){
   while(start<end&&/\s/.test(original[start]))start++;
   while(end>start&&/\s/.test(original[end-1]))end--;
  }
  dialog({existing:!!existing,index,total:links.length,row,text:original.slice(start,end),url:existing?.url||'',newTab:existing?.newTab||false,
   submit:({action,label,url,newTab,to})=>{
    if(at(getData(),prefix)!==owner||fieldText(owner,field)!==original)return 'This text changed. Please select it again.';
    let value=original,next=links.slice();
    if(action==='delete'){
     const sorted=reorder(original,links,index,null);value=sorted.text;next=sorted.ordered;
     const block=prefix.match(/^(.*)\.blocks\[(\d+)\]$/);
     if(!value&&block){
      const parent=api().recordForPath('portfolio.'+block[1])||null;
      api().mutate(()=>at(getData(),block[1]).blocks.splice(Number(block[2]),1),parent);
      return;
     }
    }else if(action==='unlink')next.splice(index,1);
    else{
     const space=append&&original&&!/\s$/.test(original)?' ':'';
     value=original.slice(0,start)+space+label+original.slice(end);
     const delta=value.length-original.length;
     next=next.filter(l=>l!==existing).map(l=>l.start>=end?{...l,start:l.start+delta,end:l.end+delta}:l);
     next.push({field,start:start+space.length,end:start+space.length+label.length,url,newTab});
     next.sort((a,b)=>a.start-b.start);
     if(row&&existing&&to!==index){
      const sorted=reorder(value,next,index,to);value=sorted.text;next=sorted.ordered;
     }
    }
    const copy=structuredClone(getData()),candidate=at(copy,prefix);
    writeField(candidate,field,value);setLinks(candidate,field,next);
    const issue=validateLocalDraft(copy)[0];if(issue)return issue.message;
    settle();writeField(owner,field,value);setLinks(owner,field,next);
    changed({repaint:false});settle();refresh();
   }});
 }
 function textInput(node,value){
  const info=fieldFor(node);if(!info)return;
  const {owner,field}=info;
  adjustLinks(owner,field,fieldText(owner,field),value,before?.node===node?before.range:null);
  before=null;
  // A keyboard deletion can remove a preceding anchor without a page refresh.
  node.querySelectorAll('[data-text-link]').forEach((a,i)=>a.dataset.textLink=i);
  if(field==='text'&&owner.style==='body')setParagraphTools(node,isLinkLine({...owner,text:value}));
 }
 function setParagraphTools(node,linked){
  node.classList.toggle('text-links',linked);
  const hasButton=node.nextElementSibling?.matches('.append-link');
  if(linked&&!hasButton){
   node.after(el('button',{type:'button',class:'append-link',text:'+ Add link',title:'Add another link to this paragraph',onclick:()=>edit(node,{append:true})}));
  }else if(!linked&&hasButton)node.nextElementSibling.remove();
  const page=node.closest('.page-text');
  if(page&&node===page.querySelector('p:last-of-type')){
   const addLink=page.parentElement.querySelector('.write-actions button:last-child');
   if(addLink)addLink.hidden=linked;
  }
 }
 function bind(documentIn,preview){
  doc=documentIn;activate(null);
  if(preview){
   // Keep the editing frame intact when testing an outgoing destination.
   doc.querySelectorAll('[data-text-link]').forEach(a=>{a.target='_blank';a.rel='noopener noreferrer';});
   return;
  }
  for(const [i,section] of getData().sections.entries()){
   const view=doc.getElementById('view-'+section.id);
   const row=el('div',{class:'write-actions'});
   for(const linked of [false,true])row.append(el('button',{type:'button',text:linked?'+ Add link':'+ Add paragraph',
    onclick:()=>addParagraph(i,linked)}));
   view.append(row);
  }
  for(const p of doc.querySelectorAll('.text-links[data-edit-path]'))setParagraphTools(p,true);
  doc.addEventListener('focusin',e=>activate(e.target.closest('[data-edit-path]')));
  doc.addEventListener('pointerdown',e=>activate(e.target.closest('[data-edit-path]')),true);
  doc.addEventListener('beforeinput',e=>{const node=e.target.closest('[data-edit-path]');if(node)before={node,range:offsets(node)};});
  doc.addEventListener('selectionchange',()=>{
   if(!current)return;const r=offsets(current);if(r)range=r;
  });
  doc.addEventListener('focusout',e=>{
   const node=e.target.closest('[data-edit-path]'),info=fieldFor(node);if(!info)return;
   const {owner,field}=info;
   if(linksFor(owner,field).length||node.querySelector('[data-text-link]')){
    const html=linkedText(owner,field);
    if(node.innerHTML!==html)node.innerHTML=html;
   }
  });
  doc.addEventListener('click',e=>{
   const a=e.target.closest('a[data-text-link]');if(!a)return;
   e.preventDefault();
   if(!doc.getSelection()?.isCollapsed)return;
   edit(a.closest('[data-edit-path]'),{clicked:Number(a.dataset.textLink)});
  },true);
 }
 function shortcut(e){
  if(!current||!current.isConnected||e.target.ownerDocument!==doc||!e.target.closest('[data-edit-path]'))return false;
  edit(current);return true;
 }
 button.onmousedown=e=>e.preventDefault();
 button.onclick=()=>{if(current)edit(current);};
 add.onclick=()=>addParagraph(null,true);
 function sync(ctx){
  add.hidden=document.querySelector('#add-text').disabled;
  if(current&&current.closest('[data-canvas-path]')?.dataset.canvasPath!==ctx.p)activate(null);
 }
 return {bind,textInput,shortcut,sync};
}
