// Organizer schedules reviewed December 12, 2026. Publish only confirmed editions.
// One entry per festival, with either individual dates or an inclusive run.
export const festivalCalendar=[
  {
    id:'festival-mystic-lanterns',name:"Lantern Lights at Mystic Seaport",
    town:"Mystic, CT",venue:"Mystic Seaport Museum",lat:41.362,lon:-71.963,
    style:'Heritage',setting:'Both',
    dates:["2026-12-03","2026-12-04","2026-12-05","2026-12-06","2026-12-10","2026-12-11","2026-12-12","2026-12-13","2026-12-17","2026-12-18","2026-12-19","2026-12-20","2026-12-21","2026-12-22","2026-12-23"],time:"2–8:30 pm",
    note:"Explore the historic waterfront after dark with period performances, carriage rides and caroling. Tickets required.",
    url:'https://mysticseaport.org/lantern-lights/'
  },
  {
    id:'festival-sturbridge-candlelight',name:"Christmas by Candlelight",
    town:"Sturbridge, MA",venue:"Old Sturbridge Village",lat:42.1085,lon:-72.0934,
    style:'Heritage',setting:'Both',
    dates:["2026-11-27","2026-11-28","2026-11-29","2026-12-04","2026-12-05","2026-12-06","2026-12-10","2026-12-11","2026-12-12","2026-12-13","2026-12-17","2026-12-18","2026-12-19","2026-12-20","2026-12-23","2026-12-26","2026-12-27"],time:"2–8 pm",changes:{"2026-12-10":"4–8 pm","2026-12-17":"4–8 pm"},
    note:"See the village by candlelight, watch craftspeople at work and hear traditional music. Admission required.",
    url:'https://www.osv.org/event/christmas-by-candlelight-2026/'
  },
  {
    id:'festival-bright-nights',name:"Bright Nights at Forest Park",
    town:"Springfield, MA",venue:"Forest Park, Sumner Avenue",lat:42.083,lon:-72.566,
    style:'Light displays',setting:'Drive-thru',
    start:"2026-11-25",end:"2027-01-03",except:["2026-11-30","2026-12-01"],time:"From 5 pm",
    note:"A drive through illuminated scenes across Forest Park. Entry is priced per vehicle. Check the closing time for your night.",
    url:'https://www.brightnights.org/dates-rates'
  },
  {
    id:'festival-zoo-lights',name:"Holiday Lights Spectacular",
    town:"Providence, RI",venue:"Roger Williams Park Zoo",lat:41.7902,lon:-71.4142,
    style:'Light displays',setting:'Outdoors',
    start:"2026-11-27",end:"2027-01-03",except:["2026-12-24","2026-12-25"],time:"5–9:30 pm",
    note:"Walk through the zoo’s large-scale light installations after dark. Reserve a timed entry.",
    url:'https://www.rwpzoo.org/holiday-lights-spectacular/'
  },
  {
    id:'festival-christmas-prelude',name:"Kennebunkport Christmas Prelude",
    town:"Kennebunkport, ME",venue:"Dock Square",lat:43.3617,lon:-70.4766,
    style:'Street festivals',setting:'Both',
    start:"2026-12-03",end:"2026-12-13",time:"Times vary",
    note:"A town-wide holiday celebration with outdoor caroling, tree lightings and parades. Check the day’s program for locations.",
    url:'https://christmasprelude.com/'
  },
  {
    id:'festival-indigenous-art',name:"Cultural Survival Bazaar",
    town:"Providence, RI",venue:"WaterFire Arts Center",lat:41.834,lon:-71.431,
    style:'Art & design',setting:'Indoors',
    start:"2026-12-19",end:"2026-12-20",time:"10 am–6 pm",
    note:"Meet Indigenous artists from around the world during a winter solstice gathering with music, dance and hands-on crafts.",
    url:'https://www.bazaar.culturalsurvival.org/providence'
  },
  {
    id:'festival-waterfire-sunset',name:"WaterFire · Starts at Sunset",
    town:"Providence, RI",venue:"Michael S. Van Leesten Memorial Bridge",lat:41.8211,lon:-71.4067,
    style:'Public art',setting:'Outdoors',
    start:"2026-12-31",time:"5–9 pm",
    note:"Five braziers light the pedestrian bridge for New Year’s Eve. This is a smaller gathering than a full river lighting.",
    url:'https://waterfire.org/events/starts-at-sunset-thursday-december-31-2026/'
  },
  {
    id:'festival-first-night-hartford',name:"First Night Hartford",
    town:"Hartford, CT",venue:"Bushnell Park",lat:41.7644,lon:-72.679,
    style:'Street festivals',setting:'Both',
    start:"2026-12-31",time:"2 pm–midnight",
    note:"Performances and skating around Bushnell Park with fireworks at 6 pm and midnight. Some indoor programs require tickets.",
    url:'https://firstnighthartford.org/new-page-2'
  },
  {
    id:'festival-first-night-boston',name:"First Night Boston",
    town:"Boston, MA",venue:"Copley Square",lat:42.3499,lon:-71.0774,
    style:'Street festivals',setting:'Both',
    start:"2026-12-31",time:"Times vary",
    note:"Free performances, a procession from Copley Square, ice sculptures and fireworks across the city. Check the schedule for each site.",
    url:'https://www.firstnightboston.org/schedule/'
  },
  {
    id:'festival-highlight',name:"Highlight Burlington",
    town:"Burlington, VT",venue:"Waterfront Park",lat:44.4791,lon:-73.2213,
    style:'Public art',setting:'Both',
    start:"2026-12-31",time:"11:15 am–midnight",
    note:"Circus, public art and a waterfront celebration with fireworks and a wooden lake monster set alight.",
    url:'https://www.burlingtoncityarts.org/event/highlight-0'
  },
  {
    id:'festival-magfest',name:"Super MAGFest",
    town:"National Harbor, MD",venue:"Gaylord National Resort",lat:38.7823,lon:-77.0176,
    style:'Games & technology',setting:'Indoors',
    start:"2027-01-07",end:"2027-01-10",time:"Times vary",
    note:"A four-day festival of video game music, tabletop games and arcade play. Check badge availability.",
    url:'https://super.magfest.org/'
  },
  {
    id:'festival-moby-dick',name:"Moby-Dick Marathon",
    town:"New Bedford, MA",venue:"New Bedford Whaling Museum",lat:41.6358,lon:-70.9233,
    style:'Heritage',setting:'Indoors',
    start:"2027-01-08",end:"2027-01-10",time:"Times vary",
    note:"Readers take turns through the entire novel in a 25-hour marathon. Most events are free. Check the program for the main reading and related events.",
    url:'https://www.whalingmuseum.org/program/moby-dick-marathon-2027/'
  },
  {
    id:'festival-concord-ice',name:"Concord Winter Fest",
    town:"Concord, NH",venue:"New Hampshire State House",lat:43.2068,lon:-71.5372,
    style:'Public art',setting:'Outdoors',
    start:"2027-01-23",time:"11 am–4 pm",
    note:"Watch regional sculptors compete in a live ice-carving competition in front of the State House.",
    url:'https://intownconcord.org/concord-winter-fest-2027/'
  },
  {
    id:'festival-winterlude',name:"Winterlude",
    town:"Ottawa, ON",venue:"Downtown Ottawa",lat:45.422,lon:-75.694,
    style:'Winter carnivals',setting:'Outdoors',
    start:"2027-01-29",end:"2027-02-15",time:"Times vary",
    note:"Ice sculptures and winter activities across the capital region. Check the program for each site and weather changes.",
    url:'https://www.canada.ca/en/canadian-heritage/campaigns/winterlude.html'
  },
  {
    id:'festival-railroad-show',name:"Railroad Hobby Show",
    town:"West Springfield, MA",venue:"Eastern States Exposition",lat:42.0915,lon:-72.6216,
    style:'Games & technology',setting:'Indoors',
    start:"2027-01-30",end:"2027-01-31",time:"9 am–5 pm",changes:{"2027-01-31":"10 am–4 pm"},
    note:"Large working model railroads and demonstrations bring railway engineering to the Big E fairgrounds.",
    url:'https://www.railroadhobbyshow.com/attending-the-show.php'
  },
  {
    id:'festival-salem-ice',name:"Salem’s So Sweet",
    town:"Salem, MA",venue:"Downtown Salem",lat:42.5215,lon:-70.8945,
    style:'Public art',setting:'Outdoors',
    start:"2027-02-05",end:"2027-02-07",time:"Times vary",
    note:"Follow a trail of more than 25 ice sculptures through town. Friday and Saturday evenings feature illuminated sculptures.",
    url:'https://www.salemmainstreets.org/events/salems-so-sweet'
  },
  {
    id:'festival-chowderfest',name:"Saratoga Chowderfest",
    town:"Saratoga Springs, NY",venue:"Downtown Saratoga Springs",lat:43.0817,lon:-73.785,
    style:'Street festivals',setting:'Both',
    start:"2027-02-06",time:"11 am–4 pm",
    note:"Taste competing chowders across downtown Saratoga Springs and vote for a favorite.",
    url:'https://www.discoversaratoga.org/events/chowderfest/'
  },
  {
    id:'festival-toboggan',name:"U.S. National Toboggan Championships",
    town:"Camden, ME",venue:"Camden Snow Bowl",lat:44.218,lon:-69.134,
    style:'Winter carnivals',setting:'Outdoors',
    start:"2027-02-05",end:"2027-02-07",time:"Times vary",
    note:"Teams race down the historic wooden chute toward Hosmer Pond. Check the race program and ice conditions before traveling.",
    url:'https://camdensnowbowl.com/events/'
  },
  {
    id:'festival-saranac-winter',name:"Saranac Lake Winter Carnival",
    town:"Saranac Lake, NY",venue:"Lake Flower waterfront",lat:44.323,lon:-74.127,
    style:'Winter carnivals',setting:'Outdoors',
    start:"2027-02-05",end:"2027-02-14",time:"Times vary",
    note:"An ice palace on the lakefront anchors a town-wide celebration. The 2027 theme is Wizards and Dragons.",
    url:'https://saranaclakewintercarnival.com/calendar/?category=Ice+Palace'
  },
  {
    id:'festival-quebec-carnival',name:"Québec Winter Carnival",
    town:"Québec City, QC",venue:"Parliament Hill",lat:46.8092,lon:-71.214,
    style:'Winter carnivals',setting:'Outdoors',
    start:"2027-02-05",end:"2027-02-14",time:"Times vary",
    note:"Winter carnival with night parades and ice installations throughout the city. Check the program and pass requirements.",
    url:'https://carnaval.qc.ca/en/medias/press-release/'
  },
  {
    id:'festival-lake-george',name:"Lake George Winter Carnival",
    town:"Lake George, NY",venue:"Shepard Park",lat:43.426,lon:-73.7118,
    style:'Winter carnivals',setting:'Outdoors',
    dates:["2027-02-05","2027-02-06","2027-02-07","2027-02-12","2027-02-13","2027-02-14","2027-02-19","2027-02-20","2027-02-21","2027-02-26","2027-02-27","2027-02-28","2027-03-05","2027-03-06","2027-03-07"],time:"Times vary",
    note:"Five winter weekends on the lakeshore. Check the daily program because ice conditions can change events.",
    url:'https://lakegeorgewintercarnival.com/'
  },
  {
    id:'festival-newport-winter',name:"Newport Winter Festival",
    town:"Newport, RI",venue:"Downtown Newport",lat:41.49,lon:-71.315,
    style:'Winter carnivals',setting:'Both',
    start:"2027-02-12",end:"2027-02-21",time:"Times vary",
    note:"Ten days of live music, family events and food competitions around Newport. Some events require separate tickets.",
    url:'https://www.newportwinterfestival.com/'
  },
  {
    id:'festival-ct-gardens',name:"Connecticut Flower & Garden Show",
    town:"Hartford, CT",venue:"Connecticut Convention Center",lat:41.7626,lon:-72.6684,
    style:'Art & design',setting:'Indoors',
    start:"2027-02-18",end:"2027-02-21",time:"10 am–8 pm",changes:{"2027-02-18":"10 am–7 pm","2027-02-21":"10 am–5 pm"},
    note:"Walk through large landscaped gardens and floral installations built inside the convention center. Last ticket sales are an hour before closing.",
    url:'https://ctflowershow.com/dates-hours-ticket-pricing/'
  },
  {
    id:'festival-montreal-lumiere',name:"Montréal en Lumière",
    town:"Montréal, QC",venue:"Quartier des spectacles",lat:45.5084,lon:-73.5666,
    style:'Public art',setting:'Both',
    start:"2027-02-18",end:"2027-02-28",time:"Times vary",
    note:"A winter festival of light, performance and food around the downtown arts district. Check the program for nighttime events.",
    url:'https://montrealenlumiere.com/'
  },
  {
    id:'festival-philly-flowers',name:"Philadelphia Flower Show",
    town:"Philadelphia, PA",venue:"Pennsylvania Convention Center",lat:39.9547,lon:-75.159,
    style:'Art & design',setting:'Indoors',
    start:"2027-03-13",end:"2027-03-21",time:"Times vary",
    note:"Large-scale show gardens and floral design installations fill the convention center.",
    url:'https://phsonline.org/the-flower-show'
  },
  {
    id:'festival-new-haven-parade',name:"Greater New Haven St. Patrick’s Day Parade",
    town:"New Haven, CT",venue:"New Haven Green",lat:41.3077,lon:-72.9267,
    style:'Street festivals',setting:'Outdoors',
    start:"2027-03-14",time:"Starts at 1:30 pm",
    note:"A free parade through downtown New Haven. Check the official route and road closures before driving.",
    url:'https://stpatricksdayparade.org/parade-day/'
  },
  {
    id:'festival-salem-film',name:"Salem Film Fest",
    town:"Salem, MA",venue:"Downtown Salem",lat:42.5215,lon:-70.8945,
    style:'Art & design',setting:'Indoors',
    start:"2027-03-18",end:"2027-03-21",time:"Times vary",
    note:"A documentary film festival with screenings around Salem. Confirm the theater on your ticket.",
    url:'https://www.salemfilmfest.com/'
  },
  {
    id:'festival-pax-east',name:"PAX East",
    town:"Boston, MA",venue:"Thomas M. Menino Convention & Exhibition Center",lat:42.3459,lon:-71.0464,
    style:'Games & technology',setting:'Indoors',
    start:"2027-04-22",end:"2027-04-25",time:"Times vary",
    note:"Try new games on the expo floor, join tabletop sessions and see panels with game developers. Check badge availability.",
    url:'https://east.paxsite.com/en-us/schedule.html'
  },
];
