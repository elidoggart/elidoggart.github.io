import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
import {createRemote} from '../editor/remote.mjs';
const original=JSON.parse(await fs.readFile('tests/fixtures/editor-content.json')).portfolio;
const resumeBytes=await fs.readFile(original.site.resume);
const cfg={enabled:true,repository:'elidoggart/elidoggart.github.io',branch:'main',repositoryId:1,allowedUserId:2,editorOrigin:'https://editor.test',authOrigin:'https://auth.test',requiredCheck:'validate'};
const main='1'.repeat(40),head='2'.repeat(40),blobSHA='3'.repeat(40),root='/repos/'+cfg.repository;
const encoded=bytes=>({encoding:'base64',size:bytes.length,content:Buffer.from(bytes).toString('base64')});
const json=value=>new Response(JSON.stringify(value));
const pr={number:7,state:'open',head:{ref:'cms/portfolio/portfolio-aabbcc',sha:head,repo:{id:1}},base:{ref:'main',repo:{id:1}},mergeable:true,mergeable_state:'clean'};
async function session(t,{data=original,draft=false,handle=()=>{},...options}={}){
 const previousBitmap=globalThis.createImageBitmap;
 globalThis.createImageBitmap=async blob=>{const m=await sharp(Buffer.from(await blob.arrayBuffer())).metadata();return {width:m.width,height:m.height,close(){}};};
 t.after(()=>{if(previousBitmap)globalThis.createImageBitmap=previousBitmap;else delete globalThis.createImageBitmap;});
 const calls=[];
 const fetcher=async(url,opts={})=>{
  const u=new URL(url),p=u.pathname.slice(root.length);calls.push({url:u,method:opts.method||'GET',body:opts.body});
  const result=await handle(u,opts,p);if(result!==undefined)return result;
  if(u.pathname==='/user')return json({id:2});
  if(u.pathname==='/repositories/1')return json({id:1,full_name:cfg.repository,private:false,permissions:{push:true}});
  if(p==='/branches/main')return json({commit:{sha:main}});
  if(p==='/pulls')return json(draft?[pr]:[]);
  if(p==='/contents/'+original.site.resume)return json(encoded(resumeBytes));
   // Serve existing editor uploads as fixtures; test-specific handlers run first.
   if(p.startsWith('/contents/assets/images/'))return json(encoded(await fs.readFile(p.slice('/contents/'.length))));
  if(p==='/contents/content/portfolio.json')return json(encoded(Buffer.from(JSON.stringify({portfolio:data}))));
  if(p.startsWith('/compare/'))return json({behind_by:0});
  if(p.endsWith('/check-runs'))return json({check_runs:[{name:'validate',app:{slug:'github-actions'},head_sha:head,status:'completed',conclusion:'success'}]});
  if(p==='/pulls/7')return json(pr);
  if(p==='/pulls/7/files')return json([{filename:'content/portfolio.json',status:'modified'}]);
  throw Error('Unexpected mock request '+p);
 };
 const remote=createRemote(cfg,{apiFactory:()=>({}),fetcher,...options});t.after(()=>remote.end());
 const state=await remote.connect({token:'test-only',expiresAt:Date.now()+3600000});remote.adopt(state);return {remote,calls};
}
test('reload permitted images above GitHub Contents inline limit via blob API',async t=>{
 const bytes=await sharp(crypto.randomBytes(800*600*3),{raw:{width:800,height:600,channels:3}}).png().toBuffer();assert.ok(bytes.length>1_000_000&&bytes.length<2_000_000);
 const id='upload-'+crypto.createHash('sha256').update(bytes).digest('hex').slice(0,20),src='assets/images/'+id+'.png',data=structuredClone(original);data.media.push({id,src,width:800,height:600});
 globalThis.createImageBitmap=async blob=>{const m=await sharp(Buffer.from(await blob.arrayBuffer())).metadata();return {width:m.width,height:m.height,close(){}};};t.after(()=>delete globalThis.createImageBitmap);
 const {remote,calls}=await session(t,{data,handle:(u,o,p)=>p==='/contents/'+src?json({encoding:'none',size:bytes.length,sha:blobSHA}):p==='/git/blobs/'+blobSHA?json(encoded(bytes)):undefined});
 assert.deepEqual(Buffer.from(await (await remote.media(data,main)).get(src).arrayBuffer()),bytes);assert.ok(calls.some(c=>c.url.pathname.endsWith('/git/blobs/'+blobSHA)));
});
test('load content between 1 and 2 MB using blob fallback',async t=>{
 const bytes=Buffer.from(JSON.stringify({portfolio:original})+' '.repeat(1_100_000));
 const {remote}=await session(t,{handle:(u,o,p)=>p==='/contents/content/portfolio.json'?json({encoding:'none',size:bytes.length,sha:blobSHA}):p==='/git/blobs/'+blobSHA?json(encoded(bytes)):undefined});
 assert.deepEqual((await remote.snapshot()).published,original);
});
test('oversized content is blocked before GitHub write operations',async t=>{
 const data=structuredClone(original);for(let i=0;i<180;i++)data.sections[0].entries[0].roles[0].blocks.push({type:'text',text:'x'.repeat(10000),style:'body'});
 // Spread blocks across roles to stay within the schema's per-list limit.
 const blocks=data.sections[0].entries[0].roles[0].blocks.splice(0);data.sections[0].entries[0].roles=[];
 for(let i=0;i<blocks.length;i+=90)data.sections[0].entries[0].roles.push({id:'stress-role-'+i,label:'',role:'',date:'',blocks:blocks.slice(i,i+90)});
 while(Buffer.byteLength(JSON.stringify({portfolio:data},null,2))<=2_000_000)data.sections[0].entries[0].roles.at(-1).blocks.push({type:'text',text:'x'.repeat(1000),style:'body'});
 assert.ok(Buffer.byteLength(JSON.stringify(data))<2_000_000);
 const {remote,calls}=await session(t);await assert.rejects(remote.saveDraft(data),/2 MB/);assert.ok(calls.every(c=>c.method==='GET'));
});
test('review paginates drafts with at least 100 changed files',async t=>{
 const files=Array.from({length:100},(_,i)=>({filename:'assets/documents/resume-'+i.toString(16).padStart(20,'0')+'.pdf',status:'added'}));
 const {remote,calls}=await session(t,{draft:true,handle:(u,o,p)=>p==='/pulls/7/files'?json(u.searchParams.get('page')==='2'?[{filename:'content/portfolio.json',status:'modified'}]:files):undefined});
 assert.equal((await remote.review(original)).head,head);assert.ok(calls.some(c=>c.url.searchParams.get('page')==='2'));
});
test('existing drafts check immediately and then every two minutes for up to twelve minutes',async t=>{
 const pauses=[];let time=Date.now();
 const {remote,calls}=await session(t,{draft:true,now:()=>time,pause:async ms=>{time+=ms;pauses.push(ms);},handle:(u,o,p)=>{
  if(p.endsWith('/check-runs'))return json({check_runs:[]});
 }});
 await assert.rejects(remote.review(original,{wait:true}),err=>err.pending===true);
 assert.deepEqual(pauses,Array(6).fill(120000));
 assert.equal(calls.filter(c=>c.url.pathname.endsWith('/check-runs')).length,7);
 assert.ok(calls.every(c=>c.method==='GET'));
});
test('fresh changes wait before reading checks, with shorter waits for prose and an immediate final recheck',async t=>{
 for(const [quick,delay] of [[true,90000],[false,300000]]){
  const edited=structuredClone(original);
  if(quick)edited.site.name+=' update';else edited.sections.reverse();
  const events=[];
  let count=0;
  const {remote}=await session(t,{draft:true,handle:(u,o,p)=>{
   if(p==='/contents/content/portfolio.json'&&u.searchParams.get('ref')===head)
    return json(encoded(Buffer.from(JSON.stringify({portfolio:edited}))));
   if(p.endsWith('/check-runs')){
    events.push('read');
    if(!count++)return json({check_runs:[]});
   }
  }});
  const waitForCheck=async ms=>events.push(ms);
  await remote.review(edited,{wait:true,fresh:true,waitForCheck});
  assert.deepEqual(events,[delay,'read',120000,'read']);
  await remote.review(edited,{waitForCheck});
  assert.equal(events.at(-1),'read');assert.equal(events.length,5);
 }
});
test('a fresh exact live revision confirms publication without any GitHub status requests',async t=>{
 let revision=main;
 const {remote,calls}=await session(t,{handle:(u,o)=>{
  if(u.pathname==='/build.json'){
   assert.equal(u.origin,cfg.editorOrigin);
   assert.equal(o.credentials,'omit');
   assert.equal(o.cache,'no-store');
   assert.ok(!o.headers?.Authorization);
   return json({revision});
  }
 }});
 calls.length=0;
 assert.equal((await remote.deployment(head,{checkGitHub:false})).state,'pending');
 revision=head;
 assert.equal((await remote.deployment(head)).state,'success');
 assert.deepEqual(calls.map(c=>c.url.pathname),['/build.json','/build.json']);
});
test('rate-limited GitHub fallback leaves the live check usable and records when to retry',async t=>{
 const reset=Math.ceil(Date.now()/1000)+1800;
 let revision=main,lookups=0;
 const {remote}=await session(t,{handle:(u,o,p)=>{
  if(u.pathname==='/build.json')return json({revision});
  if(p==='/deployments'){
   lookups++;
   return new Response('',{status:429,headers:{'x-ratelimit-reset':String(reset)}});
  }
 }});
 assert.deepEqual(await remote.deployment(head),{state:'pending',retryAt:reset*1000});
 revision=head;
 assert.equal((await remote.deployment(head,{checkGitHub:false})).state,'success');
 assert.equal(lookups,1);
});
test('GitHub cannot override a different live revision but can report a failed build',async t=>{
 let state='success';
 const {remote}=await session(t,{handle:(u,o,p)=>{
  if(u.pathname==='/build.json')return json({revision:main});
  if(p==='/deployments')return json([{sha:head,environment:'github-pages',id:7}]);
  if(p==='/deployments/7/statuses')return json([{state}]);
 }});
 assert.equal((await remote.deployment(head)).state,'pending');
 state='failure';
 assert.equal((await remote.deployment(head)).state,'failure');
});
test('review waits for an unstable PR to become clean after validation succeeds',async t=>{
 let readinessReads=0;const pauses=[];
 const {remote,calls}=await session(t,{draft:true,pause:async ms=>pauses.push(ms),handle:(u,o,p)=>{
  if(p==='/pulls/7')return json({...pr,mergeable_state:++readinessReads<3?'unstable':'clean'});
 }});
 assert.equal((await remote.review(original,{wait:true})).head,head);
 assert.equal(readinessReads,3);assert.deepEqual(pauses,[15000,15000]);assert.ok(calls.every(c=>c.method==='GET'));
});
test('persistently unstable readiness exhausts the existing retry budget without accepting publication',async t=>{
 let readinessReads=0;const pauses=[];
 const {remote,calls}=await session(t,{draft:true,pause:async ms=>pauses.push(ms),handle:(u,o,p)=>{
  if(p==='/pulls/7'){readinessReads++;return json({...pr,mergeable_state:'unstable'});}
 }});
 await assert.rejects(remote.review(original,{wait:true}),/not ready to merge this draft \(unstable\)/);
 assert.equal(readinessReads,3);assert.deepEqual(pauses,[15000,15000]);assert.ok(calls.every(c=>c.method==='GET'));
});
test('conflicting and blocked PRs are rejected without readiness retries',async t=>{
 for(const [state,mergeable] of [['dirty',false],['blocked',true],['unstable',false]]){
  let readinessReads=0;const pauses=[];
  const {remote,calls}=await session(t,{draft:true,pause:async ms=>pauses.push(ms),handle:(u,o,p)=>{
   if(p==='/pulls/7'){readinessReads++;return json({...pr,mergeable,mergeable_state:state});}
  }});
  await assert.rejects(remote.review(original,{wait:true}),new RegExp('not ready to merge this draft \\('+state+'\\)'));
  assert.equal(readinessReads,1);assert.deepEqual(pauses,[]);assert.ok(calls.every(c=>c.method==='GET'));remote.end();
 }
});
test('failed validation stops review before polling PR readiness',async t=>{
 const pauses=[];
 const {remote,calls}=await session(t,{draft:true,pause:async ms=>pauses.push(ms),handle:(u,o,p)=>{
  if(p.endsWith('/check-runs'))return json({check_runs:[{name:'validate',app:{slug:'github-actions'},head_sha:head,status:'completed',conclusion:'failure'}]});
 }});
 await assert.rejects(remote.review(original,{wait:true}),/validation check did not pass \(failure\)/);
 assert.deepEqual(pauses,[]);assert.ok(calls.every(c=>c.method==='GET'&&!c.url.pathname.endsWith('/pulls/7')));
});
test('publication rechecks readiness and rejects newly unstable checks without waiting or merging',async t=>{
 let unstable=false;const pauses=[];
 const {remote,calls}=await session(t,{draft:true,pause:async ms=>pauses.push(ms),handle:(u,o,p)=>{
  if(p==='/pulls/7')return json({...pr,mergeable_state:unstable?'unstable':'clean'});
 }});
 const reviewed=await remote.review(original);unstable=true;
 await assert.rejects(remote.publish(original,reviewed),/not ready to merge this draft \(unstable\)/);
 assert.deepEqual(pauses,[]);assert.ok(calls.every(c=>c.method==='GET'));
});
test('timed-out reads terminate and release session for retry',async t=>{
 let hang=false;
 const {remote}=await session(t,{requestTimeout:10,readRetries:0,handle:async(u,o,p)=>{if(hang&&p==='/branches/main')return new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(o.signal.reason),{once:true}));}});
 hang=true;await assert.rejects(remote.snapshot(),/timed out/i);hang=false;assert.equal((await remote.snapshot()).publishedHead,main);
});
test('transient reads retry but an ambiguous merge is never replayed',async t=>{
 let reads=0,writes=0;
 const {remote}=await session(t,{draft:true,pause:async()=>{},handle:(u,o,p)=>{
  if(p==='/branches/main'&&++reads===1)return new Response('{}',{status:503});
  if(p==='/pulls/7/merge'){writes++;throw new TypeError('network interrupted');}
 }});
 const reviewed=await remote.review(original);await assert.rejects(remote.publish(original,reviewed),/may have reached GitHub/);assert.equal(writes,1);assert.ok(reads>=2);
});
test('saved draft remains usable if its cosmetic label update fails',async t=>{
 let revision=head,writes=0;
 const api={uploadBlob:async()=>{},updateTree:async()=>({}),commit:async()=>({sha:'4'.repeat(40)}),patchBranch:async()=>{writes++;revision=String(writes+3).repeat(40);},setPullRequestStatus:async()=>{throw Error('label denied');}};
 const {remote}=await session(t,{draft:true,apiFactory:()=>api,handle:(u,o,p)=>p==='/pulls'?json([{...pr,head:{...pr.head,sha:revision}}]):undefined});
 const first=await remote.saveDraft(original);assert.match(first.warning,/Draft saved/);await remote.saveDraft(original);assert.equal(writes,2);
});
test('unapproved files on a later review page still block publication',async t=>{
 const first=Array.from({length:100},(_,i)=>({filename:'assets/documents/resume-'+i.toString(16).padStart(20,'0')+'.pdf',status:'added'}));
 const {remote}=await session(t,{draft:true,handle:(u,o,p)=>p==='/pulls/7/files'?json(u.searchParams.get('page')==='2'?[{filename:'app.js',status:'modified'}]:first):undefined});
 await assert.rejects(remote.review(original),/outside the approved/);
});
test('large-file fallback does not bypass size or content hash checks',async t=>{
 const data=structuredClone(original),src='assets/images/upload-'+'a'.repeat(20)+'.png';data.media.push({id:'upload-'+'a'.repeat(20),src,width:2,height:2});
 const {remote}=await session(t,{handle:(u,o,p)=>p==='/contents/'+src?json({encoding:'none',size:1_100_000,sha:blobSHA}):p==='/git/blobs/'+blobSHA?json(encoded(Buffer.alloc(2_000_001))):undefined});
 await assert.rejects(remote.media(data,main),/Invalid uploaded image|allowed size/);
});

