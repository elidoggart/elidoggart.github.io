import {cached,eightHours,exclusive,fingerprint,peek,readMany,remember} from './weather-store.mjs';
import {coordinates,pointKey} from './geo.mjs';
import {indoor} from './inside.mjs';
import {festivalsFor} from './festivals.mjs';
import {concertQuery} from './concert-query.mjs';
import {isSki,estimatedSnow,snowSource,snowByDay,tourCover} from './snow.mjs';
import snapshot from './open.json' with {type:'json'};
import {newerStatus,statusLifetime} from './terrain.mjs';
import reports from '../reports.json' with {type:'json'};
import {example} from './places.mjs';
import {drive, summarize, candidates, isoDay, plus, miles, forecastEnd} from './planner.mjs';

const states = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming'.split('|');
const stateName = Object.fromEntries(states.map(s=>[s.slice(0,2),s.slice(3)]));
const stateCode = Object.fromEntries(states.map(s=>[s.slice(3),s.slice(0,2)]));
const lower = s=>s?.toLowerCase().trim();

async function getJSON(url,ms=10000) {
  const controller = new AbortController();
  const timeout=setTimeout(()=>controller.abort(),ms);
  try {
    const response=await fetch(url,{signal:controller.signal,credentials:'omit'});
    if(!response.ok){
      const message=response.status===429?(await response.json().catch(()=>null))?.reason:null;
      throw Object.assign(Error(message||'Service returned '+response.status),{status:response.status});
    }
    return await response.json();
  } finally { clearTimeout(timeout); }
}

// Keep only one forecast request in flight. A single search can cover
// dozens of trailheads and months of snow observations at once.
let weatherQueue=Promise.resolve();
export const weatherLimited=()=>!!peek('limit:weather');
function weatherRequest(params){
  const url='https://api.open-meteo.com/v1/forecast?'+params;
  const request=weatherQueue.then(async()=>{
    if(weatherLimited())throw Error('Weather service limit reached');
    try{return await getJSON(url,15000)}
    catch(error){
      if(error.status===429)await remember([['limit:weather',true]],/daily/i.test(error.message)?eightHours:/hourly/i.test(error.message)?3600000:60000);
      throw error;
    }
  });
  weatherQueue=request.catch(()=>{});
  return request;
}

export function parseLocation(value) {
  const [first,second] = value.trim().split(/\s*,\s*/);
  const tail = !second && first.match(/^(.+?)\s+([a-z]{2})$/i);
  const abbr=tail&&stateName[tail[2].toUpperCase()];
  const name=abbr?tail[1]:first;
  const region=second?stateName[second.toUpperCase()]||second:abbr;
  return {name,region};
}
export async function geocode(value) {
  const pin=coordinates(value);
  if(pin)return [pin];
  const {name,region}=parseLocation(value);
  if(!name)throw Error('Enter a town or ZIP code.');
  if(lower(name)==='hartford'&&lower(region)==='connecticut')return [example];
  let results;
  try {
    const query=new URLSearchParams({name,count:60,language:'en'});
    if(stateCode[region]||/^\d{5}$/.test(name))query.set('countryCode','US');
    const key='town:'+await fingerprint(query.toString().toLowerCase());
    ({results=[]}=await cached(key,()=>getJSON('https://geocoding-api.open-meteo.com/v1/search?'+query)));
  }catch{throw Error('The location search is unavailable. Try again or use your current location.')}
  let matches=results.filter(p=>!region||[p.admin1,p.country,p.country_code].some(s=>lower(s)===lower(region)));
  const exact=matches.filter(p=>lower(p.name)===lower(name));
  if(exact.length)matches=exact;
  const options=new Map();
  for(const p of matches) {
    const suffix=p.country_code==='US'?stateCode[p.admin1]||p.admin1:[p.admin1,p.country_code].filter(Boolean).join(', ');
    const label=[p.name,suffix].filter(Boolean).join(', ');
    if(!options.has(label))options.set(label,{label,lat:p.latitude,lon:p.longitude});
  }
  if(!options.size)throw Error('No matching town found. Try a ZIP code or a town and state.');
  return [...options.values()].slice(0,8);
}

