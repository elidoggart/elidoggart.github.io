import test from 'node:test';
import assert from 'node:assert/strict';
import {passimShows,ctShows,wineryShows,infinityShows,combineShows,venueCalendars} from '../../../concerts/calendars.mjs';
import {listenerLookup} from '../../../concerts/listeners.mjs';
import {concertCache} from '../../../concerts/cache.mjs';
import {matchActivity,emptyTaste,concertScore} from '../lib/inside.mjs';
const hour=3600000;
const date='2026-12-18';
const passim=String.raw`events: [
 {title: "Artist &#038; Band",start: "2026-12-18T17:00:00+0000",link: "https://www.passim.org/live-music/events/artist/",categories: "Folk",ticketButton: 'Sold Out'},
 {title: "Artist &#038; Band",start: "2026-12-18T20:00:00+0000",link: "https://www.passim.org/live-music/events/artist/"},
 {title: "club closed",start: "2026-12-19T20:00:00+0000",link: "https://www.passim.org/live-music/events/closed/"},
 {title: "Bogus",start: "2026-12-19T20:00:00+0000",link: "https://example.org/"},
],`;
const concert={genre:['Rock'],eventStatus:'https://schema.org/EventScheduled',name:'An Evening with Duo',
  startDate:'2026-12-18T23:30:00Z',location:{name:'Main Stage, City Winery Boston'},url:'https://example.org/event/duo'};
