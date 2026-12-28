// Calendar-year aggregate rankings in Ukrainian local time, with year-scoped offline caches.
export const POPULARITY_API='https://lyricos-popularity.scet-35c.workers.dev';
export const POPULARITY_ORIGIN='https://khvesvb.github.io';
const CACHE='lyricos-annual-ranking-v1-', OPENED='lyricos-counted-opens-v1';
export const FIRST_RANKING_YEAR=2026;
const kyivYear=(()=>{try{return new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Kyiv',year:'numeric'})}catch{return new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Kiev',year:'numeric'})}})();
export const rankingYear=(time=Date.now())=>Number(kyivYear.format(time));
export function validRankingYear(year,current=rankingYear()){return Number.isInteger(year)&&year>=FIRST_RANKING_YEAR&&year<=current}
const COOLDOWN=5*60*1000;
function read(storage,key){try{return JSON.parse(storage?.getItem(key)||'null')}catch{return null}}
function write(storage,key,value){try{storage?.setItem(key,JSON.stringify(value))}catch{}}
export function cleanCounts(rows,songs){
 if(!Array.isArray(rows))return [];
 const allowed=new Set(songs.map(s=>s.id)),seen=new Set();
 return rows.filter(r=>r&&allowed.has(r.id)&&Number.isSafeInteger(r.opens)&&r.opens>0&&!seen.has(r.id)&&seen.add(r.id)).map(r=>({id:r.id,opens:r.opens}));
}
export function rankedSongs(songs,rows,limit=10){
 const byId=new Map(songs.map(s=>[s.id,s]));
 const ids=rows.length&&typeof rows[0]==='string'?[...new Set(rows)]:cleanCounts(rows,songs).sort((a,b)=>b.opens-a.opens||a.id.localeCompare(b.id)).map(r=>r.id);
 return ids.filter(id=>byId.has(id)).slice(0,limit).map(id=>byId.get(id));
}
export function createPopularity(songs,{storage,fetcher=fetch,now=Date.now}={}){
 const ids=new Set(songs.map(s=>s.id)),inProgress=new Set();
 const request=(path,opts={})=>fetcher(POPULARITY_API+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4500),...opts});
 return {
  cached(year=rankingYear(now())){
   const saved=read(storage,CACHE+year);
   return Array.isArray(saved?.ranking)?[...new Set(saved.ranking.filter(id=>ids.has(id)))]:null;
  },
  async load(token,year=rankingYear(now())){
   if(!validRankingYear(year,rankingYear(now())))throw Error('Invalid ranking year');
   const res=await request('/v1/popular?year='+year,token?{headers:{Authorization:'Bearer '+token}}:{});if(!res.ok)throw Error('Popularity unavailable');
   const data=await res.json(),ranking=Array.isArray(data.ranking)?[...new Set(data.ranking.filter(id=>ids.has(id)))]:null;
   // Pages and Workers deploy independently. During the launch-year rollout,
   // the previous Worker still returns the same 2026 total without a year.
   // Never label an unversioned response as another year or as a later archive.
   const launchYearLegacy=data.year===undefined&&year===FIRST_RANKING_YEAR&&rankingYear(now())===FIRST_RANKING_YEAR;
   if((data.year!==year&&!launchYearLegacy)||!ranking)throw Error('Invalid popularity response');
   write(storage,CACHE+year,{ranking});return {year,ranking,counts:token&&Array.isArray(data.counts)?cleanCounts(data.counts,songs):null};
  },
  async record(id){
   if(!ids.has(id)||inProgress.has(id))return false;
   const t=now(),stored=read(storage,OPENED);
   const recent=Object.fromEntries(Object.entries(stored&&typeof stored==='object'?stored:{}).filter(([k,v])=>ids.has(k)&&Number.isFinite(v)&&v<=t&&t-v<COOLDOWN&&rankingYear(v)===rankingYear(t)));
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
