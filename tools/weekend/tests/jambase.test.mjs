import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {concertQuery} from '../lib/concert-query.mjs';
import {concertCache,freshness} from '../../../concerts/cache.mjs';
import {localConcerts} from '../../../concerts/local.mjs';
import worker,{Concerts} from '../../../concerts/worker.mjs';

const hour=3600000,initial=Date.parse('2026-12-11T15:00:00Z');
const day=n=>new Date(initial+n*24*hour).toISOString().slice(0,10);
const hartford={lat:41.7658,lon:-72.6734},newHaven={lat:41.308,lon:-72.928};
const query=(offsets=[1,2],limit=200,place=hartford)=>concertQuery(place,offsets.map(day),limit);
const page=(events=[],page=1,totalPages=1)=>({success:true,pagination:{page,totalPages},events});
const concert=(id,n=1,extra={})=>({
  identifier:'jambase:'+id,name:'Set '+id,startDate:day(n)+'T20:30:00',eventStatus:'scheduled',
  location:{name:'Room',geo:{latitude:41.3,longitude:-72.92},address:{addressLocality:'New Haven',addressRegion:{alternateName:'CT'}}},
  performer:[{name:'Band',genre:['edm']}],url:'https://www.jambase.com/show/'+id,
  offers:[{category:'ticketingLinkPrimary',url:'https://tickets.example/'+id+'?ref=jb'}],...extra
});
function fixture(){
  const memory=new Map();
  const store={
    get:k=>structuredClone(memory.get(k)),
    put(key,value){
      if(typeof key==='string')memory.set(key,structuredClone(value));
      else for(const [k,v] of Object.entries(key))memory.set(k,structuredClone(v));
    },
    list:({prefix})=>structuredClone(new Map([...memory].filter(([key])=>key.startsWith(prefix)))),
    delete:keys=>keys.forEach(k=>memory.delete(k))
  };
  const f={time:initial,requests:[],checks:0,store,reply:()=>page(),
    quota:{usedCalls:0,quota:1000,periodStart:'2026-12-01T00:00:00Z',periodEnd:'2027-01-01T00:00:00Z'}};
  f.options={now:()=>f.time,fetcher:async(url,options)=>{
    const u=new URL(url);
    if(options.headers.Authorization!=='Bearer preview-secret'||u.origin!=='https://api.data.jambase.com'||
      url.includes('preview-secret')||options.redirect!=='manual')throw Error('Bad authentication');
    if(u.pathname==='/v3/quota'){f.checks++;return Response.json(f.quota)}
    assert.equal(u.pathname,'/v3/events');
    const params=Object.fromEntries(u.searchParams);
    f.requests.push(params);
    return Response.json(f.reply(params));
  }};
  f.create=()=>concertCache({key:'preview-secret',store,...f.options});
  f.search=f.create();
  return f;
}

test('concurrent nearby searches share an empty day, page through one range and request only extra dates',async()=>{
  const f=fixture();
  f.reply=p=>p.page==='1'?page([concert(1)],1,2):page([concert(1),concert(2)],2,2);
  const [a,b]=await Promise.all([f.search(query()),f.search(query([1,2],100,newHaven))]);
  assert.deepEqual(a,b);
  assert.equal(f.checks,1);
  assert.equal(f.requests.length,2);
  assert.deepEqual(f.requests[0],{eventType:'concerts',eventDateFrom:day(1),eventDateTo:day(2),
    geoLatitude:'41.5',geoLongitude:'-72.5',geoRadiusAmount:'250',geoRadiusUnits:'mi',perPage:'100',page:'1'});
  assert.deepEqual(a.days.map(d=>d.events.length),[2,0]);
  const event=a.days[0].events[0];
  assert.equal(event.time,'8:30 pm');
  assert.equal(event.town,'New Haven, CT');
  assert.equal(event.genre,'Electronic');
  assert.equal(event.url,'https://tickets.example/1?ref=jb');
  assert.equal(event.hasTicket,true);
  f.reply=()=>page();
  await f.search(query([2,3,4,7]));
  assert.deepEqual(f.requests.slice(2).map(p=>[p.eventDateFrom,p.eventDateTo]),[[day(3),day(4)],[day(7),day(7)]]);
  await f.search(query([2],300));
  assert.equal(f.requests.at(-1).geoRadiusAmount,'350');
  assert.equal(f.requests.at(-1).dateModifiedFrom,undefined);
  await f.search(query([2],100,{lat:42.36,lon:-71.05}));
  assert.equal(f.requests.length,6);
});

