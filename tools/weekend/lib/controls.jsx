import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {CalendarDays,ChevronDown,Check,X,SlidersHorizontal} from 'lucide-react';
import {weekends,allowedDates,dateOptions,dateLabel,pretty} from './planner.mjs';
import {MountainDirectory} from './mountain-directory.jsx';
import {interestOptions,emptyTaste} from './inside.mjs';
import {activities} from './places.mjs';

export const shortDate=day=>pretty(day,{weekday:'short'})+' '+Number(day.slice(-2));
export function DatePicker({dates,busy,onChange}){
  const popup=useRef(null);
  const [chosen,setChosen]=useState(dates);
  const options=dateOptions();
  const upcoming=weekends().map(w=>allowedDates(w));
  function toggle(day){
    setChosen(old=>old.includes(day)?old.filter(x=>x!==day):allowedDates([...old,day]));
  }
  const close=()=>popup.current.close();
  return <div className="field when">
    <label htmlFor="dates">Dates</label>
    <button type="button" className="control date-value" id="dates" disabled={busy} aria-haspopup="dialog"
      onClick={()=>{setChosen(dates);popup.current.showModal()}}>
      <CalendarDays size={17}/><span>{dateLabel(dates)}</span><ChevronDown size={15}/>
    </button>
    <dialog ref={popup} className="date-picker" aria-label="Choose up to five days">
      <div className="dialog-top"><h2>Choose up to five days</h2><button type="button" onClick={close} aria-label="Cancel date selection"><X size={18}/></button></div>
      <div className="shortcuts">{upcoming.slice(0,2).map((w,i)=><button key={i} type="button" onClick={()=>setChosen(w)}>{i?'Next weekend':'This weekend'}</button>)}
        <button type="button" onClick={()=>setChosen([])}>Clear</button></div>
      <div className="calendar">
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d}>{d}</span>)}
        {options.map((d,i)=>{
          const active=chosen.includes(d);
          return <button key={d} type="button" aria-label={pretty(d,{weekday:'long',month:'long',day:'numeric'})}
            style={i?{}:{gridColumnStart:(new Date(d+'T12:00:00').getDay()+6)%7+1}}
            disabled={!active&&chosen.length>=5} aria-pressed={active} onClick={()=>toggle(d)}>
            <span>{pretty(d,{month:'short'})}</span>{Number(d.slice(-2))}
          </button>;
        })}
      </div>
      <div className="dialog-actions"><span aria-live="polite">{chosen.length} of 5 days selected</span>
        <button type="button" className="go" disabled={!chosen.length} onClick={()=>{close();onChange(chosen)}}>Apply dates</button></div>
    </dialog>
  </div>;
}
export const stamp=(s,time=true)=>new Date(s).toLocaleString('en-US',{
  month:'short',day:'numeric',...(time?{hour:'numeric',minute:'2-digit',timeZoneName:'short'}:{})
});
const skiPasses=['All mountains','Epic','Ikon','Indy'];
export function SkiPassMenu({pass,onPick}){
  return <SportMenu id="pass-options" label="Ski pass" items={skiPasses} selected={[pass]}
    summary={pass!==skiPasses[0]?pass:''} onPick={onPick}/>;
}

