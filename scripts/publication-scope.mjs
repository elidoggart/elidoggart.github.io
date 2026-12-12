import {execFileSync} from 'node:child_process';
import {readFileSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

import {onlyCopy} from '../lib/only-copy.mjs';
export {onlyCopy};
const content='content/portfolio.json';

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
