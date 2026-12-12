// Manual refresh for the static preview. Read public, rendered snow tables.
// No logins, background jobs, private data feeds or browser-side page scraping.
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {reports,recentReport} from '../tools/weekend/lib/snow.mjs';
const output=new URL('../tools/weekend/reports.json',import.meta.url);

export function extract(name,body,now=Date.now()){
  const text=body.replace(/\s+/g,' ').replace(/[”″]/g,'"');
  const snow={};
  let stamp,season;
  const epic=text.match(/(\d+(?:\.\d+)?)in 24 HOUR SNOWFALL (\d+(?:\.\d+)?)in 48 HOUR SNOWFALL (\d+(?:\.\d+)?)in 7 DAY SNOWFALL .{0,100}?CURRENT SEASON Updated ([A-Za-z]+ \d+, \d{4}) at (\d+:\d+ [AP]M E[DS]T)/i);
  if(epic){
    [,snow[24],snow[48],snow[168]]=epic;
    season=epic[0].match(/([\d.]+)in CURRENT SEASON/i)?.[1];
    stamp=Date.parse(epic[4]+' '+epic[5]);
  }else if(name==='Sugarbush'){
    const age=text.match(/Mountain Report Updated (\d+) (minute|hour)s? ago/i);
    const match=text.match(/Last 24 Hour: ([\d.]+)" Last 48 Hour: ([\d.]+)"/i);
    if(!age||!match)return;
    stamp=now-Number(age[1])*60000*(age[2].toLowerCase()==='hour'?60:1);
    [,snow[24],snow[48]]=match;
    season=text.match(/Season Total: ([\d.]+)"/i)?.[1];
  }else if(name==='Bolton Valley'){
    const match=text.match(/Snow ?Fall ([\d.]+) ?" Last 24 Hours ([\d.]+) ?" Last 48 Hours ([\d.]+) ?" Last 7 Days/i);
    const date=text.match(/Snow Report Updated (\d+\/\d+\/\d{4}) (\d+:\d+)\s*([ap]m)/i);
    if(!match||!date)return;
    stamp=Date.parse(date[1]+' '+date[2]+' '+date[3]);
    [,snow[24],snow[48],snow[168]]=match;
    season=text.match(/Last 7 Days ([\d.]+) ?" Season Total/i)?.[1];
  }else if(name==='Killington'){
    const m=text.match(/Snow Report Updated ([A-Za-z]+ \d+, \d{4} \d+:\d+ [AP]M) 24 Hour ([\d.]+)" 48 Hour ([\d.]+)" 7 Day ([\d.]+)"/i);
    if(!m)return;
    stamp=Date.parse(m[1]);
    [, ,snow[24],snow[48],snow[168]]=m;
    season=text.match(/7 Day [\d.]+" Season ([\d.]+)"/i)?.[1];
  }else if(name==='Sunday River'){
    const m=text.match(/Snow 24 Hrs\. ([\d.]+)" Snow 7 Days ([\d.]+)" Snow Season Total .{0,90}?Last Updated: (\d+\/\d+\/\d{4}) \| (\d+:\d+)\s*([AP]M)/i);
    if(!m)return;
    stamp=Date.parse(m[3]+' '+m[4]+' '+m[5]);
    [,snow[24],snow[168]]=m;
    season=text.match(/Snow Season Total ([\d.]+)"/i)?.[1];
  }
  if(!Number.isFinite(stamp))return;
  for(const k of Object.keys(snow)){
    snow[k]=Number(snow[k]);
    if(!Number.isFinite(snow[k])||snow[k]<0||snow[k]>250)return;
  }
  if(Number.isFinite(Number(season))&&Number(season)>=0)snow.season=Number(season);
  snow.asOf=new Date(stamp).toISOString();
  if(recentReport(snow,now))return snow;
}

async function refresh(){
  process.env.TZ='America/New_York';
  const {chromium}=await import('@playwright/test');
  const browser=await chromium.launch();
  const results={};
  const queue=['Bolton Valley','Sugarbush','Killington','Sunday River','Stowe','Hunter Mountain','Mount Snow','Okemo Mountain','Mount Sunapee'];
  try{
    async function check(){
      while(queue.length){
        const name=queue.shift();
        const url=name==='Bolton Valley'?'https://snow.boltonvalley.com/snow-report/snow/snow-report/':'https://'+reports[name];
        const page=await browser.newPage({timezoneId:'America/New_York'});
        try{
          await page.route('**/*',r=>['image','media','font'].includes(r.request().resourceType())?r.abort():r.continue());
          const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:18000});
          if(!response?.ok())continue;
          const match=page.getByText(/24 HOUR SNOWFALL|Last 24 Hour|Last 24 Hours|24 Hour|Snow 24 Hrs/i).first();
          await match.waitFor({state:'visible',timeout:6500}).catch(()=>{});
          const body=page.locator('body');
          const report=extract(name,await body.innerText())||
            (name==='Bolton Valley'?extract(name,await body.evaluate(node=>{
              const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
              const text=[];
              while(walker.nextNode())text.push(walker.currentNode.textContent);
              return text.join(' ');
            })):undefined);
          if(report)results[name]=report;
          console.log(name,report||'No current dated snow table');
        }catch(error){console.warn(name,error.message.split('\n')[0])}
        finally{await page.close()}
      }
    }
    await Promise.all([check(),check(),check()]);
  }finally{await browser.close()}
  if(!Object.keys(results).length)throw Error('No fresh reports received. Existing snapshot untouched.');
  const sorted=Object.fromEntries(Object.entries(results).sort(([a],[b])=>a.localeCompare(b)));
  await fs.writeFile(output,JSON.stringify(sorted,null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await refresh();
