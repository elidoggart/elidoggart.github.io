import hiking from './hiking.json' with {type:'json'};
import climbing from './climbing.json' with {type:'json'};
import published from './mileage.json' with {type:'json'};
import mapped from '../trail-estimates.json' with {type:'json'};
import bikeAreas from './biking.json' with {type:'json'};
import listings from './forests.json' with {type:'json'};
// Area reference points for travel estimates and forecasts. The land manager
// or venue has the final word on parking, trail access and opening dates.
export const activities = {
  downhill: 'Downhill skiing', touring: 'Backcountry skiing', bike: 'Mountain biking',
  pack: 'Hiking', climb: 'Rock climbing', music: 'Concerts', festival: 'Festivals & Culture', gym: 'Indoor climbing',
  museum: 'Museums', games: 'Board games'
};
export const example = {label:'Hartford, CT', lat:41.7658, lon:-72.6734};

const cta = 'catamounttrail.org/bc-zones/';
const gba = 'granitebackcountryalliance.org/';
const ct = 'ctparks.com/parks/';
const mass = 'www.mass.gov/locations/';
// Route markers use the winter road access for each tour, not the summit or hut.
const amcGuide='www.outdoors.org/resources/amc-outdoors/destinations-travel/where-to-backcountry-ski-in-the-northeast/';
const amcTour=(name,town,lat,lon,trailhead)=>[name,town,lat,lon,amcGuide+'#:~:text='+encodeURIComponent(name),trailhead];
const areas = {
  downhill: [
    ['Pico Mountain','Mendon, VT',43.663,-72.844,'www.picomountain.com/'],
    ['Jay Peak','Jay, VT',44.938,-72.505,'jaypeakresort.com/'],
    ['Smugglers’ Notch','Jeffersonville, VT',44.59,-72.786,'www.smuggs.com/'],
    ['Ragged Mountain Resort','Danbury, NH',43.486,-71.842,'www.raggedmountainresort.com/'],
    ['Black Mountain','Jackson, NH',44.166,-71.164,'www.blackmt.com/'],
    ['Bretton Woods','Bretton Woods, NH',44.258,-71.463,'www.brettonwoods.com/'],
    ['Saddleback Mountain','Rangeley, ME',44.946,-70.528,'www.saddlebackmaine.com/'],
    ['Sugarloaf','Carrabassett Valley, ME',45.054,-70.308,'www.sugarloaf.com/'],
    ['Whiteface Mountain','Wilmington, NY',44.353,-73.86,'whiteface.com/'],
    ['Ski Sundown','New Hartford, CT',41.885,-72.947,'skisundown.com'],
    ['Mount Southington','Plantsville, CT',41.583,-72.925,'mountsouthington.com'],
    ['Powder Ridge','Middlefield, CT',41.502,-72.739,'powderridgepark.com'],
    ['Mohawk Mountain','Cornwall, CT',41.838,-73.315,'www.mohawkmtn.com'],
    ['Ski Butternut','Great Barrington, MA',42.186,-73.32,'skibutternut.com'],
    ['Catamount','Hillsdale, NY',42.169,-73.477,'catamountski.com'],
    ['Berkshire East','Charlemont, MA',42.621,-72.878,'berkshireeast.com'],
    ['Jiminy Peak','Hancock, MA',42.556,-73.291,'www.jiminypeak.com'],
    ['Wachusett Mountain','Princeton, MA',42.503,-71.887,'www.wachusett.com'],
    ['Nashoba Valley','Westford, MA',42.542,-71.446,'skinashoba.com'],
    ['Yawgoo Valley','Exeter, RI',41.518,-71.526,'yawgoo.com'],
    ['Mount Snow','West Dover, VT',42.961,-72.92,'www.mountsnow.com'],
    ['Stratton Mountain','Stratton, VT',43.113,-72.908,'www.stratton.com'],
    ['Okemo Mountain','Ludlow, VT',43.402,-72.718,'www.okemo.com'],
    ['Killington','Killington, VT',43.627,-72.795,'www.killington.com'],
    ['Sugarbush','Warren, VT',44.136,-72.894,'www.sugarbush.com'],
    ['Stowe','Stowe, VT',44.53,-72.781,'www.stowe.com'],
    ['Bolton Valley','Bolton, VT',44.421,-72.849,'www.boltonvalley.com'],
    ['Pats Peak','Henniker, NH',43.164,-71.795,'www.patspeak.com'],
    ['Mount Sunapee','Newbury, NH',43.33,-72.081,'www.mountsunapee.com'],
    ['Loon Mountain','Lincoln, NH',44.037,-71.627,'www.loonmtn.com'],
    ['Cannon Mountain','Franconia, NH',44.179,-71.701,'www.cannonmt.com'],
    ['Sunday River','Newry, ME',44.473,-70.856,'www.sundayriver.com'],
    ['Hunter Mountain','Hunter, NY',42.205,-74.21,'www.huntermtn.com'],
    ['Belleayre Mountain','Highmount, NY',42.142,-74.504,'www.belleayre.com'],
    ['Gore Mountain','North Creek, NY',43.674,-73.99,'goremountain.com']
  ],
  touring: [
    amcTour('Thunderbolt Ski Trail','Adams, MA',42.62674,-73.13665,'Greylock Glen, Gould Road at Thiel Road'),
    ['Dutch Hill','Readsboro, VT',42.846,-72.996,cta+'bc-zones/dutch-hill-recreation-area-dhash/'],
    ['Brandon Gap','Goshen, VT',43.829,-72.959,cta],
    ['Braintree Mountain Forest','Braintree, VT',43.897,-72.747,cta+'bc-zones/braintree-mountain-forest-rasta/'],
    ['Bolton Valley Backcountry','Bolton, VT',44.42,-72.849,'www.boltonvalley.com'],
    ['Cooley-Jericho Glade','Easton, NH',44.17,-71.79,gba+'cooleyjericho-glade'],
    ['Maple Villa Glade','Intervale, NH',44.082,-71.13,gba+'maplevillaglade'],
    ['Tuckerman Ravine','Pinkham Notch, NH',44.258,-71.253,'mountwashingtonavalanchecenter.org/'],
    ['Gulf of Slides','Pinkham Notch, NH',44.258,-71.253,gba+'ccctrails','Pinkham Notch Visitor Center'],
    ['Baldface','Chatham, NH',44.237559,-71.015092,gba+'baldface','Baldface Circle Trail, Route 113'],
    ['Rumford Whitecap','Rumford, ME',44.549972,-70.684058,'www.mahoosuc.org/backcountry-skiing','East Andover Road trailhead'],
    ['Mount Mansfield','Underhill, VT',44.52477,-72.850289,'www.explore-share.com/trip/backcountry-skiing-on-the-teardrop-trail-mt-mansfield-west-side/','Teardrop Trail winter parking, Mountain Road'],
    ['Mount Cardigan','Alexandria, NH',43.6495,-71.87773,'www.outdoors.org/resources/amc-outdoors/outdoor-resources/best-backcountry-skiing-at-mount-cardigan/','AMC Cardigan Lodge'],
    amcTour('Sargent Mountain','Mount Desert, ME',44.32946,-68.29305,'Parkman Mountain parking area, Acadia National Park'),
    amcTour('Zealand Falls Hut','Twin Mountain, NH',44.26552,-71.49363,'US 302 winter parking, east of Zealand Road'),
    amcTour('Greeley Ponds','Lincoln, NH',44.03156,-71.51661,'Greeley Ponds north trailhead, Kancamagus Highway'),
    amcTour('Jackrabbit Ski Trail','Lake Placid, NY',44.3126,-74.0072,'Whiteface Inn Lane trailhead'),
    amcTour('Avalanche Pass and Lake Colden','Lake Placid, NY',44.18281,-73.96395,'ADK High Peaks Information Center')
  ],
  // NEMBA parking pins, VMBA's Plan Your Ride map and regional park listings.
  // Area names are also bookmark keys.
  bike: bikeAreas,
  climb: [
    ['Ragged Mountain','Berlin, CT',41.623,-72.805,'www.raggedmtn.org/ragged-mountain'],
    ['Pinnacle Rock','Plainville, CT',41.687,-72.842,'www.raggedmtn.org/pinnacle-rock'],
    ['Chatfield Hollow','Killingworth, CT',41.378,-72.587,ct+'chatfield-hollow-state-park'],
    ['Ross Rocks','Killingly, CT',41.851,-71.835,'www.raggedmtn.org/'],
    ['Farley Ledges','Erving, MA',42.611186,-72.470853,'climbgneiss.org/farley-ledge-updates/','Northfield Mountain Recreation & Education Center','Restricted access · Check WMCC before visiting'],
    ['Lynn Woods','Lynn, MA',42.49318,-70.9779,'www.lynncommunitydevelopment.com/lynnwoods'],
    ['Cape Ann','Gloucester, MA',42.63416,-70.666498,'www.mountainproject.com/area/106327854/cape-ann','Dogtown Woods, Dogtown Road'],
    ['Pawtuckaway','Nottingham, NH',43.120393,-71.165366,'www.mountainproject.com/area/105929413/pawtuckaway','Boulder Trail parking, Round Pond Road'],
    ['Whitehorse Ledge','North Conway, NH',44.052555,-71.157874,'www.mountainproject.com/area/105909079/whitehorse-ledge','Echo Lake State Park'],
    ['Cannon Cliff','Franconia, NH',44.16091,-71.676921,'www.mountainproject.com/area/107340274/cannon-cliff','Profile Lake parking, I-93 southbound'],
    ['Smugglers’ Notch','Stowe, VT',44.556412,-72.794294,'www.mountainproject.com/area/105891622/smugglers-notch','Sterling Pond trailhead, Route 108','Seasonal road · Check access before visiting'],
    ['Adirondacks','Keene, NY',44.1404,-73.7479,'dec.ny.gov/places/giant-mountain-wilderness','Chapel Pond, Route 73'],
    ['The Gunks · The Trapps','Gardiner, NY',41.737,-74.199,'www.mohonkpreserve.org/plan-your-visit/'],
    ['Lincoln Woods','Lincoln, RI',41.893,-71.431,'riparks.ri.gov/parks/lincoln-woods-state-park'],
    ['Quincy Quarries','Quincy, MA',42.242,-71.027,mass+'quincy-quarries-reservation'],
    ['Rumney Rocks','Rumney, NH',43.803,-71.836,'www.climbrumney.com/'],
    ['Cathedral Ledge','North Conway, NH',44.054,-71.164,'www.nhstateparks.org/'],
    ['Bolton Dome','Bolton, VT',44.373,-72.88,'www.cragvt.org/']
  ]
};
// Retain the internal 'pack' key for existing saved places.
function terrainData(place){
  if(place.kind==='climb'){
    const routes=climbing[place.id];
    return routes?{...place,routes}:place;
  }
  const key=place.kind+'-'+place.name;
  const miles=mapped.miles[key];
  const trails=place.trails||published[key]||(miles?{miles,mapped:true}:null);
  return trails?{...place,trails}:place;
}
export const outdoors = Object.entries(areas).flatMap(([kind, rows]) =>
  rows.map(([name,town,lat,lon,site,trailhead,accessNote])=>({
    kind,name,town,lat,lon,trailhead,accessNote,url:'https://'+site,id:kind+'-'+name
  }))
).concat(hiking.map(({key,...place})=>({...place,kind:'pack',id:'pack-'+(key||place.name)}))).map(terrainData);

