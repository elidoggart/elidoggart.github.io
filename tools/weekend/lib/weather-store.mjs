// Shared, expiring browser cache. A Web Lock covers the read -> fetch -> write
// sequence across tabs. A queue and in-memory store also work without storage.
export const eightHours=8*60*60*1000;
const memory=new Map(),queues=new Map();
let opening;
function database(){
  if(typeof indexedDB==='undefined')return Promise.resolve(null);
  return opening??=new Promise(resolve=>{
    const timer=setTimeout(()=>resolve(null),1500);
    const finish=value=>{clearTimeout(timer);resolve(value)};
    try{
      const request=indexedDB.open('weekend-requests',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('data').createIndex('expiry','until');
      request.onblocked=request.onerror=()=>finish(null);
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();opening=null};
        finish(db);
        const store=db.transaction('data','readwrite').objectStore('data');
        const old=store.index('expiry').openKeyCursor(IDBKeyRange.upperBound(Date.now()));
        old.onsuccess=()=>{
          const cursor=old.result;
          if(cursor){store.delete(cursor.primaryKey);cursor.continue()}
        };
      };
    }catch{finish(null)}
  });
}

export function peek(key){
  const item=memory.get(key);
  if(item?.until>Date.now())return item.data;
  memory.delete(key);
}
export async function readMany(keys,{refresh=false}={}){
  const needed=[...new Set(keys)].filter(k=>refresh||peek(k)===undefined);
  if(!needed.length)return;
  const db=await database();
  if(!db)return;
  try{
    await new Promise(resolve=>{
      const tx=db.transaction('data');
      tx.oncomplete=tx.onabort=resolve;
      const store=tx.objectStore('data');
      for(const k of needed){
        const req=store.get(k);
        req.onsuccess=()=>{if(req.result?.until>Date.now())memory.set(k,req.result)};
      }
    });
  }catch{ /* use memory only */ }
}
export async function remember(entries,ttl=eightHours){
  if(!entries.length)return;
  const until=Date.now()+ttl;
  const records=entries.map(([key,data])=>[key,{data,until}]);
  for(const [key,item] of records)memory.set(key,item);
  const db=await database();
  if(!db)return;
  try{
    await new Promise(resolve=>{
      const tx=db.transaction('data','readwrite');
      tx.oncomplete=tx.onabort=resolve;
      const store=tx.objectStore('data');
      for(const [key,item] of records)store.put(item,key);
    });
  }catch{ /* keep working if quota is full */ }
}

export function exclusive(name,work){
  const previous=queues.get(name)||Promise.resolve();
  const task=previous.catch(()=>{}).then(()=>{
    const locks=globalThis.navigator?.locks;
    return locks?locks.request('weekend:'+name,work):work();
  });
  queues.set(name,task);
  const finish=()=>{if(queues.get(name)===task)queues.delete(name)};
  task.then(finish,finish);
  return task;
}
export async function cached(key,read){
  return exclusive(key,async()=>{
    await readMany([key]);
    const saved=peek(key);
    if(saved!==undefined)return saved;
    const data=await read();
    if(data!==undefined)await remember([[key,data]]);
    return data;
  });
}

// Avoid storing a GPS origin or a typed search as part of a cache key.
export async function fingerprint(value){
  if(!globalThis.crypto?.subtle)return value;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
