import {provider} from './jambase.mjs';
import {listenerLookup} from './listeners.mjs';
import {venueCalendars,combineShows} from './calendars.mjs';
import {miles} from '../tools/weekend/lib/geo.mjs';
import {planningEnd} from '../tools/weekend/lib/date-window.mjs';
import {driveLimits} from '../tools/weekend/lib/concert-query.mjs';

// One shared ceiling for all visitors, regions and event pages per JamBase billing month.
export const monthlyCallLimit=900;
const hour=3600000,day=24*hour;
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const dayNumber=date=>Date.parse(date+'T00:00:00Z')/day;

// Re-evaluate on every visit so an old week-long entry expires sooner as
// the date approaches. Calendar days match the Northeast date picker.
export function freshness(daysAway){
  return (daysAway>14?168:daysAway>7?72:daysAway>=2?24:6)*hour;
}

function parse(params,todayISO){
  const today=dayNumber(todayISO),last=dayNumber(planningEnd(todayISO));
  const lat=Number(params.get('lat')),lon=Number(params.get('lon')),limit=Number(params.get('limit'));
  const dates=[...new Set((params.get('dates')||'').split(','))].sort();
  if(!Number.isInteger(lat-0.5)||!Number.isInteger(lon-0.5)||Math.abs(lat)>=90||Math.abs(lon)>=180||
      !driveLimits.includes(limit)||!dates.length||dates.length>5)return;
  for(const date of dates){
    const n=dayNumber(date);
    if(!Number.isInteger(n)||n<today||n>last||new Date(n*day).toISOString().slice(0,10)!==date)return;
  }
  return {lat,lon,dates,radius:limit+50,prefix:'region/'+lat+'/'+lon+'/'};
}

function missing(region,entries,now,today){
  const groups=[];
  for(const date of region.dates){
    const existing=entries.get(region.prefix+date);
    const covered=existing?.radius>=region.radius;
    if(covered&&now-existing.checked<freshness(dayNumber(date)-today))continue;
    const since=covered?existing.checked:0;
    const radius=covered?existing.radius:region.radius;
    const prev=groups.at(-1);
    if(prev&&dayNumber(prev.dates.at(-1))+1===dayNumber(date)&&prev.radius===radius&&!!prev.since===!!since){
      prev.dates.push(date);
      prev.since=Math.min(prev.since,since);
    }else groups.push({dates:[date],radius,since});
  }
  return groups;
}

// Reconcile account-wide usage once per refresh. Reserve before EVERY
// billable page, even if it fails or the process stops before the next page.
async function budget(api,store,now){
  const local=await store.get('usage');
  if(local?.end>now()&&local.used>=local.limit)throw Error('Budget exhausted');
  const quota=await api.quota();
  const start=Date.parse(quota.periodStart),end=Date.parse(quota.periodEnd);
  if(!(start<=now()&&now()<end)||!Number.isSafeInteger(quota.usedCalls)||quota.usedCalls<0||
      !Number.isSafeInteger(quota.quota)||quota.quota<1)throw Error('Usage unavailable');
  // A delayed usage report or an adjusted billing anchor cannot return
  // a reserved call to the pool while the previous period is still active.
  const reserved=local?.end>now()?local.used:0;
  const usage={start,end,limit:Math.min(monthlyCallLimit,quota.quota),
    used:Math.max(quota.usedCalls,reserved)};
  await store.put('usage',usage);
  return async()=>{
    if(now()>=end||usage.used>=usage.limit)throw Error('Budget exhausted');
    usage.used++;
    await store.put('usage',{...usage});
  };
}

async function merge(store,region,entries,group,checked,{updates,replace}){
  const writes={};
  for(const date of group.dates){
    const key=region.prefix+date;
    const original=replace?[]:entries.get(key).events;
    writes[key]={radius:group.radius,checked,events:original.filter(e=>!updates.has(e.id))};
  }
  // An identifier can move to another date. Evict its old occurrence even
  // when that other day is fresh, without advancing that day's checkpoint.
  for(const [key,value] of entries){
    if(!writes[key]&&value.events.some(e=>updates.has(e.id))){
      writes[key]={...value,events:value.events.filter(e=>!updates.has(e.id))};
    }
  }
  for(const event of updates.values()){
    if(event&&group.dates.includes(event.date))writes[region.prefix+event.date].events.push(event);
  }
  await store.put(writes);
  for(const [key,value] of Object.entries(writes))entries.set(key,value);
}

export function concertCache({key,store,fetcher=fetch,now=Date.now,pause}){
  const api=provider(key,fetcher);
  const ratings=listenerLookup({store,fetcher,now,pause});
  const calendars=venueCalendars({store,fetcher,now});
  async function search(params){
    const includeVenues=params.get('calendars')==='1',readOnly=params.has('listeners');
    if(!key&&!includeVenues)return {days:[]};
    const time=now(),todayISO=eastern.format(time),today=dayNumber(todayISO);
    const region=parse(params,todayISO);
    if(!region)return null;
    if(readOnly&&!includeVenues)return ratings(region,Number(params.get('listeners')));
    const extras=includeVenues?calendars(region,readOnly).catch(()=>[]):[];
    const entries=await store.list({prefix:region.prefix});
    const expired=[...entries.keys()].filter(k=>dayNumber(k.slice(-10))<today);
    if(!readOnly&&expired.length){
      await store.delete(expired);
      for(const k of expired)entries.delete(k);
    }
    const groups=missing(region,entries,time,today);
    if(!readOnly&&key&&groups.length&&!((await store.get('retryAfter'))>time)){
      try{
        const reserve=await budget(api,store,now);
        for(const group of groups){
          const checked=now();
          const changes=await api.events(region,group,reserve);
          await merge(store,region,entries,group,checked,changes);
        }
      }catch{
        // Preserve the last complete answer on outages, 429s and quota stops.
        await store.put('retryAfter',now()+5*60000);
      }
    }
    const days=[],supplement=await extras;
    for(const date of region.dates){
      const item=entries.get(region.prefix+date);
      const additions=supplement.filter(e=>e.date===date);
      const covered=item?.radius>=region.radius;
      if(!covered&&!additions.length)continue;
      const events=covered?item.events.map(({headliners,venueId,capacity,...event})=>event):[];
      const checked=Math.min(covered?item.checked:Infinity,...additions.map(e=>e.calendarChecked));
      days.push({date,checked,events:combineShows(events,additions),
        ...(!covered?{calendarOnly:true}:{}),
        stale:!!(covered&&now()-item.checked>=freshness(dayNumber(date)-today))||
          additions.some(e=>now()-e.calendarChecked>=24*hour)});
    }
    if(readOnly){
      // Resolve the closest shows first, even if a wider search filled the cache.
      const shows=days.flatMap(d=>d.events).filter(e=>miles(region,e)<=region.radius)
        .sort((a,b)=>miles(region,a)-miles(region,b));
      return ratings(region,Number(params.get('listeners')),shows);
    }
    return days.length?{days,artistStats:true}:{days};
  }
  // One queue per store. Concurrent or overlapping misses re-read any
  // finished pages before deciding whether there is still work to do.
  // Listener lookups are rate-limited separately so they never block event results.
  const queues={concerts:Promise.resolve(),artists:Promise.resolve()};
  return params=>{
    const queue=params.has('listeners')?'artists':'concerts';
    const result=queues[queue].then(()=>search(params));
    queues[queue]=result.catch(()=>{});
    return result;
  };
}
