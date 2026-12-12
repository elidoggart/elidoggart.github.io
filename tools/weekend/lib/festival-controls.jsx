import React,{useEffect,useRef,useState} from 'react';
import {Plus,X} from 'lucide-react';
import {festivalListings,geocode} from './services.mjs';
import {festivalStyles,personalFestival,personalKey,settings} from './festivals.mjs';
import {pretty} from './planner.mjs';

export function useFestivals(results,enabled,personal){
  const [snapshot,setSnapshot]=useState();
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    festivalListings(results,personal).then(rows=>{
      if(live)setSnapshot({results,personal,rows});
    }).catch(()=>{
      if(live)setSnapshot({results,personal,rows:[],failed:true});
    });
    return ()=>{live=false};
  },[enabled,results,personal]);
  return snapshot?.results===results&&snapshot.personal===personal?snapshot:null;
}

export function FestivalDetails({place:p}){
  return <div className="match-detail festival-detail">
    <p><b>{p.style}</b> · {p.setting==='Both'?'Indoors and outdoors':p.setting}
      {p.personal&&(p.annual?' · Your annual event':' · Your event')}</p>
    {p.note&&<p>{p.note}</p>}
    {p.eventDays.map(({date,time})=><p key={date}>
      <b>{pretty(date,{weekday:'short',month:'short',day:'numeric'})}</b> · {time}
    </p>)}
  </div>;
}

export function FestivalEditor({events,onChange,dates}){
  const dialog=useRef(),request=useRef(0);
  const [editing,setEditing]=useState(null),[busy,setBusy]=useState(false);
  const [choices,setChoices]=useState([]),[error,setError]=useState(''),[remove,setRemove]=useState(false);
  const [notice,setNotice]=useState('');
  function changeView(event){
    request.current++;
    setBusy(false);setChoices([]);setError('');setRemove(false);setEditing(event);
    if(dialog.current.open)dialog.current.scrollTop=0;
  }
  function open(event){
    setNotice('');changeView(event);dialog.current.showModal();
  }
  function persist(next,message){
    try{localStorage.setItem(personalKey,JSON.stringify(next))}
    catch{setError('Could not save to this browser. Check your storage settings.');return}
    onChange(next);setNotice(message);dialog.current.close();
  }
  async function submit(e){
    e.preventDefault();
    const form=Object.fromEntries(new FormData(e.currentTarget));
    const {name,venue,start,end=start,time,setting,style,url}=form;
    const annual=!!form.annual;
    setError('');
    if(!name.trim())return setError('Enter an event name.');
    if(end&&end<start)return setError('Choose an end date on or after the start.');
    if(annual&&end&&end.slice(0,4)!==start.slice(0,4))return setError('Yearly repeats must start and end in the same year.');
    const id=++request.current;
    setBusy(true);
    try{
      const options=editing.town===form.town.trim()?[{...editing,label:editing.town}]:
        choices.length?choices:await geocode(form.town.trim());
      if(id!==request.current)return;
      if(options.length>1&&!form.choice){setChoices(options);return}
      const {label,lat,lon}=options[Number(form.choice||0)];
      const event=personalFestival({id:editing.id||'personal-'+crypto.randomUUID(),town:label,lat,lon,
        name,venue,start,end:end||start,time,setting,style,url:url.trim(),annual});
      if(!event){setError('Check the dates and use an https:// event link or leave it blank.');return}
      const next=editing.id?events.map(p=>p.id===event.id?event:p):[...events,event];
      persist(next,'Saved in this browser. Your event appears on matching dates within your drive limit.');
    }catch(err){if(id===request.current)setError(err.message)}
    finally{if(id===request.current)setBusy(false)}
  }
  return <>
    <div className="festival-bar">
      <span>Regional highlights · One listing per event</span>
      {!!events.length&&<button onClick={()=>open(null)}>My events ({events.length})</button>}
      <button onClick={()=>open({})}><Plus size={14}/> Add event</button>
    </div>
    {notice&&<p className="interest-hint" role="status">{notice}</p>}
    <dialog ref={dialog} className="taste festival-editor" aria-labelledby="event-heading" onClose={()=>changeView(null)}>
      <div className="dialog-top">
        <h2 id="event-heading">{!editing?'My events':editing.id?'Edit event':'Add event'}</h2>
        <button aria-label="Close events" onClick={()=>dialog.current.close()}><X size={18}/></button>
      </div>
      {!editing?<div className="personal-list">
        {events.map(p=><button key={p.id} onClick={()=>changeView(p)}>
          <strong>{p.name}</strong> · {p.town}
          <span>{pretty(p.start)}{p.end!==p.start?' – '+pretty(p.end):''} · {p.annual?'Every year':p.start.slice(0,4)}</span>
        </button>)}
      </div>:<form onSubmit={submit} key={editing.id||'new'}>
        <p className="note">Saved in this browser. We use the town or coordinates to estimate the drive.</p>
        <label>Event name<input name="name" required maxLength={120} defaultValue={editing.name}/></label>
        <div className="event-fields">
          <label>Town or coordinates<input name="town" placeholder="Town, state or ZIP" required maxLength={120}
            defaultValue={editing.town} onChange={()=>{request.current++;setBusy(false);setChoices([])}}/></label>
          <label>Venue (optional)<input name="venue" maxLength={120} defaultValue={editing.venue}/></label>
        </div>
        {!!choices.length&&<label>Choose a location<select name="choice" required defaultValue="">
          <option disabled value="">Select a town</option>
          {choices.map((p,i)=><option value={i} key={p.label}>{p.label}</option>)}</select></label>}
        <div className="event-fields">
          <label>Start date<input name="start" type="date" required defaultValue={editing.start||dates[0]}/></label>
          <label>End date (optional)<input name="end" type="date" defaultValue={editing.end!==editing.start?editing.end:''}/></label>
        </div>
        <label className="annual"><input type="checkbox" name="annual" defaultChecked={editing.annual}/> Repeat on these dates every year</label>
        <div className="event-fields">
          <label>Category<select name="style" defaultValue={editing.style||'Public art'}>{festivalStyles.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Setting<select name="setting" defaultValue={editing.setting}>{settings.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Time (optional)<input name="time" maxLength={120} placeholder="5–9 pm" defaultValue={editing.time==='Times vary'?'':editing.time}/></label>
          <label>Website (optional)<input name="url" type="url" placeholder="https://" defaultValue={editing.url}/></label>
        </div>
        {error&&<p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          {editing.id?<button type="button" disabled={busy} onClick={()=>remove?
            persist(events.filter(p=>p.id!==editing.id),'Event removed.'):setRemove(true)}>
            {remove?'Confirm removal':'Remove event'}</button>:
            <button type="button" onClick={()=>dialog.current.close()}>Cancel</button>}
          <button className="go" disabled={busy}>{busy?'Checking location…':'Save event'}</button>
        </div>
      </form>}
    </dialog>
  </>;
}
