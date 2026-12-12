import {festivalCalendar} from './festival-calendar.mjs';
import {miles} from './geo.mjs';

export const festivalStyles=[...new Set(festivalCalendar.map(p=>p.style))].sort();
export const settings=['Outdoors','Indoors','Both','Drive-thru'];
export const personalKey='eli-weekend-festivals-v1';
const isDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&
  new Date(d).toISOString().slice(0,10)===d;
const text=value=>typeof value==='string'?value.trim().slice(0,120):'';

// Copy only fields that can be entered in the browser. Never accept markup,
// third-party ticket flags, or arbitrary protocols from local storage.
export function personalFestival(input){
  const {id,lat,lon,start,end,annual,setting,style}=input||{};
  if(typeof id!=='string'||!/^personal-[a-z0-9-]+$/.test(id)||!isDate(start)||!isDate(end)||end<start||
    !Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||
    !text(input.name)||!text(input.town)||!settings.includes(setting)||!festivalStyles.includes(style))return null;
  if(annual&&start.slice(0,4)!==end.slice(0,4))return null;
  let url='';
  if(input.url){
    try{
      const link=new URL(input.url);
      if(link.protocol!=='https:'||link.username||link.password)return null;
      url=link.href;
    }catch{return null}
  }
  return {id,name:text(input.name),town:text(input.town),venue:text(input.venue),time:text(input.time)||'Times vary',
    lat,lon,start,end,annual:!!annual,style,setting,url,personal:true};
}
export function readFestivals(){
  try{return JSON.parse(localStorage.getItem(personalKey)||'[]').map(personalFestival).filter(Boolean)}
  catch{return []}
}

function occurs(p,day){
  if(p.dates)return p.dates.includes(day);
  if(day<p.start||p.except?.includes(day))return false;
  if(p.annual)return day.slice(5)>=p.start.slice(5)&&day.slice(5)<=p.end.slice(5);
  return day<=(p.end||p.start);
}

export function festivalsFor({origin,dates,limit},today,personal=[]){
  const selected=[...new Set(dates.filter(d=>d>=today))].sort();
  return [...personal,...festivalCalendar].flatMap(p=>{
    const eventDays=selected.filter(day=>occurs(p,day)).map(date=>({date,time:p.changes?.[date]||p.time}));
    if(!eventDays.length)return [];
    const air=miles(origin,p);
    if(air>limit+2)return [];
    const length=p.dates?.length??(1+(Date.parse(p.end||p.start)-Date.parse(p.start))/86400000-(p.except?.length||0));
    return [{...p,air,kind:'festival',styles:[p.style],date:eventDays[0].date,time:eventDays[0].time,
      eventDays,length,days:[]}];
  });
}

export function festivalMatch(p,preferred){
  const rarity=p.length===1?20:p.length<=4?12:p.length<=10?6:0;
  const proximity=Number.isFinite(p.mi)?Math.round(30*60/(60+Math.max(0,p.mi))):0;
  return 35+rarity+proximity+(preferred||p.personal?15:0);
}
