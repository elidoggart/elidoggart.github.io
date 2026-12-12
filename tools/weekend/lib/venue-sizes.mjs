import {miles} from './geo.mjs';
import {regionalRooms} from './regional-rooms.mjs';
import {concertRooms} from './concert-rooms.mjs';

// Keep room qualifiers intact. A building may host several shows at once.
const normalize=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’ʼ.]/g,'')
  .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const roomName=name=>normalize(name).replace(/^the /,'').replace(/\btheatre\b/g,'theater');
const key=(city,name)=>normalize(city)+'|'+roomName(name);
const rooms=new Map();
function room(city,name,size,source,note){
  const value=note?{size,source,note}:{size,source};
  for(const alias of name.split('|'))rooms.set(key(city,alias),value);
}
for(const [towns,...details] of concertRooms){
  for(const town of towns.split('|'))room(town,...details);
}

const byName=new Map();
for(const [name,lat,lon,size,id] of regionalRooms){
  const label=roomName(name);
  if(!byName.has(label))byName.set(label,[]);
  byName.get(label).push({lat,lon,size,id});
}
export function venueSize({venue,town,lat,lon}){
  if(!venue)return null;
  const specific=town&&rooms.get(key(town,venue));
  if(specific)return specific;
  if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
  const nearby=byName.get(roomName(venue))?.filter(p=>miles({lat,lon},p)<=0.35);
  if(nearby?.length!==1)return null;
  const {size,id}=nearby[0];
  return {size,source:'https://www.wikidata.org/wiki/'+id+'#P1083',note:'Wikidata estimate'};
}

// Public capacities describe the room, not the attendance at a given show.
const infinity='https://www.infinityhall.com/About/';
room('Hartford, CT','Infinity Hall Hartford|Infinity Music Hall Hartford|Infinity Music Hall & Bistro',500,infinity);
room('Norfolk, CT','Infinity Hall Norfolk|Infinity Music Hall Norfolk|Infinity Music Hall',300,'https://www.infinityhall.com/private-events/event-information/');
room('New Haven, CT',"Toad’s Place|Toad's Place New Haven",750,'https://eresonate.com/venue/ct-toad-s-place-new-haven.html');
room('New Haven, CT','College Street Music Hall',2000,'https://collegestreetmusichall.com/about/');
room('Hamden, CT','Space Ballroom',300,'https://bandana.rocks/book-a-venue/space-ballroom');
room('Bridgeport, CT','Park City Music Hall',300,'https://events.parkcitymusichall.com/park-city-event-space');
const webster='https://thewebsterct.com/about/';
room('Hartford, CT','Webster Underground|The Webster Underground|The Underground at The Webster',350,webster);
room('Hartford, CT','The Webster|Webster Theater|The Webster Theater|The Webster Theatre|Webster Theatre',1200,webster);
const ftc='https://cf.fairfieldtheatre.org/faq';
room('Fairfield, CT','StageOne at FTC|FTC StageOne|StageOne',225,ftc);
room('Fairfield, CT','The Warehouse at FTC|FTC Warehouse|The Warehouse at Fairfield Theatre Company',640,ftc);
room('Old Lyme, CT','The Side Door Jazz Club|The Side Door',68,'https://thesidedoorjazz.com/faqs/');
room('Uncasville, CT','Mohegan Sun Arena',10000,'https://meetings.mohegansun.com/interactive-map/mohegan-sun-arena');
room('Mashantucket, CT','Premier Theater at Foxwoods|Premier Theater at Foxwoods Resort Casino|Foxwoods Premier Theater',4000,'https://foxwoods.com/casino/foxtowercasino');

