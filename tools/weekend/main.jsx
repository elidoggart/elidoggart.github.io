import React,{useState,useEffect,useRef,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MountainSnow, Mountain, Bike, Backpack, Footprints, CircleHelp, Music2, Drama, CableCar, LocateFixed, MapPin,
  CloudSun, CloudMoon, Cloud, CloudFog, Moon, CloudRain, CloudSnow, CloudLightning, Sun,
  Map as MapIcon, ArrowUpRight, CalendarDays, Route, Bookmark, ChevronDown, Navigation,
  Wind, Droplets, X, ArrowRight, Maximize2, ArrowDown, ArrowUp, Snowflake, Clock3, House, BrickWall, Landmark, Dices
} from 'lucide-react';
import {example,activities,checked} from './lib/places.mjs';
import {weekends,pretty,rank,activityRate,trailMileCap,climbTypes,climbLabels,selectedClimbs,outdoorOptions,duration,preferences,allowedDates,isoDay,forecastEnd,plus} from './lib/planner.mjs';
import {isSki} from './lib/snow.mjs';
import {indoor,emptyTaste,readInterests,matchActivity,rankInside,localConcertMiles,maxConcertDrivePoints} from './lib/inside.mjs';
import {useMountainConditions} from './lib/mountain-directory.jsx';
import {passLabel,passMatches,passSites,statusDate,closureLabel} from './lib/resorts.mjs';
import {currentStatus} from './lib/terrain.mjs';
import {SkiBoard} from './lib/ski-board.jsx';
import {FestivalDetails,FestivalEditor,useFestivals} from './lib/festival-controls.jsx';
import {readFestivals} from './lib/festivals.mjs';
import {shortDate,DatePicker,SnowControls,SkiPassMenu,SportMenu,Interests,stamp} from './lib/controls.jsx';
import {driveLimits} from './lib/concert-query.mjs';
import {geocode,locate,plan,openResorts,weatherLimited,concertEndpoint,concertListings,concertListeners} from './lib/services.mjs';

const icons={downhill:CableCar,touring:MountainSnow,bike:Bike,pack:Footprints,climb:Mountain,music:Music2,festival:Drama,gym:BrickWall,museum:Landmark,games:Dices};
const notes={
  downhill:'Check lift status, snow cover and open terrain with the resort.',
  touring:'Check snow cover and the local avalanche forecast. This score says nothing about avalanche danger.',
  bike:'Check trail closures and ground conditions before riding.',
  pack:'Check trail access and summit conditions. The forecast is for the starting point.',
  climb:'Check access, closures and whether the rock is dry.',
  gym:'Check holiday hours and belay requirements with the gym.',
  museum:'Check for holiday changes and last admission before you leave.',
  games:'Public hours only. Confirm holiday hours and room availability separately.',
  festival:'Check with the organizer for schedule changes and ticket availability.',
  music:'Check the venue for current times and ticket availability.'
};
const weatherIcons={'Partly cloudy':CloudSun,Clear:Sun,Overcast:Cloud,Fog:CloudFog,Rain:CloudRain,
  Snow:CloudSnow,'Wintry mix':CloudSnow,'Freezing rain':CloudRain,Thunderstorms:CloudLightning};
const distance=p=>(p.estimate?'≈ ':'')+(p.mi<1?'<1':Math.round(p.mi))+' mi';
function Weather({day,night,size=15}){
  const Icon=night&&day.condition==='Clear'?Moon:night&&day.condition==='Partly cloudy'?CloudMoon:weatherIcons[day.condition];
  return <Icon size={size} aria-hidden/>;
}
function Link({href,children,nofollow=false,...rest}){
  return <a href={href} target="_blank" rel={nofollow?'nofollow noopener noreferrer':'noopener noreferrer'} {...rest}>{children}</a>;
}
function JamBaseCredit(){
  return <Link href="https://www.jambase.com/" nofollow>Concert data by JamBase</Link>;
}
function ShowLink({place,className}){
  const label=place.hasTicket?'Tickets':'Show details';
  return <Link className={className} href={place.url} nofollow aria-label={label+' for '+place.name}>
    {label}<ArrowUpRight size={14} aria-hidden/>
  </Link>;
}

function AreaMap({origin,places,selected,onSelect}){
  const element=useRef(null),mapRef=useRef(null),choose=useRef(onSelect);
  choose.current=onSelect;
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const map=L.map(element.current,{scrollWheelZoom:false,zoomControl:false,attributionControl:false,zoomSnap:0.5});
    mapRef.current=map;
    L.control.zoom({position:'topleft'}).addTo(map);
    L.control.attribution({prefix:false}).addTo(map);
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    let loaded=false;
    tiles.on('tileload',()=>{loaded=true;setOffline(false)});
    tiles.on('load',()=>{if(!loaded)setOffline(true)});
    tiles.addTo(map);
    const resize=new ResizeObserver(()=>map.invalidateSize({animate:false,pan:false}));
    resize.observe(element.current);
    return ()=>{resize.disconnect();map.remove()};
  },[]);
  useEffect(()=>{
    const map=mapRef.current;
    map.fitBounds([origin,...places].map(p=>[p.lat,p.lon]),{padding:[35,28],maxZoom:12,animate:false});
  },[origin,places]);
  useEffect(()=>{
    const map=mapRef.current;
    const layer=L.layerGroup().addTo(map);
    const home=L.marker([origin.lat,origin.lon],{
      title:origin.label,alt:'Starting point',zIndexOffset:400,keyboard:false,
      icon:L.divIcon({className:'origin-marker',iconSize:[15,15]})
    }).bindTooltip(document.createTextNode(origin.label)).addTo(map);
    const project=p=>map.latLngToLayerPoint([p.lat,p.lon]);
    // Collapse dense areas at low zoom. Keep the active row visible, even
    // in the middle of a group. At street scale, separate shared venues.
    function draw(){
      layer.clearLayers();
      const used=[project(origin)],groups=[];
      for(const [i,p] of places.entries()){
        const point=project(p);
        const group=places.length>8&&map.getZoom()<13&&p.id!==selected&&
          groups.find(g=>g.places[0].id!==selected&&g.point.distanceTo(point)<38);
        if(group){
          group.places.push(p);
          group.point=group.point.add(point.subtract(group.point).divideBy(group.places.length));
        }else groups.push({places:[p],point,i});
      }
      for(const g of groups){
        const p=g.places[0],active=p.id===selected,many=g.places.length>1;
        const pt=g.point;
        let offset=pt;
        for(let i=0;i<24&&used.some(x=>x.distanceTo(offset)<28);i++){
          const radius=29*(1+Math.floor(i/8));
          const angle=(i%8)*Math.PI/4;
          offset=pt.add([Math.cos(angle)*radius,Math.sin(angle)*radius]);
        }
        used.push(offset);
        const anchor=map.layerPointToLatLng(offset);
        if(offset!==pt){
          const actual=map.layerPointToLatLng(pt);
          L.polyline([actual,anchor],{interactive:false,color:'#232421',opacity:.75,weight:1}).addTo(layer);
          L.circleMarker(actual,{interactive:false,radius:2,color:'#232421',weight:0,fillOpacity:1}).addTo(layer);
        }
        const title=many?'Zoom in to '+g.places.length+' places':p.name+(p.lowSnow?', low snow':p.closed?', '+closureLabel(p):'');
        const icon=L.divIcon({className:'number-marker'+(many?' group':active?' active':'')+(p.closed||p.lowSnow?' closed':''),
          html:many?'+'+g.places.length:String(p.rowNumber??g.i+1),iconSize:many?[30,30]:[25,25]});
        const pin=L.marker(anchor,{icon,title,alt:title,zIndexOffset:active?800:0}).addTo(layer);
        pin.bindTooltip(document.createTextNode(title),{direction:'top',offset:[0,-12]});
        const open=()=>{
          if(many)map.fitBounds(g.places.map(q=>[q.lat,q.lon]),{padding:[45,40],maxZoom:14,animate:false});
          else choose.current(p.id);
        };
        pin.on('click',open);
        pin.on('keydown',e=>{if(e.originalEvent.key==='Enter')open()});
        pin.getElement().setAttribute('aria-label',title);
        if(!many)pin.getElement().setAttribute('aria-pressed',String(active));
      }
    }
    draw();
    const active=places.find(p=>p.id===selected);
    if(active)map.panInside([active.lat,active.lon],{padding:[32,32],animate:false});
    map.on('zoomend',draw);
    return ()=>{map.off('zoomend',draw);map.removeLayer(layer);map.removeLayer(home)};
  },[origin,places,selected]);
  function reset(){
    mapRef.current.fitBounds([origin,...places].map(p=>[p.lat,p.lon]),{padding:[35,28],maxZoom:12,animate:false});
  }
  return <div className="map-frame">
    <div className="map" ref={element} role="region" aria-label="Destination map"/>
    <button className="fit" onClick={reset} title="Fit all places on the map" aria-label="Fit all places on the map"><Maximize2 size={15}/></button>
    {offline&&<span className="offline">Map tiles unavailable</span>}
  </div>;
}

