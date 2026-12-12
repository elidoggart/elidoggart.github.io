import React,{useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import {Plus,X,MapPin,Search,LocateFixed,Pencil} from 'lucide-react';
import {boston,coordinateLabel,pointKey,miles} from './geo.mjs';
import {geocode,locate} from './services.mjs';

const presets=[
  {label:'Manchester, NH',lat:42.9956,lon:-71.4548},boston,
  {label:'Nashua, NH',lat:42.7654,lon:-71.4676},
  {label:'East Lyme, CT',lat:41.3254,lon:-72.2015}
];
const same=(a,b)=>miles(a,b)<.003;
function PointDialog({origin,initial,others,onSave,onClose}){
  const dialog=useRef(null),canvas=useRef(null),map=useRef(null),revision=useRef(0);
  const [point,setPoint]=useState(initial),[label,setLabel]=useState(initial?.label||'');
  const [text,setText]=useState(''),[options,setOptions]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  function reset(){
    revision.current++;
    setBusy(false);setError('');setOptions([]);
  }
  function choose(p){
    reset();setText('');setPoint(p);
    if(!initial)setLabel(p.label);
    map.current.setView([p.lat,p.lon],13,{animate:false});
  }
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    const center=initial||origin;
    const view=L.map(canvas.current,{scrollWheelZoom:false,attributionControl:false})
      .setView([center.lat,center.lon],initial?12:7);
    map.current=view;
    L.control.attribution({prefix:false}).addTo(view);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(view);
    const drop=({lat,lng})=>{
      reset();setText('');
      const p={lat:+lat.toFixed(5),lon:+L.Util.wrapNum(lng,[-180,180]).toFixed(5)};
      setPoint({...p,label:coordinateLabel(p)});
    };
    view.on('click',e=>drop(e.latlng));
    const size=new ResizeObserver(()=>view.invalidateSize({pan:false}));
    size.observe(canvas.current);
    return ()=>{revision.current++;size.disconnect();view.remove()};
  },[]);
  useEffect(()=>{
    if(!point)return;
    const marker=L.marker([point.lat,point.lon],{
      draggable:true,title:'Move starting point',
      icon:L.divIcon({className:'origin-marker',iconSize:[20,20]})
    }).addTo(map.current);
    marker.on('dragend',()=>map.current.fire('click',{latlng:marker.getLatLng()}));
    return ()=>marker.remove();
  },[point]);
  async function search(gps=false){
    reset();const current=revision.current;setBusy(true);
    try{
      const choices=gps?[await locate()]:await geocode(text);
      if(current!==revision.current)return;
      if(choices.length===1)choose(choices[0]);else setOptions(choices);
    }catch(e){if(current===revision.current)setError(e.message)}
    finally{if(current===revision.current)setBusy(false)}
  }
  function submit(){
    if(text.trim()){search();return}
    if(!point){setError('Search for a town or select a point on the map.');return}
    const name=label.trim()||point.label;
    if(others.some(p=>same(p,point))){setError('That starting point is already selected.');return}
    if(others.some(p=>p.label.toLowerCase()===name.toLowerCase())){setError('Choose a different name for this point.');return}
    onSave({...point,label:name});
  }
  return <dialog ref={dialog} onClose={onClose} className="point-dialog" aria-labelledby="point-title">
    <div className="dialog-top"><h2 id="point-title">{initial?'Edit':'Add'} starting point</h2>
      <button onClick={onClose} aria-label="Close starting point"><X size={18}/></button></div>
    <form className="point-search" onSubmit={e=>{e.preventDefault();search()}}>
      <input type="text" aria-label="Search for a starting point" value={text} autoComplete="off" maxLength={110}
        onChange={e=>{reset();setText(e.target.value)}} placeholder="Town, ZIP or latitude, longitude"/>
      <button aria-label="Find starting point" type="submit" disabled={busy||!text.trim()}><Search size={17}/></button>
      <button type="button" aria-label="Use current location" title="Use current location" onClick={()=>search(true)}><LocateFixed size={17}/></button>
    </form>
    {busy&&<p role="status" className="note">Finding places…</p>}
    {!!options.length&&<div className="point-choices">{options.map(p=>
      <button key={p.label} onClick={()=>choose(p)}>{p.label}</button>)}</div>}
    <div className="point-map" ref={canvas} role="region" aria-label="Select a starting point on the map"/>
    <p className="note">Tap the map to drop a pin. Drag it to fine-tune the location.</p>
    <label className="point-label">Name <input value={label} placeholder={point?.label||'Optional'} maxLength={45}
      onChange={e=>{setLabel(e.target.value);setError('')}} onKeyDown={e=>{if(e.key==='Enter')submit()}}/></label>
    {error&&<div role="alert" className="error">{error}</div>}
    <div className="dialog-actions"><span>{point?coordinateLabel(point):'No point selected'}</span>
      <button className="go" disabled={busy} onClick={submit}>{initial?'Save changes':'Add point'}</button></div>
  </dialog>;
}

export function DrivePoints({origin,points,onChange}){
  const [edit,setEdit]=useState(null);
  const suggestions=presets.filter(c=>![origin,...points].some(p=>same(c,p)||p.label===c.label));
  function save(p){
    onChange(edit==='new'?[...points,p]:points.map(q=>q===edit?p:q));setEdit(null);
  }
  return <div className="drive-points">
    <div className="start-points">
      <span className="home-point"><MapPin size={14}/>{origin.label}</span>
      {points.map(p=><span className="custom-point" key={pointKey(p)}>
        <button title={'Edit '+p.label} onClick={()=>setEdit(p)}>{p.label}<Pencil size={12}/></button>
        <button aria-label={'Remove '+p.label} onClick={()=>onChange(points.filter(q=>q!==p))}><X size={15}/></button>
      </span>)}
      <button className="add-point" onClick={()=>setEdit('new')}><Plus size={16}/>Add starting point</button>
    </div>
    {!!suggestions.length&&<div className="quick-points"><span>Quick add</span>
      {suggestions.map(p=><button key={p.label} onClick={()=>onChange([...points,p])}>{p.label}</button>)}</div>}
    {edit&&<PointDialog origin={origin} initial={edit==='new'?null:edit} others={[origin,...points.filter(p=>p!==edit)]}
      onClose={()=>setEdit(null)} onSave={save}/>}
  </div>;
}