const venues = {
  infinity:['Infinity Hall','Hartford, CT',41.7635,-72.6693,'www.infinityhall.com/Events/'],
  norfolk:['Infinity Hall','Norfolk, CT',41.9906,-73.1993,'www.infinityhall.com/Events/'],
  webster:['The Webster Underground','Hartford, CT',41.741,-72.686,'thewebsterct.com/event/'],
  space:['Space Ballroom','Hamden, CT',41.354,-72.926,'spaceballroom.com/info-page-sg/e/'],
  college:['College Street Music Hall','New Haven, CT',41.306,-72.929,'collegestreetmusichall.com/info-page-sg/e/'],
  bearsville:['Bearsville Theater','Woodstock, NY',42.041,-74.154,'bearsvilletheater.com/event/'],
  berklee:['Berklee Performance Center','Boston, MA',42.347,-71.087,'www.berklee.edu/events/'],
  met:['The Met','Pawtucket, RI',41.866,-71.399,'themetri.com/event/'],
  crystal:['Crystal Ballroom','Somerville, MA',42.397,-71.122,'www.crystalballroomboston.com/events/'],
  sinclair:['The Sinclair','Cambridge, MA',42.374,-71.121,'www.sinclaircambridge.com/events/detail/'],
  cafe:['Cafe Nine','New Haven, CT',41.303,-72.924,'www.cafenine.com/products/events/'],
  lounge:['The Music Hall Lounge','Portsmouth, NH',43.076,-70.758,'www.themusichall.org/events/']
};
// Calendar snapshot. Expired events never repeat on subsequent weekends.
export const checked = 'Dec 11, 2026';
export const concerts = [
  ['2026-12-12','8 pm','berklee','The 8-Bit Big Band','8-bit-big-band-great-video-game-songbook'],
  ['2026-12-13','8 pm','berklee','Formidable! Aznavour','formidable-aznavour-story-legend'],
  ['2026-12-12','9 pm','met','Playing Dead','playing-dead-20/the-met-ri/pawtucket-rhode-island/'],
  ['2026-12-12','8 pm','bearsville','An Intimate Evening with moe.','sold-out-an-intimate-evening-with-moe',true],
  ['2026-12-13','8 pm','bearsville','Rickie Lee Jones','rickie-lee-jones'],
  ['2026-12-19','8 pm','bearsville','Rhett Miller & The All-Stars','rhett-miller-the-all-stars-christmas-all-stars'],
  ['2026-12-19','8 pm','crystal','The Sweetback Sisters','the-sweetback-sisters/'],
  ['2026-12-19','8 pm','sinclair','Start Making Sense','1606814'],
  ['2026-12-13','5 pm','cafe','Paisley Fields & Jake Mosca','honky-tonk-sundays-ft-paisley-fields-jake-mosca-sunday-12-13-2026-5-00-pm-edt-53615259'],
  ['2026-12-12','8 pm','infinity','Mihali presents Mihalidaze','mihali-presents-mihalidaze-12-12-2026/'],
  ['2026-12-12','8 pm','norfolk','The Slambovian Circus of Dreams','the-slambovian-circus-of-dreams-a-very-slambovian-christmas-12-12-2026/'],
  ['2026-12-12','9 pm','webster','Space Wizard','space-wizard/the-webster-underground/'],
  ['2026-12-12','8 pm','space','ILUKA · The Wings Tour','iluka-the-wings-tour-2000990574674'],
  ['2026-12-12','3:30 & 8 pm','lounge','Lee DeWyze','leedewyze2612/'],
  ['2026-12-13','8 pm','space','Pig Pen','pig-pen-2004400745587',true],
  ['2026-12-13','7 pm','lounge','Ellis Paul','ellispaul26/'],
  ['2026-12-19','8 pm','infinity','John Denver Christmas','john-denver-christmas-feat-chris-collins-boulder-canyon-12-19-2026/'],
  ['2026-12-19','8 pm','space','Blitzkid','blitzkid-modern-hel-tour-2026-1993617933907'],
  ['2026-12-19','8 pm','college','Midland · Stages Tour','midland-stages-tour-2002245227374'],
  ['2026-12-20','8 pm','infinity','Guitarness','guitarness-featuring-jeff-pevar-and-scott-murawski-12-20-2026/'],
  ['2026-12-20','7 pm','space','Con Etiquette','con-etiquette-2005710259378']
].map(([date,time,key,name,path,soldOut])=>{
  const [venue,town,lat,lon,site]=venues[key];
  return {id:key+'-'+date+'-'+name,kind:'music',date,time,name,venue,town,lat,lon,url:'https://'+site+path,soldOut};
});