function Save({place,saved,onSave}){
  return <button type="button" className="save" aria-label={(saved?'Remove bookmark for ':'Bookmark ')+place.name} aria-pressed={saved}
    title={saved?'Remove bookmark':'Save place'} onClick={()=>onSave(place.id)}>
    <Bookmark size={16} fill={saved?'currentColor':'none'}/>
  </button>;
}
function weatherColors({tempBand,wetness,label}){
  return label==='Storm'?'wx-Storm':'wx-'+tempBand+' wx-'+wetness;
}
function WeatherCell({day,date,snow}){
  if(!day&&date>forecastEnd())return <span className="weather-cell" title="Outside the forecast window"><small>{pretty(date)}</small>—</span>;
  const colors=day?weatherColors(day):'';
  const context=snow?.forecast?'Snow by 9 am local':'Snow in the last 48 hours';
  const title=day?[day.why,day.condition,day.chance+'% precipitation',day.wind+' mph wind'].join(' · '):'Forecast unavailable';
  return <span className={'weather-cell '+colors} title={title+(snow?' · '+context+' '+inches(snow.amount):'')}>
    <small>{shortDate(date)}</small>
    {day?<span className="weather-chip"><span><Weather day={day} size={18}/><b>{day.temp}°</b></span>
      <em>{day.label}</em></span>:<span className="empty-score">—</span>}
    {snow&&<span className="daily-snow" title={context}>{snow.cover?.low?'Low snow':snow.cover?.thin?'Thin base':<><Snowflake size={12}/>{inches(snow.amount)}</>}</span>}
  </span>;
}
function WeatherKey(){
  const temperatures=['Cold','Cool','Good','Warm','Hot'];
  return <div className="weather-guide">
    <table className="weather-key" aria-label="Weather colors by temperature and rain">
      <thead><tr><td/>{temperatures.map(t=><th key={t} scope="col">{t}</th>)}</tr></thead>
      <tbody>{['Dry','Damp','Wet'].map(wetness=><tr key={wetness}>
        <th scope="row">{wetness}</th>
        {temperatures.map(tempBand=><td key={tempBand} className={weatherColors({tempBand,wetness})}/>)}
      </tr>)}</tbody>
    </table>
    <div className="weather-symbols">
      <span className="wx-Storm"><CloudLightning size={16}/>Thunderstorms</span>
      <span><CloudSnow size={17}/>Snow</span>
    </div>
  </div>;
}
const inches=n=>Number.isFinite(n)?n+'″':'—';
function Snowfall({p}){
  const {season,recent,official,page,focus}=p.snow;
  const prediction=focus.forecast;
  const day=shortDate(focus.date);
  return <section className="snowfall">
    <div className="snow-title"><strong><Snowflake size={15}/> Snowfall</strong>
      {(page||p.statusUrl)&&<Link href={page||p.statusUrl}>Mountain report <ArrowUpRight size={13}/></Link>}
    </div>
    <div className="snow-metrics">{[prediction?[focus,'amount','By '+day+' · 9 am']:[recent,48,'Last 48 hours'],[season,'season','Season to date']].map(([source,key,label])=>{
      const model=source!==official;
      const valid=Number.isFinite(source?.[key]);
      return <div key={key}><div>{label} <b>{valid&&model?'≈ ':''}{inches(source?.[key])}</b></div>
        <small>{!valid?'No reading':key==='amount'?source.hours+'h forecast · local time':(model?(key==='season'?'Model since Oct 1':'Model estimate'):'Resort report')+' · '+stamp(source.asOf,false)}</small></div>;
    })}</div>
    {!prediction&&recent?.asOf&&<p className="note">As of {stamp(recent.asOf)}{recent!==official&&Number.isFinite(recent.elevation)?' at '+Math.round(recent.elevation*3.28084).toLocaleString('en-US')+' ft':''}</p>}
  </section>;
}
const campLabel='Backcountry tent camping available in this area';
const routeUnit=p=>p.climbTypes?.length===1?(p.climbTypes[0]==='boulder'?'boulder problems':'top-rope routes'):'routes';
function terrainText(p) {
  if(p.kind==='climb'){
    if(selectedClimbs(p)==null){
      const total=p.routes?.count;
      return total?(p.routes.approx?'≈ ':'')+total.toLocaleString('en-US')+' total · Styles unknown':'Style counts unknown';
    }
    const {topRope,boulder,scope}=p.routes;
    const labels={topRope:topRope.toLocaleString('en-US')+' top rope',
      boulder:boulder.toLocaleString('en-US')+(boulder===1?' boulder':' boulders')};
    return [...(p.climbTypes??climbTypes).map(k=>labels[k]),scope].filter(Boolean).join(' · ');
  }
  const t=p.trails;
  if(!t)return '';
  const amount=t.mapped&&t.miles>=10?Math.round(t.miles):t.miles;
  const label=(t.mapped||t.qual==='~'?'≈ ':'')+amount+(t.qual==='+'?'+':'')+' mi';
  return label+' '+(t.scope||'of trails');
}

function TrailDetails({place:p}){
  const rate=activityRate(p);
  const terrain=terrainText(p);
  const guide=p.trails?.mapped?'https://www.openstreetmap.org/#map=13/'+p.lat+'/'+p.lon:p.routes?.source||p.trails?.source||p.url;
  const approx=p.estimate||p.routes?.approx||p.trails?.mapped||p.trails?.qual==='~';
  const unit=p.kind==='downhill'?'open runs':p.kind==='climb'?routeUnit(p):'trail mi';
  const pace=rate?.perHour!=null?(approx?'≈ ':'')+rate.perHour.toLocaleString('en-US',{maximumFractionDigits:1})+
    (!rate.capped&&p.trails?.qual==='+'?'+':'')+' '+unit+' per drive hour':'';
  if(!terrain&&!p.camp&&!p.noBackpacking&&!pace)return null;
  return <div className="trail-details">
    {terrain&&<Link href={guide}>{terrain}<ArrowUpRight size={13}/></Link>}
    {rate?.capped?<div>Score uses {trailMileCap} mi{pace&&' · '+pace}</div>:pace&&<span>{terrain?' · ':''}{pace}</span>}
    {p.kind==='climb'&&selectedClimbs(p)==null&&p.routes&&<div>Includes all climbing styles. No routes-per-hour adjustment.</div>}
    {p.noBackpacking&&<div className="camp-rule"><Link href={p.noBackpacking.source}>No backpacking<ArrowUpRight size={13}/></Link> · {p.noBackpacking.note}</div>}
    {p.camp&&<div className="camp-details"><Backpack size={16} aria-hidden="true"/><div>
      <Link href={p.camp.source}>Backcountry tent camping<ArrowUpRight size={13}/></Link>
      <div>{p.camp.note}</div>
    </div></div>}
  </div>;
}

function hoursSummary(schedule){
  const weekdays=schedule.map(({date})=>pretty(date,{weekday:'short'}));
  const repeat=new Set(weekdays).size!==weekdays.length;
  const groups=new Map();
  schedule.forEach(({date,hours,uncertain},i)=>{
    const label=uncertain?'Check holiday hours':hours;
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(repeat?shortDate(date):weekdays[i]);
  });
  return [...groups].map(([hours,days])=>{
    const label=days.length===schedule.length&&days.length>2?'All '+days.length+' days':days.join(', ');
    return {label,hours:hours||'closed'};
  });
}
function VenueHours({place:p}){
  return <section className="venue-hours" aria-label="Opening hours">
    <div><h3><Clock3 size={15}/>Public hours</h3>
      {p.hoursUrl&&<Link href={p.hoursUrl}>Check hours <ArrowUpRight size={13}/></Link>}
    </div>
    <dl>{p.schedule.map(({date,hours,uncertain})=><div key={date} className={hours?'':'day-closed'}>
      <dt><time dateTime={date}>{pretty(date,{weekday:'long',month:'short',day:'numeric'})}</time></dt>
      <dd>{uncertain?'Usually '+hours+' · Check holiday hours':hours||'Closed'}</dd>
    </div>)}</dl>
    {(p.room||p.visitNote)&&<p>{p.room||p.visitNote}</p>}
  </section>;
}

