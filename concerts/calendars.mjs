import {miles} from '../tools/weekend/lib/geo.mjs';

// These public calendars have stable addresses. Never fetch a URL supplied
// by a visitor or follow a ticket link to discover additional events.
const locations={
  passim:['Club Passim','Cambridge, MA',42.3743,-71.1203,'https://www.passim.org/live-music/'],
  city:['City Winery Boston','Boston, MA',42.3646,-71.0589,'https://citywinery.com/pages/events/boston'],
  space:['Space Ballroom','Hamden, CT',41.354,-72.926,'https://spaceballroom.com/'],
  college:['College Street Music Hall','New Haven, CT',41.306,-72.929,'https://collegestreetmusichall.com/'],
  hartford:['Infinity Hall Hartford','Hartford, CT',41.7635,-72.6693,'https://www.infinityhall.com/Events/'],
  norfolk:['Infinity Hall Norfolk','Norfolk, CT',41.9906,-73.1993,'https://www.infinityhall.com/Events/']
};
const cityURL='https://awsapi.citywinery.com/api/events?location=Boston&pageSize=100';
const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const entities={amp:'&',nbsp:' ',quot:'"',apos:"'",rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—'};
const clean=s=>(s||'').replace(/<[^>]*>/g,' ').replace(/&(#\d{1,7}|[a-z]+);/gi,(all,k)=>{
  if(k[0]!=='#')return entities[k]??all;
  const n=Number(k.slice(1));
  return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
}).replace(/\s+/g,' ').trim();
const slug=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]/g,'');
function event(key,title,start,path,soldOut,genre='',support=[],room){
  const [base,town,lat,lon,source]=locations[key];
  const venue=room||base;
  const label=clean(title).replace(/\s*\*LOW TICKET ALERT\*/i,'').trim();
  const parts=start?.match(/^(\d{4}-\d\d-\d\d)[T ]([01]\d|2[0-3]):([0-5]\d)/);
  if(!parts||!label||label.length>200||!path||/club closed|cancelled|canceled|postponed|^test\b|\btrivia\b|music bingo|comedy show/i.test(label))return;
  const [,date,h,m]=parts;
  const time=(Number(h)%12||12)+(m==='00'?'':':'+m)+(Number(h)<12?' am':' pm');
  const url=new URL(path,source);
  if(url.origin!==(key==='city'?'https://tickets.citywinery.com':new URL(source).origin))return;
  const lead=label.replace(/^an (?:intimate )?evening with\s+/i,'').split(/ [–—-] |: | w\/ | featuring | feat\. /i)[0].trim();
  const artists=[...new Set([lead,...support.map(clean).filter(Boolean)])];
  return {id:'venue-'+key+'-'+date+'-'+h+m+'-'+slug(url.pathname).slice(-60),kind:'music',
    name:label+' at '+venue,venue,town,lat,lon,date,time,url:url.href,calendar:source,artists,lead,genre,soldOut};
}

// Parse published calendar fields only. Neither scripts nor markup execute.
export function passimShows(html){
  const shows=[];
  const calendar=html.match(/\bevents:\s*\[\s*(\{title:[\s\S]*?)\s*\]\s*[,}]/)?.[1]||'';
  for(const part of calendar.split('{title: ').slice(1)){
    const title=part.match(/^"([^"]+)"/)?.[1];
    const link=part.match(/link: "(https:\/\/www\.passim\.org\/live-music\/events\/[^"]+)"/)?.[1];
    if(!link||!title||/ at (?:Arrow Street Arts|The Sinclair)|^Boston Celtic Music Festival$/i.test(title))continue;
    const start=part.match(/start: "([^"]+)"/)?.[1];
    const genre=part.match(/categories: "([^",]+)/)?.[1];
    shows.push(event('passim',title,start,link,/sold.out/i.test(part),genre));
  }
  return shows.filter(Boolean);
}

export function ctShows(html,key){
  const shows=[];
  for(const part of html.split('<article ').slice(1)){
    const block=part.split('</article>')[0];
    const location=clean(block.match(/class="sg__location location">([^<]+)/)?.[1]);
    if(!block.includes('status-live')||location!==locations[key][0])continue;
    const title=block.match(/id="wfea-popup-title-[^"]+" href="(\/info-page-sg\/e\/[^"]+)"[^>]*>([^<]+)</);
    if(!title)continue;
    const start=block.match(/datetime="([^"]+)"/)?.[1];
    const summary=clean(block.match(/class="sg__summary">([^<]+)/)?.[1]);
    const support=/^with /i.test(summary)?summary.slice(5).split(', '):[];
    shows.push(event(key,title[2],start,title[1],/event__sold-out/.test(block),'',support));
  }
  return shows.filter(Boolean);
}

