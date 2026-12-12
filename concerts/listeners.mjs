// Enrich only performers already returned by a regional JamBase search.
// No user interests, location, API keys or browser headers go to MetaBrainz.
const nameKey=s=>s.trim().normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
const headers={Accept:'application/json','User-Agent':'WeekendPlanner/1.0 (https://www.elidoggart.com/tools/weekend/)'};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hour=3600000;
const batchSize=25,pageSize=200;
const artist=e=>e.lead||e.artists?.[0]||'';

export function listenerLookup({store,fetcher,now,pause=sleep}){
  let nextSearch=0;
  async function request(url,options={}){
    const response=await fetcher(url,{signal:AbortSignal.timeout(5500),redirect:'manual',headers,...options});
    if(!response.ok)throw Error('Artist data unavailable');
    return response.json();
  }
  async function lookup(names){
    // Strict, unambiguous artist names only. Never use the first fuzzy hit.
    const terms=names.map(name=>'"'+name.replace(/([\\"])/g,'\\$1')+'"');
    const params=new URLSearchParams({query:'artistaccent:('+terms.join(' OR ')+')',limit:'100',fmt:'json'});
    if(nextSearch>now())await pause(nextSearch-now());
    nextSearch=now()+1150;
    const data=await request('https://musicbrainz.org/ws/2/artist/?'+params);
    const byName=new Map();
    for(const row of data.artists){
      const k=nameKey(row.name);
      if(names.includes(k))byName.set(k,byName.has(k)?null:row.id);
    }
    const ids=[...byName.values()].filter(Boolean);
    const counts=new Map();
    if(ids.length){
      const stats=await request('https://api.listenbrainz.org/1/popularity/artist',{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({artist_mbids:ids})
      });
      for(const row of stats){
        const count=row.total_user_count;
        if(Number.isSafeInteger(count)&&count>0)counts.set(row.artist_mbid,count);
      }
    }
    return names.map(k=>counts.get(byName.get(k))??null);
  }
  return async(region,offset)=>{
    if(!Number.isSafeInteger(offset)||offset<0||offset%pageSize!==0)return null;
    const days=await Promise.all(region.dates.map(date=>store.get(region.prefix+date)));
    const events=days.flatMap(item=>item?.radius>=region.radius?item.events:[]);
    const selected=events.slice(offset,offset+pageSize);
    const names=[...new Set(selected.map(e=>nameKey(artist(e))).filter(s=>s.length>=2&&s.length<=80))];
    const result=new Map(),missing=[];
    const key=k=>'artist/'+k;
    const known=await Promise.all(names.map(k=>store.get(key(k))));
    names.forEach((k,i)=>{
      const item=known[i];
      if(item?.until>now())result.set(k,item.count);
      else missing.push(k);
    });
    for(let i=0;i<missing.length;i+=batchSize){
      const batch=missing.slice(i,i+batchSize);
      let counts;
      try{counts=await lookup(batch)}catch{ /* Keep a neutral score if a service is unavailable. */ }
      const writes={};
      batch.forEach((k,j)=>{
        const count=counts?.[j]??null;
        result.set(k,count);
        writes[key(k)]={count,until:now()+(count?30*24:counts?7*24:8)*hour};
      });
      await store.put(writes);
    }
    const listeners={};
    for(const e of selected){
      const count=result.get(nameKey(artist(e)));
      if(count)listeners[e.id]=count;
    }
    return {listeners,next:offset+pageSize<events.length?offset+pageSize:null};
  };
}