test('refresh windows shrink as the date approaches, including previously empty days',async()=>{
  assert.deepEqual([0,1,2,7,8,14,15].map(n=>freshness(n)/hour),[6,6,24,24,72,72,168]);
  const f=fixture(),request=query([1,2,7,8,15]);
  await f.search(request);
  f.requests.length=0;
  f.time+=6*hour-1;
  await f.search(request);
  assert.equal(f.requests.length,0);
  f.time++;
  await f.search(request);
  assert.deepEqual(f.requests.map(p=>p.eventDateFrom),[day(1)]);
  assert.equal(f.requests[0].dateModifiedFrom,'2026-12-11T14:55:00.000Z');
  f.time=initial+24*hour;
  await f.search(query([2,8,15]));
  assert.deepEqual(f.requests.slice(1).map(p=>p.eventDateFrom),[day(2),day(8)]);
  f.time=initial+72*hour;
  await f.search(query([15]));
  assert.equal(f.requests.at(-1).eventDateFrom,day(15));
});

test('updates preserve unchanged shows, remove tombstones and cancellations, and move a rescheduled show',async()=>{
  const f=fixture();
  f.reply=()=>page([1,2,3,4,5,6].map(i=>concert(i)));
  await f.search(query());
  f.time+=6*hour;
  f.reply=()=>page([{identifier:'jambase:1',deletionStatus:'deleted'},concert(2,1,{eventStatus:'cancelled'}),
    concert(3,1,{eventStatus:'postponed'}),concert(4,1,{name:'Revised'}),
    concert(7),concert(8,1,{offers:[],url:'javascript:bad'})]);
  const updated=await f.search(query());
  assert.deepEqual(updated.days[0].events.map(e=>e.name).sort(),['Revised','Set 5','Set 6','Set 7']);
  f.time=initial+24*hour;
  f.reply=()=>page([concert(6,2,{eventStatus:'rescheduled'})]);
  await f.search(query([2]));
  f.reply=()=>page();
  const moved=await f.search(query());
  assert.equal(moved.days[0].events.some(e=>e.name==='Set 6'),false);
  assert.equal(moved.days[1].events[0].name,'Set 6');
  f.time+=6*hour;
  f.reply=p=>p.dateModifiedFrom?{...page(),removals:{complete:false}}:page([concert(9,2)]);
  const repaired=await f.search(query([2]));
  assert.equal(f.requests.at(-1).dateModifiedFrom,undefined);
  assert.deepEqual(repaired.days[0].events.map(e=>e.name),['Set 9']);
});

test('failed later pages leave stale data and checkpoint intact, then retry with overlap',async()=>{
  const f=fixture(),q=query([1]);
  f.reply=()=>page([concert(10)]);
  await f.search(q);
  f.time+=6*hour;
  f.reply=p=>p.page==='1'?page([concert(11)],1,2):{success:false};
  const last=(await f.search(q)).days[0];
  assert.equal(last.checked,initial);
  assert.equal(last.stale,true);
  assert.deepEqual(last.events.map(e=>e.name),['Set 10']);
  await f.search(q);
  assert.equal(f.requests.length,3);
  assert.equal(f.store.get('usage').used,3);
  f.time+=5*60000;
  f.reply=()=>page([concert(12)]);
  const next=(await f.search(q)).days[0];
  assert.equal(next.stale,false);
  assert.equal(f.requests.at(-1).dateModifiedFrom,f.requests[1].dateModifiedFrom);
  assert.deepEqual(next.events.map(e=>e.name),['Set 10','Set 12']);
});

