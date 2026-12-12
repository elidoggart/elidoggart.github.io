import {miles} from './geo.mjs';
import {planningEnd} from './date-window.mjs';
export {miles};
import {confirmedResort,regionalMountains,closedLast} from './resorts.mjs';
import {indoor} from './inside.mjs';
import {indoorVenues,withSchedule} from './indoor-venues.mjs';
import {selectedSnow} from './snow.mjs';
import {activities,outdoors,concerts,forests} from './places.mjs';

export function isoDay(date=new Date()) {
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
}
export function plus(iso,n) {
  const d=new Date(iso+'T12:00:00');
  d.setDate(d.getDate()+n);
  return isoDay(d);
}
export const forecastEnd=(today=isoDay())=>plus(today,15);
export function weekends(today=isoDay()) {
  const saturday=plus(today, (6-new Date(today+'T12:00:00').getDay())%7);
  const first=new Date(today+'T12:00:00').getDay()===0 ? plus(today,-1) : saturday;
  return [0,7,14].map(n=>[plus(first,n),plus(first,n+1)]);
}
export function pretty(date,options={month:'short',day:'numeric'}) {
  return new Date(date+'T12:00:00').toLocaleDateString('en-US',options);
}
export function dateOptions(today=isoDay()){
  const end=planningEnd(today);
  const dates=[];
  for(let d=today;d<=end;d=plus(d,1))dates.push(d);
  return dates;
}
export function allowedDates(input,today=isoDay()){
  const options=new Set(dateOptions(today));
  return [...new Set(input)].filter(d=>options.has(d)).sort().slice(0,5);
}
export function dateLabel(dates){
  if(dates.length===1)return pretty(dates[0],{weekday:'short',month:'short',day:'numeric'});
  if(dates.at(-1)===plus(dates[0],dates.length-1)){
    const last=dates.at(-1);
    return pretty(dates[0])+' – '+(dates[0].slice(0,7)===last.slice(0,7)?Number(last.slice(8)):pretty(last));
  }
  return dates.length+' days selected';
}

export function candidates(start,dates,maxDrive,today=isoDay(),extra=[],snapshot,now=Date.now()) {
  const events=concerts.filter(p=>dates.includes(p.date)&&p.date>=today);
  for(const p of extra){
    if(!dates.includes(p.date)||p.date<today)continue;
    if(!events.some(q=>p.id===q.id||(q.date===p.date&&miles(p,q)<0.3&&p.name.toLowerCase().includes(q.name.toLowerCase()))))events.push(p);
  }
  const places=[...outdoors,...events];
  const resorts=places.concat(forests,regionalMountains).filter(p=>p.kind==='downhill')
    .map(p=>confirmedResort(p,snapshot,now)).filter(Boolean)
    .filter((r,i,all)=>all.findIndex(p=>p.statusUrl===r.statusUrl)===i);
  function nearby(list,kind){
    return list.filter(p=>p.kind===kind).map(p=>({...p,air:miles(start,p)}))
      .filter(p=>p.air<=maxDrive+2).sort((a,b)=>closedLast(a,b)||a.air-b.air);
  }
  // Regional trailheads take precedence over nearby national forest records.
  return Object.keys(activities).flatMap(kind=>{
    if(kind==='downhill')return nearby(resorts,kind);
    if(kind==='music')return nearby(events,kind).slice(0,15);
    if(indoor({kind}))return nearby(indoorVenues,kind).map(place=>withSchedule(place,dates));
    const selected=nearby(places,kind);
    for(const p of nearby(forests,kind)){
      if(!selected.some(other=>miles(p,other)<1.5))selected.push(p);
    }
    return selected;
  });
}
export function drive(air,meters,seconds) {
  if(Number.isFinite(meters)&&meters>=0&&Number.isFinite(seconds)&&seconds>=0){
    return {mi:meters/1609.344,minutes:Math.round(seconds/60),estimate:false};
  }
  const mi=air*1.3;
  return {mi,minutes:Math.round(mi*60/45),estimate:true};
}
export function duration(m) {
  const minutes=Math.max(m,1);
  return (minutes>=60?Math.floor(minutes/60)+'h ':'')+(minutes%60?minutes%60+'m':'');
}

