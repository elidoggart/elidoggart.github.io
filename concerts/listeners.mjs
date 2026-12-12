// Only names from already cached concerts go to MusicBrainz. ListenBrainz
// receives the matching public IDs, never a user's location or preferences.
const nameKey=s=>s.normalize('NFKC').replace(/[‘’ʼ]/g,"'").replace(/[‐‑–—]/g,'-')
  .replace(/\s+/g,' ').trim().toLowerCase();
const comparable=s=>nameKey(s).normalize('NFKD').replace(/\p{M}/gu,'')
  .replace(/['.]/g,'').replace(/\s*&\s*/g,' and ').replace(/\s+/g,' ').trim();
const headers={Accept:'application/json','User-Agent':'WeekendPlanner/1.1 (https://www.elidoggart.com/tools/weekend/)'};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hour=3600000,day=24*hour;
const batchSize=12,pageSize=60;
const artist=e=>nameKey(e.lead||e.artists?.[0]||'');

export function listenerLookup({store,fetcher,now,pause=sleep}){
  const rate=new Map();
  async function request(url,options={}){
    const host=new URL(url).host;
    for(let attempt=0;attempt<2;attempt++){
      const wait=(rate.get(host)||0)-now();
      if(wait>4000)break;
      if(wait>0)await pause(wait);
      rate.set(host,now()+1500);
      const response=await fetcher(url,{signal:AbortSignal.timeout(options.body?11500:5500),redirect:'manual',headers,...options});
      if(response.ok)return response.json();
      if(![429,503].includes(response.status))break;
      const retry=response.headers.get('Retry-After');
      const delay=retry&&/^\d+$/.test(retry)?Number(retry)*1000:retry?Date.parse(retry)-now():0;
      rate.set(host,now()+Math.max(attempt?60000:3000,delay||0));
    }
    throw Error('Artist service unavailable');
  }
  async function identify(names){
    const terms=names.map(name=>'"'+name.replace(/([\\"])/g,'\\$1')+'"');
    const params=new URLSearchParams({query:'artist:('+terms.join(' OR ')+')',limit:'100',fmt:'json'});
    const data=await request('https://musicbrainz.org/ws/2/artist/?'+params);
    const candidates=new Map(names.map(k=>[comparable(k),new Set()]));
    // A fuzzy search hit alone is never enough. Count distinct matching IDs,
    // including aliases explicitly identified as artist names.
    for(const row of data.artists){
      if(!row.id||!row.name)continue;
      candidates.get(comparable(row.name))?.add(row.id);
      for(const alias of row.aliases||[]){
        if(alias.type==='Artist name'&&alias.name)candidates.get(comparable(alias.name))?.add(row.id);
      }
    }
    return names.map(k=>{
      const ids=candidates.get(comparable(k));
      return ids.size===1?[...ids][0]:null;
    });
  }
  async function popularity(ids){
    const stats=await request('https://api.listenbrainz.org/1/popularity/artist',{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({artist_mbids:ids})
    });
    return new Map(stats.filter(row=>Number.isSafeInteger(row.total_user_count)&&row.total_user_count>0)
      .map(row=>[row.artist_mbid,row.total_user_count]));
  }

  return async(region,offset,events)=>{
    if(!Number.isSafeInteger(offset)||offset<0||offset%pageSize!==0)return null;
    if(!events){
      const days=await Promise.all(region.dates.map(date=>store.get(region.prefix+date)));
      events=days.flatMap(item=>item?.radius>=region.radius?item.events:[]);
    }
    const selected=events.slice(offset,offset+pageSize);
    const names=[...new Set(selected.map(artist).filter(s=>s.length>=2&&s.length<=80&&comparable(s)))];
    const key=k=>'artist/'+k;
    const records=new Map(await Promise.all(names.map(async k=>[k,await store.get(key(k))])));
    const expired=names.filter(k=>!(records.get(k)?.until>now()));
    const missing=expired.filter(k=>!(records.get(k)?.idUntil>now()));
    const writes={};
    const save=(k,value)=>{records.set(k,value);writes[key(k)]=value};
    const start=now();
    for(let i=0;i<missing.length;i+=batchSize){
      // Don't mark untouched artists as misses when the provider is
      // throttling the whole service. They remain eligible next time.
      if(now()-start>14500||rate.get('musicbrainz.org')-now()>4000)break;
      const batch=missing.slice(i,i+batchSize);
      let ids;
      try{ids=await identify(batch)}catch{ /* Back off without losing other batches. */ }
      batch.forEach((k,j)=>{
        const id=ids?.[j];
        save(k,id?{id,idUntil:now()+90*day}:{count:null,until:now()+(ids?7*day:8*hour)});
      });
    }
    const resolved=expired.filter(k=>records.get(k)?.idUntil>now());
    if(resolved.length&&!(rate.get('api.listenbrainz.org')-now()>4000)){
      // One count lookup per page. Keep resolved identities across outages.
      let counts;
      try{counts=await popularity([...new Set(resolved.map(k=>records.get(k).id))])}catch{}
      for(const k of resolved){
        const item=records.get(k);
        const count=counts?.get(item.id)??null;
        save(k,{...item,count,until:now()+(count?30*day:counts?7*day:8*hour)});
      }
    }
    if(Object.keys(writes).length)await store.put(writes);
    const listeners={};
    for(const e of selected){
      const item=records.get(artist(e));
      if(item?.count&&item.until>now())listeners[e.id]=item.count;
    }
    return {listeners,next:offset+pageSize<events.length?offset+pageSize:null};
  };
}
