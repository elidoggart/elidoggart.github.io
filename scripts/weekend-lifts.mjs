// Use the region and slug to match each resort. Only an explicit closure
// section confirms a closure. Missing reports and zero runs are ambiguous.
import fs from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
const regions={USA:'united-states',NE:'new-england',NY:'new-york',CO:'colorado',W:'west-coast',
  MW:'midwest',MA:'mid-atlantic',CA:'canada',NC:'north-carolina',TN:'tennessee'};

// Keep adjacent numbers separate even when a value spans several text nodes.
function text(cell){
  return cell.replace(/<svg\b[^]*?<\/svg>|<[^>]+>/gi,' ').replace(/&quot;/g,'"')
    .replace(/&ndash;|–/g,'-').replace(/\s+/g,' ').trim();
}
const counts=v=>v?.match(/^(\d+)\s*\/\s*(\d+)$/)?.slice(1).map(Number);
const inches=v=>/^\d+(?:\.\d+)?"$/.test(v)?Number(v.slice(0,-1)):null;
const opening=/\bOpens ((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2})\b/i;
const oldOpening=/<td\b[^>]*>\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2})\s*<\/td>/i;

function parseTerrain(html){
  const runs={},closed={};
  // Older pages had one table per heading. New pages use row groups in
  // a single table. Every group (including "No report yet") ends the last.
  for(const part of html.split(/(?=<h2\b)/i)){
    const heading=part.match(/^<h2\b[^>]*>\s*([^<]+?)\s*<\/h2>/i)?.[1].toLowerCase();
    for(const [,table] of part.matchAll(/<table\b[^>]*>([^]*?)<\/table>/gi)){
      const head=table.match(/<thead\b[^>]*>([^]*?)<\/thead>/i)?.[1];
      const headers=[...(head??table).matchAll(/<th\b([^>]*)>([^]*?)<\/th>/gi)]
        .filter(([,attrs])=>head||/scope="col"/i.test(attrs)).map(([,,label])=>text(label));
      const hasProjected=table.includes('Projected Opening');
      let group=heading;
      for(const [,row] of table.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)){
        const title=row.match(/<th\b[^>]*scope="rowgroup"[^>]*>([^]*?)<\/th>/i);
        if(title){
          group=text(title[1]).replace(/\s+\d+$/,'').toLowerCase();
          continue;
        }
        const path=row.match(/href="\/([a-z0-9-]+\/[a-z0-9-]+)\/skireport"/)?.[1];
        if(!path)continue; // Also skips the duplicate mobile detail row.
        if(/^(temporarily |permanently )?closed$/.test(group)){
          const reason=group[0].toUpperCase()+group.slice(1);
          const projected=text(row).match(opening)?.[1]||
            (hasProjected&&row.match(oldOpening)?.[1])||null;
          closed[path]={reason,projected};
          continue;
        }
        if(group!=='open')continue;
        const cells=[...row.matchAll(/<t[hd]\b[^>]*>([^]*?)<\/t[hd]>/gi)].map(([,v])=>text(v));
        if(cells.length!==headers.length)continue;
        const get=key=>cells[headers.indexOf(key)];
        const trails=counts(get('Runs')??get('Runs Open'));
        if(!(trails?.[0]>0&&trails[0]<=trails[1]))continue;
        const base=get('Snow depth')??get('Base');
        runs[path]={runs:trails,lifts:counts(get('Lifts')??get('Lifts Open'))||null,
          base:/^\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?"$/.test(base)?base.slice(0,-1):null,
          past:inches(get('Last 3 days')??get('3 Day Snowfall')),
          // Leave the 72h estimate to the planner when only a week is given.
          next:inches(get('3 Day Snow Forecast'))};
      }
    }
  }
  return {runs,closed};
}
export const openTerrain=html=>parseTerrain(html).runs;
export const closedTerrain=html=>parseTerrain(html).closed;

function rateLimit(res){
  const now=Date.now(),value=res.headers?.get('Retry-After')?.trim();
  const until=/^\d+$/.test(value)?now+Number(value)*1000:Date.parse(value);
  // Skip at least one normal interval, even on a push or local page reload.
  const retryAt=Math.max(now+8*3600000,Number.isFinite(new Date(until).getTime())?until:0);
  return Object.assign(Error('OnTheSnow HTTP '+res.status+'; pausing until '+new Date(retryAt).toISOString()),{retryAt});
}

export async function readTerrain(fromPreview=false,fetcher=fetch,wait=sleep,partial){
  const runs={...partial?.runs},closed={...partial?.closed},missing=[];
  const failures=[];
  let started=false;
  for(const [id,region] of Object.entries(regions)){
    if(partial&&!partial.missing.includes(region))continue;
    let html;
    try{
      if(fromPreview){
        const file=['MW','MA','CA','NC','TN'].includes(id)?'indy-'+region:'open-'+id;
        html=await fs.readFile('.local/'+file+'.html','utf8');
      }else{
        if(started)await wait(2000);
        started=true;
        const url='https://www.onthesnow.com/'+region+'/skireport';
        // The national table is several times larger than most regions.
        const res=await fetcher(url,{signal:AbortSignal.timeout(id==='USA'?30000:8000),headers:{'User-Agent':'EliPortfolioWeekend/1.0 (elidoggart.com)'}});
        if(!res.ok){
          await res.body?.cancel().catch(()=>{});
          if(res.status===429||res.status===503)throw rateLimit(res);
          throw Object.assign(Error('HTTP error'),{status:res.status});
        }
        html=await res.text();
      }
    }catch(error){
      // A limit applies to the whole source. Keep the previous report
      // instead of publishing an incomplete batch with a new timestamp.
      if(error.retryAt)throw error;
      missing.push(region);
      failures.push(region+' ('+(error.status?'HTTP '+error.status:error.name)+')');
      continue;
    }
    const report=parseTerrain(html);
    if(!Object.keys(report.runs).length&&!Object.keys(report.closed).length){
      missing.push(region);
      failures.push(region+' (no verified rows)');
      continue;
    }
    // When filling a gap, a national report cannot override a more
    // specific result already provided by a regional page.
    if(partial&&id==='USA'){
      for(const path of [...Object.keys(runs),...Object.keys(closed)]){
        delete report.runs[path];
        delete report.closed[path];
      }
    }
    // Later regional reports supersede the broader national tables.
    for(const path of Object.keys(report.runs))delete closed[path];
    for(const path of Object.keys(report.closed))delete runs[path];
    Object.assign(runs,report.runs);
    Object.assign(closed,report.closed);
  }
  if(!Object.keys(runs).length&&!Object.keys(closed).length)throw Error('No verified resort statuses received. '+failures.join(', '));
  const checked=partial?.checked??(fromPreview?(await fs.stat('.local/open-NE.html')).mtime.toISOString():new Date().toISOString());
  return {checked,runs,closed,...(missing.length?{missing,failures,...(partial?{retried:true}:{})}:{})};
}

// The local server refreshes only on a request. Share one outstanding read
// between tabs and keep the original timestamp when a provider is offline.
export function terrainReader(snapshot,read=readTerrain){
  let cached=snapshot,pending,retry=snapshot.retryAt||0;
  return async function latest(now=Date.now()){
    if(now-Date.parse(cached.checked)<8*3600000||now<retry)return cached;
    if(!pending)pending=read().then(fresh=>cached=fresh).catch(error=>{
      retry=Math.max(now+15*60000,error.retryAt||0);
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
