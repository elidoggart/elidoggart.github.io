import areas from '../mountains.json' with {type:'json'};
import paths from './regional-paths.json' with {type:'json'};
import indy from './indy.json' with {type:'json'};
import {reportPaths} from './indy-paths.mjs';
import status from './open.json' with {type:'json'};
import {currentStatus} from './terrain.mjs';

export const passSites={
  Epic:'https://www.epicpass.com/regions.aspx',
  Indy:'https://www.indyskipass.com/our-resorts',
  Ikon:'https://www.ikonpass.com/en/destinations'
};
export const statusDate=status.checked;
// Entries are matched by region + resort slug. Do not infer a pass from the
// operator, and distinguish Allied discounts from included days.
const towns={'big-moose':'Greenville Junction, ME','smugglers-notch-resort':'Jeffersonville, VT',wisp:'McHenry, MD',
  'mont-rigaud':'Rigaud, QC','montage-mountain':'Scranton, PA'};
export const indyMountains=indy.map(p=>({...p,kind:'downhill',pass:'Indy',id:'indy-'+p.slug,
  town:towns[p.slug]||p.town.replace(/, (USA|CA|Canada)$/,''),
  url:passSites.Indy+'/'+p.slug,reportPath:reportPaths[p.slug]}));
const indyByReport=new Map(indyMountains.filter(p=>p.reportPath).map(p=>[p.reportPath,p]));
// A shared report key keeps pass assignments consistent when a local trail
// guide uses a shorter name. Keep independent hills in the full directory.
const passRegions={
  Epic:['vermont/stowe-mountain-resort','vermont/okemo-mountain-resort','vermont/mount-snow',
    'new-hampshire/attitash','new-hampshire/wildcat-mountain','new-hampshire/mount-sunapee','new-hampshire/crotched-mountain',
    'new-york/hunter-mountain','pennsylvania/seven-springs','pennsylvania/hidden-valley-resort','pennsylvania/jack-frost',
    'pennsylvania/big-boulder','pennsylvania/roundtop-mountain-resort','pennsylvania/whitetail-resort','pennsylvania/liberty',
    'michigan/mount-brighton','wisconsin/wilmot-mountain','ohio/alpine-valley','ohio/boston-mills',
    'ohio/brandywine','ohio/mad-river-mountain','indiana/paoli-peaks','quebec/mont-sainte-anne','quebec/stoneham'],
  Ikon:['maine/sugarloaf','maine/sunday-river','vermont/killington-resort','vermont/pico-mountain-at-killington',
    'vermont/stratton-mountain','vermont/sugarbush','new-hampshire/loon-mountain','pennsylvania/blue-mountain-ski-area',
    'pennsylvania/camelback-mountain-resort','west-virginia/snowshoe-mountain-resort','michigan/boyne-highlands',
    'michigan/boyne-mountain-resort','michigan/snowriver-mountain-resort','wisconsin/granite-peak-ski-area',
    'quebec/tremblant','quebec/le-massif','ontario/blue-mountain']
};
const passByPath=new Map(Object.entries(passRegions).flatMap(([pass,list])=>list.map(path=>[path,pass])));
const indyBySlug=new Map(indyMountains.map(p=>[p.slug,p]));
const extras={'Pennsylvania|Laurel Mountain Ski Resort':'Epic','Michigan|Black River Basin':'Ikon'};
const displayNames={
  'Mont Tremblant Resort, Station Mont Tremblant':'Tremblant',
  'Boyne Highlands Resort':'The Highlands',
  'Jackson Creek Summit':'Snowriver · Jackson Creek Summit',
  'Black River Basin':'Snowriver · Black River Basin'
};
export const regionalMountains=areas.map(([name,region,locality,lat,lon,url])=>{
  const key=region+'|'+name;
  const reportPath=paths[key];
  const town=[locality,region].filter(Boolean).join(', ');
  if(reportPath?.startsWith('indy:')){
    const indy=indyBySlug.get(reportPath.slice(5));
    if(indy)return {...indy,region,alias:name};
  }
  return {kind:'downhill',regional:true,id:'area-'+key,name:displayNames[name]||name,
    alias:name,region,town,lat,lon,url,reportPath,pass:passByPath.get(reportPath)||extras[key]};
});
const seen=new Set(regionalMountains.map(p=>p.slug));
for(const p of indyMountains)if(!seen.has(p.slug))regionalMountains.push(p);
const inventory={
  'Ski Sundown':['connecticut/ski-sundown'],
  'Mount Southington':['connecticut/mount-southington-ski-area'],
  'Powder Ridge':['connecticut/powder-ridge-park'],
  'Mohawk Mountain':['connecticut/mohawk-mountain'],
  'Ski Butternut':['massachusetts/ski-butternut'],
  'Catamount':['new-york/catamount-ski-ride-area'],
  'Berkshire East':['massachusetts/berkshire-east'],
  'Jiminy Peak':['massachusetts/jiminy-peak'],
  'Wachusett Mountain':['massachusetts/wachusett-mountain-ski-area'],
  'Nashoba Valley':['massachusetts/nashoba-valley'],
  'Yawgoo Valley':['rhode-island/yawgoo-valley'],
  'Mount Snow':['vermont/mount-snow','Epic'],
  'Stratton Mountain':['vermont/stratton-mountain','Ikon'],
  'Okemo Mountain':['vermont/okemo-mountain-resort','Epic'],
  'Killington':['vermont/killington-resort','Ikon'],
  'Pico Mountain':['vermont/pico-mountain-at-killington','Ikon'],
  'Sugarbush':['vermont/sugarbush','Ikon'],
  'Stowe':['vermont/stowe-mountain-resort','Epic'],
  'Bolton Valley':['vermont/bolton-valley'],
  'Jay Peak':['vermont/jay-peak'],
  'Smugglers’ Notch':['vermont/smugglers-notch-resort'],
  'Pats Peak':['new-hampshire/pats-peak'],
  'Mount Sunapee':['new-hampshire/mount-sunapee','Epic'],
  'Loon Mountain':['new-hampshire/loon-mountain','Ikon'],
  'Cannon Mountain':['new-hampshire/cannon-mountain'],
  'Ragged Mountain Resort':['new-hampshire/ragged-mountain-resort'],
  'Black Mountain':['new-hampshire/black-mountain'],
  'Bretton Woods':['new-hampshire/bretton-woods'],
  'Waterville Valley Ski Area':['new-hampshire/waterville-valley'],
  'Wildcat Mountain Ski Resort':['new-hampshire/wildcat-mountain','Epic'],
  'Attitash Ski Area':['new-hampshire/attitash','Epic'],
  'Sunday River':['maine/sunday-river','Ikon'],
  'Saddleback Mountain':['maine/saddleback-inc'],
  'Sugarloaf':['maine/sugarloaf','Ikon'],
  'Hunter Mountain':['new-york/hunter-mountain','Epic'],
  'Belleayre Mountain':['new-york/belleayre'],
  'Gore Mountain':['new-york/gore-mountain'],
  'Whiteface Mountain':['new-york/whiteface-mountain-resort'],
  'Arapaho Basin Ski Resort':['colorado/arapahoe-basin-ski-area','Ikon'],
  'Aspen Mountain Ski Area':['colorado/aspen-snowmass','Ikon'],
  'Beaver Creek Ski Resort':['colorado/beaver-creek','Epic'],
  'Breckenridge Ski Resort':['colorado/breckenridge','Epic'],
  'Copper Mountain Ski Resort':['colorado/copper-mountain-resort','Ikon'],
  'Eldora Mountain Resort Ski Area':['colorado/eldora-mountain-resort','Ikon'],
  'Keystone Ski Resort':['colorado/keystone','Epic'],
  'Loveland Basin, Loveland Valley':['colorado/loveland','Indy'],
  'Monarch Ski Area':['colorado/monarch-mountain'],
  'Ski Cooper Alpine Ski Area':['colorado/ski-cooper'],
  'Vail Ski Resort':['colorado/vail','Epic'],
  'Wolf Creek Ski Area':['colorado/wolf-creek-ski-area'],
  'Bear Mountain Ski Resort':['california/bear-mountain','Ikon'],
  'Kirkwood Mountain Resort':['california/kirkwood','Epic'],
  'Sierra At Tahoe':['california/sierra-at-tahoe','Ikon'],
  'Snow Summit Ski Resort':['california/snow-summit','Ikon'],
  'Snow Valley Mountain Resort':['california/snow-valley','Ikon'],
  'Pomerelle Ski Resort':['idaho/pomerelle-mountain-resort','Indy'],
  'Montana Snowbowl':['montana/montana-snowbowl'],
  'Arizona Snowbowl Summer Skyride / Winter Ski Area':['arizona/arizona-snowbowl'],
  'Grand Targhee Ski Area':['wyoming/grand-targhee-resort'],
  'Brian Head Ski Resort':['utah/brian-head-resort'],
  'Santa Fe Alpine Ski Area':['new-mexico/ski-santa-fe']
};