function Row({place:p,n,dates,active,onSelect,saved,onSave,showCapacity}){
  const Icon=icons[p.kind],inside=indoor(p);
  const capacity=p.rating?.venue?.size.toLocaleString('en-US');
  const terrain=terrainText(p);
  const hours=p.schedule?hoursSummary(p.schedule):[];
  const snowSummary=p.snow?', '+dates.map(date=>{
    const snow=p.snow.byDate[date];
    return shortDate(date)+' '+(Number.isFinite(snow.amount)?snow.amount+' inches of snow '+(snow.forecast?'by 9 am':'in the last 48 hours'):'snow data unavailable');
  }).join(', '):'';
  const eventDates=p.eventDays?.map(d=>pretty(d.date)).join(' · ');
  const eventTime=p.eventDays?.every(day=>day.time===p.time)?p.time:'Times vary';
  const spoken=p.eventDays?', '+p.setting+', '+p.eventDays.map(d=>pretty(d.date)+' '+d.time).join(', '):
    p.kind==='music'?(capacity?', venue capacity '+capacity:', capacity unknown'):
    inside?(showCapacity||p.match==null?'':', match '+p.match+' percent'):p.days.map((d,i)=>d?', '+shortDate(dates[i])+', '+d.label+', '+d.temp+' degrees Fahrenheit, '+d.why:'').join('');
  return <div className={'result'+(active?' active':'')+(p.closed?' closed':p.lowSnow?' low-snow':'')}>
    <button className="entry" onClick={()=>onSelect(p.id)} aria-pressed={active}
      aria-label={p.name+', '+p.town+', '+activities[p.kind]+', '+distance(p)+(terrain?', '+terrain:'')+(p.camp?', '+campLabel:'')+(hours.length?', '+hours.map(h=>h.label+' '+h.hours).join(', '):'')+(p.lowSnow?', low snow':p.closed?', '+closureLabel(p):spoken+snowSummary)}>
      <span className="index">{n}</span>
      <span className="title-cell">
        <strong>{p.name}{p.camp&&<span className="camp-icon" title={campLabel}><Backpack size={15} aria-hidden="true"/></span>}</strong>
        {p.eventDays?<span className="subtitle festival-subtitle"><Icon size={14}/>{eventDates} · {eventTime} · {p.town}</span>:
          p.schedule?<span className="subtitle venue-subtitle"><Icon size={14}/><span>{activities[p.kind]} · </span>{p.town}</span>:
          <span className="subtitle"><Icon size={14}/>{p.date?(p.soldOut?'Sold out · ':'')+pretty(p.date,{weekday:'short',month:'short',day:'numeric'})+' · '+p.time:activities[p.kind]} <span className="town">· {p.town}</span></span>}
        {terrain&&<span className="trail-length">{terrain}</span>}
        {p.accessNote&&<span className="pass-name">{p.accessNote}</span>}
        {p.kind==='downhill'&&<span className="pass-name">{passLabel(p)}{p.closed?
          (p.closure.projected?' · Est. opening '+p.closure.projected:''):' · '+p.openRuns+'/'+p.totalRuns+' trails open'}</span>}
        {p.snow&&<span className="season-total">Season snow <b>{Number.isFinite(p.snow.season?.season)&&p.snow.season!==p.snow.official?'≈ ':''}{inches(p.snow.season?.season)}</b></span>}
        {inside&&<span className={p.schedule?'venue-tags':'row-snow'}>{[p.venue,...p.styles,p.personal&&'Your event'].filter(Boolean).join(' · ')}</span>}
        {!!hours.length&&<span className="row-hours"><Clock3 size={13} aria-hidden/>
          <span>{hours.map(group=><span key={group.label}>{group.label} <span className="hours-range">{group.hours}</span></span>)}</span>
        </span>}
      </span>
      <span className="drive">{distance(p)}<small>{duration(p.minutes)}</small></span>
      {p.lowSnow?<span className="closed-status">Low snow</span>:p.closed?<span className="closed-status">{p.closure.reason}</span>:
        showCapacity?<span className="capacity" title={p.rating?.venue?.note}>{capacity||'—'}</span>:
        p.eventDays?<span className="setting">{p.setting}</span>:
        inside?<span className="match">{p.match==null?'—':p.match+'%'}</span>:
        dates.length>0&&<span className="day-strip">{p.days.slice(0,dates.length).map((d,i)=><WeatherCell key={i} day={d} date={dates[i]} snow={p.snow?.byDate[dates[i]]}/>)}</span>}
    </button>
    {(p.jambase||p.calendar)&&<ShowLink place={p} className="show-link"/>}
    <Save place={p} onSave={onSave} saved={saved}/>
  </div>;
}