export function locate() {
  return new Promise((resolve,reject)=>{
    function failed(){reject(Error('Location unavailable. Type a town or ZIP code instead.'))}
    if(!navigator.geolocation)return failed();
    navigator.geolocation.getCurrentPosition(({coords})=>resolve({
      label:'Current location', lat:+coords.latitude.toFixed(2),lon:+coords.longitude.toFixed(2)
    }),failed,{timeout:10000,maximumAge:300000});
  });
}

const point=p=>p.lon+','+p.lat;
const unique=list=>[...new Map(list.map(p=>[point(p),p])).values()];
let nextRoute=0;
async function routes(origin,places) {
  const from=await fingerprint(point(origin));
  const key=p=>'drive:'+from+':'+point(p);
  return exclusive('routing',async()=>{
    const destinations=unique(places);
    await readMany(destinations.map(key));
    const missing=destinations.filter(p=>peek(key(p))===undefined);
    for(let n=0;n<missing.length;n+=90){
      const batch=missing.slice(n,n+90);
      const wait=Math.max(0,nextRoute-Date.now());
      if(wait)await new Promise(r=>setTimeout(r,wait));
      nextRoute=Date.now()+1100;
      const url='https://router.project-osrm.org/table/v1/driving/'+[origin,...batch].map(point).join(';')
        +'?sources=0&annotations=distance,duration';
      try {
        const data=await getJSON(url,7500);
        if(data.code!=='Ok')throw Error('Route lookup failed');
        await remember(batch.map((p,i)=>{
          const route=drive(p.air,data.distances[0][i+1],data.durations[0][i+1]);
          return [key(p),!route.estimate&&data.destinations[i+1]?.distance<5000?route:null];
        }));
      }catch{
        // Keep showing estimates during a brief outage. Do not immediately
        // retry the same batch on every filter change or in a second tab.
        await remember(batch.map(p=>[key(p),null]),5*60*1000);
        break;
      }
    }
    return p=>peek(key(p))||drive(p.air??miles(origin,p));
  });
}
export async function compareDrives(origins,places){
  const entries=[];
  for(const origin of origins){
    const rows=places.map(p=>({...p,air:miles(origin,p)}));
    const routeFor=await routes(origin,rows);
    entries.push([pointKey(origin),Object.fromEntries(rows.map(p=>[p.id,routeFor(p)]))]);
  }
  return Object.fromEntries(entries);
}

// The absolute series preserves elapsed hours through daylight saving
// changes. Local labels select the weather window at each destination.
export function localHours({hourly,timezone}){
  const format=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const epoch=hourly.time;
  return {...hourly,epoch,time:epoch.map(t=>format.format(t*1000).replace(' ','T'))};
}
// Group adjacent missing days without re-requesting any warm location/day.
export function ranges(dates){
  const groups=[];
  for(const d of [...new Set(dates)].sort()){
    if(groups.length&&plus(groups.at(-1).at(-1),1)===d)groups.at(-1).push(d);
    else groups.push([d]);
  }
  return groups;
}
const dayKey=(p,d)=>'day:'+point(p)+':'+d;
const week=day=>Array.from({length:13},(_,i)=>plus(day,i-8));
const variables='temperature_2m,precipitation_probability,weather_code,wind_speed_10m,snowfall,wind_gusts_10m,snow_depth';
function wanted(dates,ski,today){
  if(!ski)return dates;
  // Recent snow needs a full week of hours plus margin for time zones.
  // Each later ski forecast needs the preceding two calendar days.
  return [...new Set([...week(today),...dates.flatMap(d=>[plus(d,-2),plus(d,-1),d])])].sort();
}

async function weatherBatch(batch,start,end,archive=false){
  const params=new URLSearchParams({
    latitude:batch.map(p=>p.lat).join(','),longitude:batch.map(p=>p.lon).join(','),
    ...(archive?{daily:'snowfall_sum'}:{hourly:variables,temperature_unit:'fahrenheit',wind_speed_unit:'mph',timeformat:'unixtime'}),
    precipitation_unit:'inch',timezone:'auto',start_date:start,end_date:end
  });
  try{
    const response=await weatherRequest(params);
    const data=Array.isArray(response)?response:[response];
    if(data.length===batch.length)return data;
  }catch{ /* Never invent a weather reading. */ }
  return [];
}