function memory(){
  const map=new Map();
  return {get:k=>map.get(k),put:(k,v)=>typeof k==='string'?map.set(k,v):Object.entries(k).forEach(([key,value])=>map.set(key,value)),
    list:({prefix})=>new Map([...map].filter(([k])=>k.startsWith(prefix))),delete:keys=>keys.forEach(k=>map.delete(k))};
}
test('venue calendars keep early and late sets separate, normalize Boston time and skip non-concert entries',()=>{
  const sets=passimShows(passim);
  assert.deepEqual(sets.map(e=>[e.lead,e.time,e.soldOut]),[['Artist & Band','5 pm',true],['Artist & Band','8 pm',false]]);
  assert.notEqual(sets[0].id,sets[1].id);
  const [show,...rest]=wineryShows([concert,{...concert,name:'Music Bingo'},{...concert,genre:['Comedy']},
    {...concert,eventStatus:'https://schema.org/EventCancelled'},{...concert,url:'javascript:alert(1)'}]);
  assert.deepEqual(rest,[]);
  assert.deepEqual([show.date,show.time,show.lead,show.url],[date,'6:30 pm','Duo','https://tickets.citywinery.com/event/duo']);
  assert.equal(concertScore(show).venue.size,300);
  const lounge=wineryShows([{...concert,location:{name:'Haymarket Lounge at City Winery Boston'}}])[0];
  assert.equal(concertScore(lounge).venue.size,60);
  assert.equal(combineShows([show],[lounge]).length,2);
  assert.equal(wineryShows([{...concert,startDate:'2027-03-15T00:30:00Z'}])[0].time,'8:30 pm');
});
test('CT sources preserve support acts and skip offsite events',()=>{
  const html='<article class="status-live event__sold-out"><a id="wfea-popup-title-1" href="/info-page-sg/e/group-1">Group</a><div class="sg__summary">with Guest, Another</div><time datetime="2026-12-18T19:30:00+00:00"></time><div class="sg__location location">Space Ballroom<div></article>';
  const [entry]=ctShows(html,'space');
  assert.deepEqual(entry.artists,['Group','Guest','Another']);
  assert.equal(entry.soldOut,true);
  assert.equal(entry.time,'7:30 pm');
  assert.deepEqual(ctShows(html,'college'),[]);
  const hall=infinityShows('<article data-date=""><a href="/Events/concert/" class="norfolk"><h1>Artist</h1><time datetime="12-18-2026">Fri, Dec 18 AT 8 PM</time></article>');
  assert.equal(hall[0].time,'8 pm');
  assert.equal(hall[0].town,'Norfolk, CT');
});
test('merged shows retain the original JamBase tracking link and support artists across different billing orders',()=>{
  const sets=passimShows(passim);
  const jb={...sets[0],jambase:true,calendar:undefined,id:'jb-2',lead:'Guest',artists:['Guest'],soldOut:false,url:'https://tickets.example/show?ref=jb'};
  const merged=combineShows([jb],sets);
  assert.equal(merged.length,2);
  assert.deepEqual(merged[0].artists,['Guest','Artist & Band']);
  assert.equal(merged[0].url,jb.url);
  assert.equal(merged[0].id,'jb-2');
  assert.equal(merged[0].soldOut,true);
  const match=artists=>matchActivity(merged[0],{...emptyTaste,artists}).rating.bonus;
  assert.equal(match('Artist and Band'),25);
  assert.equal(match('Club Passim'),0);
  assert.equal(match('Art'),0);
});
test('regional venue refreshes are shared, degrade independently, expire and never send a secret',async()=>{
  const store=memory();let time=Date.parse(date),failed=false;
  const region={lat:42.5,lon:-71.5,radius:50,dates:[date]};
  const requests=[];
  const load=venueCalendars({store,now:()=>time,fetcher:async(url,opts)=>{
    requests.push([url,opts.headers]);
    if(failed||new URL(url).origin!=='https://www.passim.org')throw Error('Offline');
    return new Response(passim);
  }});
  assert.deepEqual(await load(region,true),[]);
  assert.deepEqual(await load({...region,lon:2.5},false),[]);
  assert.equal(requests.length,0);
  assert.equal((await load(region,false)).length,2);
  assert.equal((await load(region,false)).length,2);
  assert.equal(requests.length,2);
  assert.ok(requests.every(([,h])=>!h.Authorization));
  failed=true;time+=25*hour;
  assert.equal((await load(region,false)).length,2);
  assert.equal(requests.length,4);
  time+=48*hour;
  assert.deepEqual(await load(region,false),[]);
});
test('a keyless preview can show venue calendars without consuming JamBase or calling other services on listener reads',async()=>{
  const store=memory(),now=()=>Date.parse('2026-12-12T12:00:00Z'),params=new URLSearchParams({lat:42.5,lon:-71.5,limit:25,dates:date,calendars:1});
  const requests=[];
  const search=concertCache({store,now,fetcher:async url=>{
    const {origin}=new URL(url);
    requests.push(origin);
    if(origin==='https://www.passim.org')return new Response(passim);
    if(origin==='https://musicbrainz.org')return Response.json({artists:[]});
    throw Error('Offline');
  }});
  const [a,b]=await Promise.all([search(params),search(params)]);
  assert.deepEqual(a,b);
  assert.equal(a.days[0].calendarOnly,true);
  assert.equal(a.days[0].events.length,2);
  params.set('listeners','0');
  await search(params);
  assert.deepEqual(requests.sort(),['https://awsapi.citywinery.com','https://musicbrainz.org','https://www.passim.org']);
  assert.equal(store.get('usage'),undefined);
});
test('artist name aliases and accents resolve once, ambiguous names and partial matches are skipped',async()=>{
  let time=Date.parse(date),calls=0,stats=0;
  const f=listenerLookup({store:memory(),now:()=>time,pause:async ms=>time+=ms,fetcher:async(url,options)=>{
    if(new URL(url).origin==='https://musicbrainz.org'){
      if(++calls===1)return new Response('',{status:503,headers:{'Retry-After':'3'}});
      return Response.json({artists:[
        {id:'a',name:'Li’l Écho',aliases:[{type:'Artist name',name:'Alias'}]},
        {id:'b',name:'Common'},{id:'c',name:'Common'},{id:'d',name:'Tribute Band'}]});
    }
    assert.equal(new URL(url).origin,'https://api.listenbrainz.org');
    assert.deepEqual(JSON.parse(options.body).artist_mbids,['a']);
    if(++stats===1)throw Error('Offline');
    return Response.json([{artist_mbid:'a',total_user_count:150}]);
  }});
  const rows=['Lil Echo','Alias','Common','Tribute'].map((lead,i)=>({id:'x'+i,lead}));
  assert.deepEqual((await f({},0,rows)).listeners,{});
  assert.equal(calls,2);
  time+=9*hour;
  assert.deepEqual((await f({},0,rows)).listeners,{x0:150,x1:150});
  assert.equal(calls,2);
  assert.equal(stats,2);
  assert.deepEqual(await f({},23,rows),null);
});