const band={
  downhill:[18,30], touring:[15,28], bike:[50,75],
  pack:[50,70], climb:[48,65]
};
export const preferences = Object.fromEntries(Object.entries(band).map(([k,[lo,hi]])=>[k,lo+'–'+hi+'°F']));
const isSnow=n=>[71,73,75,77,85,86].includes(n);
const isRain=n=>n>=51&&n<=82&&!isSnow(n);
export function grade(score){
  return score>=85?'Good':score>=68?'Fair':score>=48?'Mixed':'Poor';
}
export function weatherScore(kind,{temp,low,wind,gust,chance,codes,snow,hourlyTemps=[temp],rainChance}) {
  if(!band[kind])return null;
  const winter=kind==='touring'||kind==='downhill';
  const [lo,hi]=band[kind];
  const thunder=codes.some(n=>n>=95);
  const ice=codes.some(n=>[56,57,66,67].includes(n));
  const rain=codes.some(isRain);
  const snowy=codes.some(isSnow)||snow>0;
  const fog=codes.some(n=>n===45||n===48);
  const condition=thunder?'Thunderstorms':ice?'Freezing rain':rain&&snowy?'Wintry mix':rain?'Rain':snowy?'Snow':fog?'Fog':
    codes.some(n=>n===3)?'Overcast':codes.some(n=>n>0)?'Partly cloudy':'Clear';
  const wetLoss={downhill:0.49,touring:0.54,pack:0.45,climb:0.65,bike:0.56};
  // Penalize time outside the comfort band, including short extremes
  // that a mild daily mean can hide. Winter warmth matters more than cold.
  const mean=xs=>xs.reduce((total,x)=>total+x,0)/xs.length;
  const cold=hourlyTemps.map(t=>Math.max(0,lo-t));
  const heat=hourlyTemps.map(t=>Math.max(0,t-hi));
  const loss=xs=>mean(xs)*1.6+Math.max(...xs)*0.6;
  const losses=[
    [loss(cold),'cold'],[loss(heat)*(winter?1.5:1.1),'heat'],
    [chance*(winter&&snowy&&!rain&&!thunder?0.05:wetLoss[kind]),winter&&snowy&&!rain?'snow':'precipitation'],
    [(Math.max(0,wind-8)*1.4+Math.max(0,gust-20)*0.65),'wind'],
    [fog?8:0,'fog']
  ];
  let points=100-losses.reduce((n,[loss])=>n+loss,0);
  if(thunder||ice) points=Math.min(points,20);
  if(rain||(!winter&&snowy))points=Math.min(points,kind==='climb'?35:65);
  // Liquid precipitation gets a strong penalty, never a visibility filter.
  // Snow probabilities belong to their own hours and do not count as rain.
  const liquid=rainChance??(rain||thunder||(!snowy&&temp>34)?chance:0);
  const likelyRain=(winter||kind==='climb')&&(rain||thunder||liquid>=50);
  if(likelyRain)points=Math.min(points,Math.max(2,Math.round(32-liquid*.42)));
  // Rank by the full score, but encode temperature and rain independently.
  // A rainy day keeps the same temperature color as a dry day at that range.
  const score=Math.max(0,Math.min(100,Math.round(points)));
  const main=losses.filter(([v])=>v>0).sort((a,b)=>b[0]-a[0])[0]?.[1];
  const coldPeak=Math.max(...cold),heatPeak=Math.max(...heat);
  const veryCold=temp<=lo-10||coldPeak>=15,veryHot=temp>=hi+10||heatPeak>=15;
  const daytimeBand=veryCold&&(!veryHot||coldPeak>=heatPeak)?'Cold':veryHot?'Hot':
    temp<lo?'Cool':temp>hi?'Warm':'Good';
  const wetness=ice||liquid>=50||codes.some(c=>[61,63,65,80,81,82].includes(c))?'Wet':
    rain||liquid>=25?'Damp':'Dry';
  function describe(){
    if(thunder)return ['Storm','Thunderstorms forecast'];
    if(ice)return ['Icy','Freezing rain forecast'];
    if(wetness==='Wet')return ['Wet',rain&&snowy?'Rain and snow forecast':rain?'Rain forecast':'Rain likely'];
    if(wetness==='Damp')return ['Damp',rain?'Drizzle forecast':'Rain possible'];
    if(snowy&&!winter)return ['Snow','Snow forecast'];
    if(main==='wind'&&(wind>=15||gust>=30||score<85))return ['Windy','High winds or gusts'];
    if(main==='fog')return ['Foggy','Fog forecast'];
    if(daytimeBand==='Cold'||daytimeBand==='Cool')return [daytimeBand,'Below the preferred range'];
    if(daytimeBand==='Hot'||daytimeBand==='Warm')return [daytimeBand,'Above the preferred range'];
    if(score<85&&main==='cold')return ['Cool','Some hours below the preferred range'];
    if(score<85&&main==='heat')return ['Warm','Some hours above the preferred range'];
    if(score<85&&main==='precipitation')return ['Precip','Precipitation possible'];
    return ['Good','Within the preferred range'];
  }
  const [label,reason]=describe();
  // Match a temperature label even when it comes from an overnight low.
  const tempBand=['Cold','Cool','Warm','Hot'].includes(label)?label:daytimeBand;
  // Include the temperature cue in the text when rain takes over the label.
  const why=!thunder&&wetness!=='Dry'&&tempBand!=='Good'?reason+' · '+tempBand.toLowerCase()+' for this activity':reason;
  return {score,condition,label,why,likelyRain,tempBand,wetness};
}

