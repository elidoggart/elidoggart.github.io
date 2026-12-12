import test from 'node:test';
import assert from 'node:assert/strict';
import {boston,miles} from '../lib/geo.mjs';
import {concertScore,emptyTaste,matchActivity,rankInside} from '../lib/inside.mjs';
import {concertRooms} from '../lib/concert-rooms.mjs';
import {regionalRooms} from '../lib/regional-rooms.mjs';
import {venueSize} from '../lib/venue-sizes.mjs';

test('room aliases tolerate punctuation and accents without dropping stage names',()=>{
  const at=(town,venue)=>venueSize({town,venue})?.size;
  assert.equal(at('Worcester, MA','Palladium – Downstairs'),2160);
  assert.equal(at('Worcester, MA','The Palladium Upstairs'),500);
  assert.equal(at('Worcester, MA','Palladium'),undefined);
  assert.equal(at('Brooklyn, NY','Elsewhere (Hall)'),750);
  assert.equal(at('Brooklyn, NY','Elsewhere (Zone One)'),200);
  assert.equal(at('Brooklyn, NY','Elsewhere'),undefined);
  assert.equal(at('Salem, MA','Koto Grill and Sushi'),150);
  assert.equal(at('Lowell, MA','Koto Grill and Sushi'),undefined);
  assert.equal(at('Montreal, QC','MTELUS'),2300);
  assert.equal(at('Hyannis, MA',"Neptune's Garden Stage"),600);
  assert.equal(at('Barnstable, MA','Neptune’s Main Stage'),200);
  assert.equal(at('Dover, VT','Snow Barn'),200);
  assert.equal(at('West Dover, VT','Mount Snow'),undefined);
});

test('regional estimates require a matching room name and close coordinates',()=>{
  const hall={venue:'Lincoln Hall',lat:41.926,lon:-87.6495};
  assert.deepEqual(venueSize(hall),{size:507,source:'https://www.wikidata.org/wiki/Q6550694#P1083',note:'Wikidata estimate'});
  assert.equal(venueSize({...hall,lat:41.94}),null);
  assert.equal(venueSize({...hall,lon:null}),null);
  assert.equal(venueSize({...hall,venue:'Lincoln Hall Upstairs'}),null);
  assert.equal(venueSize({...hall,venue:'Entirely different club'}),null);
  assert.equal(venueSize({venue:'Orpheum Theater',lat:40.7283,lon:-73.9877}).size,347);
  assert.equal(venueSize({venue:'Orpheum Theatre',town:'Boston, MA'}).size,2700);
  assert.equal(venueSize({venue:'Salle Wilfrid Pelletier',lat:45.5085,lon:-73.5667}).size,2996);
});

test('listener counts override room sizes and unknown rooms stay neutral',()=>{
  const show={town:'Putnam, CT',venue:'The Stomping Ground',mi:50};
  assert.equal(concertScore(show).popularityPoints,4);
  assert.equal(concertScore({...show,listeners:1000}).popularityPoints,30);
  assert.equal(concertScore({...show,listeners:1000}).venue.size,55);
  assert.equal(concertScore({...show,venue:'Unlisted'}).popularityPoints,25);
});

test('capacity sorting uses room size even with a listener count and keeps sold-out shows last',()=>{
  const show=(venue,extra={})=>matchActivity({kind:'music',name:'Show',town:'Worcester, MA',venue,mi:3,...extra},emptyTaste);
  const small=show('The Palladium Upstairs',{listeners:100000});
  const big=show('The Palladium Downstairs');
  const unknown=show('Unlisted');
  const sold=show('The Palladium Downstairs',{soldOut:true});
  const rows=[unknown,sold,small,big];
  assert.deepEqual(rankInside(rows,'capacity'),[big,small,unknown,sold]);
  assert.deepEqual(rankInside(rows,'match'),[small,big,unknown,sold]);
});

test('the public directory keeps source links, unique identifiers and valid regional coordinates',()=>{
  const ids=new Set();
  for(const [venue,lat,lon,size,id] of regionalRooms){
    assert.ok(venue.trim()&&/^Q\d+$/.test(id)&&!ids.has(id),id);
    ids.add(id);
    assert.ok(miles(boston,{lat,lon})<=1000,venue);
    assert.ok(Number.isInteger(size)&&size>0,venue);
    assert.equal(venueSize({venue,lat,lon})?.size,size,venue);
  }
  for(const [towns,names,size,source] of concertRooms){
    assert.equal(new URL(source).protocol,'https:');
    assert.ok(Number.isInteger(size)&&size>0,names);
    for(const town of towns.split('|'))for(const venue of names.split('|')){
      const value=venueSize({venue,town});
      assert.equal(value?.size,size,venue);
      assert.equal(value?.source,source,venue);
    }
  }
});
