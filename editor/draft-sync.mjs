import {validate,validateLocalDraft} from '../lib/schema.mjs';
import {missingDraftAssets} from './storage.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const conflict=Symbol('conflict');

// Keep the original website copy with edited drafts, independently of the
// offline cache. An unchanged draft can point at its own content instead.
export function draftOrigin(portfolio,base){
 return {basedOn:same(portfolio,base)?'self':base};
}

export function restoreOrigin(stored,previous,live){
 const local=stored.portfolio;
 if(same(local,live)||stored.basedOn==='self')return local;
 if(Object.hasOwn(stored,'basedOn')){
  try{if(stored.basedOn&&!validate(stored.basedOn).length)return stored.basedOn;}catch{}
  return null;
 }
 // Older editors only recorded the last website download. It is evidence
 // of a clean draft only when the complete document matches.
 if(previous&&same(previous,local))return previous;
 return previous&&!same(previous,live)?null:live;
}

// Merge only independent changes. Never guess which of two edits wins.
// Unkeyed arrays (blocks, captions, links) are indivisible, as are text
// fields with link ranges that depend on their precise character offsets.
function reconcile(base,local,live){
 if(same(local,live)||same(base,local))return live;
 if(same(base,live))return local;
 if(![base,local,live].every(x=>x&&typeof x==='object'))return conflict;
 if([base,local,live].some(Array.isArray)){
  if(![base,local,live].every(items=>Array.isArray(items)&&items.every(x=>x?.id)))return conflict;
  const ids=items=>items.map(x=>x.id);
  if(!same(ids(base),ids(local)))return conflict;
  const old=new Map(base.map(x=>[x.id,x]));
  const edits=new Map(local.map(x=>[x.id,x]));
  const current=new Set(ids(live));
  for(const row of local)if(!current.has(row.id)&&!same(row,old.get(row.id)))return conflict;
  const result=live.map(row=>reconcile(old.get(row.id),edits.get(row.id),row));
  return result.includes(conflict)?conflict:result;
 }
 if(base.inlineLinks||local.inlineLinks||live.inlineLinks)return conflict;
 const result={};
 for(const key of new Set([...Object.keys(live),...Object.keys(local),...Object.keys(base)])){
  const next=reconcile(base[key],local[key],live[key]);
  if(next===conflict)return conflict;
  if(next!==undefined)result[key]=next;
 }
 return result;
}

export function draftReview(local,base,live,images){
 const missing=missingDraftAssets(local,live,images);
 const changed=!same(local,live)&&!same(base,live);
 if(!changed&&!missing.length)return null;
 let merged=null;
 if(changed&&base){
  const candidate=reconcile(base,local,live);
  if(candidate!==conflict&&!same(candidate,local)&&!same(candidate,live)&&
     !validateLocalDraft(candidate).length&&!missingDraftAssets(candidate,live,images).length){
   merged=structuredClone(candidate);
  }
 }
 return {missing,merged};
}

// Some pre-editor drafts still refer to retired gallery images. Offer an
// explicit, undoable cleanup only for static images, never lost user uploads.
export function withoutRetiredImages(local,missing){
 if(!missing.length||missing.some(path=>!/^assets\/images\/(?!upload-)[\w.-]+\.(webp|jpg|jpeg|png)$/.test(path)))return null;
 const copy=structuredClone(local);
 const retired=new Set(copy.media.filter(m=>missing.includes(m.src)).map(m=>m.id));
 const keep=image=>!retired.has(image.media);
 copy.media=copy.media.filter(m=>!retired.has(m.id));
 function clean(blocks){
  return blocks.filter(block=>{
   if(block.type==='figure')return keep(block.image);
   if(block.type==='gallery'){
    block.images=block.images.filter(keep);
    return block.images.length>0;
   }
   if(block.blocks)block.blocks=clean(block.blocks);
   return true;
  });
 }
 for(const section of copy.sections){
  if(section.blocks)section.blocks=clean(section.blocks);
  for(const entry of section.entries){
   entry.image=entry.image.filter(keep);
   for(const role of entry.roles)role.blocks=clean(role.blocks);
  }
 }
 return validateLocalDraft(copy).length?null:copy;
}
