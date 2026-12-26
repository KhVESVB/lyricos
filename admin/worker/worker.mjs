// LyricOS online administration. Cloudflare Worker + D1. No credentials in source.
import {validateSong,ID} from '../../lib/model.mjs';
import categories from '../../content/taxonomy/categories.json' with {type:'json'};
const REPO='KhVESVB/lyricos', BRANCH='main';
const GOOGLE='https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN='https://oauth2.googleapis.com/token';
const GOOGLE_KEYS='https://www.googleapis.com/oauth2/v3/certs';
const COOKIE='__Host-lyricos-admin', STATE_COOKIE='__Host-lyricos-state';
const SESSION_TTL=8*60*60, STATE_TTL=5*60, MAX_BODY=512000;
const encoder=new TextEncoder(), decoder=new TextDecoder();
const isSHA=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const isSub=x=>typeof x==='string'&&x.length>0&&x.length<=255;
const normalizedEmail=x=>typeof x==='string'?x.trim().toLowerCase():'';
const emailOK=x=>typeof x==='string'&&x.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x);
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const url64=bytes=>b64(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromUrl64=x=>unb64(x.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-x.length%4)%4));
const encodeJSON=x=>url64(encoder.encode(JSON.stringify(x)));
const rand=()=>url64(crypto.getRandomValues(new Uint8Array(32)));
const hash=async x=>url64(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(x))));
const now=()=>Math.floor(Date.now()/1000);
const pathname=id=>'content/songs/'+id+'.json';
const validRole=x=>x==='admin'||x==='editor';
const parseCookies=req=>Object.fromEntries((req.headers.get('Cookie')||'').split(';').map(x=>x.trim().split(/=(.*)/s).slice(0,2)).filter(x=>x.length===2));
const cookie=(n,v,age)=>n+'='+v+'; Max-Age='+age+'; Path=/; Secure; HttpOnly; SameSite=Lax';
class HttpError extends Error {constructor(status,message){super(message);this.status=status}}
const reject=(status,message)=>{throw new HttpError(status,message)};
const SECURITY={
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
 'X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
 'X-Robots-Tag':'noindex, nofollow','Strict-Transport-Security':'max-age=31536000'
};
const reply=(status,value,headers={})=>new Response(JSON.stringify(value),{status,headers:{...SECURITY,'Content-Type':'application/json; charset=utf-8',...headers}});
function redirect(url,cookies=[]){const headers=new Headers({...SECURITY,Location:url});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(null,{status:303,headers})}
function configured(env){
 try{const u=new URL(env.ADMIN_ORIGIN);return u.protocol==='https:'&&u.origin===env.ADMIN_ORIGIN&&env.DB&&env.ASSETS&&emailOK(normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL))&&
  [env.GOOGLE_CLIENT_ID,env.GOOGLE_CLIENT_SECRET,env.GITHUB_APP_ID,env.GITHUB_INSTALLATION_ID,env.GITHUB_PRIVATE_KEY].every(x=>typeof x==='string'&&x.trim())&&
  /^\d+$/.test(env.GITHUB_APP_ID)&&/^\d+$/.test(env.GITHUB_INSTALLATION_ID)}catch{return false}
}
const cleanOrigin=req=>req.headers.get('Origin');
async function body(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))reject(415,'JSON required');
 if(Number(req.headers.get('Content-Length'))>MAX_BODY)reject(413,'Request too large');
 const reader=req.body?.getReader();if(!reader)reject(400,'Missing request body');
 let parts=[],size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();reject(413,'Request too large')}parts.push(value)}
 const all=new Uint8Array(size);let off=0;for(const part of parts){all.set(part,off);off+=part.byteLength}
 try{const parsed=JSON.parse(decoder.decode(all));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))reject(400,'Invalid JSON object');return parsed}catch{reject(400,'Invalid JSON object')}
}
const get=(env,sql,...params)=>env.DB.prepare(sql).bind(...params).first();
const run=(env,sql,...params)=>env.DB.prepare(sql).bind(...params).run();
const all=async(env,sql,...params)=>(await env.DB.prepare(sql).bind(...params).all()).results;
async function audit(env,actor,action,target,commit=null){
 try{await run(env,'INSERT INTO audit(at,actor,action,target,commit_sha) VALUES(?,?,?,?,?)',now(),actor,action,target,commit);return true}
 catch{console.error('LyricOS private audit write failed');return false}
}
async function session(req,env){
 const raw=parseCookies(req)[COOKIE];if(!raw||!/^[\w-]{43}$/.test(raw))return null;
 const digest=await hash(raw);
 const row=await get(env,'SELECT s.email,s.google_sub,s.csrf,m.role FROM sessions s JOIN members m ON s.email=m.email AND s.google_sub=m.google_sub WHERE s.token_hash=? AND s.expires>?',digest,now());
 return row&&validRole(row.role)?{...row,digest,owner:row.email===normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL)}:null;
}
function requireAdmin(s){if(s.role!=='admin')reject(403,'Administrator required')}
function checkMutation(req,s,env){
 if(cleanOrigin(req)!==env.ADMIN_ORIGIN||req.headers.get('X-LyricOS-CSRF')!==s.csrf)reject(403,'Invalid request origin or CSRF token')
}
async function login(req,env){
 const bucket=Math.floor(now()/STATE_TTL),ip=req.headers.get('CF-Connecting-IP')||'local-test';
 const ipKey=await hash(env.GOOGLE_CLIENT_SECRET+':'+ip);
 await run(env,'DELETE FROM login_buckets WHERE bucket<?',bucket-1);
 const limit=await get(env,'INSERT INTO login_buckets(bucket,client,count) VALUES(?,?,1) ON CONFLICT(bucket,client) DO UPDATE SET count=count+1 WHERE count<15 RETURNING count',bucket,ipKey);
 if(!limit)reject(429,'Too many sign-in attempts. Try again in five minutes.');
 const state=rand(),verifier=rand(),nonce=rand();
 await run(env,'DELETE FROM oauth_pending WHERE expires<?',now());
 await run(env,'DELETE FROM sessions WHERE expires<?',now());
 await run(env,'INSERT INTO oauth_pending(token_hash,verifier,nonce,expires) VALUES(?,?,?,?)',await hash(state),verifier,nonce,now()+STATE_TTL);
 return redirect(GOOGLE+'?'+new URLSearchParams({
  client_id:env.GOOGLE_CLIENT_ID,redirect_uri:env.ADMIN_ORIGIN+'/google-callback',response_type:'code',
  scope:'openid email',state,nonce,code_challenge:await hash(verifier),code_challenge_method:'S256',prompt:'select_account'
 }),[cookie(STATE_COOKIE,state,STATE_TTL)]);
}
export async function verifyGoogleIdToken(token,env,nonce,fetcher=fetch){
 if(typeof token!=='string'||token.length>16000)reject(403,'Invalid Google sign-in');
 const parts=token.split('.');if(parts.length!==3)reject(403,'Invalid Google sign-in');
 let header,claims;try{header=JSON.parse(decoder.decode(fromUrl64(parts[0])));claims=JSON.parse(decoder.decode(fromUrl64(parts[1])))}catch{reject(403,'Invalid Google sign-in')}
 if(header.alg!=='RS256'||typeof header.kid!=='string')reject(403,'Invalid Google signing algorithm');
 const response=await fetcher(GOOGLE_KEYS,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!response.ok)reject(502,'Google signing keys unavailable');
 const keys=(await response.json()).keys;
 const jwk=Array.isArray(keys)&&keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
 if(!jwk)reject(403,'Unrecognized Google signing key');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,fromUrl64(parts[2]),encoder.encode(parts[0]+'.'+parts[1])))reject(403,'Invalid Google signature');
 const t=now(),aud=Array.isArray(claims.aud)?claims.aud:[claims.aud];
 if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||!aud.includes(env.GOOGLE_CLIENT_ID)||(aud.length>1&&claims.azp!==env.GOOGLE_CLIENT_ID)||(claims.azp&&claims.azp!==env.GOOGLE_CLIENT_ID)||
  !Number.isFinite(claims.exp)||claims.exp<=t||!Number.isFinite(claims.iat)||claims.iat>t+60||claims.iat<t-600||claims.nonce!==nonce||!isSub(claims.sub)||claims.email_verified!==true)
  reject(403,'Invalid or expired Google identity');
 const email=normalizedEmail(claims.email);
 // Gmail and authenticated Google Workspace domains are authoritative for email ownership.
 if(!emailOK(email)||(!email.endsWith('@gmail.com')&&!(typeof claims.hd==='string'&&claims.hd.length>0&&email.endsWith('@'+claims.hd.toLowerCase()))))reject(403,'A verified Gmail or Google Workspace address is required');
 return {email,sub:claims.sub};
}
async function callback(req,env,fetcher){
 const u=new URL(req.url),state=u.searchParams.get('state'),code=u.searchParams.get('code');
 if(!state||!/^[\w-]{43}$/.test(state)||state!==parseCookies(req)[STATE_COOKIE]||!code||code.length>4000)reject(403,'Invalid or expired Google sign-in. Start again.');
 // Deletes the state atomically; a reused code or callback cannot create a session.
 const pending=await get(env,'DELETE FROM oauth_pending WHERE token_hash=? AND expires>? RETURNING verifier,nonce',await hash(state),now());
 if(!pending)reject(403,'Invalid or expired Google sign-in. Start again.');
 const response=await fetcher(GOOGLE_TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({
  code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:env.ADMIN_ORIGIN+'/google-callback',grant_type:'authorization_code',code_verifier:pending.verifier
 }),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)reject(403,'Google sign-in failed');
 const profile=await verifyGoogleIdToken((await response.json()).id_token,env,pending.nonce,fetcher);
 if(profile.email===normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL)){
  await run(env,'INSERT INTO members(email,role,created_at) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING',profile.email,'admin',now());
 }
 // Bind invitation permanently to the immutable Google subject on first successful login.
 const user=await get(env,'UPDATE members SET google_sub=? WHERE email=? AND (google_sub IS NULL OR google_sub=?) RETURNING role',profile.sub,profile.email,profile.sub);
 if(!user||!validRole(user.role))reject(403,'No invitation for this Google account. Ask your LyricOS administrator.');
 const oldSession=parseCookies(req)[COOKIE];
 if(oldSession)await run(env,'DELETE FROM sessions WHERE token_hash=?',await hash(oldSession));
 const raw=rand(),csrf=rand();
 await run(env,'INSERT INTO sessions(token_hash,email,google_sub,csrf,expires) VALUES(?,?,?,?,?)',await hash(raw),profile.email,profile.sub,csrf,now()+SESSION_TTL);
 await audit(env,profile.email,'login','session');
 return redirect('/',[cookie(COOKIE,raw,SESSION_TTL),cookie(STATE_COOKIE,'',0)]);
}
function derLength(n){if(n<128)return Uint8Array.of(n);const bytes=[];while(n){bytes.unshift(n&255);n>>>=8}return Uint8Array.of(128|bytes.length,...bytes)}
function concat(...a){const result=new Uint8Array(a.reduce((n,b)=>n+b.length,0));let i=0;for(const b of a){result.set(b,i);i+=b.length}return result}
function tlv(tag,bytes){return concat(Uint8Array.of(tag),derLength(bytes.length),bytes)}
function pkcs8(pem){
 const raw=unb64(pem.replace(/-----[^-]+-----/g,'').replace(/\s/g,''));
 if(pem.includes('BEGIN RSA PRIVATE KEY')){
  const algorithm=Uint8Array.of(0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00);
  return tlv(0x30,concat(Uint8Array.of(0x02,0x01,0x00),algorithm,tlv(0x04,raw)));
 }
 if(!pem.includes('BEGIN PRIVATE KEY'))reject(503,'GitHub App key is not configured correctly');
 return raw;
}
export function createWorker(fetcher=fetch){
 let cachedToken;
 async function gh(path,token,method='GET',data){
  const res=await fetcher('https://api.github.com'+path,{method,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'LyricOS-admin','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(18000)});
  if(!res.ok){const e=new HttpError(res.status===409||res.status===422?409:res.status===404?404:502,res.status===409||res.status===422?'GitHub revision conflict or rejected write. Reload and retry.':res.status===404?'Not found':'GitHub request failed');e.githubStatus=res.status;throw e}
  return res.json();
 }
 async function token(env){
  const k=env.GITHUB_APP_ID+':'+env.GITHUB_INSTALLATION_ID;
  if(cachedToken?.key===k&&cachedToken.exp>now()+90)return cachedToken.value;
  const key=await crypto.subtle.importKey('pkcs8',pkcs8(env.GITHUB_PRIVATE_KEY),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const h=encodeJSON({alg:'RS256',typ:'JWT'})+'.'+encodeJSON({iat:now()-60,exp:now()+540,iss:env.GITHUB_APP_ID});
  const jwt=h+'.'+url64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encoder.encode(h))));
  const t=await gh('/app/installations/'+env.GITHUB_INSTALLATION_ID+'/access_tokens',jwt,'POST',{repositories:['lyricos'],permissions:{contents:'write'}});
  const exp=Math.floor(Date.parse(t.expires_at)/1000);if(typeof t.token!=='string'||!Number.isFinite(exp)||exp<=now())reject(502,'GitHub App token unavailable');
  cachedToken={key:k,value:t.token,exp};return t.token;
 }
 const contents=p=>'/repos/'+REPO+'/contents/'+p;
 function decodeFile(f){if(f?.encoding!=='base64'||!isSHA(f.sha)||typeof f.content!=='string')reject(502,'Invalid repository file');return JSON.parse(decoder.decode(unb64(f.content.replace(/\s/g,''))))}
 async function loadSong(id,t){
  if(typeof id!=='string'||!ID.test(id))reject(400,'Invalid song ID');
  try{const f=await gh(contents(pathname(id))+'?ref='+BRANCH,t);return {song:decodeFile(f),sha:f.sha}}
  catch(e){if(e.githubStatus===404)return null;throw e}
 }
 async function tags(t){const f=await gh(contents('content/taxonomy/tags.json')+'?ref='+BRANCH,t);const data=decodeFile(f);if(!Array.isArray(data))reject(502,'Invalid taxonomy');return {data,sha:f.sha}}
 async function listSongs(t){
  // One GraphQL request, rather than one request per song on the free Worker tier.
  const result=await gh('/graphql',t,'POST',{query:'query { repository(owner:"KhVESVB",name:"lyricos"){ object(expression:"main:content/songs"){ ... on Tree { entries { name object { ... on Blob { text } } } } } } }'});
  const entries=result.data?.repository?.object?.entries;if(result.errors||!Array.isArray(entries))reject(502,'Unable to load song index');
  const songs=[];for(const e of entries){if(typeof e.name!=='string'||!e.name.endsWith('.json')||typeof e.object?.text!=='string')continue;try{const s=JSON.parse(e.object.text),id=e.name.slice(0,-5);if(s.id===id&&ID.test(id))songs.push({id,title:Object.values(s.translations||{})[0]?.title||s.originalTitle||id,status:s.status})}catch{}}
  return songs.sort((a,b)=>a.title.localeCompare(b.title));
 }
 async function users(req,env,s,p){
  requireAdmin(s);
  const primary=normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL);
  if(p==='/api/users'&&req.method==='GET')return reply(200,{users:(await all(env,'SELECT email,role,google_sub IS NOT NULL AS active FROM members ORDER BY email')).map(x=>({...x,owner:x.email===primary}))});
  if(p==='/api/users'&&req.method==='POST'){
   const d=await body(req),email=normalizedEmail(d.email);if(!emailOK(email)||!validRole(d.role))reject(400,'Valid Google email and role required');
   if(email===primary)reject(403,'Primary administrator cannot be modified');
   const action=d.action;if(action==='invite'){
    const created=await get(env,'INSERT INTO members(email,role,created_at) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING RETURNING email',email,d.role,now());if(!created)reject(409,'This email is already invited');
   }else if(action==='role'){
    const updated=await get(env,'UPDATE members SET role=? WHERE email=? RETURNING email',d.role,email);if(!updated)reject(404,'Invitation not found');
   }else reject(400,'Invalid action');
   await audit(env,s.email,action,email);return reply(200,{ok:true});
  }
  if(p==='/api/users/revoke'&&req.method==='POST'){
   const email=normalizedEmail((await body(req)).email);if(!emailOK(email))reject(400,'Invalid email');if(email===primary)reject(403,'Primary administrator cannot be removed');
   // D1 batch is atomic, so revoked members cannot reuse their previous sessions.
   await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE email=?').bind(email),env.DB.prepare('DELETE FROM members WHERE email=?').bind(email)]);
   await audit(env,s.email,'revoke',email);return reply(200,{ok:true});
  }
  return reply(404,{error:'Not found'});
 }
 return {
  async fetch(req,env){
   try{
    const u=new URL(req.url),p=u.pathname,method=req.method;
    if(p==='/health'&&method==='GET')return reply(configured(env)?200:503,{status:configured(env)?'configured':'setup-required'});
    if(!configured(env))return reply(503,{error:'LyricOS administrator service is not configured'});
    if(u.origin!==env.ADMIN_ORIGIN)reject(403,'Invalid host');
    if(method==='GET'&&['/','/editor.mjs','/style.css','/model.mjs'].includes(p)){
     const r=await env.ASSETS.fetch(new Request(new URL(p,env.ADMIN_ORIGIN),{method:'GET'}));const headers=new Headers(r.headers);for(const [k,v] of Object.entries(SECURITY))headers.set(k,v);return new Response(r.body,{status:r.status,headers});
    }
    if(method==='GET'&&p==='/login')return await login(req,env);
    if(method==='GET'&&p==='/google-callback')return await callback(req,env,fetcher);
    const s=await session(req,env);
    if(p==='/api/session'&&method==='GET')return reply(200,{local:false,provider:'google',role:s?.role||null,login:s?.email||null,csrf:s?.csrf||null,owner:s?.owner||false});
    if(p==='/api/categories'&&method==='GET')return reply(200,categories);
    if(!s)reject(401,'Sign in with an invited Google account');
    if(method==='POST')checkMutation(req,s,env);
    if(p==='/api/logout'&&method==='POST'){
      await run(env,'DELETE FROM sessions WHERE token_hash=?',s.digest);
      return reply(200,{ok:true},{'Set-Cookie':cookie(COOKIE,'',0)});
    }
    if(p.startsWith('/api/users'))return await users(req,env,s,p);
    if(!['GET','POST'].includes(method))reject(405,'Method not allowed');
    const t=await token(env);
    if(p==='/api/tags'&&method==='GET')return reply(200,(await tags(t)).data);
    if(p==='/api/songs'&&method==='GET')return reply(200,await listSongs(t));
    if(p.startsWith('/api/song/')&&method==='GET'){
     const d=await loadSong(p.slice('/api/song/'.length),t);return reply(d?200:404,d||{error:'Not found'});
    }
    if(p==='/api/tag'&&method==='POST'){
     let {id,uk,ro}=await body(req);
     if(typeof id!=='string'||!ID.test(id)||typeof uk!=='string'||typeof ro!=='string'||!uk.trim()||!ro.trim()||uk.length>100||ro.length>100)reject(400,'Invalid tag');
     const f=await tags(t),list=f.data;if(list.some(x=>x.id===id||x.uk.toLowerCase()===uk.trim().toLowerCase()||x.ro.toLowerCase()===ro.trim().toLowerCase()))reject(409,'Duplicate tag');
     list.push({id,uk:uk.trim(),ro:ro.trim()});
     if(!await session(req,env))reject(403,'Access was revoked');
     const d=await gh(contents('content/taxonomy/tags.json'),t,'PUT',{message:'LyricOS: add tag '+id,branch:BRANCH,sha:f.sha,content:b64(encoder.encode(JSON.stringify(list,null,2)+'\n'))});
     await audit(env,s.email,'tag',id,d.commit?.sha||null);return reply(200,list);
    }
    if(p==='/api/publish'&&method==='POST'){
     const {song,sha}=await body(req);if(!song||typeof song!=='object'||typeof song.id!=='string'||!ID.test(song.id)||(sha!=null&&!isSHA(sha)))reject(400,'Invalid song or revision');
     let errors;try{errors=validateSong(song,categories.map(x=>x.id));}catch{reject(400,'Malformed song')}
     if(errors.length)reject(400,errors.join('; ').slice(0,600));
     if(!['published','unpublished'].includes(song.status))reject(400,'Drafts must stay private; download locally');
     if(song.status==='unpublished'&&s.role!=='admin')reject(403,'Administrator required to unpublish');
     const known=(await tags(t)).data;
     if((song.tags||[]).some(x=>!known.some(k=>k.id===x)))reject(400,'Unknown tag');
     const old=await loadSong(song.id,t);if((old?.sha||null)!==(sha||null))reject(409,'Revision conflict: reload song before publishing');
     if(old&&old.song.slug!==song.slug)reject(400,'Existing song slug is immutable');
     if(!old&&song.status!=='published')reject(400,'Only existing songs can be unpublished');
     song.dateAdded=old?.song.dateAdded||new Date().toISOString().slice(0,10);
     // Re-check the current session/role immediately before the irreversible repository write.
     const active=await session(req,env);if(!active||(song.status==='unpublished'&&active.role!=='admin'))reject(403,'Access was revoked');
     const commit=await gh(contents(pathname(song.id)),t,'PUT',{message:'LyricOS: '+(song.status==='unpublished'?'unpublish ':'publish ')+song.id,branch:BRANCH,content:b64(encoder.encode(JSON.stringify(song,null,2)+'\n')),...(old?{sha:old.sha}:{})});
     const logged=await audit(env,s.email,song.status==='published'?'publish':'unpublish',song.id,commit.commit.sha);
     return reply(200,{sha:commit.content.sha,commit:commit.commit.sha,status:'committed-not-deployed',auditLogged:logged});
    }
    if(p==='/api/delete'&&method==='POST'){
     requireAdmin(s);const {id,sha}=await body(req);if(typeof id!=='string'||!ID.test(id)||!isSHA(sha))reject(400,'Invalid ID or revision');
     const old=await loadSong(id,t);if(old?.sha!==sha)reject(409,'Revision conflict');
     const active=await session(req,env);if(active?.role!=='admin')reject(403,'Administrator required');
     const d=await gh(contents(pathname(id)),t,'DELETE',{branch:BRANCH,sha,message:'LyricOS: delete '+id});
     const logged=await audit(env,s.email,'delete',id,d.commit.sha);return reply(200,{commit:d.commit.sha,auditLogged:logged});
    }
    return reply(404,{error:'Not found'});
   }catch(e){
    if(e instanceof HttpError)return reply(e.status,{error:e.message});
    console.error('LyricOS request failed',e?.name||'Error');return reply(500,{error:'Unexpected service error'});
   }
  }
 };
}
export default createWorker();
