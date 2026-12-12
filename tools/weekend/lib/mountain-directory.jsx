import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,X,Search,ChevronRight} from 'lucide-react';
import {confirmedResort,regionalMountains,passLabel,closedLast,closureLabel} from './resorts.mjs';
import {miles} from './geo.mjs';
import {duration,forecastEnd} from './planner.mjs';
import {conditions} from './services.mjs';

const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').toLowerCase();
export function useMountainConditions(origin,dates,p){
  const [data,setData]=useState(null);
  useEffect(()=>{
    if(!p)return;
    let alive=true;
    conditions(origin,dates,[p]).then(([result])=>{if(alive)setData({origin,dates,id:p.id,result})});
    return ()=>{alive=false};
  },[origin,dates,p]);
  return data?.id===p?.id&&data?.origin===origin&&data?.dates===dates?data.result:null;
}
function Preview({origin,dates,mountain:p,WeatherCell}){
  const data=useMountainConditions(origin,dates,p);
  return <div className="hill-preview">
    <div className="preview-links">
      <a href={p.url} target="_blank" rel="noopener noreferrer">{p.slug?'Indy details':p.url.startsWith('https://openskimap.org/')?'Ski map':'Resort website'} <ArrowUpRight size={12}/></a>
      {p.statusUrl&&<a href={p.statusUrl} target="_blank" rel="noopener noreferrer">Snow report ↗</a>}
      {data&&<span>{data.estimate?'≈ ':''}{Math.round(data.mi)} mi drive · {duration(data.minutes)}</span>}
    </div>
    {data?dates[0]>forecastEnd()?<p className="note">These dates are outside the forecast window.</p>:<><div className="day-strip" style={{'--day-count':dates.length}}>{dates.map((d,i)=>
      <WeatherCell key={d} day={data.days[i]} date={d} snow={data.snow.byDate[d]}/>)}</div>
      <p className="note">New snow by 9 am local. Today shows the last 48 hours.</p>
    </>:<p className="note" role="status">Looking up the drive and weather…</p>}
  </div>;
}

export function MountainDirectory({origin,terrain,pass,dates,WeatherCell}){
  const dialog=useRef(null),[query,setQuery]=useState(''),[show,setShow]=useState(false),[selected,select]=useState('');
  const catalog=useMemo(()=>regionalMountains.filter(p=>pass==='All mountains'||p.pass===pass)
    .map(p=>({...p,...confirmedResort(p,terrain),air:miles(origin,p)}))
    .sort((a,b)=>closedLast(a,b)||a.air-b.air),[origin,terrain,pass]);
  const terms=normalize(query).split(/\s+/);
  const filtered=show?catalog.filter(p=>terms.every(t=>normalize([p.name,p.town,p.region,p.alias,p.pass,p.allied?'Allied':''].join(' ')).includes(t))):[];
  const title=pass==='All mountains'?'mountains':pass+' mountains';
  return <>
    <button className="directory-link" onClick={()=>{setQuery('');select('');setShow(true);dialog.current.showModal()}}>Browse {catalog.length} {title}</button>
    <dialog className="mountain-directory" ref={dialog} aria-label="Mountain directory" onClose={()=>setShow(false)}>
      <div className="dialog-top"><h2>{pass==='All mountains'?'Mountain directory':title}</h2>
        <button aria-label="Close directory" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <p className="directory-summary">Downhill ski areas within 1,000 miles of Boston. Select a mountain for the drive and weather. Closed areas appear last. Mountains without a recent status stay in this directory.</p>
      <label className="directory-search"><Search size={16}/>
        <input autoComplete="off" value={query} onChange={e=>{setQuery(e.target.value);select('')}}
          aria-label="Search mountains" placeholder="Search mountain, town or state"/></label>
      <p className="note" role="status">{filtered.length} of {catalog.length} · Straight-line miles from {origin.label}</p>
      <div className="directory-list">{filtered.map(p=>{
        const query=new URLSearchParams({api:1,origin:origin.lat+','+origin.lon,destination:p.lat+','+p.lon,travelmode:'driving'});
        const expanded=p.id===selected;
        return <div key={p.id} className={(expanded?'selected ':'')+(p.closed?'closed':'')}>
          <button className="hill-name" aria-expanded={expanded} onClick={()=>select(expanded?'':p.id)}>
            <ChevronRight size={14}/><span><strong>{p.name}</strong>
            <small>{p.town}{p.pass?' · '+passLabel(p):''}</small></span></button>
          <span className={'hill-status'+(p.openRuns?' open-now':'')}>{p.closed?closureLabel(p):p.openRuns?p.openRuns+' trails open':p.reportPath?'Unverified':'Check resort'}</span>
          <a className="hill-route" href={'https://www.google.com/maps/dir/?'+query} target="_blank" rel="noopener noreferrer" aria-label={'Directions to '+p.name}>{Math.round(p.air)} mi ↗</a>
          {expanded&&<Preview origin={origin} dates={dates} mountain={p} WeatherCell={WeatherCell}/>}
        </div>;
      })}</div>
    </dialog>
  </>;
}