export function summarize(hourly,kind,date) {
  if(!hourly?.time||!band[kind])return null;
  const start=9,end=16;
  const hours=[],temps=[];
  hourly.time.forEach((time,i)=>{
    if(!time.startsWith(date))return;
    if(Number.isFinite(hourly.temperature_2m?.[i]))temps.push(hourly.temperature_2m[i]);
    const hour=Number(time.slice(11,13));
    if(hour>=start&&hour<=end) hours.push(i);
  });
  const series=key=>hours.map(i=>hourly[key]?.[i]);
  const t=series('temperature_2m'),w=series('wind_speed_10m'),g=series('wind_gusts_10m'),
    p=series('precipitation_probability'),codes=series('weather_code'),snowfall=series('snowfall');
  if(hours.length!==end-start+1||![...t,...w,...g,...p,...codes,...snowfall].every(Number.isFinite))return null;
  const data={
    temp:Math.round(t.reduce((a,b)=>a+b,0)/t.length),low:Math.round(Math.min(...temps)),
    min:Math.round(Math.min(...t)),max:Math.round(Math.max(...t)),wind:Math.round(Math.max(...w)),
    gust:Math.round(Math.max(...g)),chance:Math.round(Math.max(...p)),codes,
    snow:Math.round(snowfall.reduce((a,b)=>a+b,0)*10)/10
  };
  const rainChance=Math.max(...codes.map((code,i)=>isRain(code)||code>=95||
    (!isSnow(code)&&snowfall[i]===0&&t[i]>34)?p[i]:0));
  return {date,...data,...weatherScore(kind,{...data,hourlyTemps:t,rainChance})};
}

export const climbTypes=['topRope','boulder'];
export const climbLabels={topRope:'Top rope',boulder:'Bouldering'};

// Only use explicit style counts. An area's full count also includes sport,
// traditional and other routes that need not match either selected style.
export function selectedClimbs(p){
  const types=p.climbTypes??climbTypes;
  if(!types.every(t=>Number.isInteger(p.routes?.[t])))return null;
  return types.reduce((total,t)=>total+p.routes[t],0);
}

export function outdoorOptions(rows,styles,backpacking){
  return rows.flatMap(p=>{
    if(p.kind==='pack'&&backpacking&&p.noBackpacking)return [];
    if(p.kind!=='climb')return [p];
    const area={...p,climbTypes:styles};
    const count=selectedClimbs(area);
    if(count===0||!styles.length)return [];
    return [area];
  });
}

export const trailMileCap=100;

// Use one continuous curve for every network. A zero-minute route reaches
// the upper limit without division by zero. Unknown quantities are neutral.
export function activityRate(p){
  if(p.closed||!Number.isFinite(p.minutes)||p.minutes<0)return null;
  const byMileage=p.kind==='pack'||p.kind==='bike';
  const total=byMileage?p.trails?.miles:p.kind==='downhill'?p.openRuns:p.kind==='climb'?selectedClimbs(p):null;
  if(!Number.isFinite(total)||total<=0)return null;
  // Limit trail mileage before dividing by driving time. Keep the catalog total intact.
  const units=byMileage?Math.min(total,trailMileCap):total;
  const capped=byMileage&&(total>trailMileCap||(total===trailMileCap&&p.trails.qual==='+'));
  const hours=p.minutes/60;
  // A crag can have hundreds of routes. Use the same bounded curve with
  // a higher neutral rate. Touring mileage is for planning only.
  const neutral=(p.kind==='climb'?100:10)*hours;
  return {capped,perHour:hours?units/hours:null,points:4*(units-neutral)/(units+neutral)};
}

export function tripScore(p,day){
  if(p.closed||!Number.isFinite(day?.score))return -Infinity;
  const ski=p.kind==='downhill'||p.kind==='touring';
  const daily=p.snow?.byDate?.[day.date];
  const cover=daily?.cover;
  if(cover?.low)return -50;
  if(cover?.thin)return day.score*.25;
  const snow=day.date&&p.snow?.byDate?daily?.amount:selectedSnow(p);
  const badWeather=day.likelyRain||day.label==='Storm'||day.label==='Icy';
  if(badWeather)return day.score;
  return day.score+(activityRate(p)?.points??0)+(ski?Math.min(12,snow??0):0);
}
function value(p,by){
  if(by==='drive')return -p.mi;
  if(by==='snow')return selectedSnow(p)??-1;
  if(by==='weather')return Math.max(...p.days.map(d=>d?.score??-1));
  const score=by==='best'?Math.max(...p.days.map(d=>tripScore(p,d))):tripScore(p,p.days[by]);
  // Keep unforecast trips below every scored trip without inventing weather.
  return Number.isFinite(score)?score:-20+(activityRate(p)?.points??0);
}
export function rank(rows,by) {
  const scores=new Map(rows.map(p=>[p,value(p,by)]));
  return [...rows].sort((a,b)=>closedLast(a,b)||Number(!!a.lowSnow)-Number(!!b.lowSnow)||Number(!!a.soldOut)-Number(!!b.soldOut)||
    scores.get(b)-scores.get(a)||(a.name||'').localeCompare(b.name||''));
}

// Top picks and filtered sport lists use exactly the same trip score.
export function picks(rows) {
  const sorted=rank(rows.filter(r=>!r.closed&&!r.lowSnow&&!indoor(r)),'best');
  const kinds=new Set();
  return sorted.filter(r=>{
    if(kinds.has(r.kind))return false;
    kinds.add(r.kind);
    return true;
  });
}
