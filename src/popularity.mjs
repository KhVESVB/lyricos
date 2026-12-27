// Global aggregate ranking with a last-known cache and short per-browser deduplication.
export const POPULARITY_API='https://lyricos-popularity.scet-35c.workers.dev';
export const POPULARITY_ORIGIN='https://khvesvb.github.io';
const CACHE='lyricos-global-ranking-v2', OPENED='lyricos-counted-opens-v1';
const COOLDOWN=5*60*1000;
function read(storage,key){try{return JSON.parse(storage?.getItem(key)||'null')}catch{return null}}
function write(storage,key,value){try{storage?.setItem(key,JSON.stringify(value))}catch{}}
export function cleanCounts(rows,songs){
 if(!Array.isArray(rows))return [];
 const allowed=new Set(songs.map(s=>s.id)),seen=new Set();
 return rows.filter(r=>r&&allowed.has(r.id)&&Number.isSafeInteger(r.opens)&&r.opens>0&&!seen.has(r.id)&&seen.add(r.id)).map(r=>({id:r.id,opens:r.opens}));
}
export function rankedSongs(songs,rows,limit=10){
 const counts=new Map(cleanCounts(rows,songs).map(x=>[x.id,x.opens]));
 if(rows.length&&typeof rows[0]==='string'){const ranks=new Map(rows.map((x,i)=>[x,i]));return [...songs].sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity)||String(b.dateAdded||'').localeCompare(String(a.dateAdded||''))||a.id.localeCompare(b.id)).slice(0,limit)}
 return [...songs].sort((a,b)=>(counts.get(b.id)||0)-(counts.get(a.id)||0)||String(b.dateAdded||'').localeCompare(String(a.dateAdded||''))||a.id.localeCompare(b.id)).slice(0,limit);
}
export function createPopularity(songs,{storage,fetcher=fetch,now=Date.now}={}){
 const ids=new Set(songs.map(s=>s.id)),inProgress=new Set();
 const request=(path,opts={})=>fetcher(POPULARITY_API+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4500),...opts});
 return {
  cached(){return (read(storage,CACHE)?.ranking||[]).filter(id=>ids.has(id))},
  async load(token){
   const res=await request('/v1/popular',token?{headers:{Authorization:'Bearer '+token}}:{});if(!res.ok)throw Error('Popularity unavailable');
   const data=await res.json(),ranking=Array.isArray(data.ranking)?[...new Set(data.ranking.filter(id=>ids.has(id)))]:Array.isArray(data.counts)?cleanCounts(data.counts,songs).map(x=>x.id):null;
   if(!ranking)throw Error('Invalid popularity response');
   write(storage,CACHE,{ranking});return {ranking,counts:token&&Array.isArray(data.counts)?cleanCounts(data.counts,songs):null};
  },
  async record(id){
   if(!ids.has(id)||inProgress.has(id))return false;
   const t=now(),stored=read(storage,OPENED);
   const recent=Object.fromEntries(Object.entries(stored&&typeof stored==='object'?stored:{}).filter(([k,v])=>ids.has(k)&&Number.isFinite(v)&&v<=t&&t-v<COOLDOWN));
   if(recent[id]!==undefined)return false;
   inProgress.add(id);recent[id]=t;write(storage,OPENED,recent);
   try{
    const res=await request('/v1/open',{method:'POST',headers:{'Content-Type':'text/plain'},body:id,keepalive:true});
    if(!res.ok)throw Error('Counter unavailable');return true;
   }catch{
    // Permit retry on a later visit; never queue uncapped offline events.
    const latest=read(storage,OPENED);if(latest?.[id]===t){delete latest[id];write(storage,OPENED,latest)}
    return false;
   }finally{inProgress.delete(id)}
  }
 };
}
