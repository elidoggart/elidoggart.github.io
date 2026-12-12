// Refresh the official directory independently from the rolling terrain reports.
// Never infer a pass from a name or give a closed mountain an open status.
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {miles,boston} from '../tools/weekend/lib/geo.mjs';
export const inRegion=p=>p.alpine&&miles(p,boston)<=1000;
const site='https://www.indyskipass.com/our-resorts';
const clean=s=>s.trim().replace(/&#0*39;/g,"'").replace(/&amp;/g,'&').replace(/\s+,/g,',').replace(/\s+/g,' ');
export function parseIndy(html){
  const category=html.match(/<select[^>]*id="category"[^>]*>([^]*?)<\/select>/)?.[1]||'';
  const terms=Object.fromEntries([...category.matchAll(/value="\.(term-\d+)">([^<]+)</g)].map(([,id,name])=>[name,id]));
  if(!terms.Alpine||!terms['Cross Country'])throw Error('Check Indy category names');
  const listings=[];
  for(const [,head,body] of html.matchAll(/<a\b([^>]*\bdata-isallied="[^"]+"[^>]*)>([^]*?)<\/a>/gi)){
    const slug=head.match(/href="\/our-resorts\/([a-z0-9-]+)"/)?.[1];
    const name=clean(body.match(/class="label">([^<]+)</)?.[1]||'');
    const town=clean(body.match(/class="[^"]*\blocation\b[^"]*">([^<]*)</)?.[1]||'');
    const coords=head.match(/data-location="POINT \(([-.\d]+) ([-.\d]+)\)"/);
    const classes=head.match(/class="([^"]*)"/)?.[1].split(/\s+/)||[];
    const has=key=>classes.includes(terms[key]);
    if(!coords||!name||!slug)throw Error('Incomplete Indy entry '+(slug||name));
    const lon=+Number(coords[1]).toFixed(5),lat=+Number(coords[2]).toFixed(5);
    if(!(Math.abs(lon)<=180&&Math.abs(lat)<=90))throw Error('Invalid Indy pin '+slug);
    listings.push({slug,name,town,lat,lon,...(has('Alpine')&&{alpine:true}),
      ...(has('Cross Country')&&{nordic:true}),...(has('Cat & Heli Ski')&&{cat:true}),
      ...(has('Destination Upgrade')&&{upgrade:true}),...(head.includes('data-isallied="true"')&&{allied:true})});
  }
  if(new Set(listings.map(p=>p.slug)).size!==listings.length)throw Error('Duplicate Indy slug');
  return listings;
}
async function refresh(){
  let html;
  if(process.argv.includes('--from-preview'))html=await fs.readFile('.local/indy-directory.html','utf8');
  else{
    const res=await fetch(site,{signal:AbortSignal.timeout(18000)});
    if(!res.ok)throw Error('Could not load Indy resort directory');
    html=await res.text();
  }
  const rows=parseIndy(html);
  const alpine=rows.filter(p=>p.alpine);
  if(alpine.length<200||rows.some(p=>!(p.nordic||p.alpine||p.cat)))throw Error('Check Indy directory before replacing the catalogue');
  const local=alpine.filter(inRegion);
  await fs.writeFile(new URL('../tools/weekend/lib/indy.json',import.meta.url),'[\n'+local.map(p=>JSON.stringify(p)).join(',\n')+'\n]\n');
  console.log(local.length,'alpine partners within 1,000 miles of Boston,',local.filter(p=>p.allied).length,'Allied');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await refresh();
