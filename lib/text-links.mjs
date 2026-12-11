// Text stays plain. Each link belongs to its text owner and follows it when moved.
export function safeTextURL(value){
 if(typeof value!=='string'||!value||value.length>2048||/[\s\\<>\u0000-\u001f\u007f]/.test(value))return false;
 if(/^mailto:[^?@]+@[^?@]+(?:\?.*)?$/i.test(value))return !/%0[ad]/i.test(value);
 if(/^tel:\+?[\d().-]+$/i.test(value))return true;
 if(/^https:\/\//i.test(value)){
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname;}catch{return false;}
 }
 return /^(?:\/(?!\/)|#|\.{1,2}\/|[a-zA-Z0-9_-]+\/)/.test(value)&&!value.startsWith('//');
}
export function fieldText(owner,field){
 const item=field.match(/^items\[(\d+)\]$/);
 return item?owner.items?.[+item[1]]:owner[field];
}
export function linksFor(owner,field){
 return (owner.inlineLinks||[]).filter(link=>link.field===field).sort((a,b)=>a.start-b.start);
}
export function isLinkLine(owner){
 const links=linksFor(owner,'text');
 if(!links.length||owner.style!=='body')return false;
 let offset=0;
 for(const link of links){
  if(owner.text.slice(offset,link.start).trim())return false;
  offset=link.end;
 }
 return !owner.text.slice(offset).trim();
}
export function setLinks(owner,field,links){
 const others=(owner.inlineLinks||[]).filter(link=>link.field!==field);
 if(links.length||others.length)owner.inlineLinks=others.concat(links);
 else delete owner.inlineLinks;
}
// Map the unchanged portions around a text edit. This works in the inspector
// as well as the canvas, including when a user pastes over existing links.
export function adjustLinks(owner,field,before,after,edit){
 if(!owner?.inlineLinks||before===after||typeof before!=='string'||typeof after!=='string')return;
 const links=linksFor(owner,field);if(!links.length)return;
 let left=0,tail=0;
 const delta=after.length-before.length;
 if(edit&&before.slice(0,edit.start)===after.slice(0,edit.start)&&edit.end+delta>=edit.start&&before.slice(edit.end)===after.slice(edit.end+delta)){
  left=edit.start;tail=before.length-edit.end;
 }else{
  while(left<Math.min(before.length,after.length)&&before[left]===after[left])left++;
  while(tail<Math.min(before.length,after.length)-left&&before.at(-1-tail)===after.at(-1-tail))tail++;
 }
 const right=before.length-tail;
 const kept=[];
 for(const link of links){
  let {start,end}=link;
  if(end<=left){kept.push(link);continue;}
  if(start>=right){start+=delta;end+=delta;}
  else if(start<=left&&end>=right){end+=delta;}
  else if(start<left)end=left;
  else if(end>right){start=right+delta;end+=delta;}
  else continue;
  if(end>start&&after.slice(start,end).trim())kept.push({...link,start,end});
 }
 setLinks(owner,field,kept);
}
export function reindexLinks(owner,from,to){
 if(!owner?.inlineLinks)return;
 owner.inlineLinks=owner.inlineLinks.filter(link=>{
  const match=link.field.match(/^items\[(\d+)\]$/);if(!match)return true;
  const i=Number(match[1]);
  if(i===from&&to==null)return false;
  const next=to==null?(i>from?i-1:i):i===from?to:i===to?from:i;
  link.field='items['+next+']';return true;
 });
 if(!owner.inlineLinks.length)delete owner.inlineLinks;
}
