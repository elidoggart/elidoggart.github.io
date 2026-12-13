export const statusLifetime=36*3600000;
export function currentStatus(checked,now=Date.now()){
  const age=now-Date.parse(checked);
  return age>=0&&age<statusLifetime;
}

// A failed refresh must never replace a usable report with an empty one,
// or extend a report's original measurement window.
export function newerStatus(previous,candidate,now=Date.now()){
  if(!currentStatus(candidate?.checked,now)||!candidate.runs||
    !(Object.keys(candidate.runs).length||Object.keys(candidate.closed||{}).length))return previous;
  return currentStatus(previous?.checked,now)&&Date.parse(previous.checked)>Date.parse(candidate.checked)
    ?previous:candidate;
}
