import {createTextLinks} from './links.mjs';
import {element as el} from './form.mjs';
import {at} from './canvas.mjs';
import {contentNames} from './friendly.mjs';
import {outline} from './hierarchy.mjs';
import {openAlbum} from './album.mjs';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const cap = s => s ? s[0].toUpperCase()+s.slice(1) : '';
const paths = {
 panel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M9 4v16',
 undo:'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2',
 redo:'m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2',
 desktop:'M4 4h16q1 0 1 1v10q0 1-1 1H4q-1 0-1-1V5q0-1 1-1M8 20h8m-4-4v4',
 phone:'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2M11 19h2',
 eye:'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 dots:'M6 12a.75.75 0 1 1-1.5 0A.75.75 0 1 1 6 12m6.75 0a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0m6.75 0a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0',
 plus:'M12 5v14M5 12h14',close:'M5 5l14 14M19 5 5 19',down:'M12 4v16M5 13l7 7 7-7',up:'M12 20V4M5 11l7-7 7 7',
 sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 chart:'M4 20V9m8 11V4m8 16v-7',download:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
 upload:'M12 15V3M7 8l5-5 5 5M4 15v5h16v-5',book:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
 reload:'M20 10a8 8 0 1 0-.8 6M20 4v6h-6',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 fold:'m7 3 5 5 5-5M7 21l5-5 5 5',chevron:'M9 5l7 7-7 7',
 file:'M6 2h8l5 5v15H5V2zM14 2v6h5M9 12h6m-6 4h6',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 5 0 0 1 16 0v2',
 grad:'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v8',
 photo:'M3 4h18v16H3zM3 18l6-6 3 3 4-5 5 6M10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 links:'M9 15l6-6m-5-1 4-4a4.3 4.3 0 0 1 6 6l-4 4m-2 2-4 4a4.3 4.3 0 0 1-6-6l4-4',
 work:'M3 7h18v13H3zM9 7V4h6v3M3 12q9 4 18 0M12 12v3',
 projects:'M3 5h7l2 2h9v13H3z',skills:'M12 3l10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
 passions:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 contact:'M2 5h20v14H2zM2 6l10 8L22 6',edit:'m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4'
};
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const line=document.createElementNS(svg.namespaceURI,'path');line.setAttribute('d',paths[name]);svg.append(line);return svg;
}
const btn=(label,action,cls,graphic)=>el('button',{type:'button',title:label,'aria-label':label,class:cls,onclick:action},graphic?icon(graphic):null);