export function infinityShows(html){
  const shows=[];
  for(const part of html.split('<article data-date=').slice(1)){
    const block=part.split('</article>')[0];
    const link=block.match(/href="(\/Events\/[^"]+)" class="(hartford|norfolk)"/);
    const date=block.match(/datetime="(\d\d)-(\d\d)-(\d{4})">[^<]*? AT (\d{1,2})(?::(\d\d))? (AM|PM)/);
    if(!link||!date)continue;
    const [,mo,d,y,h,m,ampm]=date;
    const hours=String(Number(h)%12+(ampm==='PM'?12:0)).padStart(2,'0');
    const title=block.match(/<h1>([^<]+)<\/h1>/)?.[1];
    shows.push(event(link[2],title,y+'-'+mo+'-'+d+'T'+hours+':'+(m||'00'),link[1],/sold.out/i.test(block)));
  }
  return shows.filter(Boolean);
}

const musicGenres=new Set(['R&B-Soul','Pop','Rock','Country','Americana','Global','Blues-Jazz','Tribute','Hip-Hop','R&B','Folk','Gospel','Jazz','Classical','Electronic','Indie']);
export function wineryShows(events){
  const shows=[];
  for(const item of events){
    const genre=item.genre?.find(g=>musicGenres.has(g));
    const room=item.location?.name;
    if(!genre||!['Main Stage, City Winery Boston','Haymarket Lounge at City Winery Boston'].includes(room))continue;
    if(!/^https:\/\/schema.org\/(EventScheduled|SoldOut)$/.test(item.eventStatus))continue;
    const path=item.url?.match(/^(?:https:\/\/[^/]+)(\/event\/[a-z0-9-]+)(?:\?.*)?$/i)?.[1];
    const start=Date.parse(item.startDate);
    if(!path||!Number.isFinite(start))continue;
    // City Winery supplies absolute times, sometimes with a Central offset.
    const label=room.startsWith('Main')?'City Winery Boston · Main Stage':'City Winery Boston · Haymarket Lounge';
    shows.push(event('city',item.name,eastern.format(start),'https://tickets.citywinery.com'+path,
      item.eventStatus.endsWith('/SoldOut'),genre,[],label));
  }
  return shows.filter(Boolean);
}

async function fetchShows(key,fetcher){
  async function read(url){
    const r=await fetcher(url,{signal:AbortSignal.timeout(5500),redirect:'manual',
      headers:{'User-Agent':'WeekendPlanner/1.1 (https://www.elidoggart.com/tools/weekend/)'}});
    if(!r.ok)throw Error('Calendar unavailable');
    return r;
  }
  if(key==='city'){
    const events=[];
    for(let page=1;page<=4;page++){
      const data=await (await read(cityURL+(page>1?'&page='+page:''))).json();
      if(Number(data.page)!==page||!Array.isArray(data.events)||!(data.totalPages>=page))throw Error('Incomplete calendar');
      events.push(...data.events);
      if(page===Number(data.totalPages))return wineryShows(events);
    }
    throw Error('Too many calendar pages');
  }
  const html=await (await read(locations[key][4])).text();
  if(key==='passim')return passimShows(html);
  if(key==='hartford')return infinityShows(html);
  return ctShows(html,key);
}

const hour=3600000;
export function venueCalendars({store,fetcher,now}){
  return async(region,readOnly)=>{
    const keys=Object.keys(locations).filter(key=>{
      const [,,lat,lon]=locations[key];
      return miles(region,{lat,lon})<=region.radius;
    }).map(k=>k==='norfolk'?'hartford':k);
    const lists=await Promise.all([...new Set(keys)].map(async key=>{
      const cacheKey='calendar/'+key;
      let item=await store.get(cacheKey);
      if(!readOnly&&!(item?.retry>now())){
        try{
          const shows=await fetchShows(key,fetcher);
          if(!shows.length)throw Error('No parseable events');
          item={shows,checked:now(),retry:now()+24*hour};
        }catch{
          item={...item,retry:now()+8*hour};
        }
        await store.put(cacheKey,item);
      }
      if(!item?.checked||now()-item.checked>72*hour)return [];
      return item.shows.filter(e=>region.dates.includes(e.date)&&miles(region,e)<=region.radius)
        .map(e=>({...e,calendarChecked:item.checked}));
    }));
    return lists.flat();
  };
}

// Same room and time wins over different billing order. Preserve JamBase's
// attribution, primary ticket URL and identifier when both sources list a gig.
export function combineShows(base,extras){
  const shows=[...base];
  for(const extra of extras){
    const i=shows.findIndex(p=>{
      if(p.date!==extra.date||miles(p,extra)>0.6)return false;
      const a=slug(p.venue),b=slug(extra.venue);
      if(a!==b&&!((a==='citywineryboston'||a==='infinityhall')&&b.startsWith(a)))return false;
      if(p.time===extra.time&&a===b)return true;
      if(p.time!==extra.time&&p.time!=='Time TBA')return false;
      return (p.artists||[p.name]).some(s=>extra.artists.some(t=>slug(s)===slug(t)));
    });
    if(i<0)shows.push(extra);
    else{
      const original=shows[i];
      shows[i]={...original,soldOut:original.soldOut||extra.soldOut,
        artists:[...new Set([...(original.artists||[]),...extra.artists])],
        time:original.time==='Time TBA'?extra.time:original.time};
    }
  }
  return shows;
}