test('a saved draft is verified after stale GitHub reads without repeating the write',async t=>{
 const next=structuredClone(original);next.site.name='Delayed saved draft';let changed=false,reads=0,writes=0;
 const api={uploadBlob:async()=>{},updateTree:async()=>({}),commit:async()=>({sha:'4'.repeat(40)}),patchBranch:async()=>{changed=true;writes++;},setPullRequestStatus:async()=>{}};
 const {remote}=await session(t,{draft:true,apiFactory:()=>api,pause:async()=>{},handle:(u,o,p)=>{
  if(p==='/pulls'&&changed)return json([{...pr,head:{...pr.head,sha:++reads>=3?'4'.repeat(40):head}}]);
  if(p==='/contents/content/portfolio.json')return json(encoded(Buffer.from(JSON.stringify({portfolio:u.searchParams.get('ref')==='4'.repeat(40)?next:original}))));
 }});
 const saved=await remote.saveDraft(next);assert.equal(saved.head,'4'.repeat(40));assert.equal(saved.data.site.name,next.site.name);assert.equal(writes,1);assert.equal(reads,3);
});
test('unconfirmed save blocks another write until an explicit snapshot reconciliation',async t=>{
 const next=structuredClone(original);next.site.name='Unconfirmed';let writes=0;
 const api={uploadBlob:async()=>{},updateTree:async()=>({}),commit:async()=>({sha:'4'.repeat(40)}),patchBranch:async()=>{writes++;},setPullRequestStatus:async()=>{}};
 const {remote}=await session(t,{draft:true,apiFactory:()=>api,pause:async()=>{}});
 await assert.rejects(remote.saveDraft(next),/has not confirmed/);await assert.rejects(remote.saveDraft(next),/last save could not be confirmed/);assert.equal(writes,1);
 remote.adopt(await remote.snapshot());await assert.rejects(remote.saveDraft(next),/has not confirmed/);assert.equal(writes,2);
});
test('lost merge reply is reconciled from the exact reviewed PR and merged content, without remerging',async t=>{
 let writes=0,merged=false;
 const {remote}=await session(t,{draft:true,pause:async()=>{},handle:(u,o,p)=>{
  if(p==='/pulls/7/merge'){writes++;merged=true;throw new TypeError('reply lost');}
  if(p==='/pulls/7'&&merged)return json({...pr,state:'closed',merged:true,merge_commit_sha:'4'.repeat(40)});
 }});
 const reviewed=await remote.review(original);const result=await remote.publish(original,reviewed);assert.equal(result.sha,'4'.repeat(40));assert.equal(writes,1);
});
test('an uncertain merge never accepts a different PR head or different merged content',async t=>{
 for(const wrong of ['head','content']){
  let merged=false,writes=0;const different=structuredClone(original);different.site.name='Different changes';
  const {remote}=await session(t,{draft:true,pause:async()=>{},handle:(u,o,p)=>{
   if(p==='/pulls/7/merge'){merged=true;writes++;throw new TypeError('reply lost');}
   if(p==='/pulls/7'&&merged)return json({...pr,head:{...pr.head,sha:wrong==='head'?'5'.repeat(40):head},merged:true,merge_commit_sha:'4'.repeat(40)});
   if(p==='/contents/content/portfolio.json'&&u.searchParams.get('ref')==='4'.repeat(40))return json(encoded(Buffer.from(JSON.stringify({portfolio:different}))));
  }});
  const reviewed=await remote.review(original);await assert.rejects(remote.publish(original,reviewed),/may have reached GitHub/);assert.equal(writes,1);remote.end();
 }
});
