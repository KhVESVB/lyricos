// Public account data is separate from staff identities, GitHub and aggregate counts.
export const ACCOUNT_LIMIT=49;
export const ORIGIN='https://khvesvb.github.io', SITE=ORIGIN+'/lyricos/', LOGIN='https://lyricos-login.scet-35c.workers.dev';
export const now=()=>Math.floor(Date.now()/1000);
export const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
export const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
export const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{1,128}$/.test(s);
export const get=(db,s,...a)=>db.prepare(s).bind(...a).first();
export const run=(db,s,...a)=>db.prepare(s).bind(...a).run();
export const all=async(db,s,...a)=>(await db.prepare(s).bind(...a).all()).results;
export class AccountError extends Error{constructor(status,message){super(message);this.status=status}}
export const fail=(status,message)=>{throw new AccountError(status,message)};
const schema=[
`CREATE TABLE IF NOT EXISTS public_users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE COLLATE NOCASE,subject TEXT NOT NULL,first_name TEXT NOT NULL DEFAULT '',last_name TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'incomplete' CHECK(status IN ('incomplete','pending','active','rejected','suspended')),created_at INTEGER NOT NULL,last_activity INTEGER NOT NULL,decision_by TEXT,decision_at INTEGER,deletion_requested INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 0,payload TEXT NOT NULL DEFAULT '{"favs":[],"collections":[],"recentSongs":[],"applied":[]}')`,
`CREATE TABLE IF NOT EXISTS public_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES public_users(id) ON DELETE CASCADE,expires INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS public_tickets(token_hash TEXT PRIMARY KEY,challenge TEXT NOT NULL,email TEXT NOT NULL,subject TEXT NOT NULL,expires INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS public_sessions_expiry ON public_sessions(expires)`,
`CREATE INDEX IF NOT EXISTS public_tickets_expiry ON public_tickets(expires)`,
`CREATE TABLE IF NOT EXISTS public_passkeys(credential_id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES public_users(id) ON DELETE CASCADE,public_key TEXT NOT NULL,counter INTEGER NOT NULL,transports TEXT NOT NULL,device_type TEXT NOT NULL,backed_up INTEGER NOT NULL,created_at INTEGER NOT NULL,last_used_at INTEGER)`,
`CREATE INDEX IF NOT EXISTS public_passkeys_user ON public_passkeys(user_id)`,
`CREATE TABLE IF NOT EXISTS public_passkey_challenges(challenge TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('register','login')),session_hash TEXT REFERENCES public_sessions(token_hash) ON DELETE CASCADE,expires INTEGER NOT NULL)`,
`CREATE INDEX IF NOT EXISTS public_passkey_challenges_expiry ON public_passkey_challenges(expires)`,
`CREATE TABLE IF NOT EXISTS public_passkey_email_auth(session_hash TEXT PRIMARY KEY REFERENCES public_sessions(token_hash) ON DELETE CASCADE,expires INTEGER NOT NULL)`,
`CREATE TABLE IF NOT EXISTS public_passkey_sessions(session_hash TEXT PRIMARY KEY REFERENCES public_sessions(token_hash) ON DELETE CASCADE,credential_id TEXT NOT NULL)`
];
const ready=new WeakMap();
export async function ensure(db){
 if(!db)fail(503,'Account service setup required');
 if(!ready.has(db))ready.set(db,(async()=>{for(const sql of schema)await db.prepare(sql).run()})().catch(e=>{ready.delete(db);throw e}));
 await ready.get(db);
}
export async function issueTicket(db,profile,challenge){
 if(!hex(challenge))fail(400,'Invalid sign-in challenge');
 await ensure(db);const code=random();
 await run(db,'DELETE FROM public_tickets WHERE expires<=?',now());
 await run(db,'INSERT INTO public_tickets VALUES(?,?,?,?,?)',await digest(code),challenge,profile.email,profile.sub,now()+120);
 return code;
}
export async function consumeTicket(db,code,verifier){
 if(!hex(code)||!hex(verifier))fail(400,'Invalid sign-in code');
 const ticket=await get(db,'DELETE FROM public_tickets WHERE token_hash=? AND challenge=? AND expires>? RETURNING email,subject',await digest(code),await digest(verifier),now());
 if(!ticket)fail(401,'Sign-in expired or invalid');
 return ticket;
}
export async function session(db,req,{active=false}={}){
 const t=req.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
 if(!t)fail(401,'Sign in required');
 const hash=await digest(t),u=await get(db,'SELECT u.*,s.expires FROM public_sessions s JOIN public_users u ON u.id=s.user_id LEFT JOIN public_passkey_sessions ps ON ps.session_hash=s.token_hash WHERE s.token_hash=? AND s.expires>? AND (ps.credential_id IS NULL OR EXISTS(SELECT 1 FROM public_passkeys pk WHERE pk.credential_id=ps.credential_id AND pk.user_id=u.id))',hash,now());
 if(!u)fail(401,'Sign in required');
 if(active&&u.status!=='active')fail(403,'Account approval required');
 if(now()-u.last_activity>300)await run(db,'UPDATE public_users SET last_activity=? WHERE id=?',now(),u.id);
 return {...u,hash};
}
export const profile=u=>({id:u.id,email:u.email,firstName:u.first_name,lastName:u.last_name,phone:u.phone,status:u.status,deletionRequested:!!u.deletion_requested,expires:u.expires});
export async function capacity(db){
 await ensure(db);const row=await get(db,"SELECT COUNT(*) AS occupied FROM public_users WHERE status<>'incomplete'");
 return {limit:ACCOUNT_LIMIT,occupied:Number(row.occupied),available:Math.max(0,ACCOUNT_LIMIT-Number(row.occupied))};
}
export async function register(db,u,data){
 const c=contact(data);if(data.consent!==true)fail(400,'Consent required');
 // The capacity check and registration occur in one atomic SQL write. Both
 // pending and completed ordinary accounts reserve a place.
 const row=await get(db,"UPDATE public_users SET first_name=?,last_name=?,phone=?,status='pending',created_at=? WHERE id=? AND status='incomplete' AND (SELECT COUNT(*) FROM public_users WHERE status<>'incomplete')<? RETURNING *",c.firstName,c.lastName,c.phone,now(),u.id,ACCOUNT_LIMIT);
 if(!row){
  const current=await get(db,'SELECT status FROM public_users WHERE id=?',u.id);
  if(current?.status==='incomplete'&&(await capacity(db)).available===0)fail(409,'Registration is full (49 accounts). Please contact the administrator.');
  fail(409,'Registration already submitted');
 }
 return {...row,expires:u.expires};
}
export async function exchange(db,ticket){
 const t=now(),id=crypto.randomUUID();
 // Existing accounts may always sign in. New verified addresses cannot create
 // incomplete account records after all registration spaces are reserved.
 await run(db,"INSERT INTO public_users(id,email,subject,created_at,last_activity) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM public_users WHERE status<>'incomplete')<? ON CONFLICT(email) DO NOTHING",id,ticket.email,ticket.subject,t,t,ACCOUNT_LIMIT);
 const u=await get(db,'SELECT * FROM public_users WHERE email=?',ticket.email);
 if(!u)fail(409,'Registration is full (49 accounts). Please contact the administrator.');
 if(u.subject!==ticket.subject)fail(403,'Account identity does not match');
 const token=random(),expires=t+30*86400;
 await run(db,'DELETE FROM public_sessions WHERE expires<=?',t);
 const hash=await digest(token);
 await run(db,'INSERT INTO public_sessions VALUES(?,?,?)',hash,u.id,expires);
 await run(db,'INSERT INTO public_passkey_email_auth VALUES(?,?)',hash,t+15*60);
 await run(db,'UPDATE public_users SET last_activity=? WHERE id=?',t,u.id);
 return {token,profile:profile({...u,expires})};
}
export function contact(data){
 const firstName=typeof data.firstName==='string'?data.firstName.trim():'',lastName=typeof data.lastName==='string'?data.lastName.trim():'',phone=typeof data.phone==='string'?data.phone.trim():'';
 if(!firstName||firstName.length>80||!lastName||lastName.length>80||!/^\+?[0-9 ()-]{7,30}$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15)fail(400,'Valid first name, last name and phone required');
 return {firstName,lastName,phone};
}
export const publicState=u=>{const s=JSON.parse(u.payload);return {favs:s.favs,collections:s.collections,recentSongs:s.recentSongs}};
export function applyOps(state,ops,allowed){
 // Individual favourites, collections and history updates merge across devices.
 const out=structuredClone(state);out.applied??=[];
 if(!Array.isArray(ops)||ops.length>100)fail(400,'Invalid sync batch');
 for(const op of ops){
  if(!op||!idOK(op.opId))fail(400,'Invalid sync operation');
  if(out.applied.includes(op.opId))continue;
  const {type,id}=op;
  if(type==='fav'&&idOK(id)&&typeof op.value==='boolean'){
   if(op.value&&allowed.has(id))out.favs=[...new Set([...out.favs,id])];else if(!op.value)out.favs=out.favs.filter(x=>x!==id);
  }else if(type==='collection-remove'&&idOK(id))out.collections=out.collections.filter(x=>x.id!==id);
  else if(type==='collection-put'){
   const c=op.value;if(!c||!idOK(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>150||!Array.isArray(c.entries)||c.entries.length>300)fail(400,'Invalid collection');
   const entries=c.entries.map(e=>{if(!e||!idOK(e.id)||!idOK(e.songId)||!['uk','ro','ru'].includes(e.lang)||!Number.isInteger(e.shift)||e.shift<0||e.shift>11||e.order!==undefined&&(!Array.isArray(e.order)||e.order.length>200||!e.order.every(idOK)))fail(400,'Invalid collection entry');return {id:e.id,songId:e.songId,lang:e.lang,shift:e.shift,...(e.order?{order:e.order}:{})}});
   const item={id:c.id,name:c.name.trim(),entries};const pos=out.collections.findIndex(x=>x.id===c.id);if(pos<0)out.collections.push(item);else out.collections[pos]=item;
  }else if(type==='recent'&&idOK(id)&&allowed.has(id))out.recentSongs=[id,...out.recentSongs.filter(x=>x!==id)].slice(0,20);
  else if(type==='recent-clear')out.recentSongs=[];
  else fail(400,'Invalid sync operation');
  out.applied.push(op.opId);
 }
 out.applied=out.applied.slice(-500);
 if(out.collections.length>100||out.favs.length>5000||JSON.stringify(out).length>500000)fail(413,'Account storage limit reached');
 return out;
}
export async function sync(db,u,ops,allowed){
 for(let retry=0;retry<5;retry++){
  const current=await get(db,'SELECT * FROM public_users WHERE id=? AND status=\'active\'',u.id);
  if(!current)fail(403,'Account approval required');
  const payload=applyOps(JSON.parse(current.payload),ops,allowed);
  const next=await get(db,'UPDATE public_users SET payload=?,revision=revision+1 WHERE id=? AND revision=? AND status=\'active\' RETURNING *',JSON.stringify(payload),u.id,current.revision);
  if(next)return publicState(next);
 }
 fail(409,'Concurrent changes; retry synchronization');
}
export async function managerList(db){
 await ensure(db);
 return all(db,"SELECT id,email,first_name,last_name,phone,status,created_at,last_activity,decision_at,decision_by,deletion_requested FROM public_users WHERE status<>'incomplete' ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 1000");
}
export async function managerAction(db,id,action,actor){
 await ensure(db);if(!idOK(id))fail(400,'Invalid user ID');
 const transition={approve:['pending','active'],reject:['pending','rejected'],suspend:['active','suspended'],reactivate:['suspended','active']};
 if(action==='delete'){
  const u=await get(db,"DELETE FROM public_users WHERE id=? AND status<>'incomplete' RETURNING id",id);
  if(!u)fail(404,'User not found');return;
 }
 const pair=transition[action];if(!pair)fail(400,'Invalid action');
 const changed=await get(db,'UPDATE public_users SET status=?,decision_by=?,decision_at=? WHERE id=? AND status=? RETURNING id',pair[1],actor,now(),id,pair[0]);
 if(!changed)fail(409,'Account already changed; refresh');
}
