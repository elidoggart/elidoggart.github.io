import {element} from './form.mjs';
const key='portfolio-pending-publication';
const minute=60000;

export function createPublishProgress({anchor,checkDeployment,interval=minute,maxWait=10*minute,storage,activityURL}){
 if(storage===undefined)try{storage=sessionStorage;}catch{}
 const title=element('strong'),message=element('p'),steps=element('ol',{'aria-label':'Publishing stages'});
 const retry=element('button',{text:'Check again',type:'button',hidden:true});
 const countdown=element('span',{role:'timer','aria-live':'off',hidden:true});
 const checkNow=element('button',{text:'Check now',type:'button',hidden:true});
 const link=element('a',{href:new URL('../',location.href).href,target:'_blank',rel:'noopener',text:'Open live website',hidden:true});
 const activity=element('a',{href:activityURL||'https://github.com/elidoggart/elidoggart.github.io/actions',target:'_blank',rel:'noopener',text:'View deployment in GitHub',hidden:true});
 const items=['Check draft','Publish draft','Update website','Live'].map(text=>element('li',{text}));
 steps.append(...items);
 const panel=element('section',{class:'publish-progress',hidden:true,'aria-label':'Publication progress'},
  element('div',{role:'status','aria-live':'polite','aria-atomic':'true'},title,message),steps,
  element('div',{class:'publish-progress-actions'},countdown,checkNow,retry,link,activity));
 anchor.after(panel);
 let timer,tick,cancelWait,pending=null,checking=null,generation=0,failed=false;
 function clearWait(){
  clearTimeout(timer);clearInterval(tick);
  countdown.hidden=checkNow.hidden=true;
  checkNow.onclick=null;
  if(cancelWait){cancelWait();cancelWait=null;}
 }
 function show(stage,heading,detail,error=false){
  clearWait();
  panel.hidden=false;panel.classList.toggle('error',error);
  title.textContent=heading;message.textContent=detail;
  items.forEach((item,i)=>{
   item.classList.toggle('complete',i<stage);item.classList.toggle('current',i===stage);
   if(i===stage)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  });
  retry.hidden=true;link.hidden=stage!==4;activity.hidden=stage!==2;
 }
 function remember(){
  try{if(pending)storage.setItem(key,JSON.stringify(pending));else storage.removeItem(key);}catch{}
 }
 function stop(){clearWait();generation++;}
 // Only the text changes every second. The timeout and button share one
 // callback, so a manual check always replaces the scheduled check.
 function schedule(delay,run){
  const due=Date.now()+delay;
  const display=()=>{
   const seconds=Math.max(0,Math.ceil((due-Date.now())/1000));
   countdown.textContent='Next check in '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  };
  function finish(){
   if(checkNow.onclick!==finish)return;
   cancelWait=null;clearWait();run();
  }
  display();countdown.hidden=checkNow.hidden=false;
  checkNow.onclick=finish;
  tick=setInterval(display,1000);
  timer=setTimeout(finish,delay);
 }
 function waitForCheck(delay,phase){
  const detail=phase==='sync'?'GitHub is updating your draft with the latest website changes.':
   phase==='readiness'?'Validation passed. Waiting for GitHub to finish the remaining checks.':
   'GitHub is testing the draft. Checking early won’t publish it.';
  show(0,'Checking your draft…',detail);
  return new Promise((resolve,reject)=>{
   cancelWait=()=>reject(Error('Draft check cancelled.'));
   schedule(delay,()=>{message.textContent='Checking GitHub…';resolve();});
  });
 }
 function waitForSite(delay,unavailable=false){
  const remaining=maxWait-(Date.now()-pending.started);
  if(remaining<=0){
   // A previous deployment can be superseded while this tab is closed.
   // Keep manual verification available without blocking the next edit.
   failed=true;
   show(2,'Taking longer than usual','Your draft is published. Check again to confirm the live version. You don’t need to publish twice.');
   retry.hidden=false;
   return;
  }
  const detail=unavailable?'The live site couldn’t be reached. We’ll try again automatically.':'The website usually updates in about a minute.';
  show(2,'Updating your website…','Your draft is published. '+detail);
  const wait=Math.min(delay,remaining);
  pending.nextCheck=Date.now()+wait;remember();
  schedule(wait,refresh);
 }
 async function refresh(){
  if(!pending||checking===generation)return;
  const run=generation;checking=run;
  show(2,'Updating your website…','Checking the live website for your changes.');
  try{
   // Preserve the GitHub cooldown across manual checks and reloads.
   const now=Date.now(),checkGitHub=now>=(pending.nextGitHub??pending.started+2*minute);
   if(checkGitHub){pending.nextGitHub=now+3*minute;remember();}
   const result=await checkDeployment(pending.sha,{checkGitHub});
   if(run!==generation)return;
   if(result.retryAt>pending.nextGitHub){pending.nextGitHub=result.retryAt;remember();}
   if(result.state==='success'){
    show(4,'Your changes are live','The website has finished updating. Open the live website to see your changes.');
    pending=null;remember();return;
   }
   if(['failure','error','inactive'].includes(result.state)){
    failed=true;
    show(2,'Website update needs attention','Your draft was published, but the website update did not finish successfully. Check the deployment in GitHub, then try Check again.',true);
    retry.hidden=false;return;
   }
   failed=false;waitForSite(interval,result.state==='unavailable');
  }catch{
   if(run!==generation)return;
   show(2,'Unable to check the website update','Your draft is published. Check again to see whether it is live.',true);
   retry.hidden=false;
  }finally{if(checking===run)checking=null;}
 }
 retry.onclick=()=>{if(pending){pending.started=Date.now();remember();}return refresh();};
 return {
  note(heading,detail){show(0,heading,detail);},
  cancel(){stop();panel.hidden=true;},
  review(){stop();pending=null;failed=false;remember();show(0,'Checking your draft…','Checking the files in your saved draft.');},
  waitForCheck,
  ready(){show(1,'Ready to publish','Your draft passed validation. Click Publish now in the confirmation window to update your website.');},
  merging(){show(1,'Publishing your draft…','Sending the reviewed draft to GitHub. Please wait until publishing finishes.');},
  error(detail){show(0,'Publication could not continue',detail,true);},
  start(sha,{justMerged=false}={}){
   stop();failed=false;pending={sha,started:Date.now()};remember();
   if(justMerged)return waitForSite(90000);
   return refresh();
  },
  resume(){
   try{
    const saved=JSON.parse(storage.getItem(key));
    if(/^[a-f0-9]{40}$/.test(saved?.sha)&&Number.isFinite(saved.started)){
     pending=saved;
     const left=saved.nextCheck-Date.now();
     if(left>0&&left<=90000)return waitForSite(left);
     return refresh();
    }
   }catch{}
  },
  refresh,
  isPending:()=>!!pending&&!failed,
  destroy(){stop();panel.remove();}
 };
}
