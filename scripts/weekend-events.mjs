// Optional, local-only bridge. The key stays in the preview process and is
// never written into the static site, request logs, or a browser response.
import {weekends,allowedDates,plus} from '../tools/weekend/lib/planner.mjs';

export function geohash(lat,lon){
  const alphabet='0123456789bcdefghjkmnpqrstuvwxyz';
  const axes=[[-180,180,lon],[-90,90,lat]];
  let out='',bits=0;
  for(let i=0;i<35;i++){
    const axis=axes[i%2],mid=(axis[0]+axis[1])/2;
    const high=axis[2]>=mid;
    axis[high?0:1]=mid;
    bits=bits*2+Number(high);
    if(i%5===4){out+=alphabet[bits];bits=0}
  }
  return out;
}

export function normalizeShows(data,dates){
  const events=[];
  for(const e of data?._embedded?.events||[]){
    const v=e._embedded?.venues?.[0],start=e.dates?.start;
    if(!e.id||!v?.name||!e.name||!dates.includes(start?.localDate)||!v.location?.latitude||!v.location.longitude)continue;
    if(['cancelled','canceled','postponed'].includes(e.dates.status?.code))continue;
    const lat=Number(v.location.latitude),lon=Number(v.location.longitude);
    if(!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
    let url;
    try{url=new URL(e.url)}catch{continue}
    if(url.protocol!=='https:'||!/(^|\.)(ticketmaster\.(com|ca)|livenation\.com)$/i.test(url.hostname))continue;
    const [h,m]=(start.localTime||'').split(':');
    const time=!h||!m?'Time TBA':(Number(h)%12||12)+(m==='00'?'':':'+m)+(Number(h)<12?' am':' pm');
    events.push({id:'tm-'+e.id,name:e.name,kind:'music',venue:v.name,lat,lon,
      town:[v.city?.name,v.state?.stateCode||v.country?.countryCode].filter(Boolean).join(', '),
      artists:(e._embedded?.attractions||[]).map(a=>a.name).filter(Boolean),genre:e.classifications?.[0]?.genre?.name,
      time,date:start.localDate,url:url.href,ticketmaster:true});
  }
  return events;
}

const cache=new Map();
export async function localShows(params,key,fetcher=fetch){
  const lat=Number(params.get('lat')),lon=Number(params.get('lon')),radius=Number(params.get('limit'));
  const dates=params.has('dates')?allowedDates(params.get('dates').split(',')):weekends().find(pair=>pair[0]===params.get('start'));
  if(!key||!params.has('lat')||!params.has('lon')||!dates?.length||!Number.isFinite(lat+lon)||
    Math.abs(lat)>90||Math.abs(lon)>180||![25,50,100,150,200,250,300].includes(radius))return [];
  const geoPoint=geohash(lat,lon);
  const id=date=>[geoPoint,radius,date].join('/');
  const now=Date.now();
  for(const [k,item] of cache)if(item.until<=now)cache.delete(k);
  const missing=dates.filter(date=>!cache.has(id(date)));
  const spans=[];
  for(const date of missing){
    if(!spans.length||plus(spans.at(-1).at(-1),1)!==date)spans.push([]);
    spans.at(-1).push(date);
  }
  for(const span of spans){
    const query=new URLSearchParams({geoPoint,radius,unit:'miles',classificationName:'music',
      localStartDateTime:span[0]+'T00:00:00,'+span.at(-1)+'T23:59:59',size:150,apikey:key});
    const pending=(async()=>{
      const response=await fetcher('https://app.ticketmaster.com/discovery/v2/events.json?'+query,
        {signal:AbortSignal.timeout(4200),redirect:'error'});
      if(!response.ok)throw Error('Could not load live events');
      return normalizeShows(await response.json(),span);
    })().catch(error=>{
      for(const date of span)cache.delete(id(date));
      throw error;
    });
    for(const date of span)cache.set(id(date),{pending,until:now+8*3600000});
  }
  const days=dates.map(async date=>(await cache.get(id(date)).pending).filter(event=>event.date===date));
  while(cache.size>512)cache.delete(cache.keys().next().value);
  return (await Promise.all(days)).flat();
}