function Details({place,number,dates,origin,onSave,saved,focus}){
  const loaded=useMountainConditions(origin,dates,place.closed&&place.kind==='downhill'?place:null);
  const p=loaded?{...loaded,snow:{...loaded.snow,focus:loaded.snow.byDate[focus]}}:place;
  const Icon=icons[p.kind];
  const destination=indoor(p)&&(!p.personal||p.venue)?(p.venue||p.name)+', '+p.town:p.lat+','+p.lon;
  const url='https://www.google.com/maps/dir/?'+new URLSearchParams({api:1,origin:origin.lat+','+origin.lon,destination,travelmode:'driving'});
  return <div className="details">
    <div className={p.closed?"detail-title closed":"detail-title"}><span className="index">{number}</span><h2>{p.name}</h2><Save place={p} onSave={onSave} saved={saved}/></div>
    <div className="detail-sub"><Icon size={15}/>{p.venue||activities[p.kind]} · {p.town}</div>
    {p.peak&&p.name!==p.peak&&<p className="note">Peak · {p.peak}</p>}
    {p.trailhead&&<p className="note">Drive estimate to {p.trailhead}</p>}
    <TrailDetails place={p}/>
    {p.name==='Farley Ledges'?<p className="note"><Link href="https://www.mountainproject.com/area/105987560/farley-ledges">Mountain Project</Link> flags a closure. The <Link href={p.url}>Western Massachusetts Climbers’ Coalition</Link> describes partial access. The original lot is unavailable. Leave the Northfield Mountain lot before dark and check the current access map before visiting.</p>:p.accessNote&&<p className="note">{p.accessNote}</p>}
    {p.date&&!p.eventDays&&<p className="show-time">{pretty(p.date,{weekday:'long',month:'short',day:'numeric'})} · {p.time}{p.soldOut?' · Sold out':''}</p>}
    {p.artists?.length>1&&<p className="note">{p.artists.join(' · ')}</p>}
    {p.calendar&&<p className="note"><Link href={p.calendar}>Venue calendar</Link> · Checked {stamp(p.calendarChecked)}</p>}
    <div className="links">
      <Link href={url}><Navigation size={13}/>{distance(p)} · {duration(p.minutes)}<ArrowUpRight size={14}/></Link>
      {p.eventDays?p.url&&<Link href={p.url}>{p.personal?'Event website':'Official schedule'}<ArrowUpRight size={14}/></Link>:
        p.jambase?<ShowLink place={p}/>:<Link href={p.url}>{p.ticketmaster?'Ticketmaster':p.date?'Show details':p.kind==='gym'?'Gym website':p.kind==='museum'?'Plan a visit':p.kind==='games'?'Private bookings':p.slug?'Indy details':p.url.startsWith('https://openskimap.org/')?'Ski map':p.forest?'Look up area':p.kind==='downhill'?'Resort website':p.kind==='climb'?'Access info':'Trail info'}<ArrowUpRight size={14}/></Link>}
    </div>
    {p.kind==='downhill'&&<div className="affiliation">{p.pass?<Link href={p.passUrl||passSites[p.pass]}>{passLabel(p)} ↗</Link>:passLabel(p)}
      <Link href={p.statusUrl}>{p.closed?closureLabel(p):p.openRuns+' of '+p.totalRuns+' trails open'} ↗</Link></div>}
    {p.snow&&focus<=forecastEnd()&&<Snowfall p={p}/>}
    {p.lowSnow&&<p className="note">Low snow estimate for the selected dates. Check local trail reports for access.</p>}
    {p.schedule&&<VenueHours place={p}/>}
    {p.eventDays?<FestivalDetails place={p}/>:
      !indoor(p)&&dates[0]>forecastEnd()?<p className="note">Weather for {pretty(dates[0])} is expected around {pretty(plus(dates[0],-15))}.</p>:p.kind==='downhill'&&p.closed&&!loaded?<p className="note" role="status">Loading forecast…</p>:indoor(p)?<div className="match-detail">
      {p.schedule?<div className="venue-interests">
        <h3>{p.match==null?'Interests':p.match+'% match'}</h3>
        <span>{p.styles.join(' · ')}</span>
      </div>:<>
        {p.rating.venue&&<p><Link href={p.rating.venue.source}>Venue capacity</Link> · {p.rating.venue.size.toLocaleString('en-US')}{p.rating.venue.note&&' · '+p.rating.venue.note}</p>}
        {p.listeners>0&&<p>{p.lead||p.artists?.[0]} · {p.listeners.toLocaleString('en-US')} unique <Link href="https://listenbrainz.org/">ListenBrainz</Link> {p.listeners===1?'listener':'listeners'} · All time</p>}
        {(p.matched||p.styles.length>0)&&<p>{[...new Set([p.matched,...p.styles].filter(Boolean))].join(' · ')}</p>}
      </>}
    </div>:<>
      <div className={'forecast'+(dates.length>2?' stacked':'')}>
        {dates.map((date,i)=>{
          const d=p.days[i],snow=p.snow?.byDate[date];
          return <section key={date}>
            <h3>{pretty(date,{weekday:'short',month:'short',day:'numeric'})}
              {d&&<span className={weatherColors(d)} title={d.why}>{d.label}</span>}</h3>
            {d?<><div className="conditions"><span className={weatherColors(d)}><Weather day={d} size={20}/></span>{d.min===d.max?d.min:d.min+'–'+d.max}°F · {d.condition}</div>
              <div className="stats"><span><Droplets size={13}/>{d.chance}%</span><span><Wind size={14}/>{d.wind} mph</span>
                {snow?<span><Snowflake size={13}/>{inches(snow.amount)} {snow.forecast?'by 9 am':'last 48h'}</span>:
                  d.snow>0&&<span><Snowflake size={13}/>{inches(d.snow)} forecast</span>}
                {p.camp&&<span title="Daily low"><Moon size={13}/>{d.low}°</span>}</div>
              {snow?.cover&&<p className="cover-depth">
                {snow.cover.depth!=null?'≈ '+inches(Math.round(snow.cover.depth*10)/10)+' on ground at 9 am':'Snow depth unknown'}
                {snow.cover.low?' · Low snow':snow.cover.thin?' · Thin base':''}
              </p>}
              {dates.length<=2&&<p className="why">{d.why}</p>}</>:<p>{date>forecastEnd()?'Forecast expected around '+pretty(plus(date,-15)):'Forecast unavailable'}</p>}
          </section>;
        })}
      </div>
      <p className="note"><Clock3 size={13}/>9 am–4 pm local · Preferred {preferences[p.kind]}</p>
    </>}
    <p className="note">{notes[p.kind]} {p.kind==='touring'&&<Link href="https://avalanche.org/us-avalanche-centers/">Avalanche centers ↗</Link>}</p>
  </div>;
}

function Scoring(){
  const dialog=useRef(null);
  return <>
    <button className="scoring-info" type="button" aria-haspopup="dialog" onClick={()=>{dialog.current.showModal();dialog.current.scrollTop=0}}>
      <CircleHelp size={15}/>How trips are scored
    </button>
    <dialog ref={dialog} className="info scoring" aria-labelledby="scoring-title">
      <div className="dialog-top"><h2 id="scoring-title">How trips are scored</h2>
        <button onClick={()=>dialog.current.close()} aria-label="Close"><X size={19}/></button>
      </div>
      <p><b>Best match</b> ranks every destination by its highest score across the selected days. Choose a date to use the same scoring for that day alone. Closed places come last.</p>
      <h3>Weather comes first</h3>
      <p>Each day starts at 100. Time outside the sport’s preferred temperature range, wind, precipitation and fog cost points. Conditions are local, from 9 am to 4 pm. Storms and freezing rain block bonuses. So does likely rain for climbing and skiing.</p>
      <p>Skiing gets up to 12 extra points, one per inch of recent or forecast snow for that day. The weather colors always describe the forecast alone.</p>
      <p>For backcountry skiing, under 12″ of estimated cover puts the trip at the bottom. From 12″ to under 24″, we use a quarter of the weather score and skip bonuses. Unknown cover stays unclassified. See Details &amp; sources for the assumptions.</p>
      <h3>How much terrain for the drive?</h3>
      <p>For hiking and mountain biking, we count up to <b>{trailMileCap} trail miles</b> before dividing by one-way driving hours. The full network mileage stays visible.</p>
      <p>Downhill skiing uses open runs per hour and climbing uses selected routes per hour. Backcountry skiing uses weather and snow alone. A longer drive has no separate penalty.</p>
      <p>The neutral rate is 10 trail miles or open runs per hour, or 100 climbing routes per hour. The same curve applies to each sport.</p>
      <div className="bands">
        <div><span>5 miles in 1 hour</span><span>−1.3 points</span></div>
        <div><span>20 miles in 2 hours</span><span>0 points</span></div>
        <div><span>40 miles in 2 hours</span><span>+1.3 points</span></div>
        <div><span>400 routes in 2 hours</span><span>+1.3 points</span></div>
      </div>
      <p>For a rate <i>r</i> and neutral rate <i>n</i>, the adjustment is <b>4 × (r − n) / (r + n)</b>. It stays within four points either way. Missing counts or mileage get no adjustment.</p>
      <p>Rock climbing counts only the styles you select. With both enabled, we add top-rope routes and boulder problems before dividing by driving hours. A climb tagged with both styles may count twice. Unknown style counts are neutral. Guide listings may include access restrictions.</p>
      <p>We use published network totals first. A + marks a lower bound. ≈ marks approximate distances, including mapped estimates. Named ski tours may show a specific route. Select the mileage for its source. The backpack marks documented backcountry tent sites. The Backpacking filter hides hikes with explicit restrictions on backcountry camping. Areas with unknown rules stay visible. Check permits and seasonal restrictions before you go.</p>
      <h3>Concerts</h3>
      <p>Artist popularity earns up to 50 points. Drives of {localConcertMiles} miles or less all earn {maxConcertDrivePoints} points. Longer drives earn 2,500 / (50 + miles), rounded to the nearest point. A 50-mile trip earns 25.</p>
      <p>We check the headliner or first billed artist against names and aliases on <Link href="https://musicbrainz.org/">MusicBrainz</Link>. For a unique match, we use the number of distinct <Link href="https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html">ListenBrainz listeners</Link> across all time. This sample can miss local acts and artists with similar names. Every tenfold increase in listeners adds 10 points, up to 50 at 100,000 listeners.</p>
      <p>When listener counts are missing, we estimate popularity from room size. We check venue and town listings first, then <Link href="https://www.wikidata.org/wiki/Property:P1083">Wikidata</Link> by name and location. The capacity link shows the source. Layouts vary, and capacity tells us nothing about tickets sold.</p>
      <p>Room size earns 50 × capacity / (600 + capacity) points. A 600-person room earns 25 points. Shows with neither measure also get 25.</p>
      <p>A favorite artist adds 25 points, otherwise a matching genre adds 10. The total is capped at 100.</p>
      <h3>Festivals &amp; Culture</h3>
      <p>Each event starts at 35 points. A one-day event adds 20, two to four days add 12 and five to ten add 6. The drive adds up to 30 points, halving at 60 miles. A match with your interests or an event you added earns another 15.</p>
      <h3>Other ways to sort</h3>
      <p>Best weather ignores driving and terrain. Shortest drive uses road distance. Snow sorting uses the selected ski day. Indoor matches use the interests you enter.</p>
    </dialog>
  </>;
}

