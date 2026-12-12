import {venueSize} from './venue-sizes.mjs';
import {indoorVenues} from './indoor-venues.mjs';
const genres={
 'The 8-Bit Big Band':'Jazz', 'Formidable! Aznavour':'Pop', 'Playing Dead':'Jam',
 'An Intimate Evening with moe.':'Jam', 'Rickie Lee Jones':'Folk', 'Rhett Miller & The All-Stars':'Country',
 'The Sweetback Sisters':'Country', 'Start Making Sense':'Rock', 'Paisley Fields & Jake Mosca':'Country',
 'Mihali presents Mihalidaze':'Jam','The Slambovian Circus of Dreams':'Folk','Space Wizard':'Electronic',
 'ILUKA · The Wings Tour':'Pop','Lee DeWyze':'Folk','Pig Pen':'Punk','Ellis Paul':'Folk',
 'John Denver Christmas':'Folk','Blitzkid':'Punk','Midland · Stages Tour':'Country','Guitarness':'Jam','Con Etiquette':'Rock'
};
export const musicStyles=[...new Set(Object.values(genres))].sort();
const stylesFor=kind=>[...new Set(indoorVenues.filter(p=>p.kind===kind).flatMap(p=>p.styles))].sort();
export const climbingStyles=stylesFor('gym');
export const interestOptions={music:musicStyles,gym:climbingStyles,museum:stylesFor('museum'),games:stylesFor('games')};
export const indoor=p=>Object.hasOwn(interestOptions,p.kind);
export const emptyTaste={artists:'',music:[],gym:[],museum:[],games:[]};
export function readInterests(saved){
  const taste={...emptyTaste};
  if(typeof saved?.artists==='string')taste.artists=saved.artists;
  for(const key of Object.keys(interestOptions)){
    if(Array.isArray(saved?.[key]))taste[key]=saved[key].filter(v=>typeof v==='string');
  }
  return taste;
}
const normalize=text=>text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
export function concertScore(p,favorite,genreMatch){
  // A smooth decline keeps the score independent of the user's radius.
  const miles=p.mi,venue=p.listeners>0?null:venueSize(p);
  const distancePoints=Number.isFinite(miles)&&miles>=0?Math.round(2500/(miles+50)):25;
  const popularityPoints=Math.round(p.listeners>0?Math.min(50,10*Math.log10(p.listeners)):venue?50*venue.size/(venue.size+600):25);
  const bonus=favorite?25:genreMatch?10:0;
  return {venue,distancePoints,popularityPoints,bonus,score:Math.min(100,distancePoints+popularityPoints+bonus)};
}
export function matchActivity(p,taste){
  const music=p.kind==='music';
  const styles=music?[p.genre||genres[p.name]].filter(Boolean):p.styles||(p.kind==='gym'?climbingStyles:[]);
  const chosen=taste[p.kind]||[];
  const artists=music?taste.artists.split(/[,\n]/).map(normalize).filter(Boolean):[];
  const title=' '+normalize([p.name,...(p.artists||[])].join(' '))+' ';
  const artist=artists.some(term=>title.includes(' '+term+' '));
  const style=styles.find(x=>chosen.some(g=>normalize(g)===normalize(x)));
  if(music){
    const rating=concertScore(p,artist,style);
    return {...p,styles,rating,match:rating.score,interest:rating.bonus,matched:artist?'Favorite artist':style||''};
  }
  const interest=style?95:0;
  return {...p,styles,match:chosen.length?interest:null,matched:style||'No preference match',interest};
}
export function rankInside(rows,by){
  return [...rows].sort((a,b)=>Number(!!a.closed)-Number(!!b.closed)||Number(!!a.soldOut)-Number(!!b.soldOut)||
    (by==='match'?(b.match??-1)-(a.match??-1):by==='date'?(a.date||'z').localeCompare(b.date||'z'):0)||a.mi-b.mi);
}
