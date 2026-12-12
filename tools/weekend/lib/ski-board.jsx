import React,{useState,useEffect,useMemo} from 'react';
import {ArrowUp,ArrowDown,ArrowUpRight,ChevronDown,ChevronUp} from 'lucide-react';
import {compareDrives} from './services.mjs';
import {duration} from './planner.mjs';
import {pointKey} from './geo.mjs';
import {DrivePoints} from './drive-points.jsx';
import {passLabel,closedLast,closureLabel} from './resorts.mjs';
import {shortDate} from './controls.jsx';
import {selectedSnow} from './snow.mjs';

const defaults={mountain:'Mountain',time:'Drive',recent:'Last 48h',past:'Last 72h',next:'Next 72h',season:'Season',base:'Base',runs:'Trails open',lifts:'Lifts'};
const desc=['recent','past','next','season','base','runs','lifts'];
function value(p,key){
  if(p.closed&&desc.includes(key))return null;
  const t=p.terrain;
  switch(key){
    case 'mountain':return p.name;
    case 'time':return p.minutes;
    case 'recent':return selectedSnow(p);
    case 'past':return t.past??p.snow?.model?.[72];
    case 'next':return t.next??p.snow?.model?.next;
    case 'season':return p.snow?.season?.season;
    case 'base':return t.base!=null?parseFloat(t.base):null;
    case 'runs':return p.openRuns/p.totalRuns;
    case 'lifts':return t.lifts?.[0];
    default:return p.drives?.[key]?.minutes;
  }
}
function compare(a,b,key,reverse){
  const status=closedLast(a,b);
  if(status)return status;
  const x=value(a,key),y=value(b,key);
  if(x==null||y==null)return Number(x==null)-Number(y==null);
  return (reverse?-1:1)*(typeof x==='string'?x.localeCompare(y):x-y)||a.mi-b.mi;
}
function Drive({p,origin,route}){
  if(!route)return '—';
  const params=new URLSearchParams({api:1,origin:origin.lat+','+origin.lon,destination:p.lat+','+p.lon,travelmode:'driving'});
  return <a target="_blank" rel="noopener noreferrer" className="trip" href={'https://www.google.com/maps/dir/?'+params}>
    {route.estimate?'≈ ':''}{duration(route.minutes)} <ArrowUpRight size={12}/>
    <small>{Math.round(route.mi)} mi</small>
  </a>
}
function Stat({p,metric}){
  const v=value(p,metric);
  if(v==null)return '—';
  const t=p.terrain;
  if(metric==='runs')return <span className="terrain-bar"><b>{Math.round(v*100)}%</b> <small>{p.openRuns}/{p.totalRuns}</small>
    <span><i style={{width:v*100+'%'}}/></span></span>;
  if(metric==='lifts')return t.lifts.join(' / ');
  if(metric==='base')return t.base.replace('-','–')+'″';
  if(metric==='recent'&&p.snow.focus.forecast)return <span title={p.snow.focus.hours+' forecast hours before 9 am local time'}>≈ {v}″</span>;
  const model=metric==='past'||metric==='next'?t[metric]==null:p.snow?.[metric]!==p.snow?.official;
  return <span title={model?'Open-Meteo estimate':'Published snow report'}>{model?'≈ ':''}{v}″</span>;
}
export function SkiBoard({rows,origin,focus,future,hasForecastDates,renderDetails,points,onPoints,mode,setMode}){
  const headings=future?{...defaults,recent:'Snow by 9 am'}:defaults;
  const [sort,setSort]=useState(['time',false]);
  const [open,setOpen]=useState(''),[matrix,setMatrix]=useState(null);
  const drives=mode==='Compare drives';
  const home=pointKey(origin);
  const choices=useMemo(()=>points.filter(p=>pointKey(p)!==home),[points,home]);
  const originsByKey=Object.fromEntries([origin,...choices].map(c=>[pointKey(c),c]));
  const key=JSON.stringify([Object.keys(originsByKey),rows.map(r=>r.id)]);
  useEffect(()=>{
    if(!drives||!choices.length||!rows.length||matrix?.key===key)return;
    let alive=true;
    compareDrives(choices,rows).then(result=>{if(alive)setMatrix({key,result})});
    return ()=>{alive=false};
  },[drives,choices,rows,key,matrix]);
  const loading=drives&&choices.length>0&&matrix?.key!==key&&rows.length>0;
  const list=rows.map(r=>({...r,drives:{[home]:r,...Object.fromEntries(choices.map(c=>{
    const id=pointKey(c);
    return [id,loading?null:matrix?.result[id]?.[r.id]];
  }))}}));
  const cols=drives?['mountain',...Object.keys(originsByKey)]:Object.keys(headings).filter(c=>hasForecastDates||c!=='recent');
  const current=cols.includes(sort[0])?sort:[drives?home:'time',false];
  const closedCount=rows.filter(p=>p.closed).length;
  const sorted=list.sort((a,b)=>compare(a,b,current[0],current[1]));
  function modeChange(k){setMode(k);setSort([k==='Conditions'?'time':home,false])}
  function resort(p){
    const active=open===p.id;
    return <button className="resort-open" aria-expanded={active} onClick={()=>setOpen(active?'':p.id)}>
      {active?<ChevronUp size={15}/>:<ChevronDown size={15}/>}<span><b>{p.name}</b><small>{passLabel(p)}{p.closed&&' · '+closureLabel(p)}</small></span></button>;
  }
  return <section className="ski-board" aria-label="Ski report">
    <div className="board-actions"><div className="mode">{['Conditions','Compare drives'].map(k=><button key={k} aria-pressed={mode===k} onClick={()=>modeChange(k)}>{k}</button>)}</div>
      <span role="status">{loading?'Checking routes…':(rows.length-closedCount)+' open · '+closedCount+' closed'}</span>
    </div>
    {drives&&<DrivePoints origin={origin} points={choices} onChange={onPoints}/>}
    {rows.length?<><div className="table-wrap" tabIndex={0} role="region" aria-label="Scrollable resort comparison">
      <table className={drives?'mountains drives':'mountains'}><thead><tr>
        {cols.map(c=><th key={c} className={'col-'+(headings[c]?c:'city')} aria-sort={current[0]!==c?'none':current[1]?'descending':'ascending'}>
          <button title={c==='recent'&&future?'Up to 48 hours of new snow by 9 am on '+shortDate(focus):undefined} onClick={()=>setSort([c,current[0]===c?!current[1]:desc.includes(c)])}>
            {headings[c]||originsByKey[c].label}{current[0]===c&&(current[1]?<ArrowDown size={13}/>:<ArrowUp size={13}/>)}
          </button></th>)}
      </tr></thead>
      <tbody>{sorted.map((p,i)=><React.Fragment key={p.id}><tr className={(open===p.id?'expanded ':'')+(p.closed?'closed':'')}>
        {cols.map(c=><td key={c} className={'col-'+(headings[c]?c:'city')}>{c==='mountain'?resort(p):drives?
          <Drive p={p} origin={originsByKey[c]} route={p.drives[c]}/>:c==='time'?
          <Drive p={p} origin={origin} route={p}/>:<Stat p={p} metric={c}/>}</td>)}
      </tr>{open===p.id&&<tr className="expansion"><td colSpan={cols.length}>
        <div className="inner-details">{renderDetails(p,i+1)}
          {!p.closed&&<div className="extra-stats">{['base','past','next','lifts'].map(k=><div key={k}>{headings[k]} <strong><Stat p={p} metric={k}/></strong></div>)}</div>}
        </div>
      </td></tr>}</React.Fragment>)}</tbody></table>
    </div>
    <p className="report-key">{drives?'Select a one-way travel time for directions. Extra points stay on this page. The drive limit applies to '+origin.label+'.':!hasForecastDates?'Snow totals and operating status are from the latest report.':(future?'By 9 am on '+shortDate(focus)+' includes up to 48 hours of forecast snowfall at the mountain. ':'Last 48h shows recent snowfall. ')+'The 72-hour totals are relative to the latest report. Select a mountain for daily forecasts.'}</p>
    <p className="report-key">≈ Estimate · — No reading {drives?'':'· Modeled season totals start October 1. Confirm lift hours and pass restrictions with the resort.'}</p>
    </>:<p className="empty">No mountains with a recent status in range. Try another pass or a longer drive.</p>}
  </section>;
}