function Info({dialog,checkedAt}){
  return <dialog className="info" ref={dialog} aria-labelledby="about">
    <div className="dialog-top"><h2 id="about">Conditions &amp; sources</h2><button onClick={()=>dialog.current.close()} aria-label="Close"><X size={19}/></button></div>
    <h3>Outdoor weather</h3>
    <WeatherKey/>
    <p>Green means the temperature suits the activity. Cooler days shift toward blue and warmer days toward red. Darker shades mean more rain risk. Thunderstorms turn the whole badge magenta. Snow has its own icon and leaves the temperature color unchanged.</p>
    <p>Rain takes priority in the label. Damp means drizzle or a 25–49% chance of rain. Wet means rain is forecast or the chance reaches 50%.</p>
    <p>Each temperature is the average from 9 am to 4 pm local time. Cold and hot mean the average is at least 10°F outside the preferred range or an hour is at least 15°F outside it. Select a place for the temperature range, strongest wind and highest hourly chance of precipitation.</p>
    <div className="bands">{Object.entries(preferences).map(([key,value])=><div key={key}><span>{activities[key]}</span><span>{value}</span></div>)}</div>
    <p>These starting ranges draw on <Link href="https://bouldi.app/activities">activity weather guidance</Link> and <Link href="https://www.rei.com/learn/expert-advice/skinning-tips-for-uphill-travel-by-skis-or-splitboard.html">REI’s touring advice</Link>. Touring uses a slightly cooler range to account for the uphill effort. Individual preferences vary.</p>
    <p>Both time outside that range and the hottest or coldest hour matter. Wind, precipitation and fog lower the rating. Likely rain or a wintry mix gives climbing and skiing a poor rating. Thunderstorms and freezing rain take priority and always get a poor rating.</p>
    <p>The scoring guide at the bottom of the planner explains how weather, terrain and the drive affect the order. These estimates cannot determine avalanche danger, snowpack, trail conditions, open access or road safety.</p>
    <h3>Backcountry snow cover</h3>
    <p>We use <Link href="https://open-meteo.com/en/docs">modeled snow depth</Link> at the access point at 9 am local time. Snow that has fallen since October can melt or blow away. If depth is missing, we use season snowfall plus any forecast accumulation through the selected morning when those records are complete.</p>
    <p>We flag less than 12″ as low snow and reduce the trip score for 12–24″. These are planning preferences. <Link href="https://www.nhstateparks.org/getmedia/4d0de74a-89c0-443f-b96d-f78861aea220/MonadnockNordicMap_web.aspx#page=2">Monadnock’s ungroomed trails</Link> use a 12″ minimum. Some <Link href="https://www.skimag.com/adventure/the-stake-atop-mount-mansfield/">Vermont tree skiers</Link> look for 40″ on the Mansfield stake. Neither number applies everywhere. Check current trail reports and the local avalanche forecast.</p>
    <h3>Ski report</h3>
    <p><Link href="https://www.onthesnow.com/united-states/skireport">OnTheSnow</Link> was checked {stamp(checkedAt)}. Open mountains have at least one trail open. Reported closures appear last, with estimated opening dates when available. Unverified listings and reports over 36 hours old appear only in the directory. Check operating hours on your dates. Pass labels describe affiliation. Indy Allied means discounted tickets. Blackouts and reservations vary.</p>
    <p>Recent snowfall and season totals use mountain reports up to 24 hours old. ≈ marks model estimates near the map pin, including cumulative snow since October 1. Base is snow on the ground. For future ski days, the forecast sums up to 48 hours of new snow ending at 9 am at the mountain. Only full hours still ahead count. Today shows the last 48 hours. The two 72-hour columns refer to the latest report.</p>
    <p>The <Link href="mountains.json">regional directory extract</Link> covers mapped downhill areas within 1,000 straight-line miles of Boston. It includes small and private hills. A directory entry alone does not establish opening or public access. Snow reports cover a subset of the directory.</p>
    <p>Directory data from <Link href="https://openskidata.org/">OpenSkiData</Link>, © <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Link>, <Link href="https://openskimap.org/">OpenSkiMap.org</Link> and <Link href="https://skimap.org/">Skimap.org</Link>, under the <Link href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</Link>. Pass directories from <Link href={passSites.Indy}>Indy</Link>, <Link href={passSites.Epic}>Epic</Link> and <Link href={passSites.Ikon}>Ikon</Link>.</p>
    <h3>Indoor matches</h3>
    <p>Concert matches give artist popularity more weight than driving distance, with a bonus for favorite artists or genres. See How trips are scored for the calculation. A matching indoor climbing style, museum topic or game venue feature earns 95 points. Distance breaks ties. A dash means you haven’t chosen interests for that activity yet.</p>
    <p>Festivals &amp; Culture features regional celebrations, public art and special events with confirmed dates. We skip routine classes, weekly meetups and regular concerts. The calendar was checked Dec 12, 2026 and is bundled with the planner. Open an event for the organizer’s schedule. Events you add stay in this browser.</p>
    <p>Indoor places show regular public hours in local time for each selected date. Schedules were checked Dec 11, 2026 and include some holiday changes. A closing time after midnight belongs to the day the venue opens. Places closed on all selected dates appear last. Contact the venue to confirm private bookings.</p>
    {concertEndpoint&&<p>JamBase searches share listings by region and date. Only the center of a one-degree area, the drive limit and the dates go to the concert service. When you look for shows, listings refresh after six hours for today and tomorrow, daily for days 2–7, every three days for days 8–14 and weekly after that.</p>}
    <p>Venue calendars supplement JamBase at Club Passim, City Winery Boston, Infinity Hall, Space Ballroom and College Street Music Hall. We check them at most once a day. Confirm showtimes and availability with the venue.</p>
    <p>Selected Northeast shows were checked {checked} for Dec 12–13 and 19–20, 2026. Spotify Live Events uses its own location setting.</p>
    <h3>Places &amp; privacy</h3>
    <p>Results combine regional picks with <Link href="https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecreationAreaActivities_01/MapServer/0">U.S. Forest Service locations</Link>. Hiking focuses on areas with peaks. Each drive and forecast uses a representative access point. For regional climbing and riding areas, total counts can cover several trailheads or cliffs. The drive is to the access point named in the listing. Check the exact access point and local restrictions.</p>
    <p>Where network totals are missing, we estimate local trail miles from <Link href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</Link> via <Link href="https://download.geofabrik.de/north-america/us.html">Geofabrik</Link>. The <Link href="trail-estimates.json">estimated mileage data</Link> is available under the <Link href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</Link>. Area boundaries are approximate. Bike and ski estimates count mapped trails for those activities. Coverage varies and a network can include seasonal closures.</p>
    <p>Climbing style counts use the Toprope and Boulder categories in <Link href="https://backcountry.onxmaps.com/backcountry/map/discover">onX Backcountry</Link>. Area totals come from <Link href="https://www.mountainproject.com/">Mountain Project</Link>, <Link href="https://www.chalkclimbing.com/">Chalk</Link>, <Link href="https://crag.guide/">Crag Guide</Link> and the <Link href="https://www.accessfund.org/">Access Fund</Link>. Select a count in the details for its source. Coverage varies by guide. Check current access before you go.</p>
    <p>Mountain biking includes riding areas from <Link href="https://www.nemba.org/trails">NEMBA</Link> and the <Link href="https://vmba.org/plan_your_ride/">Vermont Mountain Bike Association</Link>. Check Trail info for seasonal access and closures before riding.</p>
    <p><Link href="https://open-meteo.com/">Open-Meteo</Link> provides location and forecast data. <Link href="https://project-osrm.org/">OSRM</Link> estimates one-way drives without traffic. When routing fails, ≈ marks straight-line miles multiplied by 1.3 at 45 mph.</p>
    <p>Using your location rounds the coordinates to two decimals before routing. Your search uses external map and weather services. Saved places and interests stay in this browser. This browser reuses weather by destination and day, drive estimates, town lookups and ski reports for eight hours. Completed snowfall history is kept separately so only new days need fetching.</p>
    <p>© <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Link> · <Link href="https://leafletjs.com/">Leaflet</Link> · <a href="leaflet-license.txt">License</a></p>
  </dialog>;
}

