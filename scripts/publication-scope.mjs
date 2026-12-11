import {execFileSync} from 'node:child_process';
import {readFileSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const content='content/portfolio.json';
// Only prose may take the shorter route. Changing a link, an ID, array order
// or shape, a file reference, or any code still requires the full suite.
const copyFields=new Set(['name','title','intro','introduction','subtitle','text','caption','alt',
 'label','note','date','role','credit','profession','description','footer','degree','school','heading','suffix','resumeLabel','linkLabel','divider','placeholder']);

export function onlyCopy(before,after,field=''){
 if(before===after)return true;
 if(typeof before==='string'&&typeof after==='string')return copyFields.has(field);
 if(!before||!after||typeof before!=='object'||typeof after!=='object')return false;
 if(Array.isArray(before)!==Array.isArray(after))return false;
 const keys=Object.keys(before);
 return keys.length===Object.keys(after).length&&keys.every(key=>
  Object.hasOwn(after,key)&&onlyCopy(before[key],after[key],key));
}

export function textOnly(eventName,event,git){
 const base=eventName==='pull_request'?event.pull_request?.base?.sha:
  eventName==='push'?event.before:null;
 if(!/^[0-9a-f]{40}$/.test(base)||git('rev-parse','HEAD^1').trim()!==base)return false;
 if(git('diff','--name-status','--no-renames','-z',base,'HEAD','--')!=='M\0'+content+'\0')return false;
 const read=ref=>JSON.parse(git('show',ref+':'+content));
 return onlyCopy(read(base),read('HEAD'));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 let fast=false;
 try{
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4_000_000});
  fast=textOnly(process.env.GITHUB_EVENT_NAME,JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH)),git);
 }catch{console.log('Could not verify a text-only change. Running full validation.');}
 console.log(fast?'Only portfolio text changed.':'Using full validation.');
 appendFileSync(process.env.GITHUB_OUTPUT,'text_only='+fast+'\n');
}
