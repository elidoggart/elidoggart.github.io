import {concertCache} from './cache.mjs';

// Route every browser to the same persistent cache and billing counter.
export default {
  async fetch(request,env){
    if(request.method!=='GET'||new URL(request.url).pathname!=='/events')return new Response(null,{status:404});
    if(request.headers.get('Origin')!==env.SITE_ORIGIN)return new Response(null,{status:403});
    const headers={'Access-Control-Allow-Origin':env.SITE_ORIGIN,'Cache-Control':'no-store',Vary:'Origin'};
    const {success}=await env.SEARCH_LIMITER.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});
    if(!success)return new Response(null,{status:429,headers});
    const id=env.CONCERTS.idFromName('weekend-planner');
    const result=await env.CONCERTS.get(id).fetch(request);
    return new Response(result.body,{status:result.status,headers:{...headers,'Content-Type':'application/json'}});
  }
};

export class Concerts {
  constructor(state,env){
    this.search=concertCache({key:env.JAMBASE_API_KEY,store:state.storage});
  }
  async fetch(request){
    const data=await this.search(new URL(request.url).searchParams);
    return Response.json(data,{status:data?200:400});
  }
}
