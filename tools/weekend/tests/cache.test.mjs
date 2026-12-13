import test from 'node:test';
import assert from 'node:assert/strict';
import {conditions,compareDrives,festivalListings,geocode,openResorts,ranges} from '../lib/services.mjs';
import {eightHours} from '../lib/weather-store.mjs';
import {tourCover} from '../lib/snow.mjs';
import {rank,tripScore,plus} from '../lib/planner.mjs';
import {localShows} from '../../../scripts/weekend-events.mjs';

const start='2026-12-11',tomorrow=plus(start,1),sunday=plus(start,2);
const origin={lat:41,lon:-72};
const trail={id:'a',name:'Trail',kind:'pack',lat:42,lon:-73,air:65};

function providers(t){
  const calls={routes:[],weather:[],history:[],towns:[],resorts:[]};
  const ok=data=>({ok:true,json:async()=>data});
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input,'http://localhost/');
    const params=url.searchParams;
    switch(url.hostname){
      case 'localhost':
        calls.resorts.push(url.pathname);
        return ok({checked:new Date().toISOString(),runs:{'vermont/mount-snow':{runs:[2,13]}}});
      case 'geocoding-api.open-meteo.com':
        calls.towns.push(params.get('name'));
        return ok({results:[{name:'Boston',country_code:'US',admin1:'Massachusetts',latitude:42.36,longitude:-71.06}]});
      case 'router.project-osrm.org':{
        const points=url.pathname.split('/').at(-1).split(';');
        calls.routes.push(points);
        return ok({code:'Ok',distances:[points.map(()=>100000)],durations:[points.map(()=>3600)],
          destinations:points.map(()=>({distance:0}))});
      }
      case 'api.open-meteo.com':{
        const from=params.get('start_date'),to=params.get('end_date');
        const count=1+(Date.parse(to)-Date.parse(from))/86400000;
        const locations=params.get('latitude').split(',');
        if(params.has('daily')){
          calls.history.push([from,to]);
          const time=Array.from({length:count},(_,i)=>plus(from,i));
          return ok(locations.map(()=>({daily:{time,snowfall_sum:time.map(()=>1)}})));
        }
        calls.weather.push([from,to,locations.length]);
        const time=Array.from({length:24*count},(_,i)=>Date.parse(from)/1000+i*3600);
        const hourly={time};
        for(const key of params.get('hourly').split(',')){
          hourly[key]=time.map(epoch=>key==='temperature_2m'?55:
            key==='snow_depth'?(epoch<Date.parse(sunday)/1000?0.1:0.9):0);
        }
        return ok(locations.map(()=>({hourly,timezone:'UTC',hourly_units:{snow_depth:'m'}})));
      }
      default: throw Error('Unexpected provider');
    }
  });
  return calls;
}

test('unavailable festival routes use labeled estimates and retry only after a short pause',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-09T16:00:00Z')});
  const fetch=t.mock.method(globalThis,'fetch',async()=>({ok:false,status:503}));
  const search={origin:{lat:41.80,lon:-71.43},limit:100,dates:['2026-12-31']};
  const find=()=>festivalListings(search);
  const rows=await find();
  assert.ok(rows.length&&rows.every(p=>p.estimate));
  t.mock.timers.tick(5*60000-1);
  await find();
  assert.equal(fetch.mock.callCount(),1);
  t.mock.timers.tick(1);
  await find();
  assert.equal(fetch.mock.callCount(),2);
});

test('festival searches share drive lookups for eight hours and never ask for weather or calendars',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-10T16:00:00Z')});
  const calls=providers(t);
  const search={origin:{lat:41.82,lon:-71.41},limit:75,dates:['2026-12-31','2027-01-01']};
  const find=()=>festivalListings(search,[],'2026-12-28');
  const [rows,other]=await Promise.all([find(),find()]);
  assert.deepEqual(other,rows);
  assert.ok(rows.some(p=>p.name.startsWith('WaterFire')&&!p.estimate));
  assert.ok(rows.every(p=>!p.days.length));
  assert.deepEqual(await festivalListings({...search,limit:50}),[]);
  await festivalListings({...search,dates:['2027-01-01']});
  await compareDrives([search.origin],rows);
  t.mock.timers.tick(eightHours-1);
  await find();
  assert.equal(calls.routes.length,1);
  t.mock.timers.tick(1);
  await find();
  assert.equal(calls.routes.length,2);
  assert.equal(globalThis.fetch.mock.callCount(),2);
});

test('only missing dates are batched, concurrent searches share results, and entries expire separately',async t=>{
  const now=new Date(start+'T08:00:00').getTime();
  t.mock.timers.enable({apis:['Date'],now});
  const calls=providers(t);
  const places=[trail,{...trail,kind:'bike',id:'b'}];
  const search=dates=>conditions(origin,dates,places);
  const [rows]=await Promise.all([search([tomorrow]),search([tomorrow])]);
  assert.equal(rows[1].days[0].temp,55);
  assert.equal(rows[0].estimate,false);
  await compareDrives([origin],places);
  assert.equal(calls.routes.length,1);
  assert.equal(calls.routes[0].length,2);
  t.mock.timers.tick(3600000);
  await search([tomorrow,sunday]);
  assert.deepEqual(calls.weather,[[tomorrow,tomorrow,1],[sunday,sunday,1]]);
  t.mock.timers.tick(eightHours-3600000-1);
  await search([tomorrow,sunday]);
  assert.equal(calls.weather.length,2);
  t.mock.timers.tick(1);
  await search([tomorrow,sunday]);
  assert.equal(calls.routes.length,2);
  assert.deepEqual(calls.weather.at(-1),[tomorrow,tomorrow,1]);
  assert.equal(calls.weather.length,3);
  assert.deepEqual(ranges([sunday,start,sunday,plus(start,3)]),[[start],[sunday,plus(start,3)]]);
});

