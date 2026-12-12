import test from 'node:test';
import assert from 'node:assert/strict';
import {indoorVenues,hoursOn,withSchedule} from '../lib/indoor-venues.mjs';
import {emptyTaste,indoor,interestOptions,matchActivity,rankInside,readInterests} from '../lib/inside.mjs';
import {candidates} from '../lib/planner.mjs';
import {example,concerts,outdoors} from '../lib/places.mjs';

const find=name=>indoorVenues.find(p=>p.name.includes(name));
const weekend=['2026-12-12','2026-12-13'];
test('all indoor venues have a weekly public schedule, a source and usable interests',()=>{
  assert.ok(indoorVenues.filter(p=>p.kind==='museum').length>=21);
  assert.ok(indoorVenues.filter(p=>p.kind==='games').length>=7);
  assert.ok(indoorVenues.filter(p=>p.kind==='gym').length>=6);
  for(const place of indoorVenues){
    assert.ok(indoor(place));
    assert.equal(place.hours.length,7);
    assert.ok(place.hours.some(Boolean));
    assert.ok(place.styles.length&&place.styles.every(s=>interestOptions[place.kind].includes(s)));
    assert.equal(new URL(place.hoursUrl||place.url).protocol,'https:');
    if(place.kind==='games')assert.ok(place.room);
    for(const hours of [...place.hours,...Object.values(place.exceptions||{})]){
      if(hours!==null)assert.match(hours,/^\d{1,2}(?::\d\d)?[ap]m–(\d{1,2}(?::\d\d)?[ap]m|midnight)$/);
    }
  }
  assert.ok(outdoors.every(p=>!indoor(p)));
  assert.ok(concerts.every(p=>indoor(p)&&!p.hours));
});

test('venues use selected weekdays and special hours override normal and seasonal openings',()=>{
  assert.equal(hoursOn(find('Peabody'),weekend[0]),'10am–5pm');
  assert.equal(hoursOn(find('Peabody'),weekend[1]),'12pm–5pm');
  assert.equal(hoursOn(find('Knight Moves'),weekend[0]),'12pm–2am');
  assert.equal(hoursOn(find('Rock Climb Fairfield'),'2026-12-26'),'12pm–9pm');
  assert.equal(hoursOn(find('Yale University'),'2026-12-17'),'10am–8pm');
  assert.equal(hoursOn(find('Yale University'),'2026-12-24'),null);
  assert.equal(hoursOn(find('Mystic Seaport'),'2026-12-19'),'2pm–8:30pm');
  assert.equal(hoursOn(find('Mystic Seaport'),'2026-12-25'),null);
  assert.equal(hoursOn(find('Mystic Seaport'),'2026-12-26'),'10am–4pm');
  assert.equal(hoursOn(find('Mystic Seaport'),'2027-01-06'),null);
  assert.equal(hoursOn(find('Mystic Seaport'),'2027-01-08'),'10am–4pm');
  assert.ok(withSchedule(find('Elm City'),['2026-12-25']).schedule[0].uncertain);
});

test('a partial closure stays in the main list and full closures sort after any open venue',()=>{
  const mon='2026-12-14';
  const cafe=find('Back Again');
  const open=withSchedule(cafe,[weekend[0],mon,'2026-12-16','2026-12-18','2026-12-19']);
  assert.equal(open.closed,false);
  assert.deepEqual(open.schedule.map(d=>d.hours),['12pm–10pm',null,'1pm–10pm','1pm–10pm','12pm–10pm']);
  const closed=withSchedule(cafe,[mon]);
  assert.equal(closed.closed,true);
  assert.equal(closed.closure.reason,'Closed');
  for(const sort of ['match','drive','date']){
    const rows=rankInside([{...closed,match:95,mi:1},{...open,match:0,mi:10}],sort);
    assert.equal(rows.at(-1).closed,true);
  }
});

test('indoor filters include the full regional catalog in range and preserve concert times',()=>{
  const rows=candidates(example,weekend,500,'2026-12-11');
  assert.deepEqual(new Set(rows.filter(p=>p.schedule).map(p=>p.id)),new Set(indoorVenues.map(p=>p.id)));
  assert.ok(rows.some(p=>p.kind==='music'&&p.time));
  assert.ok(rows.filter(p=>p.kind==='music'||!indoor(p)).every(p=>!p.schedule));
  const nearby=candidates(example,weekend,10,'2026-12-11');
  assert.ok(nearby.some(p=>p.name.includes('Wadsworth')));
  assert.ok(!nearby.some(p=>p.name.includes('MASS MoCA')));
});

test('saved concert and gym interests survive new categories and venue matching stays opt-in',()=>{
  const old={artists:'moe.',music:['Jazz'],gym:['Bouldering']};
  assert.deepEqual(readInterests(old),{...old,festival:[],museum:[],games:[]});
  assert.deepEqual(readInterests({museum:null,games:42}),emptyTaste);
  const museum=find('MIT Museum'),games=find('Boards & Brews');
  assert.equal(matchActivity(museum,old).match,null);
  assert.equal(matchActivity(games,emptyTaste).match,null);
  const prefs={...old,museum:['Engineering'],games:['Groups of 10+']};
  assert.equal(matchActivity(museum,prefs).match,95);
  assert.equal(matchActivity(games,prefs).match,95);
  assert.equal(matchActivity(find('Elm City'),prefs).match,0);
});