const storeKey='eli-weekend-saved-v1';
function bookmarks(){
  try{const arr=JSON.parse(localStorage.getItem(storeKey));return new Set(Array.isArray(arr)?arr:[])}
  catch{return new Set()}
}
const initialDates=allowedDates(weekends()[0]);
const outdoorKinds=Object.keys(activities).filter(kind=>!indoor({kind}));
const indoorKinds=Object.keys(activities).filter(kind=>indoor({kind}));
function readTaste(){
  try{
    const t=JSON.parse(localStorage.getItem('eli-planner-interests'));
    return readInterests(t);
  }catch{}
  return emptyTaste;
}
const boardFromHash=()=>location.hash==='#festivals'?'inside':['#ski','#inside'].includes(location.hash)?location.hash.slice(1):'outside';
const filterFromHash=()=>location.hash==='#festivals'?'festival':'all';
function useConcerts(results,enabled){
  const [response,setResponse]=useState(null);
  useEffect(()=>{
    if(!enabled||!concertEndpoint)return;
    let current=true;
    concertListings(results).catch(()=>null).then(async listings=>{
      if(!current)return;
      setResponse({results,listings});
      if(!listings?.stats)return;
      let rows=listings.rows;
      await concertListeners(listings.stats,counts=>{
        if(!current)return false;
        rows=rows.map(p=>counts[p.id]>0?{...p,listeners:counts[p.id]}:p);
        setResponse({results,listings:{...listings,rows}});
        return true;
      }).catch(()=>{ /* Keep venue estimates while listening data is unavailable. */ });
      if(current)setResponse({results,listings:{...listings,rows,stats:null}});
    });
    return ()=>{current=false};
  },[results,enabled]);
  return response?.results===results?response.listings:undefined;
}