function splitDays(data){
  if(!data.hourly?.time?.length)return new Map();
  const hours=localHours(data);
  const days=new Map();
  const unit=data.hourly_units?.snow_depth||'m';
  hours.time.forEach((t,i)=>{
    const date=t.slice(0,10);
    if(!days.has(date))days.set(date,{hourly:{},elevation:data.elevation,read:Date.now()});
    const dest=days.get(date).hourly;
    for(const [k,series] of Object.entries(hours)){
      let v=series[i];
      if(k==='snow_depth'&&Number.isFinite(v)){
        const factor={m:39.37007874,cm:1/2.54,inch:1,in:1}[unit];
        v=factor&&v>=0?factor*v:null;
      }
      (dest[k]??=[]).push(v);
    }
  });
  return days;
}

const seasonDate=today=>String(Number(today.slice(0,4))-(today.slice(5,7)<'10'?1:0))+'-10-01';

// Finished daily snowfall totals older than a week can be reused throughout
// the season. Advance the end date incrementally, instead of rereading October.
async function history(places,today){
  if(!places.length)return new Map();
  const start=seasonDate(today);
  const end=plus(today,-9);
  const key=p=>'season:'+start+':'+point(p);
  if(end<start)return new Map(places.map(p=>[point(p),0]));
  // Another tab may already have advanced the running total. The oldest
  // hourly day from just before midnight may now belong in that total.
  await readMany(places.map(key),{refresh:true});
  await readMany(places.map(p=>dayKey(p,end)));
  const groups=new Map(),advanced=[];
  for(const p of places){
    const saved=peek(key(p));
    const from=saved?plus(saved.end,1):start;
    if(from>end)continue;
    const hours=peek(dayKey(p,end))?.hourly;
    if(from===end&&hours?.time[0]===end+'T00:00'&&hours.time.at(-1)===end+'T23:00'&&
      hours.snowfall?.length===hours.time.length&&hours.snowfall.every(v=>Number.isFinite(v)&&v>=0)){
      advanced.push([key(p),{end,total:(saved?.total??0)+hours.snowfall.reduce((a,b)=>a+b,0)}]);
      continue;
    }
    if(!groups.has(from))groups.set(from,[]);
    groups.get(from).push(p);
  }
  await remember(advanced,180*86400000);
  for(const [from,group] of groups){
    for(let i=0;i<group.length&&!weatherLimited();i+=75){
      const batch=group.slice(i,i+75);
      const data=await weatherBatch(batch,from,end,true);
      const entries=[];
      data.forEach(({daily},j)=>{
        const values=daily?.snowfall_sum;
        if(!values?.length||daily.time?.[0]!==from||daily.time.at(-1)!==end||
          values.length!==1+(Date.parse(end)-Date.parse(from))/86400000||
          !values.every(v=>Number.isFinite(v)&&v>=0))return;
        const k=key(batch[j]);
        entries.push([k,{end,total:(peek(k)?.total??0)+values.reduce((a,b)=>a+b,0)}]);
      });
      await remember(entries,180*86400000);
    }
  }
  return new Map(places.map(p=>{
    const saved=peek(key(p));
    return [point(p),saved?.end===end?saved.total:null];
  }));
}

