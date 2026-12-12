import {prepareResume} from '../lib/pdf.mjs';
import {element,mountForm} from './form.mjs';
import {schema} from '../lib/schema.mjs';
export function resumeForm(root,{friendly=false,site,url,onAccept,onChange,status,setBusy}){
 root.append(element('p',{class:'help',text:'Upload the PDF exported from your LaTeX editor or word processor. Review it, add it to your draft, then Save Draft and Publish when ready. GitHub drafts and published PDFs are public.'}));
 root.append(element('p',{},element('a',{href:url(site.resume),target:'_blank',rel:'noopener',text:'Review current resume PDF'})));
 root.append(element('p',{class:'help',text:'Current download: '+site.resumeFilename}));
 const input=element('input',{type:'file',accept:'.pdf,application/pdf','aria-label':'Upload resume PDF'});
 root.append(element('label',{class:'field'},element('span',{text:'Upload resume PDF'}),input),element('p',{class:'help',text:'PDF only · up to 5 MB · 1–20 pages · no password, scripts, attachments, or forms. Your current PDF stays available until a replacement is published.'}));
 const settings=element('div');root.append(settings);mountForm(settings,{data:site,def:{type:'object',properties:{resumeFilename:schema.$defs.portfolio.properties.site.properties.resumeFilename,resumeLabel:schema.$defs.portfolio.properties.site.properties.resumeLabel}},path:'portfolio.site',onChange,friendly});
 pdfUpload({label:'Upload resume PDF',title:'Review replacement resume',onAccept,status,setBusy,input});
}

// Reuse the reviewed, bounded PDF upload flow for certificates and reports.
export function pdfUpload({label='Upload PDF',title='Review PDF',nameLink=false,onAccept,status,setBusy,input}){
 input ||= element('input',{type:'file',accept:'.pdf,application/pdf','aria-label':label});
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;input.disabled=true;setBusy(true);let dialog;
  const reset=()=>{input.value='';input.disabled=false;};
  try{
   const candidate=await prepareResume(file);
   // Navigation or Undo can replace the field during decoding. Its callback
   // would then edit a detached resource instead of the current draft.
   if(!input.isConnected)return;
   const preview=URL.createObjectURL(candidate.blob),accept=element('button',{class:'primary',text:'Use this PDF in draft'}),cancel=element('button',{text:'Cancel'});let accepting=false;
   dialog=element('dialog',{'aria-labelledby':'resume-review-title'});
   dialog.append(element('h2',{id:'resume-review-title',text:title}),element('p',{text:candidate.filename+' · '+candidate.pages+' '+(candidate.pages===1?'page':'pages')+' · '+Math.ceil(candidate.blob.size/1024)+' KB'}),element('p',{},element('a',{href:preview,target:'_blank',rel:'noopener',text:'Open PDF preview'})));
   let linkText;
   if(nameLink){
    dialog.className='link-dialog pdf-insert';
    linkText=element('input',{type:'text',required:true,maxlength:500,value:file.name.replace(/\.pdf$/i,'').replace(/[-_]+/g,' ')});
    linkText.oninput=()=>{accept.disabled=!linkText.value.trim();};
    dialog.append(element('label',{class:'field'},element('span',{text:'Link text'}),linkText),
     element('p',{class:'help',text:'Visitors can read and download this document. GitHub drafts and published PDFs are public.'}),
     element('div',{class:'link-actions'},accept,cancel));
   }else dialog.append(element('p',{text:'Check the PDF before using it. This changes the draft only. Save Draft and Publish remain separate steps.'}),accept,cancel);
   cancel.onclick=()=>dialog.close();dialog.addEventListener('close',()=>{URL.revokeObjectURL(preview);dialog.remove();reset();},{once:true});
   dialog.addEventListener('cancel',event=>{if(accepting)event.preventDefault();});
   accept.onclick=async()=>{
    accepting=true;accept.disabled=true;cancel.disabled=true;if(linkText)linkText.disabled=true;
    dialog.setAttribute('aria-busy','true');setBusy(true);
    try{await onAccept(candidate,linkText?.value.trim());dialog.close();}
    catch(e){
     status(e.message,true);accept.disabled=false;cancel.disabled=false;
     if(linkText){linkText.disabled=false;dialog.querySelector('.help').textContent=e.message;}
    }finally{accepting=false;dialog.removeAttribute('aria-busy');setBusy(false);}
   };
   document.body.append(dialog);dialog.showModal();
   if(linkText){linkText.focus();linkText.select();}else cancel.focus();
  }catch(e){if(input.isConnected)status(e.message,true);}finally{if(!dialog?.open)reset();setBusy(false);}
 };
 return input;
}