function App(){
  const [query,setQuery]=useState(example.label),[known,setKnown]=useState(example);
  const [chosen,setChosen]=useState(initialDates),[limit,setLimit]=useState(200);
  const [board,setBoard]=useState(boardFromHash);
  const [drivePoints,setDrivePoints]=useState([]),[skiMode,setSkiMode]=useState('Conditions');
  const [skiDate,setSkiDate]=useState('');
  const [taste,setTaste]=useState(readTaste),[pass,setPass]=useState('All mountains');
  const [results,setResults]=useState({origin:example,dates:initialDates,limit:200,rows:[],checkedAt:statusDate});
  const [busy,setBusy]=useState(true),[error,setError]=useState(''),[choices,setChoices]=useState([]);
  const [climbing,setClimbing]=useState(climbTypes),[backpacking,setBackpacking]=useState(false);
  const [sports,setSports]=useState(outdoorKinds),[indoorFilter,setIndoorFilter]=useState(filterFromHash);
  const [personal,setPersonal]=useState(readFestivals);
  const inside=board==='inside',skiBoard=board==='ski';
  const festivalOnly=inside&&indoorFilter==='festival';
  const needsPlaces=results.scope==='festival'&&!festivalOnly||results.scope==='inside'&&!inside||
    results.scope==='ski'&&!skiBoard;
  const [order,setOrder]=useState('best'),[selection,setSelection]=useState('');
  const [saved,setSaved]=useState(bookmarks),[onlySaved,setOnlySaved]=useState(false);
  const [mobile,setMobile]=useState(matchMedia('(max-width: 900px)').matches),[showMap,setShowMap]=useState(false);
  const info=useRef(null),modal=useRef(null),task=useRef(0);
  useEffect(()=>{
    const open=()=>info.current.showModal();
    const source=document.getElementById('sources');
    source.addEventListener('click',open);
    const mq=matchMedia('(max-width: 900px)');
    const resized=()=>{setMobile(mq.matches);setShowMap(false)};
    mq.addEventListener('change',resized);
    const navigate=()=>openBoard(boardFromHash(),filterFromHash());
    window.addEventListener('hashchange',navigate);
    search(example);
    return ()=>{window.removeEventListener('hashchange',navigate);source.removeEventListener('click',open);mq.removeEventListener('change',resized)};
  },[]);
  React.useLayoutEffect(()=>{
    if(showMap&&mobile)modal.current?.showModal();
    else modal.current?.close();
  },[showMap,mobile]);
  function save(id){
    const next=new Set(saved);
    next.has(id)?next.delete(id):next.add(id);
    setSaved(next);
    try{localStorage.setItem(storeKey,JSON.stringify([...next]))}catch{}
  }
  async function search(place,dates=chosen,requestedLimit=limit){
    const id=++task.current;
    setError('');setChoices([]);setBusy(true);
    try{
      if(place==='gps')place=await locate();
      else if(!place){
        const options=await geocode(query);
        if(id!==task.current)return;
        if(options.length>1){setChoices(options);return}
        place=options[0];
      }
      if(id!==task.current)return;
      setQuery(place.label);setKnown(place);

      const terrain=inside?undefined:await openResorts();
      if(id!==task.current)return;
      const rows=festivalOnly?[]:await plan(place,dates,requestedLimit,terrain,{indoorOnly:inside,skiOnly:skiBoard});
      if(id!==task.current)return;
      setResults({origin:place,dates,rows,limit:requestedLimit,terrain,checkedAt:terrain?.checked||statusDate,
        scope:festivalOnly?'festival':inside?'inside':skiBoard?'ski':'all'});
      setSelection('');
    }catch(e){if(id===task.current)setError(e.message)}
    finally{if(id===task.current)setBusy(false)}
  }
  // Direct ski and indoor searches skip unrelated routes and forecasts.
  // Load missing categories when switching views.
  useEffect(()=>{
    if(needsPlaces)search(results.origin,results.dates,results.limit);
  },[needsPlaces,results]);
  function changeSports(next){
    if(next.includes('climb')&&!climbing.length)setClimbing(climbTypes);
    setSports(next);setSelection('');
  }
  function toggleClimbing(type){
    const current=sports.includes('climb')?climbing:[];
    const next=climbTypes.filter(t=>t===type?!current.includes(t):current.includes(t));
    const others=sports.filter(k=>k!=='climb');
    setClimbing(next);
    setSports(next.length?[...others,'climb']:others);
    setSelection('');
  }
  function toggleBackpacking(){
    setBackpacking(!backpacking);
    if(!sports.includes('pack'))setSports([...sports,'pack']);
    setSelection('');
  }
  function choosePass(k){
    setPass(k);setSelection('');
  }
  function changeSort(k){
    setOrder(k);setSelection('');
  }
  const {origin,dates}=results;
  const through=forecastEnd();
  const weatherDates=dates.filter(d=>d<=through);
  const hasForecastDates=weatherDates.length>0;
  const focus=weatherDates.includes(skiDate)?skiDate:dates[0];
  const future=focus>isoDay();
  const includeShows=inside&&(indoorFilter==='all'||indoorFilter==='music');
  const includeFestivals=inside&&(indoorFilter==='all'||festivalOnly);
  const festivals=useFestivals(results,includeFestivals&&!busy,personal);
  const checkingFestivals=includeFestivals&&!festivals;
  const listings=useConcerts(results,includeShows&&!busy&&!needsPlaces);
  const checkingShows=includeShows&&concertEndpoint&&listings===undefined;
  const base=listings?.rows||results.rows;
  const rows=useMemo(()=>includeFestivals&&festivals?base.concat(festivals.rows):base,[base,includeFestivals,festivals]);
  const outside=board==='outside',allSports=sports.length===outdoorKinds.length;
  const noSports=outside&&!sports.length;
  const skiing=outside&&sports.length>0&&sports.every(kind=>isSki({kind}));
  const downhillOnly=outside&&sports.length===1&&sports[0]==='downhill';
  const singleDay=weatherDates[order]||(order==='snow'&&skiing&&hasForecastDates?focus:null);
  const filteredRows=useMemo(()=>outside?outdoorOptions(rows,climbing,backpacking):rows,[rows,climbing,backpacking,outside]);
  const matches=useMemo(()=>filteredRows.filter(p=>
    (skiBoard?p.kind==='downhill':inside?indoor(p)&&(indoorFilter==='all'||p.kind===indoorFilter):sports.includes(p.kind))&&
    passMatches(p,pass==='All mountains'?[]:[pass])&&(!onlySaved||saved.has(p.id)))
    .map(p=>inside?matchActivity(p,taste):p.snow?
      {...p,lowSnow:singleDay?!!p.snow.byDate[singleDay]?.cover?.low:p.lowSnow,snow:{...p.snow,focus:{...p.snow.byDate[focus],likelyRain:p.days[dates.indexOf(focus)]?.likelyRain}}}:p),
    [filteredRows,inside,skiBoard,indoorFilter,sports,pass,onlySaved,saved,taste,focus,dates,singleDay]);
  const concertsOnly=inside&&indoorFilter==='music';
  const daySorts=weatherDates.map((d,i)=>[String(i),shortDate(d)]);
  const sortOptions=inside?[['match','Best match'],['drive','Shortest drive'],
    ...(includeFestivals||includeShows?[['date',concertsOnly?'Show date':'Event date']]:[]),...(includeShows?[['capacity','Largest venue']]:[])]:
    !hasForecastDates?[['drive','Shortest drive']]:[
      ['best','Best match'],...daySorts,['weather','Best weather'],
      ...(skiing?[['snow',future?'Snow by 9 am':'Last 48h snow']]:[]),['drive','Shortest drive']
    ];
  const sorting=sortOptions.some(([k])=>k===order)?order:sortOptions[0][0];
  const visible=useMemo(()=>inside?rankInside(matches,sorting):rank(matches,sorting),[matches,sorting,inside]);
  const closedCount=visible.filter(p=>p.closed).length;
  const lowCount=visible.filter(p=>p.lowSnow).length;
  const availableCount=visible.length-closedCount-lowCount;
  const countLabel=downhillOnly?'open':festivalOnly?(availableCount===1?'event':'events'):(availableCount===1?'place':'places');
  const countText=availableCount+' '+countLabel+(lowCount?' · '+lowCount+' low snow':'')+(closedCount?' · '+closedCount+' closed':'');
  const active=visible.find(r=>r.id===selection)||visible[0];
  const index=visible.indexOf(active)+1;
  // Keep the map focused on the available choices. A selected closure
  // retains its original list number, even when the other closures are hidden.
  const selectedClosed=active?.closed||active?.lowSnow?index:0;
  const mapPlaces=useMemo(()=>{
    if(!availableCount||(!closedCount&&!lowCount))return visible;
    const shown=visible.slice(0,availableCount);
    if(selectedClosed)shown.push({...visible[selectedClosed-1],rowNumber:selectedClosed});
    return shown;
  },[visible,availableCount,closedCount,lowCount,selectedClosed]);
  const noWeather=matches.some(p=>p.days.some((d,i)=>!d&&i<weatherDates.length));
  const isEstimate=matches.some(p=>p.estimate);
  const details=(p,n)=><Details place={p} focus={focus} number={n} origin={origin} dates={dates} saved={saved.has(p.id)} onSave={save}/>;
  const mapPanel=active&&<>
    <AreaMap origin={origin} places={mapPlaces} selected={active.id} onSelect={setSelection}/>
    {details(active,index)}
  </>;
  const renderRow=(p,i)=><Row key={p.id} place={p} n={i+1} dates={inside?dates:weatherDates} active={active.id===p.id} showCapacity={includeShows}
    onSelect={id=>{setSelection(id);if(mobile)setShowMap(true)}} saved={saved.has(p.id)} onSave={save}/>;
  const concertSearch='https://www.ticketmaster.com/search?q='+encodeURIComponent(origin.label==='Current location'?'concerts':'concerts in '+origin.label);
  const liveShows=rows.some(p=>p.ticketmaster);
  const openBoard=(k,filter='all')=>{
    setBoard(k);setOnlySaved(false);setIndoorFilter(filter);changeSort(k==='inside'?'match':'best');
    history.replaceState(null,'',filter==='festival'?'#festivals':'#'+k);
  };
  function selectIndoor(kind){
    setIndoorFilter(kind);setSelection('');
    history.replaceState(null,'',kind==='festival'?'#festivals':'#inside');
  }
  function updateEvents(next){
    const removed=personal.find(p=>!next.some(n=>n.id===p.id));
    if(removed&&saved.has(removed.id))save(removed.id);
    setPersonal(next);
  }
  function saveTaste(next){
    setTaste(next);changeSort('match');
    try{localStorage.setItem('eli-planner-interests',JSON.stringify(next))}catch{}
  }
  const sortButton=([k,label])=><button key={k} onClick={()=>changeSort(k)} aria-label={'Sort by '+label} aria-pressed={sorting===k}>
    {label}{sorting===k&&(k==='drive'?<ArrowUp size={12}/>:<ArrowDown size={12}/>)}</button>;
  return <>
    <div className="intro"><h1>Weekend planner</h1>
      <nav className="board-switch" aria-label="Planner views">
        {[['outside','Outdoors',Mountain],['inside','Indoors',House],['ski','Ski report',Snowflake]].map(([k,label,Icon])=>
          <button key={k} aria-pressed={board===k} onClick={()=>openBoard(k)}><Icon size={16}/>{label}</button>)}
      </nav>
      <button className="saved-filter" aria-pressed={onlySaved} onClick={()=>{setOnlySaved(!onlySaved);if(inside)selectIndoor('all');setSelection('')}}>
        <Bookmark size={15} fill={onlySaved?'currentColor':'none'}/>Saved{saved.size?' ('+saved.size+')':''}
      </button>
    </div>
    <form className="finder" onSubmit={e=>{e.preventDefault();search(known)}}>
      <div className="field where">
        <label htmlFor="origin">Starting point</label>
        <div className="control"><MapPin size={17}/><input id="origin" type="text" required maxLength={100} autoComplete="off" placeholder="Town, ZIP or coordinates" value={query}
          onFocus={e=>e.target.select()} onChange={e=>{setQuery(e.target.value);setChoices([]);setKnown(null);setError('');task.current++;setBusy(false)}}/>
          <button type="button" className="locate" title="Use my location" aria-label="Use my location" disabled={busy} onClick={()=>search('gps')}><LocateFixed size={17}/></button>
        </div>
        {choices.length>0&&<div className="choices"><span>Choose a starting point</span>{choices.map(p=><button type="button" key={p.label} onClick={()=>search(p)}>{p.label}</button>)}</div>}
      </div>
      <DatePicker dates={chosen} busy={busy} onChange={d=>{setChosen(d);if(known)search(known,d)}}/>
      <label className="field howfar">Max drive
        <span className="control"><Route size={17}/><select value={limit} disabled={busy} onChange={e=>{const n=Number(e.target.value);setLimit(n);if(known)search(known,chosen,n)}}>
          {driveLimits.map(n=><option key={n} value={n}>{n} miles</option>)}
        </select><ChevronDown size={15}/></span>
      </label>
      <button className="go" disabled={busy} type="submit">{busy?'Searching…':'Find places'}<ArrowRight size={17}/></button>
    </form>
    {error&&<p className="error" role="alert">{error}</p>}
    {outside&&<div className="types sports" role="group" aria-label="Outdoor sports">
      <button type="button" className="all-sports" onClick={()=>changeSports(allSports?[]:outdoorKinds)}>
        {allSports?'Deselect all':'Select all'}
      </button>
      {outdoorKinds.map(kind=>{
        const Icon=icons[kind],selected=sports.includes(kind);
        const styleName=selected&&kind==='climb'&&climbing.length===1?climbLabels[climbing[0]]:'';
        const activity=<button type="button" key={kind} className="sport" aria-pressed={selected}
          aria-label={styleName?'Rock climbing, '+styleName:undefined}
          onClick={()=>changeSports(selected?sports.filter(k=>k!==kind):[...sports,kind])}>
          <Icon size={17}/>{styleName?<><span className="climb-name">{activities[kind]}</span><span className="short-style">{styleName}</span></>:activities[kind]}
        </button>;
        let options;
        if(kind==='downhill')options=<SkiPassMenu pass={pass} onPick={choosePass}/>;
        if(kind==='climb')options=<SportMenu id="climb-options" label="Climbing styles" items={climbTypes}
          labels={climbLabels} selected={selected?climbing:[]} onPick={toggleClimbing} multiple
          summary={styleName}/>;
        if(kind==='pack')options=<SportMenu id="hiking-options" label="Hiking options" items={['Backpacking']}
          selected={backpacking?['Backpacking']:[]} onPick={toggleBackpacking}
          hint="Hide hikes that prohibit backcountry camping. Places with unknown rules stay visible."
          summary={selected&&backpacking?<Backpack size={14} aria-hidden="true"/>:''}/>;
        return options?<div key={kind} className="sport-options">{activity}{options}</div>:activity;
      })}
    </div>}
    {inside&&<nav className="types" aria-label="Activities">
      {['all',...indoorKinds].map(kind=>{
        const Icon=icons[kind];
        return <button key={kind} onClick={()=>selectIndoor(kind)} aria-pressed={indoorFilter===kind}>
          {Icon&&<Icon size={17}/>}{kind==='all'?'All indoors':activities[kind]}
        </button>;
      })}
      <Interests taste={taste} onSave={saveTaste}/>
    </nav>}
    {(skiBoard||skiing)&&<SnowControls WeatherCell={WeatherCell} report={skiBoard} origin={origin} terrain={results.terrain} checkedAt={busy?null:results.checkedAt} pass={pass} onPick={choosePass}
      dates={dates} weatherDates={weatherDates} focus={focus} onFocus={setSkiDate} touring={skiing&&!sports.includes('downhill')}/>}
    {!inside&&!busy&&weatherDates.length<dates.length&&<p className="forecast-status future-dates" role="status">
      Forecasts run through {pretty(through)}. {hasForecastDates?'Only dates with forecasts count toward weather rankings.':'Showing places by driving distance.'}
      {(skiBoard||sports.includes('downhill'))?' Resort status reflects current conditions.':''}
    </p>}
    {skiBoard?<div className="ski-panel" aria-busy={busy}>
      {busy&&<div className="search-note">Checking routes and forecasts…</div>}
      {!busy&&(!currentStatus(results.checkedAt)?
        <p className="empty" role="status">Current trail and lift reports are unavailable. Browse mountains above for forecasts and resort links, or try Find places again later.</p>:
        <SkiBoard hasForecastDates={hasForecastDates} points={drivePoints} onPoints={setDrivePoints} mode={skiMode} setMode={setSkiMode} key={origin.label} rows={matches} origin={origin} focus={focus} future={future} renderDetails={details}/>)}
    </div>:noSports?<div className="empty no-sports" role="status">
      Select one or more sports to see nearby places and forecasts.
    </div>:<>
    <div className="summary">
      <div aria-live="polite">{busy?'Finding places…':festivalOnly&&checkingFestivals?'Finding events…':<><strong>{countText}</strong><span className={closedCount?'near-origin':''}> near {origin.label}</span></>}</div>
      {!inside&&hasForecastDates&&visible.some(p=>p.snow)&&<div className="snow-key"><Snowflake size={14}/>
        {weatherDates.some(d=>d<=isoDay())?(weatherDates.some(d=>d>isoDay())?'Today · last 48h / Future · by 9 am':'Snow in the last 48 hours'):'New snow by 9 am local'}</div>}
      <div className="sorts">
        <label className="sort"><span className="sr-only">Sort results</span><select value={sorting} onChange={e=>changeSort(e.target.value)}>
          {sortOptions.map(([k,label])=><option key={k} value={k}>{label}</option>)}
        </select><ChevronDown size={14}/></label>
        {mobile&&active&&<button className="map-button" onClick={()=>setShowMap(true)}><MapIcon size={15}/>Map</button>}
      </div>
    </div>
    {!busy&&noWeather&&<p className="forecast-status" role="status">
      {weatherLimited()?'Open-Meteo has reached its request limit. Some forecasts will be unavailable until it resets.':'Some forecasts are unavailable. Use Find places to retry.'}
      {' '}Best match lists places without a forecast last, using terrain per drive hour where available.
    </p>}
    {festivalOnly&&<FestivalEditor events={personal} onChange={updateEvents} dates={dates}/>}
    {includeFestivals&&festivals?.failed&&<p className="error" role="alert">Festival listings are unavailable. Try Find places again.</p>}
    {includeShows&&<div className="calendar-note">
      <span role="status">{listings?<>{listings.jambase&&<JamBaseCredit/>}
        {listings.calendars&&(listings.jambase?' + venue calendars':'Venue calendars')}
        {listings.stale?' · Update unavailable · Last checked ':' · Checked '}{stamp(listings.checked)}
        {listings.partial?' · Limited listings on some dates':''}{listings.stats?' · Checking artists…':''}</>:checkingShows?'Checking concert listings…':
        liveShows?'Ticketmaster and venue listings':(concertEndpoint?'Live listings unavailable · ':'')+'Selected Northeast shows · Checked '+checked}</span>
      <Link href={concertSearch}>Search Ticketmaster ↗</Link><Link href="https://open.spotify.com/concerts">Spotify Live Events ↗</Link></div>}
    {inside&&matches.some(p=>p.match==null)&&<p className="interest-hint">Choose <b>My interests</b> to match places and shows to your tastes.</p>}
    {active?<div className="split" aria-busy={busy}>
      <div className={'list '+(inside?'indoor-list':weatherDates.length>3?'many-days':hasForecastDates?'':'no-forecast-days')} style={{'--day-count':inside?dates.length:weatherDates.length}}>
        <div className="columns">
          <span>{concertsOnly?'Concert':festivalOnly?'Event':inside?'Event or place':'Destination'}</span>
          {sortButton(['drive','Drive'])}
          {festivalOnly?<div>Setting</div>:includeShows?sortButton(['capacity','Capacity']):
            inside?sortButton(['match','Match']):hasForecastDates&&<div className="day-strip">{daySorts.map(sortButton)}</div>}
        </div>
        {visible.slice(0,availableCount).map(renderRow)}
        {lowCount>0&&<h3 className="closed-divider">Low snow estimate · {lowCount}</h3>}
        {visible.slice(availableCount,availableCount+lowCount).map((p,i)=>renderRow(p,i+availableCount))}
        {closedCount>0&&<h3 className="closed-divider">{inside?'Closed on selected dates':'Closed now'} · {closedCount}</h3>}
        {visible.slice(availableCount+lowCount).map((p,i)=>renderRow(p,i+availableCount+lowCount))}
        <div className="legend">
          <p>{festivalOnly?'Short runs, nearby events and your interests rank higher.':inside?(includeShows?'Concerts use distance, popularity and interests':'Interests determine matches · Distance breaks ties'):hasForecastDates?'Daytime temperatures in °F · One-way drives':'One-way drives'}</p>
          {matches.some(p=>p.camp)&&<p className="camp-key"><Backpack size={13}/> Backcountry tent sites · Check access and permits</p>}
          {backpacking&&matches.some(p=>p.kind==='pack')&&<p>Camping rules are unverified for hikes without a backpack.</p>}
          {matches.some(p=>p.trails)&&<p>≈ Approximate trail miles · + Minimum reported mileage</p>}
          {matches.some(p=>p.snow)&&<p>{future?'Snow by 9 am local · Up to 48 forecast hours · ':''}≈ Estimated season snow since October 1</p>}
          {isEstimate&&<p>≈ Estimated from straight-line distance. Road data unavailable.</p>}
        </div>
      </div>
      {!mobile&&<aside>{mapPanel}</aside>}
    </div>:!busy&&!checkingShows&&!checkingFestivals&&!(festivalOnly&&festivals?.failed)&&<div className="empty">
      <h2>{onlySaved?'No saved matches':festivalOnly?'No featured events in range':concertsOnly?'No listed shows in range':downhillOnly?'No resorts with a recent status match':'No places in range'}</h2>
      <p>{onlySaved?'Bookmark a destination to keep it here.':festivalOnly?'Try different dates, increase your drive limit or add your own event.':concertsOnly?'Try other days or a longer drive.':'Try a longer drive, different filter or another town.'}</p>
      {onlySaved&&<button onClick={()=>setOnlySaved(false)}>See all places →</button>}
    </div>}
    </>}
    <footer>Northeast picks &amp; U.S. national forests <span>Forecasts by <Link href="https://open-meteo.com/">Open-Meteo</Link> · Routes by <Link href="https://project-osrm.org/">OSRM</Link></span><Scoring/></footer>
    {mobile&&<dialog className="mobile-map" ref={modal} onClose={()=>setShowMap(false)} aria-label={inside?"Map and venue details":"Map and forecast"}>
      <div className="dialog-top"><span>{countText} near {origin.label}</span><button onClick={()=>setShowMap(false)} aria-label="Close map"><X size={18}/></button></div>
      {showMap&&includeShows&&listings?.jambase&&<div className="calendar-note"><JamBaseCredit/></div>}
      {showMap&&mapPanel}
    </dialog>}
    <Info dialog={info} checkedAt={results.checkedAt}/>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
