// Match a specific room in a specific town, never just a venue name.
const normalize=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const rooms=new Map();
function room(city,name,size,source){
  for(const alias of name.split('|'))rooms.set(normalize(city+' '+alias),{size,source});
}
export function venueSize({venue,town}){
  return venue&&town?rooms.get(normalize(town+' '+venue))||null:null;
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
room('Old Lyme, CT','The Side Door Jazz Club|Side Door Jazz Club',68,'https://thesidedoorjazz.com/faqs/');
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