test('billing counter survives restart and stops before page 901 even if quota reporting lags',async()=>{
  const f=fixture();
  f.quota.usedCalls=899;
  f.reply=()=>page([concert(1)],1,2);
  assert.deepEqual(await f.search(query()),{days:[]});
  assert.equal(f.store.get('usage').used,900);
  f.time+=hour;
  await f.create()(query());
  assert.equal(f.requests.length,1);
  assert.equal(f.checks,1);
  f.time=Date.parse('2027-01-01T15:00:00Z');
  f.quota={usedCalls:0,quota:1000,periodStart:'2027-01-01T00:00:00Z',periodEnd:'2027-02-01T00:00:00Z'};
  f.reply=()=>page();
  await f.create()(query([21]));
  assert.equal(f.requests.length,2);
  assert.equal(f.store.get('usage').used,1);
});

test('fail closed on missing quota, a smaller plan, unconfigured key and malformed requests',async()=>{
  for(const quota of [{},{usedCalls:1,quota:1},{usedCalls:900},{periodEnd:'bad'}]){
    const f=fixture();
    f.quota={...f.quota,...quota};
    if(Object.keys(quota).length===0)f.quota={};
    assert.deepEqual(await f.search(query()),{days:[]});
    assert.equal(f.requests.length,0);
  }
  const f=fixture();
  const invalid=query();
  invalid.set('lat','41.234');
  for(const q of [invalid,query([0,1,2,3,4,5]),query([91]),query([-1]),query([0],2000),new URLSearchParams()]){
    assert.equal(await f.search(q),null);
  }
  assert.deepEqual(await concertCache({...f.options,store:f.store})(query()),{days:[]});
  assert.equal(f.checks,0);
});

test('single-process preview keeps region and budget on disk across restarts without storing credentials',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'weekend-concerts-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=pathToFileURL(join(dir,'cache.json')),f=fixture();
  f.reply=()=>page([concert(1)]);
  const create=()=>localConcerts('preview-secret',file,f.options);
  const initial=await (await create())(query());
  assert.equal(initial.days[0].events.length,1);
  const second=await (await create())(query([1,2],100,newHaven));
  assert.deepEqual(second,initial);
  assert.equal(f.checks,1);
  assert.equal(f.requests.length,1);
  const saved=await readFile(file,'utf8');
  assert.equal(JSON.parse(saved).usage.used,1);
  assert.ok(!saved.includes('preview-secret'));
});

test('public endpoint restricts origin, route and rate and directs visitors to one shared object',async()=>{
  const origin='https://www.elidoggart.com';
  const f=fixture(),obj=new Concerts({storage:f.store},{});
  let permit=true;
  const env={SITE_ORIGIN:origin,SEARCH_LIMITER:{limit:()=>({success:permit})},CONCERTS:{
    idFromName:name=>name,get:id=>{assert.equal(id,'weekend-planner');return obj}
  }};
  const send=(path='/events',site=origin)=>worker.fetch(new Request('https://example.com'+path+'?'+query(),{
    headers:{Origin:site}
  }),env);
  assert.equal((await send('/events','https://somewhere.example')).status,403);
  assert.equal((await send('/quota')).status,404);
  const res=await send();
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await res.json(),{days:[]});
  permit=false;
  assert.equal((await send()).status,429);
});

test('the shared monthly ceiling is exactly 900 across regions, visitors and failed calls',async()=>{
  const f=fixture();
  f.quota.usedCalls=899;
  f.reply=()=>page([concert(1)]);
  const last=query([1]),other=query([1],200,{lat:42.36,lon:-71.06});
  const [first,second,repeat]=await Promise.all([f.search(last),f.search(other),f.search(last)]);
  assert.equal(first.days.length,1);
  assert.deepEqual(second.days,[]);
  assert.deepEqual(repeat,first);
  assert.equal(f.requests.length,1);
  assert.equal(f.store.get('usage').used,900);
  f.time+=6*hour;
  assert.equal((await f.create()(last)).days[0].stale,true);
  assert.equal(f.requests.length,1);
  assert.equal(f.checks,1);

  const g=fixture();
  g.quota.usedCalls=899;
  g.reply=()=>{throw Error('Network interrupted')};
  await g.search(last);
  assert.equal(g.store.get('usage').used,900);
  g.time+=hour;
  await g.create()(other);
  assert.equal(g.requests.length,1);
});

