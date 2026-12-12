// Visitor hours in venue local time, checked Dec 11, 2026. A null interval means
// closed. Private bookings, member access and ticket cutoffs can differ.
// Coordinates are approximate venue pins, including OpenStreetMap locations.
const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const week=(normal,changes={})=>days.map(day=>Object.hasOwn(changes,day)?changes[day]:normal);
const publicWeek=(weekday,saturday,sunday=saturday)=>week(weekday,{Sat:saturday,Sun:sunday});
const christmas={'12-25':null};
const holidayBreak={'12-24':null,...christmas};
const newYear={'01-01':null};
const museumHolidays={...christmas,...newYear,'07-04':null,'2026-11-26':null,'2027-11-25':null};
const yaleHolidays={...museumHolidays,'06-19':null,'12-24':null};
const gymStyles=['Bouldering','Rope climbing'];

function venue(kind,name,town,lat,lon,url,styles,hours,details={}){
  return {id:kind+'-'+name,kind,name,town,lat,lon,url:'https://'+url,styles,hours,...details};
}
const gym=(...args)=>venue('gym',...args);
const games=(...args)=>venue('games',...args);
const museum=(...args)=>venue('museum',...args);

export const indoorVenues=[
  gym('Central Rock Gym · Glastonbury','Glastonbury, CT',41.72329,-72.58261,
    'centralrockgym.com/glastonbury/',gymStyles,publicWeek('9am–10pm','9am–8pm')),
  gym('Rock Spot Climbing','Wallingford, CT',41.4567,-72.8342,
    'rockspotclimbing.com/locations/ct/wallingford/',gymStyles,publicWeek('9am–10pm','9am–9pm'),
    {exceptions:{...christmas,'2026-12-24':'9am–6pm'}}),
  gym('Rock Climb Fairfield','Fairfield, CT',41.14171,-73.268,
    'www.rockclimbfairfield.com/contact-us',gymStyles,publicWeek('10am–10pm','9am–9pm','9am–6pm'),
    {exceptions:{'2026-12-24':'10am–4pm','2026-12-25':null,'2026-12-26':'12pm–9pm','2026-12-31':'10am–4pm','2027-01-01':'12pm–10pm'}}),
  gym('Central Rock Gym · Hadley','Hadley, MA',42.34205,-72.58461,
    'centralrockgym.com/hadley/',gymStyles,week('7am–10pm',{Tue:'11am–10pm',Thu:'11am–10pm',Sat:'10am–7pm',Sun:'10am–7pm'}),
    {exceptions:{'2026-12-24':'10am–2pm','2026-12-25':null,'2026-12-31':'11am–4pm','2027-01-01':'1pm–10pm'}}),
  gym('Central Rock Gym · Worcester','Worcester, MA',42.29696,-71.79722,
    'centralrockgym.com/worcester/',gymStyles,week('6am–10pm',{Tue:'10am–10pm',Thu:'10am–10pm',Sat:'9am–9pm',Sun:'9am–9pm'})),
  gym('Central Rock Gym · Watertown','Watertown, MA',42.36942,-71.19874,
    'centralrockgym.com/watertown/',gymStyles,week('6am–11pm',{Fri:'8am–10pm',Sat:'8am–8pm',Sun:'8am–8pm'})),

  games('Elm City Games','New Haven, CT',41.30464,-72.92475,
    'www.elmcitygames.com/about/',['Private room','Bring food'],week('10am–10pm',{Fri:'10am–midnight',Sat:'10am–midnight'}),
    {hoursUrl:'https://www.elmcitygames.com/',room:'Contact the shop for private space. A day pass covers the shared game library.'}),
  games('Back Again Board Game Café','Middletown, CT',41.56288,-72.65102,
    'backagaincafe.com/faqs/',['Café rental','Snacks & drinks'],week('1pm–10pm',{Mon:null,Sat:'12pm–10pm',Sun:'12pm–8pm'}),
    {exceptions:christmas,room:'Email the café with your group size and dates. Private events can be arranged outside public hours, often on Mondays or in the morning.'}),
  games('The Game Vault','Old Saybrook, CT',41.291,-72.376,
    'www.thegamevaultct.com/aboutmemberships',['Private room','Role-playing'],week('5pm–9pm',{Fri:'5pm–10pm',Sat:'11am–10pm',Sun:'11am–8pm'}),
    {hoursUrl:'https://www.thegamevaultct.com/contactus',exceptions:{'2026-12-24':null,'2026-12-25':null},
      room:'Private room reservations are a membership benefit. Ask about day pass access before booking. Members have separate hours.'}),
  games('The Game House','North Providence, RI',41.854,-71.469,
    'www.thegamehouseri.com/',['Private room','Snacks & drinks','Groups of 10+'],week('6pm–10pm',{Fri:'6pm–11pm',Sat:'2pm–11pm',Sun:'2pm–10pm'}),
    {room:'The private room seats up to 14. Contact the café to reserve it for one hour ($100) or two ($130).'}),
  games('Tavern of Tales','Boston, MA',42.33186,-71.09841,
    'www.tavernoftales.com/reservations',['Private room','Table service','Role-playing'],week('3pm–10pm',{Fri:'10am–10pm',Sat:'10am–10pm',Sun:'10am–9pm'}),
    {hoursUrl:'https://www.tavernoftales.com/contactus',room:'Reserve a soundproof room for $35 an hour ($20 for members). Includes table service and access to the larger game library.'}),
  games('Knight Moves Board Game Café','Brookline, MA',42.34141,-71.1252,
    'www.knightmovescafe.com/roomrentals',['Private room','Bring food','Groups of 10+'],week('5pm–11pm',{Fri:'5pm–2am',Sat:'12pm–2am',Sun:'12pm–11pm'}),
    {hoursUrl:'https://www.knightmovescafe.com/',room:'Request a room using the rental form. Each seats 15 and costs $150 an hour. Groups of eight or more need a room to guarantee seats.'}),
  games('Boards & Brews','Manchester, NH',42.99157,-71.46273,
    'www.boardsandbrewsnh.com/faq',['Private room','Table service','Groups of 10+'],week('4pm–10pm',{Mon:null,Fri:'4pm–midnight',Sat:'12pm–midnight',Sun:'12pm–9pm'}),
    {room:'Choose “Private Room (Queen Mary)” in Toast Tables to book four hours for up to 10 people. The $150 rental includes game fees.'}),

  museum('Wadsworth Atheneum Museum of Art','Hartford, CT',41.76335,-72.67367,
    'www.thewadsworth.org/visit/',['Art'],week('11am–5pm',{Mon:null,Tue:null,Sat:'10am–5pm',Sun:'10am–5pm'})),
  museum('Connecticut Science Center','Hartford, CT',41.7642,-72.6693,
    'ctsciencecenter.org/hours-pricing',['Science'],week('10am–4pm',{Mon:null,Tue:null}),
    {exceptions:holidayBreak,season:({month})=>month===7||month===8?'10am–4pm':undefined}),
  museum('New England Air Museum','Windsor Locks, CT',41.94771,-72.68996,
    'neam.org/pages/visit',['Engineering','Transportation','History'],week('9am–4pm',{Mon:null}),
    {exceptions:{...holidayBreak,...newYear,'12-31':null}}),
  museum('New Britain Museum of American Art','New Britain, CT',41.66147,-72.79063,
    'www.nbmaa.org/visit',['Art'],week('10am–5pm',{Mon:null,Fri:'10am–8pm'}),
    {exceptions:{...holidayBreak,...newYear,'2026-12-31':'10am–3pm'}}),
  museum('Yale University Art Gallery','New Haven, CT',41.30842,-72.93085,
    'artgallery.yale.edu/visit',['Art','History'],week('10am–5pm',{Mon:null,Sat:'11am–5pm',Sun:'11am–5pm'}),
    {exceptions:yaleHolidays,season:({weekday,md})=>weekday===4&&(md>='08-28'||md<='06-25')?'10am–8pm':undefined}),
  museum('Yale Peabody Museum','New Haven, CT',41.31651,-72.92259,
    'peabody.yale.edu/visit',['Natural history','Science'],week('10am–5pm',{Mon:null,Sun:'12pm–5pm'}),{exceptions:yaleHolidays}),
  museum('Lyman Allyn Art Museum','New London, CT',41.37369,-72.10306,
    'www.lymanallyn.org/visit/',['Art'],week('10am–5pm',{Mon:null,Sun:'1pm–5pm'}),
    {exceptions:newYear,season:({date,weekday,day,month})=>{
      if(date>='2026-12-24'&&date<='2026-12-31')return null;
      if(weekday===4&&day<=7&&(month>=9||month<=5))return '10am–8pm';
    }}),
  museum('Mystic Seaport Museum','Mystic, CT',41.36126,-71.96482,
    'mysticseaport.org/visit/hours-tickets/',['History','Transportation','Engineering'],week('10am–5pm'),
    {exceptions:{...holidayBreak,...newYear},season:({date,weekday})=>{
      if(date.startsWith('2026-12'))return date>='2026-12-26'?'10am–4pm':weekday===0||weekday>=4||date>='2026-12-21'?'2pm–8:30pm':null;
      if(date>='2027-01-02'&&date<='2027-03-26')return weekday===0||weekday>=5?'10am–4pm':null;
    },visitNote:'The winter schedule covers part of the museum. Check the event calendar for admission details.'}),
  museum('Springfield Museums','Springfield, MA',42.10439,-72.58603,
    'springfieldmuseums.org/hours-and-admission/',['Art','History','Science'],week('10am–5pm',{Mon:null,Sun:'11am–5pm'}),{exceptions:yaleHolidays}),
  museum('Worcester Art Museum','Worcester, MA',42.2662,-71.8024,
    'www.worcesterart.org/visit/',['Art'],week('10am–4pm',{Mon:null,Tue:null}),{exceptions:museumHolidays}),
  museum('MIT Museum','Cambridge, MA',42.36198,-71.08642,
    'mitmuseum.mit.edu/',['Engineering','Science','Design'],week('10am–5pm'),
    {hoursUrl:'https://calendar.mit.edu/mit_museum',exceptions:{...museumHolidays,'12-24':null,'12-31':'10am–3pm'}}),
  museum('Museum of Science','Boston, MA',42.3677,-71.071,
    'www.mos.org/visit/hours',['Science','Engineering','Natural history'],week('9am–5pm'),
    {exceptions:{...christmas,'12-24':'9am–2pm'}}),
  museum('Museum of Fine Arts','Boston, MA',42.3394,-71.094,
    'www.mfa.org/visit',['Art','Photography'],week('10am–5pm',{Tue:null,Thu:'10am–10pm',Fri:'10am–10pm'}),
    {exceptions:{...museumHolidays,'2026-12-24':'10am–5pm','2026-12-31':'10am–5pm'}}),
  museum('Isabella Stewart Gardner Museum','Boston, MA',42.33821,-71.09902,
    'www.gardnermuseum.org/visit',['Art','Design'],week('11am–5pm',{Tue:null,Thu:'11am–9pm',Sat:'10am–5pm',Sun:'10am–5pm'}),
    {exceptions:{...christmas,'2026-12-24':'11am–3pm','2026-12-31':'11am–5pm'}}),
  museum('MASS MoCA','North Adams, MA',42.7017,-73.1137,
    'massmoca.org/visit/',['Art','Design'],week('10am–5pm',{Tue:null}),{exceptions:christmas}),
  museum('RISD Museum','Providence, RI',41.8261,-71.4077,
    'risdmuseum.org/hours-admission',['Art','Design','Photography'],week('10am–5pm',{Mon:null,Thu:'12pm–8pm'}),
    {exceptions:{...yaleHolidays,'2026-12-21':null,'2026-12-22':null,'2026-12-23':null,'12-31':null}}),
  museum('Newport Car Museum','Portsmouth, RI',41.5691,-71.2798,
    'newportcarmuseum.org/q-as/',['Transportation','Design','Engineering'],week('10am–5pm'),
    {exceptions:{...christmas,...newYear,'12-24':'10am–2pm','12-31':'10am–2pm'}}),
  museum('Currier Museum of Art','Manchester, NH',42.99775,-71.45562,
    'currier.org/visit/',['Art','Design'],week('10am–5pm',{Mon:null,Tue:null})),
  museum('SEE Science Center','Manchester, NH',42.98974,-71.46798,
    'see-sciencecenter.org/plan-your-visit/',['Science','Engineering'],week('10am–4pm',{Mon:null,Sat:'10am–5pm',Sun:'10am–5pm'}),
    {exceptions:{...holidayBreak,...newYear,'2026-12-28':'10am–4pm'},season:({weekday,month})=>weekday===1&&month>=6&&month<=8?'10am–4pm':undefined}),
  museum('Montshire Museum of Science','Norwich, VT',43.70024,-72.30517,
    'montshire.org/visit/',['Science','Natural history'],week('10am–5pm'),{exceptions:{...christmas,'2026-12-24':null,'12-31':null}}),
  museum('Portland Museum of Art','Portland, ME',43.6537,-70.2629,
    'www.portlandmuseum.org/visit/',['Art','Photography'],week('10am–6pm',{Mon:null,Fri:'10am–8pm'}),{exceptions:{...christmas,...newYear}})
];

// Resolve exact posted dates before recurring holidays or seasonal and weekly hours.
export function hoursOn(place,date){
  const {exceptions={},season,hours}=place;
  const md=date.slice(5);
  if(Object.hasOwn(exceptions,date))return exceptions[date];
  if(Object.hasOwn(exceptions,md))return exceptions[md];
  const local=new Date(date+'T12:00:00');
  const weekday=local.getDay();
  const special=season?.({date,weekday,md,month:local.getMonth()+1,day:local.getDate()});
  return special===undefined?hours[weekday]:special;
}

export function withSchedule(place,dates){
  const schedule=dates.map(date=>{
    const hours=hoursOn(place,date);
    const md=date.slice(5);
    const uncertain=Boolean(hours&&['12-24','12-25','12-31','01-01','07-04'].includes(md)&&
      !Object.hasOwn(place.exceptions||{},date)&&!Object.hasOwn(place.exceptions||{},md));
    return {date,hours,uncertain};
  });
  const closed=schedule.length>0&&schedule.every(day=>day.hours===null);
  return {...place,schedule,closed,closure:closed?{reason:'Closed'}:null};
}