export function createStudio({getData,api,changed,settle,refresh,status,valid,showIssue,uploadImage}){
 const links=createTextLinks({api,getData,changed,settle,refresh,status});
 const body=document.body,frame=$('#preview'),tree=$('#tree'),find=$('#find');
 const narrow=matchMedia('(max-width:900px)');
 const groups=new Set(['sections[0]']);
 let doc,roots=[],treeReady=false,lastPath='',activeGallery,sectionId='work',focusPath='',delay,msgTimer;
 const manage={resume:'file',site:'user',education:'grad',media:'photo',resources:'links'};
 all('[data-icon]').forEach(node=>node.prepend(icon(node.dataset.icon)));
 for(const node of all('#editor-nav button')){
  const name=manage[node.dataset.group];
  if(!name){node.hidden=true;continue;}
  node.prepend(icon(name));node.addEventListener('click',()=>{if(narrow.matches)sidebar(false);});
 }
 function sidebar(open){
  body.classList.toggle('has-tree',open);
  $('#toggle-outline').setAttribute('aria-expanded',String(open));
  $('#shade').hidden=!open||!narrow.matches;
 }
 sidebar(!narrow.matches);narrow.addEventListener('change',()=>sidebar(!narrow.matches));
 $('#toggle-outline').onclick=()=>sidebar(!body.classList.contains('has-tree'));
 $('#shade').onclick=()=>sidebar(false);
 function shutMenus(){
  all('[data-menu]').forEach(btn=>{btn.setAttribute('aria-expanded','false');$('#'+btn.dataset.menu).hidden=true;});
 }
 document.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-menu]');
  const wasOpen=trigger?.getAttribute('aria-expanded')==='true';
  shutMenus();
  if(trigger&&!wasOpen){trigger.setAttribute('aria-expanded','true');$('#'+trigger.dataset.menu).hidden=false;}
 });
 $('#hide-message').onclick=()=>$('#message').hidden=true;
 function notify(message,error){
  const show=error||/Another tab|downloaded|recovered|restored|missing|quota|refused|failed/i.test(message);
  if(!show)return;
  clearTimeout(msgTimer);$('#message').hidden=false;
  if(!error)msgTimer=setTimeout(()=>$('#message').hidden=true,4300);
 }
 function screen(node){
  const saved=anchor();
  $('select#viewport').value=node.dataset.screen;
  $('#viewport').dispatchEvent(new Event('change'));
  all('[data-screen]').forEach(b=>b.setAttribute('aria-pressed',String(b===node)));
  requestAnimationFrame(()=>restore(saved));
 }
 all('[data-screen]').forEach(b=>b.onclick=()=>screen(b));
 function key(e){
  if(document.querySelector('dialog[open]')||doc?.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){
   const trigger=$('[data-menu][aria-expanded=true]');
   if(trigger){shutMenus();trigger.focus();}
   else if(!$('#fields').hidden)closePanel();
   else if(api().isPreview())$('#canvas-preview').click();
   else if(narrow.matches)sidebar(false);
   else if(e.target===find){find.value='';draw();}
   return;
  }
  if(!(e.metaKey||e.ctrlKey)||e.altKey)return;
  const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();$('#save').click();}
  if(k==='k'&&!api().isPreview()){e.preventDefault();if(links.shortcut(e))return;sidebar(true);find.focus();find.select();}
  if(k==='z'&&!e.target.closest('input,textarea,select,[contenteditable]')){
   e.preventDefault();$(e.shiftKey?'#redo':'#undo').click();
  }
 }
 document.addEventListener('keydown',key);
 function blocks(items,path){
  const convert=nodes=>nodes.flatMap(({block:b,index,children})=>{
   const p=path+'['+index+']',kids=b.blocks?blocks(b.blocks,p+'.blocks'):[];
   kids.push(...convert(children));
   if(b.type==='gallery')return [{path:p,kind:'block',title:'Photo gallery',count:b.images.length,album:p,children:[]}];
   if(!b.title&&b.type!=='resources')return [];
   return [{path:p,kind:'block',title:b.title||contentNames[b.type],children:kids}];
  });
  return convert(outline(items));
 }
 function collect(){
  roots=getData().sections.map((s,si)=>{
   const sp='sections['+si+']';
   const entries=s.entries.map((entry,ei)=>{
    const ep=sp+'.entries['+ei+']';
    const roles=entry.roles.map((role,ri)=>{
     const rp=ep+'.roles['+ri+']',kids=blocks(role.blocks,rp+'.blocks');
     const gallery=kids.length===1&&kids[0].album?kids[0]:null;
     return {path:rp,kind:'role',title:role.label||role.role||'Details',children:gallery?[]:kids,album:gallery?.album,count:gallery?.count};
    });
    return {path:ep,kind:'entry',title:entry.title||'Untitled',children:roles};
   });
   (s.blocks||[]).forEach((b,i)=>entries.push({path:sp+'.blocks['+i+']',kind:'block',title:b.text.trim().slice(0,54)||'New paragraph',children:[]}));
   return {path:sp,kind:'section',title:cap(s.id),symbol:s.id,children:entries};
  });
  roots.push({path:'site',kind:'site',title:'Contact',symbol:'contact',children:[]});
 }
 function jump(item){
  if(!doc)return;
  if(narrow.matches)sidebar(false);
  const id=item.symbol==='contact'?'contact':getData().sections[Number(item.path.match(/^sections\[(\d+)\]/)?.[1])]?.id;
  if(id&&id!==sectionId)doc.querySelector('nav [data-section="'+id+'"]')?.click();
  const itemRecord={path:item.path,kind:item.kind};
  const rp=item.path.match(/^sections\[\d+\]\.entries\[\d+\]\.roles\[\d+\]/)?.[0];
  if(rp){
   const role=at(getData(),rp),button=doc.querySelector('[data-expand="'+role.id+'"]');
   if(button?.getAttribute('aria-expanded')==='false')button.click();
  }
  api().select(itemRecord);
  if(item.kind==='section'||item.kind==='site')doc.defaultView.scrollTo(0,0);
  else{
   const target=doc.querySelector('[data-canvas-path="'+item.path+'"]');
   target?.scrollIntoView({block:'start'});
  }
  if(item.album)gallery(item.album);
 }
 function draw(){
  const term=find.value.trim().toLowerCase(),fragment=document.createDocumentFragment();
  const matches=node=>node.title.toLowerCase().includes(term)||node.children.some(matches);
  $('#outline-title').textContent=term?'Search results':'Pages';
  function row(node,depth=0){
   if(term&&!matches(node))return;
   const has=node.children.length>0,open=has&&(!!term||groups.has(node.path));
   const wrap=el('div',{class:'branch'+(depth?'':' page-row'),'data-node':node.path});
   wrap.style.setProperty('--indent',Math.min(depth,4));
   if(has){
    const arrow=btn((open?'Collapse ':'Expand ')+node.title,()=>{
     if(open)groups.delete(node.path);else groups.add(node.path);
     draw();tree.querySelector('[data-node="'+node.path+'"] .expander')?.focus({preventScroll:true});
    },'expander','chevron');
    arrow.setAttribute('aria-expanded',String(open));arrow.disabled=!!term;wrap.append(arrow);
   }else wrap.append(el('span',{class:'spacer'}));
   const link=btn(node.title,()=>{
    if(has)groups.add(node.path);
    if(term)find.value='';
    jump(node);draw();
    if(!narrow.matches&&!node.album){
     const dest=tree.querySelector('[data-node="'+node.path+'"] .jump');
     dest?.focus({preventScroll:true});dest?.scrollIntoView({block:'nearest'});
    }
   },'jump',node.symbol);
   link.append(el('span',{text:node.title}));
   if(node.album)link.append(el('small',{text:String(node.count)}),icon('grid'));
   wrap.append(link);fragment.append(wrap);
   if(open)for(const child of node.children)row(child,depth+1);
  }
  roots.forEach(n=>row(n));if(!fragment.children.length)fragment.append(el('p',{class:'empty',text:'No matching pages or headings.'}));
  tree.replaceChildren(fragment);highlight();treeReady=true;
 }
 function highlight(){
  let match='';
  for(const row of tree.children){
   const path=row.dataset.node;
   if(!path)continue;
   if(focusPath===path||focusPath.startsWith(path+'.'))match=path;
   row.classList.toggle('current-page',row.querySelector('button.jump')?.title===cap(sectionId)&&row.classList.contains('page-row'));
   row.querySelector('.jump').removeAttribute('aria-current');
  }
  if(match)tree.querySelector('[data-node="'+match+'"] .jump')?.setAttribute('aria-current','location');
 }
 $('#fold').onclick=()=>{groups.clear();find.value='';draw();};
 find.oninput=()=>draw();
 function sync(c,selected,preview){
  if(preview||!doc)return;
  links.sync(c);
  const nextSection=doc.querySelector('.view:not([hidden])')?.dataset.view||'work';
  if(sectionId!==nextSection){
   for(const p of groups)if(/^sections\[\d+\]$/.test(p))groups.delete(p);
   sectionId=nextSection;
  }
  const path=selected?.path||'',kind=selected?.kind;
  focusPath=kind==='site'&&sectionId!=='contact'?'':path;
  const name=$('#canvas-selection'),crumbs=$('#canvas-parents');
  if(kind==='section')name.textContent=cap(c.section?.id);
  if(kind==='site'){crumbs.replaceChildren();name.textContent=sectionId==='contact'?'Contact':'Site & contact';}
  if(kind==='image')name.textContent='Image';
  if(kind==='entry'&&c.rp)crumbs.lastElementChild?.remove();
  if(kind==='block'&&!c.value?.title)name.textContent=contentNames[c.value?.type]||'Details';
  if(!selected){name.textContent=cap(sectionId);crumbs.replaceChildren();}
  $('#tip').hidden=!!selected&&kind!=='section';
  $('#arrange').hidden=!selected||['site','education','section'].includes(kind);
  $('#insert').hidden=!c.section||kind==='site'||kind==='education';
  $('#edit-details').hidden=!selected;
  $('#new-entry').hidden=kind!=='section';
  if(kind==='section'){
   $('#insert').hidden=true;
   $('#new-entry span').textContent=$('#add-entry').textContent;
  }
  activeGallery=path.match(/^(.*\.blocks\[\d+\])\.images\[\d+\]$/)?.[1]||
    (c.value?.type==='gallery'?path:c.role?.blocks?.[0]?.type==='gallery'?c.rp+'.blocks[0]':null);
  $('#organize').hidden=!activeGallery;
  if(path!==lastPath||!treeReady){
   lastPath=path;for(const m of path.matchAll(/\.\w+\[\d+\]/g))groups.add(path.slice(0,m.index));
   if(kind==='section')groups.add(path);draw();
  }
 }
 function labelsChanged(){
  clearTimeout(delay);delay=setTimeout(()=>{collect();draw();},250);
 }
 function selectPage(){
  const id=doc.querySelector('.view:not([hidden])')?.dataset.view;
  const index=getData().sections.findIndex(s=>s.id===id);
  api().select(index<0?{path:'site',kind:'site'}:{path:'sections['+index+']',kind:'section'});
 }
 function bind(documentIn,preview){
  doc=documentIn;doc.addEventListener('keydown',key);
  doc.addEventListener('pointerdown',shutMenus,true);
  links.bind(doc,preview);
  if(preview)return;
  collect();treeReady=false;
  const style=doc.createElement('link');
  style.rel='stylesheet';style.href=new URL('writing.css',location.href).href;doc.head.append(style);
  for(const text of doc.querySelectorAll('[data-edit-path]')){
   if(!text.dataset.empty)text.dataset.empty=text.getAttribute('aria-label').split(' — ')[0].replace(/^Edit /,'');
  }
  doc.addEventListener('focusout',event=>{if(event.target.matches('[data-edit-path]'))settle();});
  doc.addEventListener('input',e=>{
   if(e.target.dataset.editPath?.match(/\.(title|role|label)$/)||e.target.closest('.page-text'))labelsChanged();
  });
  doc.addEventListener('click',event=>{
   if(event.target.closest('nav [data-section]'))selectPage();
   else if(event.target.closest('[data-canvas-kind=image]'))picture(api().selection());
   else if(event.target.closest('.resume-view'))$('#editor-nav [data-group=resume]').click();
   else if(event.target.closest('.resource-link a'))api().details();
  });
  doc.querySelector('#section-select')?.addEventListener('change',selectPage);
 }
 function gallery(path,index=0){
  const c=api().context();
  openAlbum({getData,path,index,name:c.role?.label||c.entry?.title||'Photo gallery',uploadImage,changed,settle,refresh,status,icon});
 }
 function picture(record){
  if(record?.kind!=='image')return;
  const match=record.path.match(/^(.*)\.images\[(\d+)\]$/);
  if(match)gallery(match[1],Number(match[2]));else api().details();
 }
 $('#new-entry').onclick=()=>$('#add-entry').click();
 $('#organize').onclick=()=>{if(activeGallery)gallery(activeGallery);};

 function closePanel(){
  settle();
  $('#fields').hidden=true;$('#dismiss-panel').hidden=true;
  $('.desk').inert=false;
  all('#editor-nav button').forEach(b=>b.removeAttribute('aria-current'));
  if(!valid())refresh();
 }
 $('#dismiss-panel').onclick=closePanel;
 function panel(root,record){
  $('#dismiss-panel').hidden=false;$('.desk').inert=true;
  root.tabIndex=-1;
  const value=at(getData(),record.path),title=root.querySelector('h2');
  title.textContent=({site:'Site & contact',education:'Education',resume:'Resume',media:'Images',resources:'Links & downloads',image:'Image',entry:'Entry details',role:'Details',section:'Page settings',block:contentNames[value?.type]})[record.kind]||'Details';
  root.scrollTop=0;
  const add=(label,key,options,fallback)=>{
   const select=el('select',{'aria-label':label},Object.entries(options).map(([v,t])=>el('option',{value:v,text:t})));
   select.value=String(value[key]??fallback);
   select.onchange=()=>{settle();value[key]=key==='level'?Number(select.value):key==='chapter'?select.value==='true':select.value;changed();};
   root.append(el('label',{class:'field'},el('span',{text:label}),select));
  };
  if(record.kind==='image'){
   const media=getData().media.find(m=>m.id===value.media);
   if(media)title.after(el('div',{class:'picture-settings'},el('img',{src:uploadImage.url(media.src),alt:value.alt}),
    el('button',{text:'Replace image',onclick:()=>api().chooseImage().catch(e=>status(e.message,true))})));
  }
  if(record.kind==='entry'&&!value.image.length)root.append(el('button',{text:'Add cover image',onclick:()=>api().chooseImage().catch(e=>status(e.message,true))}));
  if(value?.type==='text')add('Text format','style',{body:'Paragraph',note:'Note',source:'Credit',context:'Context line',italic:'Italic'});
  if(value?.type==='section'){
   add('Layout','layout',{stacked:'Stacked',split:'Text beside images'},'stacked');
   add('Section format','chapter',{false:'Section with divider',true:'Group heading'});
  }
  if(['section','heading'].includes(value?.type))add('Heading level','level',{4:'Main heading',5:'Subheading',6:'Nested subheading'});
  if(value?.type==='gallery')add('Layout','layout',{photos:'Photography grid',single:'Single wide image',grid:'Side by side'});
  if(record.kind==='media'){
   const search=el('input',{type:'search',placeholder:'Search images','aria-label':'Search images',class:'library-search'});
   search.oninput=()=>root.querySelectorAll('.media-card').forEach(card=>card.hidden=!card.textContent.toLowerCase().includes(search.value.toLowerCase()));
   title.after(search);
  }
  requestAnimationFrame(()=>{if(!root.hidden){root.scrollTop=0;if(!root.contains(document.activeElement))root.focus({preventScroll:true});}});
 }
 // Restore the visible part of an entry across width changes and preview toggles.
 function anchor(){
  if(!doc||!doc.defaultView)return null;
  const scroll=doc.defaultView.scrollY;
  if(scroll<4)return {scroll:0};
  const candidates=doc.querySelectorAll('.view:not([hidden]) :is(.portfolio-entry,.entry-details,.archive-section,.photo-gallery,.entry-details p,.entry-details figure,.entry-details h4)');
  let best=null,distance=Infinity;
  for(const node of candidates){
   const r=node.getBoundingClientRect();if(!r.height||r.bottom<40)continue;
   if(Math.abs(r.top-80)<distance){best=node;distance=Math.abs(r.top-80);}
  }
  if(!best)return {scroll};
  const parent=best.closest('.entry-details,.portfolio-entry');
  const tag=best.tagName;
  return {scroll,id:parent.id,tag,index:[...parent.querySelectorAll(tag)].indexOf(best),top:best.getBoundingClientRect().top};
 }
 function restore(pos){
  if(!pos||!doc?.defaultView)return;
  const parent=pos.id&&doc.getElementById(pos.id);
  const item=parent&&(pos.index<0?parent:parent.querySelectorAll(pos.tag)[pos.index]);
  if(item?.getBoundingClientRect().height)doc.defaultView.scrollBy(0,item.getBoundingClientRect().top-pos.top);
  else doc.defaultView.scrollTo(0,pos.scroll);
 }
 let scrollAnchor,modeAnchor;
 function beforeRefresh(){scrollAnchor=modeAnchor||anchor();modeAnchor=null;}
 function afterRefresh(current){if(doc===current){restore(scrollAnchor);scrollAnchor=null;}}
 function canPreview(){
  if(valid())return true;
  refresh();showIssue();return false;
 }
 function previewMode(on){
  modeAnchor=anchor();
  const toggle=$('#canvas-preview');
  toggle.setAttribute('aria-pressed',String(on));toggle.replaceChildren(icon(on?'edit':'eye'),el('span',{text:on?'Edit':'Preview'}));
  body.classList.toggle('previewing',on);
  if(narrow.matches)sidebar(false);
  if(!$('#fields').hidden)closePanel();
 }
 return {textInput:links.textInput,jump,sync,bind,picture,closePanel,panel,notify,beforeRefresh,afterRefresh,previewMode,canPreview};
}
