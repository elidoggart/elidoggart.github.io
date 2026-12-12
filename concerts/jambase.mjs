// Server only. Never pass the API key or upstream response through to the browser.
const base='https://api.data.jambase.com/v3/';
const genres={'edm':'Electronic','country-music':'Country','jamband':'Jam','jam-band':'Jam'};
const label=s=>typeof s==='string'?s.trim():'';
const title=s=>genres[s]||s.replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase());
function secure(value,jambaseOnly=false){
  try{
    const url=new URL(value);
    if(jambaseOnly&&url.hostname!=='www.jambase.com'&&url.hostname!=='jambase.com')return;
    if(url.protocol==='https:'&&!url.username&&!url.password)return value;
  }catch{}
}

export function show(event){
  if(event.deletionStatus||!['scheduled','rescheduled'].includes(event.eventStatus))return null;
  const venue=event.location,address=venue?.address;
  const lat=Number(venue?.geo?.latitude??NaN),lon=Number(venue?.geo?.longitude??NaN);
  const start=/^(\d{4}-\d\d-\d\d)(?:T(\d\d):(\d\d))?/.exec(event.startDate);
  // Keep the primary ticket URL, including its original query string, verbatim.
  const ticket=event.offers?.filter(o=>o.category==='ticketingLinkPrimary').map(o=>secure(o.url)).find(Boolean);
  const url=ticket||secure(event.url,true);
  if(!start||!label(event.name)||!label(venue?.name)||!Number.isFinite(lat+lon)||
      Math.abs(lat)>90||Math.abs(lon)>180||!url)return null;
  // JamBase supplies the venue's local time without a UTC offset.
  const [,date,h,m]=start;
  const time=h?(Number(h)%12||12)+(m==='00'?'':':'+m)+(Number(h)<12?' am':' pm'):'Time TBA';
  const performers=event.performer||[];
  const genre=performers.flatMap(p=>p.genre||[]).map(label).find(Boolean);
  const region=address?.addressRegion;
  const lead=performers.find(p=>p['x-isHeadliner']===true)||performers.find(p=>p['x-performanceRank']===1)||performers[0];
  return {id:'jb-'+event.identifier,kind:'music',jambase:true,hasTicket:!!ticket,venue:label(venue.name),lat,lon,
    lead:label(lead?.name),
    name:label(event.name),town:[address?.addressLocality,region?.alternateName||region?.name].map(label).filter(Boolean).join(', '),
    artists:performers.map(p=>label(p.name)).filter(Boolean),genre:genre?title(genre):'',date,time,url};
}

export function provider(key,fetcher){
  async function get(path){
    const response=await fetcher(base+path,{
      headers:{Authorization:'Bearer '+key,Accept:'application/json','User-Agent':'WeekendPlanner/1.0 (https://www.elidoggart.com/tools/weekend/)'},
      redirect:'manual',signal:AbortSignal.timeout(8000)
    });
    if(!response.ok)throw Error('Concert service unavailable');
    return response.json();
  }

  async function events(region,group,reserve){
    const {dates,radius,since}=group;
    const query=new URLSearchParams({
      eventType:'concerts',eventDateFrom:dates[0],eventDateTo:dates.at(-1),
      geoLatitude:region.lat,geoLongitude:region.lon,geoRadiusAmount:radius,geoRadiusUnits:'mi',perPage:100
    });
    if(since)query.set('dateModifiedFrom',new Date(since-5*60000).toISOString());
    const updates=new Map();
    for(let page=1;;page++){
      query.set('page',page);
      await reserve();
      const data=await get('events?'+query);
      const total=data.pagination?.totalPages;
      if(data.success===false||!Array.isArray(data.events)||!Number.isInteger(total)||total<0||
        data.pagination.page!==page||(!data.events.length&&page<total))throw Error('Incomplete event page');
      // A gap in removal history means old listings cannot safely be merged.
      if(since&&(data.removals?.complete===false||data.removals?.scope==='none')){
        return events(region,{...group,since:0},reserve);
      }
      for(const event of data.events){
        if(!label(event.identifier))throw Error('Missing event identifier');
        updates.set('jb-'+event.identifier,show(event));
      }
      if(page>=total)return {updates,replace:!since};
    }
  }
  return {quota:()=>get('quota'),events};
}