test('changing origin reuses forecasts and changing the day extends season history only when necessary',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(start+'T23:30:00').getTime()});
  const calls=providers(t);
  const tour={...trail,kind:'touring',lat:43.2};
  const [row]=await conditions(origin,[tomorrow,sunday],[tour]);
  assert.equal(row.lowSnow,false);
  assert.equal(row.snow.byDate[tomorrow].cover.low,true);
  assert.equal(row.snow.byDate[sunday].cover.low,false);
  assert.equal(Math.round(row.snow.byDate[tomorrow].cover.depth*10),39);
  assert.equal(row.snow.model.season,63);
  assert.deepEqual(calls.history,[['2026-10-01','2026-12-02']]);
  t.mock.timers.tick(2000);
  const [low]=await conditions({lat:41.1,lon:-72},[tomorrow],[tour]);
  assert.equal(low.lowSnow,true);
  assert.equal(calls.weather.length,1);
  assert.equal(calls.history.length,1);
  t.mock.timers.tick(3600000);
  await conditions(origin,[tomorrow],[tour]);
  assert.deepEqual(calls.weather.at(-1),['2026-12-16','2026-12-16',1]);
  assert.equal(calls.history.length,1);
  t.mock.timers.tick(86400000);
  await conditions(origin,[sunday],[tour]);
  assert.deepEqual(calls.history.at(-1),['2026-12-04','2026-12-04']);
});

test('geocoding, resort status and Ticketmaster coalesce simultaneous and overlapping requests',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(start+'T09:00:00').getTime()});
  const calls=providers(t);
  const original=globalThis.location;
  globalThis.location={hostname:'www.elidoggart.com'};
  t.after(()=>{if(original===undefined)delete globalThis.location;else globalThis.location=original});
  const [,,resorts]=await Promise.all([geocode('Boston, MA'),geocode('boston ma'),openResorts(),openResorts()]);
  assert.deepEqual(resorts.runs['vermont/mount-snow'].runs,[2,13]);
  assert.equal(calls.towns.length,1);
  assert.equal(calls.resorts.length,1);
  const shows=[];
  const events=dates=>localShows(new URLSearchParams({lat:42,lon:-71,limit:50,dates:dates.join(',')}),'mock',
    async url=>{shows.push(new URL(url).searchParams.get('localStartDateTime'));return {ok:true,json:async()=>({})}});
  await Promise.all([events([tomorrow]),events([tomorrow,sunday]),events([sunday])]);
  assert.deepEqual(shows,[tomorrow+'T00:00:00,'+tomorrow+'T23:59:59',sunday+'T00:00:00,'+sunday+'T23:59:59']);
  t.mock.timers.tick(eightHours);
  await Promise.all([geocode('Boston, MA'),openResorts(),events([tomorrow,sunday])]);
  assert.equal(calls.towns.length,2);
  assert.equal(calls.resorts.length,2);
  assert.equal(shows.length,3);
});

test('snow cover uses depth first, penalizes thin trails, and keeps unknown conditions distinct from no snow',()=>{
  const cover=(depth,season)=>tourCover({season:{season}},{time:[start+'T09:00'],snow_depth:[depth]},start,start);
  assert.equal(cover(0,100).low,true);
  assert.equal(cover(12,75).thin,true);
  assert.equal(cover(24,3).thin,false);
  assert.equal(cover(null,3).low,true);
  assert.equal(cover(null,null).low,false);
  const now=Date.parse(start+'T22:00:00Z');
  const epoch=Array.from({length:11},(_,i)=>now/1000+(i+1)*3600);
  const hourly={epoch,time:epoch.map(s=>new Date(s*1000).toISOString().slice(0,16)),snowfall:epoch.map(()=>1)};
  const projected=()=>tourCover({season:{season:4}},hourly,tomorrow,start,now);
  assert.equal(projected().thin,true);
  hourly.snowfall[0]=null;
  assert.equal(projected().season,null);
  const day={date:start,score:80};
  const thin={kind:'touring',mi:40,days:[day],snow:{byDate:{[start]:{amount:12,cover:cover(18,75)}}}};
  assert.equal(tripScore(thin,day),20);
  const low={...thin,lowSnow:true,mi:1};
  const closed={...thin,kind:'downhill',closed:true};
  assert.deepEqual(rank([closed,low,thin],'drive'),[thin,low,closed]);
  assert.deepEqual(rank([closed,low,thin],'best'),[thin,low,closed]);
});

test('distant selections skip forecasts and ski history, mixed trips keep day positions',async t=>{
  const start='2026-12-20';
  t.mock.timers.enable({apis:['Date'],now:new Date(start+'T08:00:00').getTime()});
  const calls=providers(t);
  const tour={...trail,kind:'touring',lat:43.82};
  const far=plus(start,87),cutoff=plus(start,15);
  const [distant]=await conditions(origin,[far],[tour]);
  assert.deepEqual(distant.days,[null]);
  assert.equal(distant.lowSnow,false);
  assert.equal(distant.snow.byDate[far].amount,null);
  assert.deepEqual(calls.weather,[]);
  assert.deepEqual(calls.history,[]);
  const [mixed]=await conditions(origin,[cutoff,plus(start,16),far],[tour]);
  assert.equal(mixed.days[0].temp,55);
  assert.deepEqual(mixed.days.slice(1),[null,null]);
  assert.ok(calls.weather.length&&calls.weather.every(([,end])=>end<=cutoff));
});