async function forecasts(places,dates,today){
  return exclusive('forecasts',async()=>{
    const skiers=unique(places.filter(isSki));
    const skiKeys=new Set(skiers.map(point));
    const plan=unique(places).map(p=>[p,wanted(dates,skiKeys.has(point(p)),today)]);
    await readMany(['limit:weather',...plan.flatMap(([p,list])=>list.map(d=>dayKey(p,d)))]);
    const groups=new Map();
    for(const [p,list] of plan){
      for(const span of ranges(list.filter(d=>!peek(dayKey(p,d))))){
        const name=span[0]+':'+span.at(-1);
        if(!groups.has(name))groups.set(name,{span,places:[]});
        groups.get(name).places.push(p);
      }
    }
    for(const {places:list,span} of groups.values()){
      for(let i=0;i<list.length&&!weatherLimited();i+=75){
        const batch=list.slice(i,i+75);
        const data=await weatherBatch(batch,span[0],span.at(-1));
        const entries=[];
        data.forEach((item,j)=>{
          for(const [d,record] of splitDays(item)){
            if(span.includes(d))entries.push([dayKey(batch[j],d),record]);
          }
        });
        await remember(entries);
      }
    }
    const archive=await history(skiers,today);
    const results=new Map();
    for(const [p,list] of plan){
      const hourly={},ski=skiKeys.has(point(p));
      let elevation,read;
      for(const d of list){
        const record=peek(dayKey(p,d));
        if(!record)continue;
        elevation=record.elevation;
        if(d===today)read=record.read;
        for(const [k,values] of Object.entries(record.hourly))(hourly[k]??=[]).push(...values);
      }
      if(!hourly.epoch?.length)continue;
      const model=ski?estimatedSnow({hourly:{time:hourly.epoch,snowfall:hourly.snowfall},elevation}):null;
      if(model){
        if(read)model.asOf=new Date(read).toISOString();
        const previous=archive.get(point(p));
        const start=seasonDate(today),weekStart=plus(today,-8);
        const first=hourly.time.indexOf((weekStart<start?start:weekStart)+'T00:00');
        const last=hourly.epoch.indexOf(Math.floor(Date.now()/3600000)*3600);
        if(Number.isFinite(previous)&&first>=0&&last>first&&hourly.epoch[last]-hourly.epoch[first]===(last-first)*3600){
          const recent=hourly.snowfall.slice(first,last+1);
          if(recent.every(v=>Number.isFinite(v)&&v>=0))
            model.season=Math.round((previous+recent.reduce((n,v)=>n+v,0))*10)/10;
        }
      }
      results.set(point(p),{hourly,model});
    }
    return results;
  });
}

// Schedules ship with the planner. Only look up drives for matching events.
export async function festivalListings(search,personal=[],today=isoDay()){
  const nearby=festivalsFor(search,today,personal);
  if(!nearby.length)return [];
  const route=await routes(search.origin,nearby);
  return nearby.map(p=>({...p,...route(p)})).filter(p=>p.mi<=search.limit);
}

const preview=typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname);
export const concertEndpoint=preview?'./concerts.json':typeof __CONCERT_ENDPOINT__==='string'?__CONCERT_ENDPOINT__:'';

