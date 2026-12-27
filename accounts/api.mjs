import {ORIGIN,AccountError,fail,ensure,consumeTicket,exchange,session,profile,publicState,contact,run,get,now,sync} from './store.mjs';
const cors={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(status,obj,extra={})=>new Response(obj===null?null:JSON.stringify(obj),{status,headers:{...cors,...extra}});
async function read(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))fail(415,'JSON required');
 const reader=req.body?.getReader();if(!reader)fail(400,'JSON required');const d=new TextDecoder();let s='',n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>600000){await reader.cancel();fail(413,'Request too large')}s+=d.decode(value,{stream:true})}
 try{const x=JSON.parse(s+d.decode());if(!x||Array.isArray(x)||typeof x!=='object')throw Error();return x}catch{fail(400,'Invalid JSON')}
}
export async function accountAPI(req,env,allowed){
 const path=new URL(req.url).pathname,db=env.ACCOUNTS;
 if(req.headers.get('Origin')!==ORIGIN)return reply(403,{error:'Origin required'});
 if(req.method==='OPTIONS')return reply(204,null,{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'});
 try{
  if(!env.REQUEST_LIMIT||!(await env.REQUEST_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success)fail(429,'Too many requests');
  if(path==='/v1/account/health'&&req.method==='GET')return reply(db?200:503,{configured:!!db});
  await ensure(db);const method=req.method;
  if(path==='/v1/account/exchange'&&method==='POST'){const d=await read(req);return reply(200,await exchange(db,await consumeTicket(db,d.code,d.verifier)))}
  const u=await session(db,req);
  if(path==='/v1/account/me'&&method==='GET')return reply(200,{profile:profile(u),...(u.status==='active'?{state:publicState(u)}:{})});
  if(method!=='POST')fail(405,'Method not allowed');
  const d=await read(req);
  if(path==='/v1/account/logout'){await run(db,'DELETE FROM public_sessions WHERE token_hash=?',u.hash);return reply(200,{ok:true})}
  if(path==='/v1/account/register'){
   const c=contact(d);if(d.consent!==true)fail(400,'Consent required');
   const row=await get(db,"UPDATE public_users SET first_name=?,last_name=?,phone=?,status='pending',created_at=? WHERE id=? AND status='incomplete' RETURNING *",c.firstName,c.lastName,c.phone,now(),u.id);
   if(!row)fail(409,'Registration already submitted');return reply(200,{profile:profile({...row,expires:u.expires})});
  }
  if(u.status!=='active')fail(403,'Account approval required');
  if(path==='/v1/account/sync')return reply(200,{state:await sync(db,u,d.ops,allowed)});
  if(path==='/v1/account/profile'){
   const c=contact(d),row=await get(db,"UPDATE public_users SET first_name=?,last_name=?,phone=? WHERE id=? AND status='active' RETURNING *",c.firstName,c.lastName,c.phone,u.id);
   if(!row)fail(403,'Account approval required');return reply(200,{profile:profile({...row,expires:u.expires})});
  }
  if(path==='/v1/account/email'){
   const t=await consumeTicket(db,d.code,d.verifier);
   if(t.email===u.email)fail(400,'Sign in with a different email address');
   if(await get(db,'SELECT id FROM public_users WHERE email=?',t.email))fail(409,'Email already registered');
   const row=await get(db,"UPDATE public_users SET email=?,subject=? WHERE id=? AND status='active' AND NOT EXISTS(SELECT 1 FROM public_users WHERE email=?) RETURNING *",t.email,t.subject,u.id,t.email);
   if(!row)fail(409,'Email unavailable');
   await run(db,'DELETE FROM public_sessions WHERE user_id=? AND token_hash<>?',u.id,u.hash);
   return reply(200,{profile:profile({...row,expires:u.expires})});
  }
  if(path==='/v1/account/delete-request'){
   const row=await get(db,"UPDATE public_users SET deletion_requested=1 WHERE id=? AND status='active' RETURNING *",u.id);
   if(!row)fail(403,'Account approval required');return reply(200,{profile:profile({...row,expires:u.expires})});
  }
  fail(404,'Not found');
 }catch(e){return reply(e instanceof AccountError?e.status:503,{error:e instanceof AccountError?e.message:'Account service temporarily unavailable'})}
}