export function confirmedResort(p,snapshot=status,now=Date.now()){
  if(p.kind!=='downhill')return p;
  const [path,listedPass]=p.slug||p.regional?[p.reportPath,p.pass]:inventory[p.name]||[];
  const partner=indyByReport.get(path);
  const pass=partner?.pass||passByPath.get(path)||listedPass;
  if(!path||!currentStatus(snapshot.checked,now))return null;
  const terrain=snapshot.runs[path],closure=snapshot.closed?.[path];
  const counts=terrain?.runs;
  if(!closure&&!(counts?.[0]>0&&counts[0]<=counts[1]))return null;
  return {...p,pass,allied:partner?.allied,passUrl:partner?.url,terrain,closed:!!closure,closure,
    openRuns:closure?null:counts[0],totalRuns:closure?null:counts[1],
    statusUrl:terrain?.url||'https://www.onthesnow.com/'+path+'/skireport'};
}
export const closedLast=(a,b)=>Number(!!a?.closed)-Number(!!b?.closed);
export function closureLabel(p){
  const {reason,projected}=p.closure;
  return reason+(projected?' · Est. opening '+projected:'');
}
export function passLabel(p){return p.allied?'Indy Allied · discount':p.pass||'No listed pass'}
export function passMatches(p,selected){
  return p.kind!=='downhill'||!selected.length||selected.includes(p.pass);
}