export async function concertListings({origin,dates,limit,rows},endpoint=concertEndpoint){
  if(!endpoint)return null;
  const url=endpoint+'?'+concertQuery(origin,dates,limit)+'&calendars=1';
  const data=await getJSON(url,30000);
  const days=data.days.filter(d=>dates.includes(d.date)&&Array.isArray(d.events)&&Number.isFinite(d.checked));
  if(!days.length)return null;
  const nearby=days.flatMap(day=>day.events.filter(p=>p.kind==='music'&&p.date===day.date&&(p.jambase||p.calendar)&&
      /^https:\/\//i.test(p.url)&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)))
    .map(p=>({...p,air:miles(origin,p)})).filter(p=>p.air<=limit+2);
  const shows=nearby.length?await conditions(origin,dates,nearby,{limit}):[];
  // A complete day with zero results must also supersede the snapshot.
  const keep=rows.filter(p=>p.kind!=='music'||!days.some(day=>day.date===p.date&&
    (!day.calendarOnly||day.events.some(e=>e.url===p.url||e.time===p.time&&
      e.venue.startsWith(p.venue)&&miles(e,p)<0.15))));
  return {rows:keep.concat(shows),stale:days.some(d=>d.stale),partial:days.length<dates.length||days.some(d=>d.calendarOnly),
    jambase:days.some(d=>!d.calendarOnly),calendars:shows.some(p=>p.calendar),
    stats:shows.length&&data.artistStats?url:null,checked:Math.min(...days.map(d=>d.checked))};
}

export async function concertListeners(url,receive){
  let offset=0;
  while(Number.isSafeInteger(offset)){
    const data=await getJSON(url+'&listeners='+offset,40000);
    if(!receive(data.listeners||{}))break;
    if(!(data.next>offset))break;
    offset=data.next;
  }
}

async function ticketmaster(origin,dates,limit){
  if(typeof location==='undefined'||!['127.0.0.1','localhost'].includes(location.hostname))return [];
  const lat=origin.lat.toFixed(2),lon=origin.lon.toFixed(2);
  const id=await fingerprint([lat,lon,limit].join(','));
  const key=d=>'concerts:'+id+':'+d;
  return exclusive('concerts',async()=>{
    await readMany(dates.map(key));
    const missing=dates.filter(d=>!peek(key(d)));
    if(missing.length){
      const query=new URLSearchParams({lat,lon,dates:missing.join(','),limit});
      try{
        const data=await getJSON('./events.json?'+query,5000);
        if(Array.isArray(data.events))await remember(missing.map(d=>[key(d),data.events.filter(p=>p.date===d)]));
      }catch(error){
        if(error.status===404)await remember(missing.map(d=>[key(d),[]]));
      }
    }
    return dates.flatMap(d=>peek(key(d))||[]);
  });
}

export async function openResorts(){
  if(typeof location==='undefined')return snapshot;
  const key='resorts:open';
  return exclusive(key,async()=>{
    await readMany([key]);
    const saved=peek(key);
    if(saved&&newerStatus(snapshot,saved)===saved)return saved;
    try{
      // Only the local server might need to fetch ten regions in sequence.
      const fresh=await getJSON('./open.json',preview?105000:9500);
      if(newerStatus(snapshot,fresh)===fresh){
        const remaining=Date.parse(fresh.checked)+statusLifetime-Date.now();
        await remember([[key,fresh]],Math.min(eightHours,remaining));
        return fresh;
      }
    }catch{ /* The dated offline copy still has its original expiry. */ }
    return snapshot;
  });
}

export async function plan(origin,dates,limit,terrain=snapshot,{indoorOnly=false,skiOnly=false}={}) {
  const today=isoDay();
  const shows=skiOnly?[]:await ticketmaster(origin,dates,limit);
  const places=candidates(origin,dates,limit,today,shows,terrain);
  const selected=skiOnly?places.filter(p=>p.kind==='downhill'):indoorOnly?places.filter(indoor):places;
  return conditions(origin,dates,selected,{deferClosed:true,limit});
}

// Closed mountains still need routes for the drive limit. Load their
// forecasts and season totals on demand when a mountain is selected.
export async function conditions(origin,dates,places,{deferClosed=false,limit=Infinity}={}){
  const today=isoDay();
  // Don't fetch weather beyond the actual driving limit.
  const routeFor=await routes(origin,places);
  const reachable=places.filter(p=>routeFor(p).mi<=limit);
  const weather=reachable.filter(p=>!indoor(p)&&!(deferClosed&&p.closed));
  const end=forecastEnd(today);
  const inRange=dates.filter(date=>date>=today&&date<=end);
  // Keep the original day indices for mixed trips. Don't even request ski
  // history when none of the selected days can have a forecast.
  const readings=weather.length&&inRange.length?await forecasts(weather,inRange,today):new Map();
  return reachable.map(p=>{
    const route=routeFor(p);
    if(deferClosed&&p.closed)return {...p,...route,days:[],snow:null};
    const forecast=readings.get(point(p));
    const days=indoor(p)?[]:dates.map(date=>date<today||date>end||!forecast?
      null:summarize(forecast.hourly,p.kind,date));
    const snow=isSki(p)?snowSource(p,reports[p.name],forecast?.model):null;
    if(snow)snow.byDate=snowByDay(snow,forecast?.hourly,dates,today);
    if(p.kind==='touring'){
      for(const date of inRange){
        const cover=tourCover(snow,forecast?.hourly,date,today);
        snow.byDate[date].cover=cover;
      }
      const lowSnow=inRange.length>0&&inRange.every(d=>snow.byDate[d].cover.low);
      return {...p,...route,days,snow,lowSnow};
    }
    return {...p,...route,days,snow};
  });
}