// Indexed by activity because a trailhead can serve several uses.
// The federal backpacking feed includes shelters, lake access and other
// non-peak destinations. Keep named mountain regions and peak approaches.
const peakAreas=new Set([
  4241,5891,6568,7016,9871,10539,10754,11552,11706,11768,11798,12478,12488,12504,12506,12507,12508,
  21096,21848,21864,22552,22566,25020,25214,25312,25444,25468,25498,25518,25526,25590,25724,25764,
  25786,26445,28336,28392,28424,28524,28616,28620,29500,30330,31982,32100,33790,34143,34930,36759,
  36799,36831,36845,36851,38782,40433,40717,40763,40785,40981,41105,41239,41295,41355,41359,41389,
  41676,44785,48063,49146,53568,58967,58969,59601,61448,61452,61456,63506,65168,65172,65364,67854,
  67864,67898,67928,68066,71051,71635,71665,74226,75022,75176,75397,76194,80053,80057,80073,80086,
  80191,80204,80284,80327,80396,80459,80580,80595,80755,80757,80758,80800,80802,80804,80805,80809,
  80970,80972,81016,81092,81117,81134,81271,81421,81482,81544,81975,81976,81977,82232,82361,82385,
  82405,83157,83191,83306,83356,84282
]);
export const forests=listings.filter(([kind,ref])=>kind!=='pack'||peakAreas.has(ref)).map(([kind,ref,name,forest,lat,lon])=>({
  id:'usfs-'+ref+'-'+kind,kind,name,lat,lon,forest,
  town:forest.replace(/National Forests?/, 'NF'),
  url:'https://www.google.com/search?q='+encodeURIComponent(name+' '+forest+' '+activities[kind])
})).map(terrainData);
