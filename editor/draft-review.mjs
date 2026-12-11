import {element} from './form.mjs';
import {withoutRetiredImages} from './draft-sync.mjs';

export function reviewOptions({missing,merged},local){
 return new Promise(resolve=>{
  const dialog=element('dialog',{class:'draft-review','aria-labelledby':'review-title'});
  const actions=element('div',{class:'review-actions'});
  let choice;
  const option=(label,portfolio,primary=false)=>{
   actions.append(element('button',{type:'button',class:primary?'primary':'',text:label,
    onclick:()=>{choice=portfolio;dialog.close();}}));
  };
  dialog.append(element('h2',{id:'review-title',text:missing.length?'This draft has missing files':'Your website has changed'}),
   element('p',{text:'Choose a version to review. Your current draft stays available in Undo and a recovery copy. Nothing will be published.'}));
  if(missing.length){
   dialog.append(element('p',{text:'These files are missing from the live version and this browser.'}),
    element('ul',{},...missing.slice(0,5).map(src=>element('li',{text:src.split('/').pop()}))));
   if(missing.length>5)dialog.append(element('p',{text:'And '+(missing.length-5)+' more.'}));
  }
  if(merged){
   dialog.append(element('p',{text:'Your edits and the website changes are in different places. You can combine them and check the result.'}));
   option('Combine edits',merged,true);
  }
  option('Use live version','live',!merged);
  const cleaned=merged?null:withoutRetiredImages(local,missing);
  if(cleaned){
   dialog.append(element('p',{text:'Removing old images also removes their captions. All other draft edits stay, including any older wording.'}));
   option('Remove old images',cleaned);
  }else if(!missing.length){
   option('Use my draft',local);
  }else if(!merged){
   dialog.append(element('p',{text:'To keep these files, continue editing and restore a full backup or load the saved GitHub draft.'}));
  }
  option('Keep editing');
  dialog.append(actions);
  dialog.addEventListener('close',()=>{dialog.remove();resolve(choice);},{once:true});
  document.body.append(dialog);
  dialog.showModal();
 });
}