export function SportMenu({id,label,items,selected,onPick,summary='',multiple=false,labels={},hint}){
  const name=k=>labels[k]||k;
  const [open,setOpen]=useState(false);
  const menu=useRef(null),trigger=useRef(null),options=useRef(null);
  function close(){
    setOpen(false);
    trigger.current.focus({preventScroll:true});
  }
  useLayoutEffect(()=>{
    if(!open)return;
    const panel=options.current;
    const align=()=>{
      panel.style.left='0';
      const {left,right}=panel.getBoundingClientRect();
      panel.style.left=Math.max(10-left,Math.min(0,window.innerWidth-10-right))+'px';
    };
    align();
    window.addEventListener('resize',align);
    return ()=>window.removeEventListener('resize',align);
  },[open,summary]);
  useEffect(()=>{
    if(!open)return;
    const panel=options.current;
    const dismiss=e=>{if(!menu.current.contains(e.target))setOpen(false)};
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('focusin',dismiss);
    (panel.querySelector('[aria-pressed=true]')||panel.querySelector('button')).focus({preventScroll:true});
    return ()=>{
      document.removeEventListener('pointerdown',dismiss);
      document.removeEventListener('focusin',dismiss);
    };
  },[open]);
  function keyboard(e){
    if(e.key==='Escape'&&open){e.preventDefault();close();return}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    e.preventDefault();
    if(!open){setOpen(true);return}
    const buttons=[...options.current.querySelectorAll('button')];
    const i=buttons.indexOf(e.target),n=buttons.length;
    buttons[e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowDown'?1:-1)+n)%n].focus();
  }
  return <div className="pass-selector" ref={menu} onKeyDown={keyboard}>
    <button type="button" ref={trigger} className="pass-toggle" aria-label={[label,...selected.map(name)].join(', ')} title={label}
      aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      {summary&&<span className="option-summary">{summary}</span>}<ChevronDown size={16}/>
    </button>
    <div id={id} className="pass-options" ref={options} hidden={!open} role="group" aria-label={label}>
      <strong>{label}</strong>
      {items.map(k=><button type="button" key={k} aria-pressed={selected.includes(k)} onClick={e=>{
        if(multiple)e.currentTarget.focus({preventScroll:true});
        onPick(k);
        if(!multiple)close();
      }}>
        {name(k)}{selected.includes(k)&&<Check size={15}/>}
      </button>)}
      {hint&&<p>{hint}</p>}
    </div>
  </div>;
}

export function SnowControls({WeatherCell,report,origin,terrain,checkedAt,pass,onPick,dates,focus,onFocus,touring}){
  const label=d=>pretty(d,{weekday:'short',month:'short',day:'numeric'});
  return <div className="passes">
    {report&&<div className="segments" role="group" aria-label="Ski pass">{skiPasses.map(k=>
      <button type="button" aria-pressed={k===pass} key={k} onClick={()=>onPick(k)}>{k}</button>)}</div>}
    <label className="ski-day">Ski day
      {dates.length===1?<strong>{label(focus)}</strong>:<span>
        <select aria-label="Ski day" value={focus} onChange={e=>onFocus(e.target.value)}>
          {dates.map(d=><option key={d} value={d}>{label(d)}</option>)}
        </select><ChevronDown size={14}/></span>}
    </label>
    {report&&<MountainDirectory dates={dates} WeatherCell={WeatherCell} pass={pass} origin={origin} terrain={terrain}/>}
    {!touring&&<span>{Date.now()-Date.parse(checkedAt)>=36*3600000?'Resort report expired':'Resort status'} · Checked {stamp(checkedAt)}</span>}
  </div>;
}
export function Interests({taste,onSave}){
  const dialog=useRef();
  const [value,set]=useState(taste);
  function toggle(kind,tag){
    const list=value[kind];
    set({...value,[kind]:list.includes(tag)?list.filter(x=>x!==tag):[...list,tag]});
  }
  return <>
    <button className="interests" onClick={()=>{set(taste);dialog.current.showModal()}}><SlidersHorizontal size={15}/>My interests</button>
    <dialog ref={dialog} className="taste" aria-label="My interests">
      <div className="dialog-top"><h2>My interests</h2><button aria-label="Close preferences" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <label>Favorite artists<input placeholder="Enter names separated by commas" value={value.artists} onChange={e=>set({...value,artists:e.target.value})} maxLength={1200}/></label>
      {Object.entries(interestOptions).map(([kind,list])=><div key={kind}>
        <h3>{kind==='music'?'Music':activities[kind]}</h3>
        <div className="tags">{list.map(label=>{
          const chosen=value[kind].includes(label);
          return <button key={label} aria-pressed={chosen} onClick={()=>toggle(kind,label)}>{chosen&&<Check size={13}/>}{label}</button>
        })}</div>
      </div>)}
      <p className="note">A favorite artist or shared interest scores 95%. A music genre alone scores 80%. Distance breaks ties. Preferences stay in this browser.</p>
      <div className="dialog-actions"><button onClick={()=>set(emptyTaste)}>Clear</button><button className="go" onClick={()=>{onSave(value);dialog.current.close()}}>Save interests</button></div>
    </dialog>
  </>;
}
