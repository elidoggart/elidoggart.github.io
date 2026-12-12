// Offline refresh. See concerts/README.md for the two Wikidata queries.
import {readFile,writeFile} from 'node:fs/promises';
import {boston,miles} from '../tools/weekend/lib/geo.mjs';
import {venueSize} from '../tools/weekend/lib/venue-sizes.mjs';

const files=process.argv.slice(2);
if(files.length!==2)throw Error('Supply US and Canadian Wikidata JSON results');
const places=new Map();
for(const file of files){
  const {results}=JSON.parse(await readFile(file,'utf8'));
  for(const {place,placeLabel,townLabel,loc,cap,typeLabel} of results.bindings){
    const match=/^Point\((-?[\d.]+) (-?[\d.]+)\)$/.exec(loc.value);
    if(!match)continue;
    const lon=+match[1],lat=+match[2],id=place.value.split('/').at(-1);
    const p=places.get(id)??{name:placeLabel.value,lat,lon,id,types:new Set(),sizes:new Set(),towns:new Set()};
    p.types.add(typeLabel.value);
    p.sizes.add(+cap.value);
    if(townLabel)p.towns.add(townLabel.value);
    if(p.lat!==lat||p.lon!==lon)p.ambiguous=true;
    places.set(id,p);
  }
}
const arts=/music venue|concert hall|^theatre building$|opera house|black box theater|auditorium|performance hall|nightclub|sylvan theater|jazz club|performing arts (?:building|center)|rock club|amphitheat|live house|theater building|Broadway theatre/i;
const regions='CT MA VT ME NH RI NY PA NJ DE MD VA WV DC ON QC NB NS OH NC SC IL GA IN KY MI WI TN'.split(' ');
// Use room-specific sources for these complexes and avoid sports configurations,
// historic locations and suspect values even if their record lacks an end date.
const omit=new Set([
  'Q1515007','Q6803333','Q7119814','Q1362595','Q5035944','Q753437','Q14707266',
  'Q522282','Q738388','Q76318','Q2870805','Q8007500','Q5646168','Q7693083',
  'Q1131230','Q5500551','Q1336027','Q3077061','Q6966981','Q1131647','Q85743386',
  'Q8034182','Q7927557','Q7247505','Q5338430','Q17182901','Q56581451','Q7844815',
  'Q5171624','Q16902253','Q7023678','Q5527019','Q2993017','Q5299735','Q16512892',
  'Q7602661','Q7762237','Q14707345','Q4787408','Q115174010','Q6710003'
]);
const rows=[];
for(const {id,name,lat,lon,types,sizes,towns,ambiguous} of places.values()){
  if(ambiguous||omit.has(id)||sizes.size!==1||!/^Q\d+$/.test(id)||/^Q\d+$/.test(name))continue;
  const [size]=sizes;
  if(!Number.isInteger(size)||size<35||size>30000||miles(boston,{lat,lon})>1000)continue;
  if(![...types].some(type=>arts.test(type))||[...types].some(type=>/destroyed|defunct|stadium|demolished|sports arena/i.test(type)))continue;
  // Omitting coordinates restricts this check to the curated directory.
  const known=[...towns].some(city=>regions.some(region=>venueSize({
    town:(city==='Manhattan'?'New York':city)+', '+region,venue:name
  })));
  if(!known)rows.push([name,+lat.toFixed(5),+lon.toFixed(5),size,id]);
}
rows.sort(([a,,,,i],[b,,,,j])=>a.localeCompare(b,'en')||i.localeCompare(j));
if(!rows.length)throw Error('No matching venues in these files');
const header='// Wikidata (CC0), P1083 and P625. Refresh with scripts/weekend-rooms.mjs.\n'+
  '// Name, latitude, longitude, reported maximum capacity, Wikidata item.\n';
await writeFile(new URL('../tools/weekend/lib/regional-rooms.mjs',import.meta.url),
  header+'export const regionalRooms=[\n'+rows.map(row=>'  '+JSON.stringify(row)+',\n').join('')+'];\n');
console.log(rows.length+' regional capacity records');