test('900 calls is a hard stop even with an upstream counter stuck at zero',async()=>{
  const f=fixture();
  // Distinct region misses spanning one billing period. The provider is a
  // fixture, with no network requests and no dependency on a real key.
  for(let i=0;i<902;i++){
    const q=query([1],100,{lat:25+Math.floor(i/45),lon:-125+i%45});
    const result=await f.search(q);
    assert.equal(result.days.length,i<900?1:0);
  }
  assert.equal(f.requests.length,900);
  assert.equal(f.checks,900);
  assert.equal(f.store.get('usage').used,900);
});

test('preserve primary ticket links exactly and fall back only to the JamBase event page',async()=>{
  const f=fixture();
  const primary='https://tickets.example/c/1?ref=jb&target=a%2Fb%20c#buy';
  const secondary={category:'ticketingLinkSecondary',url:'https://other.example/2'};
  f.reply=()=>page([
    concert(1,1,{offers:[secondary,{category:'ticketingLinkPrimary',url:primary}]}),
    concert(2,1,{offers:[secondary]}),
    concert(3,1,{offers:[],url:'https://www.jambase.com.example.com//show/3'})
  ]);
  const {days}=await f.search(query([1]));
  assert.deepEqual(days[0].events.map(e=>[e.url,e.hasTicket]),[[primary,true],['https://www.jambase.com/show/2',false]]);
});

test('the Worker accepts the final calendar day, caches it for seven days and rejects the next day',async()=>{
  const f=fixture();
  assert.equal(day(90),'2027-03-11');
  f.reply=()=>page([concert(1,90)]);
  const q=query([90]);
  assert.equal((await f.search(q)).days[0].events[0].date,day(90));
  assert.equal(await f.search(query([91])),null);
  f.time+=7*24*hour-1;
  await f.search(q);
  assert.equal(f.requests.length,1);
  f.time++;
  await f.search(q);
  assert.equal(f.requests.length,2);
  assert.ok(f.requests[1].dateModifiedFrom);
});

test('listener lookup batches only cached headliners, ignores ambiguous names, and never sends the key',async()=>{
  const f=fixture();
  f.reply=()=>page(['Club Band','Common','Club Band','Other'].map((name,i)=>concert(i+1,1,{
    performer:[{name:'Support'},{name,'x-isHeadliner':true}]})));
  const params=query([1]),listen=query([1]);
  listen.set('listeners',0);
  const requests=[];
  const api=concertCache({key:'preview-secret',store:f.store,now:f.options.now,fetcher:async(url,options)=>{
    if(url.startsWith('https://api.data.jambase.com/'))return f.options.fetcher(url,options);
    requests.push([url,options]);
    if(url.startsWith('https://musicbrainz.org/'))return Response.json({artists:[
      {name:'Club Band',id:'a'},{name:'Common',id:'b'},{name:'Common',id:'c'},{name:'Other tribute',id:'d'}]});
    return Response.json([{artist_mbid:'a',total_user_count:1234,total_listen_count:87654}]);
  }});
  assert.deepEqual(await api(listen),{listeners:{},next:null});
  assert.equal(f.requests.length,0);
  assert.equal((await api(params)).days[0].events[0].lead,'Club Band');
  const [first,second]=await Promise.all([api(listen),api(listen)]);
  assert.deepEqual(first,{listeners:{'jb-jambase:1':1234,'jb-jambase:3':1234},next:null});
  assert.deepEqual(second,first);
  assert.equal(requests.length,2);
  assert.ok(!JSON.stringify(requests).includes('preview-secret'));
  assert.ok(!requests[0][0].includes('Support'));
  assert.deepEqual(JSON.parse(requests[1][1].body),{artist_mbids:['a']});
  assert.equal(f.requests.length,1);
  assert.equal(f.store.get('usage').used,1);
  f.time+=31*24*hour;
  const active=query([32]);active.set('listeners',0);
  assert.deepEqual(await api(active),{listeners:{},next:null});
});

test('unavailable listener data leaves concerts available and backs off',async()=>{
  const f=fixture();
  f.reply=()=>page([concert(101)]);
  const q=query([1]);
  await f.search(q);
  q.set('listeners',0);
  let n=0;
  const get=concertCache({key:'preview-secret',store:f.store,now:f.options.now,fetcher:async()=>{n++;throw Error('offline')}});
  assert.deepEqual((await get(q)).listeners,{});
  assert.deepEqual((await get(q)).listeners,{});
  assert.equal(n,1);
  assert.equal(f.requests.length,1);
});
