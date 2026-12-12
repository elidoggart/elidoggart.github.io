// Rebuild this public USFS snapshot manually. No network access during site builds.
// node scripts/weekend-forests.mjs
import fs from 'node:fs/promises';
const source='https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecreationAreaActivities_01/MapServer/0/query';
const options={
  f:'json',returnGeometry:'false',where:"activityname IN ('Mountain Biking','Rock Climbing','Backpacking','Skiing/Snowboarding')",
  outFields:'recareaid,recareaname,activityname,recareaurl,latitude,longitude,openstatus,forestname',
  orderByFields:'objectid ASC',resultRecordCount:2000
};
const record=new Map();
const activities={'Mountain Biking':'bike','Rock Climbing':'climb',Backpacking:'pack'};
const touring=/^(Doublehead Trailhead|Black Mountain Ski Trailhead|Loveland Pass Trailhead|Jones Pass Trailhead|Berthoud Pass Trailhead|Teton Pass Trailhead|Vail Pass Winter Recreation Area|Cameron Pass Winter Recreation)$/i;
const resort=/ski (and recreation )?area|ski valley|ski resort|mountain resort|snowbowl|skibowl|sierra at tahoe|ski hill|the summit at snoqualmie|mt\. hood meadows|^bromley$|^loveland basin/i;
function add(item){
  const {recareaid,recareaname,activityname,forestname,latitude,longitude,openstatus}=item;
  if(!['open','none'].includes(openstatus))return;
  const name=recareaname?.replaceAll('&amp;','&').trim();
  if(!name||!forestname||/district|ranger |office|visitor center|guard station|campground|swimming|cabin|boat launch|nordic|^area$|\bRD$|residence|picnic site|^unnamed/i.test(name))return;
  // The source has a one-degree longitude typo for Keystone. Use River Run.
  const [lat,lon]=recareaid===40957?[39.607,-105.9435]:[+latitude,+longitude];
  if(!(lat>17&&lat<72&&lon< -60&&lon> -180))return;
  let kind=activities[activityname];
  if(activityname==='Skiing/Snowboarding'){
    if(touring.test(name))kind='touring';
    else if(resort.test(name))kind='downhill';
  }
  if(!kind)return;
  const id=kind+'-'+recareaid;
  record.set(id,[kind,recareaid,name,forestname,Number(lat.toFixed(5)),Number(lon.toFixed(5))]);
}
for(let i=0;i<50000;i+=2000){
  const file=process.argv.slice(2)[i/2000];
  const page=file?JSON.parse(await fs.readFile(file)):await (await fetch(source+'?'+new URLSearchParams({...options,resultOffset:i}))).json();
  if(!Array.isArray(page.features))throw Error('Could not read forest listings');
  for(const row of page.features)add(row.attributes);
  if(!page.exceededTransferLimit)break;
}
const rows=[...record.values()].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));
if(rows.length<1000)throw Error('Unexpectedly small USFS snapshot');
await fs.writeFile(new URL('../tools/weekend/lib/forests.json',import.meta.url),'[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n');
console.log('Prepared '+rows.length+' forest activity listings.');
