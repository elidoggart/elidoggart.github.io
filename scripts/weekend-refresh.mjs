// Pages builds run in a clean checkout. Carry the last successful check
// forward across unrelated deployments, without committing generated data.
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {readTerrain} from './weekend-lifts.mjs';
import {readReports} from './weekend-reports.mjs';
import {currentStatus,newerStatus} from '../tools/weekend/lib/terrain.mjs';
import {recentReport,reports} from '../tools/weekend/lib/snow.mjs';
import snapshot from '../tools/weekend/lib/open.json' with {type:'json'};
import snowfall from '../tools/weekend/reports.json' with {type:'json'};

async function published(file){
  const res=await fetch('https://www.elidoggart.com/tools/weekend/'+file,{signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw Error(file+' returned '+res.status);
  return res.json();
}

export async function refreshSkiData({previous=published,terrain=readTerrain,snow=()=>readReports({channel:'chrome'}),
  scheduled=false,warn=console.warn}={}){
  async function optional(read){
    try{return await read()}catch(error){warn('::warning::Ski report: '+error.message)}
  }
  const [last,totals]=await Promise.all(['open.json','reports.json'].map(file=>optional(()=>previous(file))));
  let status=newerStatus(snapshot,last);
  const refresh=scheduled||status!==last||Date.now()-Date.parse(status.checked)>=8*3600000;
  if(refresh){
    const next=await optional(terrain);
    if(next?.missing)warn('::warning::Missing ski regions: '+next.missing.join(', '));
    status=newerStatus(status,next);
  }
  // Use the dates on the individual resorts' snow tables, independently
  // of the regional trail and lift counts.
  const readings={};
  for(const source of [snowfall,totals,refresh&&await optional(snow)]){
    for(const name of Object.keys(reports)){
      const entry=source?.[name];
      if(recentReport(entry)&&(!readings[name]||Date.parse(entry.asOf)>Date.parse(readings[name].asOf)))
        readings[name]=entry;
    }
  }
  return {status,readings};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const scheduled=process.env.GITHUB_EVENT_NAME==='schedule';
  const {status,readings}=await refreshSkiData({scheduled});
  if(!currentStatus(status.checked)){
    if(scheduled)throw Error('No current ski report. Keeping the previous Pages deployment.');
    console.warn('::warning::Resort status unavailable. The mountain directory remains available.');
  }
  const dir=new URL('../tools/weekend/',import.meta.url);
  await fs.writeFile(new URL('lib/open.json',dir),JSON.stringify(status,null,1)+'\n');
  await fs.writeFile(new URL('reports.json',dir),JSON.stringify(readings,null,2)+'\n');
  console.log('Ski report',status.checked,Object.keys(status.runs).length,'open,',
    Object.keys(status.closed||{}).length,'closed,',Object.keys(readings).length,'dated snow reports');
}
