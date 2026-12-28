import {FIRST_RANKING_YEAR,rankingYear,validRankingYear} from '../src/popularity.mjs';
import {accountAPI} from '../accounts/api.mjs';
import {ensure as ensureAccounts,session as accountSession} from '../accounts/store.mjs';
const ORIGIN='https://khvesvb.github.io';
const ID=/^[a-z0-9][a-z0-9-]{0,127}$/;
const headers={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin'};
const reply=(status,data,extra={})=>new Response(data===null?null:JSON.stringify(data),{status,headers:{...headers,...extra}});
const methodError=()=>reply(405,{error:'Method not allowed'},{Allow:'GET, POST, OPTIONS'});
async function readID(req){
 if(!/^text\/plain(?:\s*;|$)/i.test(req.headers.get('Content-Type')||'')||Number(req.headers.get('Content-Length'))>128)return null;
 const reader=req.body?.getReader();if(!reader)return null;
 const decoder=new TextDecoder();
 let result='',length=0;
 while(true){
  const {done,value}=await reader.read();if(done)break;
  length+=value.byteLength;if(length>128){await reader.cancel();return null}
  result+=decoder.decode(value,{stream:true});
 }
 return result+decoder.decode();
}
export function createPopularityWorker(songIds,{now=Date.now}={}){
 const allowed=new Set(songIds);let initialized;
 async function ensure(env){
  if(!initialized)initialized=(async()=>{
   // Keep the original aggregate as the 2026 baseline; do not copy, reset or delete it.
   // This also preserves any in-flight writes by the previous Worker during deployment.
   await env.COUNTS.prepare('CREATE TABLE IF NOT EXISTS song_opens (song_id TEXT PRIMARY KEY, opens INTEGER NOT NULL CHECK(opens>=0))').run();
   await env.COUNTS.prepare('CREATE TABLE IF NOT EXISTS annual_song_opens (year INTEGER NOT NULL, song_id TEXT NOT NULL, opens INTEGER NOT NULL CHECK(opens>=0), PRIMARY KEY(year,song_id))').run();
  })().catch(error=>{initialized=undefined;throw error});
  return initialized;
 }
 return {async fetch(req,env){
  const {pathname,searchParams}=new URL(req.url),origin=req.headers.get('Origin'),method=req.method;
  if(origin&&origin!==ORIGIN)return reply(403,{error:'Origin not allowed'});
  if(pathname.startsWith('/v1/account/'))return accountAPI(req,env,allowed);
  if(!['/health','/v1/popular','/v1/open'].includes(pathname))return reply(404,{error:'Not found'});
  if(method==='OPTIONS'){
   const allowedMethod=pathname==='/v1/open'?'POST':'GET';
   if(origin!==ORIGIN||req.headers.get('Access-Control-Request-Method')!==allowedMethod)return reply(403,{error:'Origin or method not allowed'});
   return reply(204,null,{'Access-Control-Allow-Methods':allowedMethod,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'600'});
  }
  if((pathname==='/v1/open'&&method!=='POST')||(pathname!=='/v1/open'&&method!=='GET'))return methodError();
  if(pathname==='/v1/open'&&origin!==ORIGIN)return reply(403,{error:'Origin required'});
  try{
   if(!env.COUNTS||!env.REQUEST_LIMIT)return reply(503,{status:'setup-required'});
   // The IP is used only by Cloudflare's transient per-location rate limiter.
   // Neither IPs, emails, cookies nor visitor identifiers enter the database.
   const ip=req.headers.get('CF-Connecting-IP')||'unknown';
   if(!(await env.REQUEST_LIMIT.limit({key:ip})).success)return reply(429,{error:'Too many requests'});
   const currentYear=rankingYear(now());
   const yearParam=searchParams.get('year'),year=yearParam===null?currentYear:Number(yearParam);
   if(pathname==='/v1/popular'&&(!validRankingYear(year,currentYear)||yearParam!==null&&(!/^\d{4}$/.test(yearParam)||searchParams.getAll('year').length!==1)))return reply(400,{error:'Invalid ranking year'});
   let id;
   if(pathname==='/v1/open'){
    id=await readID(req);
    if(!id||!ID.test(id)||!allowed.has(id))return reply(400,{error:'Unknown song'});
   }
   await ensure(env);
   if(pathname==='/health')return reply(200,{status:'configured',publishedSongs:allowed.size});
   if(pathname==='/v1/open'){
    await env.COUNTS.prepare('INSERT INTO annual_song_opens(year,song_id,opens) VALUES(?,?,1) ON CONFLICT(year,song_id) DO UPDATE SET opens=opens+1').bind(currentYear,id).run();
    return reply(200,{ok:true});
   }
   const rows=(await (year===FIRST_RANKING_YEAR
    ?env.COUNTS.prepare('SELECT id,SUM(opens) AS opens FROM (SELECT song_id AS id,opens FROM song_opens UNION ALL SELECT song_id AS id,opens FROM annual_song_opens WHERE year=?) GROUP BY id').bind(year)
    :env.COUNTS.prepare('SELECT song_id AS id,opens FROM annual_song_opens WHERE year=?').bind(year)).all()).results;
   const counts=rows.filter(x=>allowed.has(x.id)&&Number.isSafeInteger(x.opens)&&x.opens>0).sort((a,b)=>b.opens-a.opens||a.id.localeCompare(b.id));
   let authenticated=false;
   if(req.headers.has('Authorization')&&env.ACCOUNTS){try{await ensureAccounts(env.ACCOUNTS);await accountSession(env.ACCOUNTS,req,{active:true});authenticated=true}catch{}}
   return reply(200,{year,ranking:counts.map(r=>r.id),...(authenticated?{counts}:{})});
  }catch{return reply(503,{error:'Popularity temporarily unavailable'})}
 }};
}
