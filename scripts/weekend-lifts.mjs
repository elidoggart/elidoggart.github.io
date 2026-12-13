// Use the region and slug to match each resort. Only an explicit closure
// section confirms a closure. Missing reports and zero runs are ambiguous.
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const regions={USA:'united-states',NE:'new-england',NY:'new-york',CO:'colorado',W:'west-coast',
  MW:'midwest',MA:'mid-atlantic',CA:'canada',NC:'north-carolina',TN:'tennessee'};
function* sections(html){
  for(const part of html.split(/(?=<h2\b)/i)){
    const title=part.match(/^<h2\b[^>]*>\s*([^<]+?)\s*<\/h2>/i)?.[1].toLowerCase();
    if(!title)continue;
    const table=part.match(/<table\b[^>]*>([^]*?)<\/table>/i)?.[1];
    if(table)yield {title,table};
  }
}
const reportPath=row=>row.match(/href="\/([a-z0-9-]+\/[a-z0-9-]+)\/skireport"/)?.[1];
export function closedTerrain(html){
  const entries={};
  for(const {title,table} of sections(html)){
    if(!/^(temporarily |permanently )?closed$/.test(title))continue;
    const reason=title[0].toUpperCase()+title.slice(1);
    for(const [,row] of table.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)){
      const path=reportPath(row);
      if(!path)continue;
      const date=table.includes('Projected Opening')&&row.match(/<td\b[^>]*>\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2})\s*<\/td>/i)?.[1];
      entries[path]={reason,projected:date||null};
    }
  }
  return entries;
}
export function openTerrain(html){
  const table=[...sections(html)].find(s=>s.title==='open')?.table;
  if(!table||!table.includes('Runs Open'))return {};
  // A value can span several text nodes. Skip sort icons and separate
  // fragments so neighboring numbers cannot accidentally become one number.
  function text(cell){
    const parts=cell.split(/<svg\b[^]*?<\/svg>|<[^>]+>/i);
    return parts.join(' ').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
  }
  const headers=[...table.matchAll(/<th\b[^>]*scope="col"[^>]*>([^]*?)<\/th>/gi)].map(([,v])=>text(v));
  const counts=v=>v?.match(/^(\d+)\s*\/\s*(\d+)$/)?.slice(1).map(Number);
  const inches=v=>/^\d+(?:\.\d+)?"$/.test(v)?Number(v.slice(0,-1)):null;
  const entries={};
  for(const [,row] of table.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)){
    const path=reportPath(row);
    const cells=[...row.matchAll(/<t[hd]\b[^>]*>([^]*?)<\/t[hd]>/gi)].map(([,v])=>text(v));
    if(!path||cells.length!==headers.length)continue;
    const get=key=>cells[headers.indexOf(key)];
    const runs=counts(get('Runs Open'));
    if(!(runs?.[0]>0&&runs[0]<=runs[1]))continue;
    entries[path]={runs,lifts:counts(get('Lifts Open'))||null,
      base:/^\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?"$/.test(get('Base'))?get('Base').slice(0,-1):null,
      past:inches(get('3 Day Snowfall')),next:inches(get('3 Day Snow Forecast'))};
  }
  return entries;
}
export async function readTerrain(fromPreview=false,fetcher=fetch){
  const tables=await Promise.allSettled(Object.entries(regions).map(async ([id,region])=>{
    const url='https://www.onthesnow.com/'+region+'/skireport';
    let html;
    if(fromPreview){
      const file=['MW','MA','CA','NC','TN'].includes(id)?'indy-'+region:'open-'+id;
      html=await fs.readFile('.local/'+file+'.html','utf8');
    }
    else{
      const res=await fetcher(url,{signal:AbortSignal.timeout(8000),headers:{'User-Agent':'EliPortfolioWeekend/1.0 (elidoggart.com)'}});
      if(!res.ok)throw Error('Could not check '+region);
      html=await res.text();
    }
    const table=openTerrain(html);
    if(!Object.keys(table).length&&!/<h2\b[^>]*>\s*(Closed|Weekends Only|Temporarily Closed|Projected Opening)\s*<\/h2>/i.test(html))throw Error('Check table layout for '+region);
    return {runs:table,closed:closedTerrain(html)};
  }));
  // Later regional reports supersede the broader national tables.
  const runs={},closed={},missing=[];
  for(const [i,result] of tables.entries()){
    if(result.status==='rejected'){
      missing.push(Object.values(regions)[i]);
      continue;
    }
    const report=result.value;
    for(const path of Object.keys(report.runs))delete closed[path];
    for(const path of Object.keys(report.closed))delete runs[path];
    Object.assign(runs,report.runs);
    Object.assign(closed,report.closed);
  }
  if(!Object.keys(runs).length&&!Object.keys(closed).length)throw Error('No verified resort statuses received');
  const checked=fromPreview?(await fs.stat('.local/open-NE.html')).mtime.toISOString():new Date().toISOString();
  return {checked,runs,closed,...(missing.length?{missing}:{})};
}

// The local server refreshes only on a request. Share one outstanding read
// between tabs and keep the original timestamp when a provider is offline.
export function terrainReader(snapshot,read=readTerrain){
  let cached=snapshot,pending,retry=0;
  return async function latest(now=Date.now()){
    if(now-Date.parse(cached.checked)<8*3600000||now<retry)return cached;
    if(!pending)pending=read().then(fresh=>cached=fresh).catch(()=>{
      retry=now+15*60000;
      return cached;
    }).finally(()=>{pending=null});
    return pending;
  };
}
async function refresh(){
  const file=new URL('../tools/weekend/lib/open.json',import.meta.url);
  const data=await readTerrain(process.argv.includes('--from-preview'));
  const {checked,runs,closed}=data;
  if(data.missing)console.warn('Missing regions:',data.missing.join(', '));
  await fs.writeFile(file,JSON.stringify(data,null,1)+'\n');
  console.log('Verified',Object.keys(runs).length,'open and',Object.keys(closed).length,'closed resorts at',checked);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await refresh();