const crossroads='https://www.paradiserockclubboston.com/pages/about';
room('Boston, MA','Paradise Rock Club|Paradise Rock Club presented by Citizens',953,crossroads);
room('Boston, MA','MGM Music Hall at Fenway Park|MGM Music Hall at Fenway',5005,crossroads);
room('Boston, MA','House of Blues Boston|Citizens House of Blues Boston|House of Blues',2425,crossroads);
for(const city of ['Allston, MA','Boston, MA'])room(city,'Brighton Music Hall|Brighton Music Hall presented by Citizens',500,crossroads);
room('Northampton, MA','Iron Horse Music Hall|The Iron Horse',275,'https://www.ironhorse.org/privateevents');

const msg='https://www.msg.com/venue-rentals/';
room('New York, NY','Madison Square Garden',19500,msg);
room('New York, NY','Radio City Music Hall',6013,msg);
room('New York, NY','Beacon Theatre|The Beacon Theatre',2829,msg);
room('Philadelphia, PA','Brooklyn Bowl Philadelphia|Brooklyn Bowl',1000,'https://philadelphia.brooklynbowl.com/history');

room('Cambridge, MA','The Sinclair|The Sinclair Music Hall',525,'https://www.sinclaircambridge.com/private-events');
const middleEast='https://spotprivate.com/venues/middle-east-restaurant-and-club-boston-ma';
room('Cambridge, MA','Middle East Upstairs|The Middle East Upstairs',194,middleEast);
room('Cambridge, MA','Middle East Downstairs|The Middle East Downstairs',575,middleEast);
for(const city of ['Boston, MA','Brighton, MA'])room(city,'Roadrunner|Roadrunner Boston',3500,'https://www.boston.com/news/music/2022/03/14/roadrunner-boston-bowery-presents/');
room('Gloucester, MA','The Cut',500,'https://thecutlive.com/pages/corporate-events');
room('Somerville, MA','The Rockwell',203,'https://therockwell.org/our-space/');
for(const city of ['Burlington, VT','South Burlington, VT']){
  room(city,'Higher Ground (Ballroom)|Higher Ground Ballroom',750,'https://upstateconcerts.com/venue/higher-ground/');
  room(city,'Higher Ground (Showcase Lounge)|Higher Ground Showcase Lounge',250,'https://fliphtml5.com/mrlql/milg/117/');
}
room('Brooklyn, NY','Brooklyn Steel',1800,'https://aeg-ms01.us-west1.gce.aegp.cloud/venues/venue-detail/index.php?venue=brooklyn-steel');
room('New York, NY','Bowery Ballroom|The Bowery Ballroom',575,'https://www.callboard.fm/blog/new-york-venue-capacity');
room('New York, NY','Terminal 5',2800,'https://www.callboard.fm/blog/new-york-venue-capacity');
room('New York, NY','The Blue Note|Blue Note Jazz Club|Blue Note',200,'https://donyc.com/venues/blue-note-jazz-club');
room('New York, NY','Birdland Jazz Club',150,'https://nycjazzlist.com/venues/birdland/');
room('Asbury Park, NJ','The Stone Pony|Stone Pony',850,'https://www.stoneponyonline.com/history/');

room('Bridgeport, CT','Hartford HealthCare Amphitheater',5705,'https://hartfordhealthcareamp.com/venuebookinginfo/');
room('New London, CT','Garde Arts Center|Garde Theater|The Garde Arts Center',1450,'https://gardearts.org/rentals/');
room('Rockport, MA','Shalin Liu Performance Center',326,'https://rockportmusic.org/concerthallrental/');
room('Beverly, MA','The Cabot|Cabot Theatre',850,'https://thecabot.org/wp-content/uploads/2023/05/0523_cabot_rentalbrochure.pdf#page=1');
room('Medford, MA','Chevalier Theatre|Chevalier Theater',1900,'https://chevaliertheatre.com/');
room('Philadelphia, PA','The Fillmore Philadelphia|The Fillmore',3000,'https://specialevents.livenation.com/venues/the-fillmore-philadelphia');
room('New York, NY','Sony Hall',1000,'https://sonyhall.com/about/');

