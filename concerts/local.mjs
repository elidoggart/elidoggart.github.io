import fs from 'node:fs/promises';
import {concertCache} from './cache.mjs';

// Single-process preview. Keep data outside the public site and preserve
// the call counter across restarts, including an interrupted refresh.
export async function localConcerts(key,file=new URL('../.local/concerts.json',import.meta.url),options={}){
  const temp=new URL(file.href+'.tmp');
  const data=await fs.readFile(file,'utf8').then(JSON.parse).catch(error=>{
    if(error.code!=='ENOENT')throw error;
    return {};
  });
  let pending=Promise.resolve();
  async function write(){
    await fs.writeFile(temp,JSON.stringify(data),{mode:0o600});
    await fs.rename(temp,file);
  }
  function save(){
    pending=pending.catch(()=>{}).then(write);
    return pending;
  }
  const store={
    get:name=>data[name],
    list:({prefix})=>new Map(Object.entries(data).filter(([name])=>name.startsWith(prefix))),
    put(name,value){
      if(typeof name==='string')data[name]=value;
      else Object.assign(data,name);
      return save();
    },
    delete(names){
      for(const name of names)delete data[name];
      return save();
    }
  };
  return concertCache({key,store,...options});
}
