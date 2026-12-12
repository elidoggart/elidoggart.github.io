// Shared by the calendar and the server. Work in calendar months, clamping
// dates like November 30 to the last day of February across leap years.
export function shiftMonths(date,count){
  const [year,month,day]=date.split('-').map(Number);
  const target=month-1+count;
  const last=new Date(Date.UTC(year,target+1,0)).getUTCDate();
  return new Date(Date.UTC(year,target,Math.min(day,last))).toISOString().slice(0,10);
}
export const planningEnd=today=>shiftMonths(today,3);