// Use the concert room, not the building's reception or buyout capacity.
room('Cambridge, MA','Club Passim',110,'https://www.fiftyplusadvocate.com/2024/09/19/cambridges-club-passim-helped-launch-the-careers-of-many-folk-legends/');
const winery='https://citywinery.com/pages/boston-private-events';
room('Boston, MA','City Winery Boston · Main Stage|Main Stage, City Winery Boston',300,winery);
room('Boston, MA','City Winery Boston · Haymarket Lounge|Haymarket Lounge at City Winery Boston',60,winery);
room('Boston, MA','Big Night Live',1400,'https://www.bignightlive.com/private-events');
room('Boston, MA','The Grand|The Grand (Boston)',800,'https://do617.com/venues/the-grand-boston');
room('Boston, MA','Royale|Royale Boston',1200,'https://ra.co/clubs/32242');
room('Boston, MA','Scullers Jazz Club',175,'https://scullersjazz.com/faq/');
room('Boston, MA','Berklee Performance Center',1215,'https://www.berklee.edu/events/performance-venues/berklee-performance-center/berklee-performance-center-faqs');
room('Somerville, MA','Crystal Ballroom at Somerville Theatre|Crystal Ballroom|The Crystal Ballroom',500,'https://www.crystalballroomboston.com/venue-rental/');
room('Cambridge, MA','Sonia|Sonia Live Music Venue',350,'https://mainstagefm.com/venues/sonia/');
room('Medford, MA','Deep Cuts',240,'https://www.deepcuts.rocks/about');
room('Groton, MA','Groton Hill Music Center (Concert Hall)|The Concert Hall at Groton Hill',1000,'https://grotonhill.org/our-home/');
room('Lynn, MA','Lynn Memorial Auditorium|Lynn Auditorium',2072,'https://www.lynnauditorium.com/rent');
room('Maynard, MA','Sanctuary|Sanctuary Maynard',367,'https://sanctuarymaynard.com/faq/');
room('Worcester, MA','The Palladium Upstairs|Worcester Palladium Upstairs',500,'https://www.ticketsmarter.com/venues/worcester-palladium-upstairs');
room('Nashua, NH','Nashua Center for the Arts',750,'https://nashuacenterforthearts.com/wp-content/uploads/2026/01/FINAL-NCA-VENUE-GUIDE_jan26.pdf#page=3');
room('Concord, NH','BNH Stage|BNH Stage at Capitol Center for the Arts',296,'https://www.ccanh.com/venue-details/1/box-office');
room('Portsmouth, NH','Jimmy’s Jazz and Blues Club|Jimmy’s Jazz & Blues Club',350,'https://jimmysoncongress.com/jimmys-jazz-blues-club-is-poised-to-be-a-stylish-new-destination-in-portsmouth/');
room('Portland, ME','Portland House of Music and Events (HOME)|Portland House of Music and Events|Portland House of Music',300,'https://mainelytunes.com/venues?tab=calendar');
room('Hartford, CT','Infinity Hall',500,infinity);
room('Norfolk, CT','Infinity Hall',300,'https://www.infinityhall.com/private-events/event-information/');
room('Hartford, CT','Arch Street Tavern',250,'https://ra.co/clubs/42780');
room('Torrington, CT','Warner Theatre',1765,'https://www.warnertheatre.org/wp-content/uploads/2025/09/Warner_Tech_Sept25.pdf#page=4');
room('Great Barrington, MA','Mahaiwe Performing Arts Center',681,'https://mahaiwe.org/wp-content/uploads/2024/06/2024-Mahaiwe-Tech-Specs.pdf#page=7');
room('Boston, MA','BSMNT',200,'https://www.bsmntboston.com/');
room('Lowell, MA','Lowell Memorial Auditorium',2800,'https://lowellauditorium.com/rentals/');
room('Pembroke, MA','Soundcheck Studios',600,'https://new.foobos.net/guides/soundcheck-studios');
room('Kittery, ME','The Dance Hall',200,'https://www.thedancehallkittery.org/rentals');
