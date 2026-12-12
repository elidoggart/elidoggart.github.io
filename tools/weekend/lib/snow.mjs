// Official timestamps refer to the measurement window, never to the time this
// tool happened to fetch an arbitrary page or to a trail-status update.
const epic='the-mountain/mountain-conditions/snow-and-weather-report.aspx';
export const reports={
  'Ski Sundown':'skisundown.com/the-mountain/mountain-information/conditions-report/',
  'Mount Southington':'www.mountsouthington.com/trails-and-conditions/',
  'Powder Ridge':'powderridgepark.com/trail-report/',
  'Mohawk Mountain':'www.mohawkmtn.com/snow-report/',
  'Ski Butternut':'skibutternut.com/the-mountain/trails-conditions/condition-report',
  'Catamount':'catamountski.com/winter/the-mountain/mountain-conditions',
  'Berkshire East':'berkshireeast.com/winter/mountain-conditions',
  'Jiminy Peak':'www.jiminypeak.com/The-Mountain/Mountain-Information/Snow-Report/',
  'Wachusett Mountain':'www.wachusett.com/the-mountain/your-visit/snow-report/',
  'Nashoba Valley':'skinashoba.com/snow_report/',
  'Yawgoo Valley':'yawgoo.com/winter/report/',
  'Mount Snow':'www.mountsnow.com/the-mountain/mountain-conditions/weather-report.aspx',
  'Stratton Mountain':'www.stratton.com/the-mountain/mountain-report',
  'Okemo Mountain':'www.okemo.com/'+epic,
  'Killington':'killington.com/mountain-report',
  'Sugarbush':'www.sugarbush.com/mountain/conditions',
  'Stowe':'www.stowe.com/'+epic,
  'Bolton Valley':'www.boltonvalley.com/winter/trail-maps-snow-reports/snow-report/',
  'Mount Sunapee':'www.mountsunapee.com/'+epic,
  'Loon Mountain':'www.loonmtn.com/mountain-report',
  'Cannon Mountain':'www.cannonmt.com/mountain-report',
  'Sunday River':'www.sundayriver.com/mountain-report',
  'Hunter Mountain':'www.huntermtn.com/'+epic,
  'Belleayre Mountain':'www.belleayre.com/mountain/conditions/',
  'Gore Mountain':'goremountain.com/mountain/conditions/'
};
export const isSki=p=>p.kind==='downhill'||p.kind==='touring';
export const periods=[24,48,168];

export function recentReport(report,now=Date.now()){
  const age=now-Date.parse(report?.asOf);
  return age>=0&&age<=86400000&&periods.some(h=>Number.isFinite(report[h])&&report[h]>=0);
}

// Open-Meteo snowfall values are inches in the PRECEDING hour. Never count a
// future hour as recent snow, and do not treat a missing observation as zero.
export function seasonStart(now){
  const date=new Date(now);
  return Date.UTC(date.getUTCFullYear()-(date.getUTCMonth()<9?1:0),9,1);
}
export function estimatedSnow(point,now=Date.now()){
  const end=Math.floor(now/3600000)*3600;
  const {time=[],snowfall=[]}=point?.hourly??{};
  const last=time.indexOf(end);
  if(last<0)return null;
  const result={asOf:new Date(end*1000).toISOString(),elevation:point.elevation};
  for(const h of [...periods,72]){
    const first=last-h+1;
    if(first<0||time[first]!==end-3600*(h-1))continue;
    const series=snowfall.slice(first,last+1);
    if(series.length===h&&series.every(v=>Number.isFinite(v)&&v>=0))
      result[h]=Math.round(series.reduce((a,b)=>a+b,0)*10)/10;
  }
  const future=snowfall.slice(last+1,last+73);
  if(future.length===72&&future.every(v=>Number.isFinite(v)&&v>=0)){
    result.next=Math.round(future.reduce((n,v)=>n+v,0)*10)/10;
  }
  const start=time.indexOf(seasonStart(now)/1000);
  if(start>=0&&last>start){
    const season=snowfall.slice(start+1,last+1);
    if(season.length===(end-time[start])/3600&&season.every(v=>Number.isFinite(v)&&v>=0)){
      result.season=Math.round(season.reduce((n,v)=>n+v,0)*10)/10;
    }
  }
  return recentReport(result,now)?result:null;
}

export function snowSource(p,official,estimate,now=Date.now()){
  const page=p.kind==='downhill'&&reports[p.name]?'https://'+reports[p.name]:null;
  const report=page&&recentReport(official,now)?official:null;
  return {model:estimate,page,reported:!!report,values:report||estimate,
    recent:Number.isFinite(report?.[48])?report:estimate,
    season:Number.isFinite(report?.season)?report:estimate,official:report};
}
// Match the destination's local 9 am to an absolute timestamp. Each reading
// covers the preceding hour, so skip the partly elapsed hour and any gaps.
export function snowByDay(snow,hourly,dates,today,now=Date.now()){
  return Object.fromEntries(dates.map(date=>{
    if(date<=today)return [date,{date,forecast:false,amount:snow.recent?.[48]??null}];
    const end=hourly?.time.indexOf(date+'T09:00')??-1;
    const last=hourly?.epoch?.[end];
    const missing={date,forecast:true,amount:null};
    if(!Number.isFinite(last))return [date,missing];
    const hours=Math.min(48,Math.floor((last-now/1000)/3600));
    if(hours<1||end+1<hours)return [date,missing];
    let total=0;
    for(let h=0;h<hours;h++){
      const amount=hourly.snowfall?.[end-h];
      if(hourly.epoch[end-h]!==last-h*3600||!Number.isFinite(amount)||amount<0)return [date,missing];
      total+=amount;
    }
    return [date,{date,forecast:true,hours,amount:Math.round(total*10)/10}];
  }));
}
// An unavailable forecast must never silently inherit historical snow.
export const selectedSnow=p=>p.snow?.focus?p.snow.focus.amount:p.snow?.recent?.[48]??p.snow?.values?.[48]??null;

// A trip-planning filter, not a determination of access or avalanche safety.
// Actual model depth at the access point takes priority over accumulated
// snowfall. Only use a projected season total if all intervening hours exist.
export function tourCover(snow,hourly,date,today,now=Date.now()){
  const i=hourly?.time?.indexOf(date+'T09:00')??-1;
  const raw=hourly?.snow_depth?.[i];
  const depth=Number.isFinite(raw)&&raw>=0?raw:null;
  let season=snow?.season?.season;
  if(!Number.isFinite(season)||season<0)season=null;
  if(depth==null&&date>today&&season!=null){
    const last=Math.floor(now/3600000)*3600;
    const n=(hourly?.epoch?.[i]-last)/3600;
    // No strikeout based on an old total when future accumulation is unknown.
    if(!(Number.isInteger(n)&&n>=0&&i>=n-1))season=null;
    else for(let j=i-n+1;j<=i;j++){
      const amount=hourly.snowfall?.[j];
      if(!Number.isFinite(amount)||amount<0||hourly.epoch[j]!==last+(j-i+n)*3600){
        season=null;break;
      }
      season+=amount;
    }
  }
  const amount=depth??season;
  return {depth,season,low:amount!=null&&amount<12,thin:amount!=null&&amount>=12&&amount<24};
}
