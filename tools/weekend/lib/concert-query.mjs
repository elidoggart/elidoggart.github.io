export const driveLimits=[25,50,100,150,200,250,300,500,750,1000];

// Send the center of a one-degree cell. The server pads the radius to cover
// every point in the cell. Exact distance and preference filters stay local.
export function concertQuery({lat,lon},dates,limit){
  const center=(n,max)=>Math.min(max-0.5,Math.floor(n)+0.5);
  return new URLSearchParams({lat:center(lat,90),lon:center(lon,180),dates:dates.join(','),limit});
}
