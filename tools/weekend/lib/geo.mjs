export const boston={label:'Boston, MA',lat:42.3601,lon:-71.0589};
export function miles(a,b) {
  const rad=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
  return 7917.6*Math.asin(Math.sqrt(Math.min(1,h)));
}

export const coordinateLabel=p=>p.lat.toFixed(5)+', '+p.lon.toFixed(5);
export function coordinates(text){
  const pair=text.trim().match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*(?:,|\s)\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  if(!pair)return null;
  const lat=Number(pair[1]),lon=Number(pair[2]);
  if(Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Latitude must be between −90 and 90, longitude between −180 and 180.');
  return {lat,lon,label:coordinateLabel({lat,lon})};
}
export const pointKey=p=>'point:'+p.lat+','+p.lon;
