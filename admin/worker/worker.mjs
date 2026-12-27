import {managerList,managerAction,AccountError,capacity as accountCapacity} from '../../accounts/store.mjs';
// LyricOS online administration. Cloudflare Worker + D1. No credentials in source.
import {validateSong,ID} from '../../lib/model.mjs';
const REPO='KhVESVB/lyricos', BRANCH='main';
const MAX_BODY=512000;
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
const hash=async x=>url64(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(x))));
const now=()=>Math.floor(Date.now()/1000);
const pathname=id=>'content/songs/'+id+'.json';
// Existing D1 installations store manager membership as 'admin'. Only the
// configured bootstrap owner has the effective administrator role.
const validStoredRole=x=>x==='admin'||x==='editor';
const effectiveRole=(role,owner)=>owner?'admin':role==='admin'?'moderator':'editor';
const isManager=s=>s?.role==='admin'||s?.role==='moderator';
class HttpError extends Error {constructor(status,message){super(message);this.status=status}}
const reject=(status,message)=>{throw new HttpError(status,message)};
const SECURITY={
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
 'X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
 'X-Robots-Tag':'noindex, nofollow','Strict-Transport-Security':'max-age=31536000'
};
const reply=(status,value,headers={})=>new Response(JSON.stringify(value),{status,headers:{...SECURITY,'Content-Type':'application/json; charset=utf-8',...headers}});
const validTeam=x=>typeof x==='string'&&/^https:\/\/[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/.test(x);
function configured(env){
 try{const u=new URL(env.ADMIN_ORIGIN);return u.protocol==='https:'&&u.origin===env.ADMIN_ORIGIN&&env.DB&&env.ASSETS&&emailOK(normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL))&&
  validTeam(env.ACCESS_TEAM_DOMAIN)&&/^[a-f0-9]{64}$/.test(env.ACCESS_AUD||'')&&
  [env.GITHUB_APP_ID,env.GITHUB_INSTALLATION_ID,env.GITHUB_PRIVATE_KEY].every(x=>typeof x==='string'&&x.trim())&&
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
// The existing D1 schema's google_sub column is retained for compatibility
// with the already initialized database; it now stores the Access subject.
async function session(profile,env,{bootstrap=false}={}){
 if(!profile||profile.exp<=now())return null;
 const owner=profile.email===normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL);
 if(owner&&bootstrap)await run(env,'INSERT INTO members(email,role,created_at) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING',profile.email,'admin',profile.iat);
 if(bootstrap){
  const bound=await get(env,'UPDATE members SET google_sub=? WHERE email=? AND google_sub IS NULL AND created_at<=? RETURNING role',profile.sub,profile.email,profile.iat);
  if(bound)await audit(env,profile.email,'activate-invitation',profile.email);
 }
 const row=await get(env,'SELECT email,role FROM members WHERE email=? AND google_sub=? AND created_at<=?',profile.email,profile.sub,profile.iat);
 return row&&validStoredRole(row.role)?{...row,role:effectiveRole(row.role,owner),csrf:profile.csrf,owner}:null;
}
function requireManager(s){if(!isManager(s))reject(403,'Administrator or moderator required')}
function checkMutation(req,s,env){
 if(cleanOrigin(req)!==env.ADMIN_ORIGIN||req.headers.get('X-LyricOS-CSRF')!==s.csrf)reject(403,'Invalid request origin or CSRF token')
}
// Access sends the application JWT after authenticating the email OTP at the edge.
// Never trust the plain email header or a token from another Access application.
export async function verifyAccessToken(token,env,fetcher=fetch,keyCache=new Map()){
 if(!validTeam(env.ACCESS_TEAM_DOMAIN)||typeof token!=='string'||token.length>16000)reject(403,'Invalid email sign-in');
 const parts=token.split('.');
 if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p)))reject(403,'Invalid email sign-in');
 let header,claims;try{header=JSON.parse(decoder.decode(fromUrl64(parts[0])));claims=JSON.parse(decoder.decode(fromUrl64(parts[1])))}catch{reject(403,'Invalid email sign-in')}
 if(!header||header.alg!=='RS256'||typeof header.kid!=='string'||!claims)reject(403,'Invalid Access signing algorithm');
 const t=now(),aud=Array.isArray(claims.aud)?claims.aud:[claims.aud],email=normalizedEmail(claims.email);
 if(claims.iss!==env.ACCESS_TEAM_DOMAIN||claims.type!=='app'||!aud.includes(env.ACCESS_AUD)||!Number.isFinite(claims.exp)||claims.exp<=t||
  !Number.isFinite(claims.iat)||claims.iat>t+60||claims.iat>=claims.exp||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>t))||
  !isSub(claims.sub)||!emailOK(email)||claims.common_name)reject(403,'Invalid or expired email identity');
 let cached=keyCache.get(env.ACCESS_TEAM_DOMAIN);
 if(!cached||cached.exp<=t){
  const response=await fetcher(env.ACCESS_TEAM_DOMAIN+'/cdn-cgi/access/certs',{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)reject(502,'Access signing keys unavailable');
  const keys=(await response.json()).keys;if(!Array.isArray(keys))reject(502,'Access signing keys unavailable');
  cached={keys,exp:t+300};keyCache.set(env.ACCESS_TEAM_DOMAIN,cached);
 }
 const jwk=cached.keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
 if(!jwk)reject(403,'Unrecognized Access signing key');
 let valid=false;try{
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  valid=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,fromUrl64(parts[2]),encoder.encode(parts[0]+'.'+parts[1]));
 }catch{}
 if(!valid)reject(403,'Invalid Access signature');
 return {email,sub:claims.sub,iat:claims.iat,exp:claims.exp,csrf:await hash('lyricos-access-csrf:'+token)};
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
 let cachedToken;const keyCache=new Map();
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
 // Repository snapshots and atomic multi-file commits. Every write is scoped to
 // known content paths, uses the current branch parent and is non-force.
 async function taxonomy(kind,t,ref=BRANCH){
  if(!['categories','tags'].includes(kind))reject(400,'Invalid taxonomy');
  const f=await gh(contents('content/taxonomy/'+kind+'.json')+'?ref='+ref,t);
  const data=decodeFile(f);if(!Array.isArray(data))reject(502,'Invalid taxonomy');return {data,sha:f.sha};
 }
 async function tags(t){return taxonomy('tags',t)}
 async function songRecords(t,ref=BRANCH){
  const result=await gh('/graphql',t,'POST',{query:'query($expr:String!) { repository(owner:"KhVESVB",name:"lyricos"){ object(expression:$expr){ ... on Tree { entries { name oid object { ... on Blob { text } } } } } } }',variables:{expr:ref+':content/songs'}});
  const entries=result.data?.repository?.object?.entries;if(result.errors||!Array.isArray(entries))reject(502,'Unable to load song index');
  const songs=[];for(const e of entries){if(typeof e.name!=='string'||!e.name.endsWith('.json'))continue;
   try{const song=JSON.parse(e.object.text),id=e.name.slice(0,-5);if(song.id!==id||!ID.test(id))throw Error();songs.push({song,sha:e.oid})}catch{reject(502,'Invalid song record in repository')}
  }return songs;
 }
 function summary({song:s,sha}){
  const translations=s.translations||{},titles=Object.fromEntries(Object.entries(translations).map(([l,v])=>[l,v.title]));
  return {id:s.id,sha,title:Object.values(titles)[0]||s.originalTitle||s.id,titles,languages:Object.keys(titles),status:s.status,slug:s.slug,dateAdded:s.dateAdded,categories:s.categories||[],tags:s.tags||[],authors:s.authors||[],hasChords:Object.values(translations).some(v=>Object.values(v.music?.charts||{}).some(lines=>lines.length>0))};
 }
 async function listSongs(t){return (await songRecords(t)).map(summary).sort((a,b)=>a.title.localeCompare(b.title))}
 async function snapshot(t){
  const root='/repos/'+REPO+'/git',head=await gh(root+'/ref/heads/'+BRANCH,t),parent=head.object?.sha;
  if(!isSHA(parent))reject(502,'Invalid repository head');
  const commit=await gh(root+'/commits/'+parent,t),tree=commit.tree?.sha;
  if(!isSHA(tree))reject(502,'Invalid repository tree');
  const [cat,tag,records]=await Promise.all([taxonomy('categories',t,parent),taxonomy('tags',t,parent),songRecords(t,parent)]);
  return {root,parent,tree,categories:cat.data,tags:tag.data,records};
 }
 const json=x=>JSON.stringify(x,null,2)+'\n';
 const entry=(path,content)=>({path,mode:'100644',type:'blob',content:json(content)});
 function validateRecord(song,cat,tag){
  let errors;try{errors=validateSong(song,cat.map(x=>x.id))}catch{reject(400,'Malformed song')}
  if(errors.length)reject(400,errors.join('; ').slice(0,600));
  if((song.tags||[]).some(x=>!tag.some(k=>k.id===x)))reject(400,'Unknown tag');
 }
 async function commitFiles(snap,entries,message,t,env,profile,admin=false){
  if(!entries.length)reject(400,'No changes to publish');
  const active=await session(profile,env);if(!active||(admin&&!isManager(active)))reject(403,'Access was revoked or administrator/moderator required');
  const tree=await gh(snap.root+'/trees',t,'POST',{base_tree:snap.tree,tree:entries});
  const commit=await gh(snap.root+'/commits',t,'POST',{message,tree:tree.sha,parents:[snap.parent]});
  if(!isSHA(commit.sha))reject(502,'Invalid GitHub commit');
  const current=await session(profile,env);if(!current||(admin&&!isManager(current)))reject(403,'Access was revoked or administrator/moderator required');
  await gh(snap.root+'/refs/heads/'+BRANCH,t,'PATCH',{sha:commit.sha,force:false});
  return commit.sha;
 }
 async function classify(req,env,s,profile,t){
  const d=await body(req),items=d.items,kind=d.kind;
  if(!Array.isArray(items)||!items.length||items.length>250||!['categories','tags'].includes(kind)||!['add','remove'].includes(d.action)||!ID.test(d.id||''))reject(400,'Invalid bulk assignment');
  const snap=await snapshot(t);if(!snap[kind].some(x=>x.id===d.id))reject(400,'Unknown classification');
  const entries=[],seen=new Set();
  for(const item of items){if(!item||!ID.test(item.id||'')||!isSHA(item.sha)||seen.has(item.id))reject(400,'Invalid song revision');seen.add(item.id);
   const old=snap.records.find(x=>x.song.id===item.id);if(!old||old.sha!==item.sha)reject(409,'Song revision conflict; refresh the song list');
   const song=old.song;const values=song[kind]||[];const updated=d.action==='add'?[...new Set([...values,d.id])]:values.filter(v=>v!==d.id);
   if(JSON.stringify(values)===JSON.stringify(updated))continue;song[kind]=updated;
   validateRecord(song,snap.categories,snap.tags);entries.push(entry(pathname(song.id),song));
  }
  const commit=await commitFiles(snap,entries,'LyricOS: bulk '+kind+' '+d.action,t,env,profile);
  const logged=await audit(env,s.email,'bulk-classify',kind+':'+d.id+' ('+entries.length+')',commit);
  return reply(200,{commit,count:entries.length,auditLogged:logged,status:'committed-not-deployed'});
 }
 async function manageTaxonomy(req,env,s,profile,t){
  requireManager(s);const d=await body(req),kind=d.kind;
  if(!['categories','tags'].includes(kind)||!['create','rename','delete','merge'].includes(d.action)||typeof d.id!=='string'||!ID.test(d.id))reject(400,'Invalid taxonomy action');
  const snap=await snapshot(t);let list=snap[kind],old=list.find(x=>x.id===d.id),entries=[];
  if(d.action==='create'||d.action==='rename'){
   const {uk,ro}=d;if(typeof uk!=='string'||typeof ro!=='string'||!uk.trim()||!ro.trim()||uk.length>100||ro.length>100)reject(400,'Both translated names required');
   if(list.some(x=>x.id!==d.id&&(x.uk.toLowerCase()===uk.trim().toLowerCase()||x.ro.toLowerCase()===ro.trim().toLowerCase())))reject(409,'Duplicate name');
   if(d.action==='create'){if(old)reject(409,'Duplicate ID');list.push({id:d.id,uk:uk.trim(),ro:ro.trim(),...(kind==='categories'?{group:'other'}:{})})}
   else{if(!old)reject(404,'Classification not found');Object.assign(old,{uk:uk.trim(),ro:ro.trim()})}
  }else{
   if(!old)reject(404,'Classification not found');
   if(d.action==='merge'&&(d.target===d.id||!list.some(x=>x.id===d.target)))reject(400,'Choose another existing classification');
   list=list.filter(x=>x.id!==d.id);snap[kind]=list;
   for(const {song} of snap.records){if(!(song[kind]||[]).includes(d.id))continue;
    song[kind]=[...new Set(song[kind].flatMap(x=>x===d.id?(d.action==='merge'?[d.target]:[]):[x]))];
    validateRecord(song,snap.categories,snap.tags);entries.push(entry(pathname(song.id),song));
   }
  }
  entries.push(entry('content/taxonomy/'+kind+'.json',list));
  const commit=await commitFiles(snap,entries,'LyricOS: '+d.action+' '+kind+' '+d.id,t,env,profile,true);
  const logged=await audit(env,s.email,'taxonomy-'+d.action,kind+':'+d.id,commit);
  return reply(200,{commit,count:entries.length-1,auditLogged:logged,status:'committed-not-deployed'});
 }
 async function bulkPublish(req,env,s,profile,t){
  const {songs}=await body(req);if(!Array.isArray(songs)||!songs.length||songs.length>30)reject(400,'Choose 1–30 new songs');
  const snap=await snapshot(t),seen=new Set(snap.records.map(x=>x.song.id)),entries=[];
  for(const song of songs){
   if(!song||typeof song.id!=='string'||!ID.test(song.id)||seen.has(song.id)||song.status!=='published')reject(409,'Duplicate song ID or invalid publication status');seen.add(song.id);
   validateRecord(song,snap.categories,snap.tags);song.dateAdded=new Date().toISOString().slice(0,10);entries.push(entry(pathname(song.id),song));
  }
  const commit=await commitFiles(snap,entries,'LyricOS: import '+entries.length+' songs',t,env,profile);
  const logged=await audit(env,s.email,'bulk-publish',String(entries.length),commit);
  return reply(200,{commit,count:entries.length,auditLogged:logged,status:'committed-not-deployed'});
 }
 // Private workspace data lives only in D1. Idempotent schema initialization
 // works with the existing database without requiring a new binding or secrets.
 let workspaceSchema;
 async function ensureWorkspace(env){
  if(!workspaceSchema)workspaceSchema=(async()=>{
   await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS workspace_drafts (owner TEXT NOT NULL, song_id TEXT NOT NULL, payload TEXT NOT NULL, title TEXT NOT NULL, revision TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner,song_id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS workspace_reviews (id TEXT PRIMARY KEY, owner TEXT NOT NULL, song_id TEXT NOT NULL, payload TEXT NOT NULL, base_sha TEXT, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status IN ('pending','processing','approved','returned')), feedback TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, decision_by TEXT, commit_sha TEXT)"),
    env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS workspace_review_pending ON workspace_reviews(owner,song_id) WHERE status IN ('pending','processing')"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS workspace_review_order ON workspace_reviews(owner,updated_at)")
   ]);
  })().catch(e=>{workspaceSchema=null;throw e});
  await workspaceSchema;
 }
 const titleOf=s=>String(Object.values(s.translations||{})[0]?.title||s.originalTitle||s.id).slice(0,300);
 const validId=x=>typeof x==='string'&&ID.test(x),revisionOK=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
 function draftShape(song){
  // Drafts may be unfinished, but must be safe for the editor to reopen.
  if(!song||typeof song!=='object'||Array.isArray(song)||!validId(song.id)||!validId(song.slug)||song.schemaVersion!==1||
  !song.translations||typeof song.translations!=='object'||Array.isArray(song.translations)||
  !Object.keys(song.translations).length||Object.keys(song.translations).some(l=>!['uk','ro','ru'].includes(l))||
  !Array.isArray(song.categories)||!Array.isArray(song.tags)||Object.values(song.translations).some(t=>!t||typeof t!=='object'||typeof t.title!=='string'||!Array.isArray(t.sections)||!Array.isArray(t.defaultOrder)||t.sections.some(v=>!v||!validId(v.id)||!Array.isArray(v.lines)||v.lines.some(l=>typeof l!=='string'))||
    ['alternativeTitles','translators'].some(k=>t[k]!=null&&(!Array.isArray(t[k])||t[k].some(v=>typeof v!=='string')))||
    (t.music!=null&&(typeof t.music!=='object'||Array.isArray(t.music)||(t.music.externalLinks!=null&&(!Array.isArray(t.music.externalLinks)||t.music.externalLinks.some(v=>typeof v!=='string')))))||
    Object.values(t.music?.charts||{}).some(v=>!Array.isArray(v)||v.some(l=>typeof l!=='string')))||
  ['authors','composers','scripture','categories','tags'].some(k=>song[k]!=null&&(!Array.isArray(song[k])||song[k].some(v=>typeof v!=='string'))))
   reject(400,'Invalid draft structure');
 }
 function checkRevision(song,sha,snap){
  const old=snap.records.find(r=>r.song.id===song.id);
  if((old?.sha||null)!==(sha||null))reject(409,'Revision conflict: reload the latest song before publishing or submitting');
  if(old&&old.song.slug!==song.slug)reject(400,'Existing song slug is immutable');
  return old;
 }
 async function publishRecord(song,sha,env,s,profile,t){
  if(!song||typeof song!=='object'||!validId(song.id)||(sha!=null&&!isSHA(sha)))reject(400,'Invalid song or revision');
  if(!['published','unpublished'].includes(song.status))reject(400,'Drafts must stay private');
  if(song.status==='unpublished')requireManager(s);
  const snap=await snapshot(t);validateRecord(song,snap.categories,snap.tags);
  const old=checkRevision(song,sha,snap);
  if(!old&&song.status!=='published')reject(400,'Only existing songs can be unpublished');
  song.dateAdded=old?.song.dateAdded||new Date().toISOString().slice(0,10);
  const commit=await commitFiles(snap,[entry(pathname(song.id),song)],'LyricOS: '+(song.status==='unpublished'?'unpublish ':'publish ')+song.id,t,env,profile,song.status==='unpublished'||isManager(s));
  const content=encoder.encode(json(song)),blob=concat(encoder.encode('blob '+content.length+'\0'),content);
  const revision=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',blob)),v=>v.toString(16).padStart(2,'0')).join('');
  const logged=await audit(env,s.email,song.status==='published'?'publish':'unpublish',song.id,commit);
  return {sha:revision,commit,status:'committed-not-deployed',auditLogged:logged};
 }
 async function workspace(req,env,s,profile,p){
  await ensureWorkspace(env);
  const m=req.method;
  if(p==='/api/workspace/recent'&&m==='GET'){
   const recent=await all(env,"SELECT target AS id,MAX(at) AS at FROM audit WHERE actor=? AND action IN ('publish','unpublish','review-approved') GROUP BY target ORDER BY at DESC LIMIT 12",s.email);
   return reply(200,recent);
  }
  if(p==='/api/workspace/drafts'&&m==='GET')return reply(200,await all(env,'SELECT song_id AS id,title,revision,updated_at FROM workspace_drafts WHERE owner=? ORDER BY updated_at DESC',s.email));
  if(p.startsWith('/api/workspace/draft/')&&m==='GET'){
   const id=p.slice('/api/workspace/draft/'.length);if(!validId(id))reject(400,'Invalid draft ID');
   const row=await get(env,'SELECT payload,revision,updated_at FROM workspace_drafts WHERE owner=? AND song_id=?',s.email,id);
   return reply(row?200:404,row?{...JSON.parse(row.payload),revision:row.revision,updated_at:row.updated_at}:{error:'Draft not found'});
  }
  if(p==='/api/workspace/draft'&&m==='POST'){
   const d=await body(req),{song,sha,lang,revision}=d;draftShape(song);
   if((sha!=null&&!isSHA(sha))||!['uk','ro','ru'].includes(lang)||(revision!=null&&!revisionOK(revision)))reject(400,'Invalid draft revision');
   const payload=JSON.stringify({song,sha:sha||null,lang,wizard:Boolean(d.wizard),step:Math.min(4,Math.max(0,Number.isInteger(d.step)?d.step:0))});
   if(encoder.encode(payload).length>250000)reject(413,'Draft too large; download JSON');
   const next=crypto.randomUUID(),at=now(),title=titleOf(song);
   if(!await session(profile,env))reject(403,'Access was revoked');
   let row;
   if(revision)row=await get(env,'UPDATE workspace_drafts SET payload=?,title=?,revision=?,updated_at=? WHERE owner=? AND song_id=? AND revision=? RETURNING revision,updated_at',payload,title,next,at,s.email,song.id,revision);
   else row=await get(env,'INSERT INTO workspace_drafts(owner,song_id,payload,title,revision,updated_at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM workspace_drafts WHERE owner=?)<50 ON CONFLICT(owner,song_id) DO NOTHING RETURNING revision,updated_at',s.email,song.id,payload,title,next,at,s.email);
   if(!row)reject(409,'Draft changed on another device or draft limit reached. Keep your local changes, reopen the cloud copy, or download JSON.');
   return reply(200,row);
  }
  if(p==='/api/workspace/draft/delete'&&m==='POST'){
   const d=await body(req);if(!validId(d.id)||!revisionOK(d.revision))reject(400,'Invalid draft revision');
   if(!await session(profile,env))reject(403,'Access was revoked');
   const row=await get(env,'DELETE FROM workspace_drafts WHERE owner=? AND song_id=? AND revision=? RETURNING song_id',s.email,d.id,d.revision);
   if(!row)reject(409,'Draft not found or changed on another device');return reply(200,{ok:true});
  }
  if(p==='/api/workspace/reviews'&&m==='GET'){
   const columns='id,owner,song_id,title,note,status,feedback,created_at,updated_at,decision_by,commit_sha';
   const rows=isManager(s)&&new URL(req.url).searchParams.get('all')==='1'?await all(env,'SELECT '+columns+' FROM workspace_reviews ORDER BY CASE status WHEN \'pending\' THEN 0 WHEN \'processing\' THEN 1 ELSE 2 END,updated_at DESC LIMIT 100'):await all(env,'SELECT '+columns+' FROM workspace_reviews WHERE owner=? ORDER BY updated_at DESC LIMIT 100',s.email);
   return reply(200,rows);
  }
  if(p.startsWith('/api/workspace/review/')&&m==='GET'){
   const id=p.slice('/api/workspace/review/'.length);if(!revisionOK(id))reject(400,'Invalid review ID');
   const row=await get(env,'SELECT * FROM workspace_reviews WHERE id=?',id);if(!row||(!isManager(s)&&row.owner!==s.email))reject(404,'Review not found');
   const {payload,base_sha,...meta}=row;return reply(200,{...meta,song:JSON.parse(payload),sha:base_sha});
  }
  if(p==='/api/workspace/review/submit'&&m==='POST'){
   const {song,sha,note=''}=await body(req);draftShape(song);
   if((sha!=null&&!isSHA(sha))||typeof note!=='string'||note.length>2000)reject(400,'Invalid review');
   song.status='published';const payload=JSON.stringify(song);if(encoder.encode(payload).length>250000)reject(413,'Review too large');
   const t=await token(env),snap=await snapshot(t);validateRecord(song,snap.categories,snap.tags);checkRevision(song,sha,snap);
   if(!await session(profile,env))reject(403,'Access was revoked');
   const id=crypto.randomUUID(),at=now();
   const row=await get(env,"INSERT INTO workspace_reviews(id,owner,song_id,payload,base_sha,title,note,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM workspace_reviews WHERE owner=? AND status IN ('pending','processing'))<30 ON CONFLICT DO NOTHING RETURNING id",id,s.email,song.id,payload,sha||null,titleOf(song),note,at,at,s.email);
   if(!row)reject(409,'A review for this song is already pending or review limit reached');
   await audit(env,s.email,'review-submit',song.id);return reply(200,{id,status:'pending'});
  }
  if(p==='/api/workspace/review/decision'&&m==='POST'){
   requireManager(s);const {id,action,feedback=''}=await body(req);
   if(!revisionOK(id)||!['approve','return'].includes(action)||typeof feedback!=='string'||feedback.length>2000||(action==='return'&&!feedback.trim()))reject(400,'Invalid review decision; returned reviews need feedback');
   requireManager(await session(profile,env));
   if(action==='return'){
    const row=await get(env,"UPDATE workspace_reviews SET status='returned',feedback=?,decision_by=?,updated_at=? WHERE id=? AND (status='pending' OR (status='processing' AND updated_at<?)) RETURNING song_id",feedback.trim(),s.email,now(),id,now()-300);
    if(!row)reject(409,'Review already decided or is currently being published');await audit(env,s.email,'review-return',row.song_id);return reply(200,{status:'returned'});
   }
   const row=await get(env,"UPDATE workspace_reviews SET status='processing',updated_at=?,decision_by=? WHERE id=? AND status='pending' RETURNING owner,song_id,payload,base_sha",now(),s.email,id);
   if(!row)reject(409,'Review already decided or is currently being published');
   let done=false;
   try{
    const t=await token(env),song=JSON.parse(row.payload),result=await publishRecord(song,row.base_sha,env,s,profile,t);done=true;
    try{await run(env,"UPDATE workspace_reviews SET status='approved',feedback=?,commit_sha=?,updated_at=? WHERE id=? AND status='processing'",feedback.trim(),result.commit,now(),id);await audit(env,row.owner,'review-approved',row.song_id,result.commit);await audit(env,s.email,'review-decision:approved',row.song_id,result.commit)}
    catch{return reply(200,{...result,status:'approved',reviewTrackingWarning:true})}
    return reply(200,{...result,status:'approved'});
   }catch(e){
    if(!done)try{await run(env,"UPDATE workspace_reviews SET status='pending',decision_by=NULL,updated_at=? WHERE id=? AND status='processing'",now(),id)}catch{}
    throw e;
   }
  }
  return reply(404,{error:'Not found'});
 }
 async function users(req,env,s,profile,p){
  requireManager(s);
  const primary=normalizedEmail(env.BOOTSTRAP_ADMIN_EMAIL);
  if(p==='/api/users'&&req.method==='GET')return reply(200,{users:(await all(env,'SELECT email,role,google_sub IS NOT NULL AS active FROM members ORDER BY email')).map(x=>({...x,role:effectiveRole(x.role,x.email===primary),owner:x.email===primary}))});
  if(p==='/api/users'&&req.method==='POST'){
   const d=await body(req),email=normalizedEmail(d.email),action=d.action;
   if(!emailOK(email)||!['invite','role'].includes(action))reject(400,'Valid email and action required');
   if(email===primary||d.role==='admin')reject(403,'Only the configured owner can be administrator');
   if(!['moderator','editor'].includes(d.role))reject(400,'Valid role required');
   if(!s.owner&&(d.role!=='editor'||action!=='invite'))reject(403,'Only the administrator can appoint or change moderators');
   const current=await session(profile,env);requireManager(current);
   if(!current.owner&&d.role!=='editor')reject(403,'Administrator required');
   const stored=d.role==='moderator'?'admin':'editor';
   if(action==='invite'){
    const created=await get(env,"INSERT INTO members(email,role,created_at) SELECT ?,?,? WHERE (?=1 OR EXISTS(SELECT 1 FROM members WHERE email=? AND google_sub=? AND role='admin')) ON CONFLICT(email) DO NOTHING RETURNING email",email,stored,now(),s.owner?1:0,s.email,profile.sub);
    if(!created){requireManager(await session(profile,env));reject(409,'This email is already invited')}
   }else{
    if(!current.owner)reject(403,'Administrator required');
    const updated=await get(env,'UPDATE members SET role=? WHERE email=? RETURNING email',stored,email);if(!updated)reject(404,'Invitation not found');
   }
   await audit(env,s.email,action+':'+d.role,email);return reply(200,{ok:true});
  }
  if(p==='/api/users/revoke'&&req.method==='POST'){
   const email=normalizedEmail((await body(req)).email);if(!emailOK(email))reject(400,'Invalid email');if(email===primary)reject(403,'Primary administrator cannot be removed');
   requireManager(await session(profile,env));
   const removed=await get(env,"DELETE FROM members WHERE email=? AND (?=1 OR (role='editor' AND EXISTS(SELECT 1 FROM members AS actor WHERE actor.email=? AND actor.google_sub=? AND actor.role='admin'))) RETURNING email",email,s.owner?1:0,s.email,profile.sub);
   if(!removed)reject(s.owner?404:403,s.owner?'Invitation not found':'Moderators may only revoke editors');
   // Membership removal immediately denies all protected access. The legacy
   // sessions table has an ON DELETE CASCADE foreign key and is not used for authentication.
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
    if(method==='GET'&&['/','/editor','/editor/','/editor.mjs','/style.css','/admin.css','/model.mjs','/editor-utils.mjs'].includes(p)){
     const r=await env.ASSETS.fetch(new Request(new URL(p==='/editor'||p==='/editor/'?'/':p,env.ADMIN_ORIGIN),{method:'GET'}));const headers=new Headers(r.headers);for(const [k,v] of Object.entries(SECURITY))headers.set(k,v);return new Response(r.body,{status:r.status,headers});
    }
    const assertion=req.headers.get('Cf-Access-Jwt-Assertion');
    const profile=assertion?await verifyAccessToken(assertion,env,fetcher,keyCache):null;
    const s=await session(profile,env,{bootstrap:p==='/api/session'&&method==='GET'});
    if(p==='/api/session'&&method==='GET')return reply(200,{local:false,provider:'email',role:s?.role||null,login:s?.email||null,csrf:s?.csrf||null,owner:s?.owner||false});
    if(!s)reject(401,'Sign in with an invited email address');
    if(method==='POST')checkMutation(req,s,env);
    if(p==='/api/logout'&&method==='POST'){
      await audit(env,s.email,'logout','access');
      return reply(200,{ok:true});
    }
    if(p==='/api/registered-users'){
     requireManager(s);
     if(!env.ACCOUNTS)reject(503,'Registered user database not configured');
     if(method==='GET')return reply(200,{users:await managerList(env.ACCOUNTS),capacity:await accountCapacity(env.ACCOUNTS)});
     if(method==='POST'){const d=await body(req);await managerAction(env.ACCOUNTS,d.id,d.action,s.email);await audit(env,s.email,'registered-user-'+d.action,d.id);return reply(200,{ok:true})}
     reject(405,'Method not allowed');
    }
    if(p.startsWith('/api/users'))return await users(req,env,s,profile,p);
    if(p.startsWith('/api/workspace/'))return await workspace(req,env,s,profile,p);
    if(!['GET','POST'].includes(method))reject(405,'Method not allowed');
    const t=await token(env);
    if(p==='/api/categories'&&method==='GET')return reply(200,(await taxonomy('categories',t)).data);
    if(p==='/api/activity'&&method==='GET'){requireManager(s);return reply(200,await all(env,'SELECT at,actor,action,target,commit_sha FROM audit ORDER BY id DESC LIMIT 100'))}
    if(p==='/api/taxonomy'&&method==='POST')return await manageTaxonomy(req,env,s,profile,t);
    if(p==='/api/classify'&&method==='POST')return await classify(req,env,s,profile,t);
    if(p==='/api/bulk-publish'&&method==='POST')return await bulkPublish(req,env,s,profile,t);
    if(p==='/api/tags'&&method==='GET')return reply(200,(await tags(t)).data);
    if(p==='/api/songs'&&method==='GET')return reply(200,await listSongs(t));
    if(p.startsWith('/api/song/')&&method==='GET'){
     const d=await loadSong(p.slice('/api/song/'.length),t);return reply(d?200:404,d||{error:'Not found'});
    }
    // All taxonomy writes share the same revision-checked endpoint.
    if(p==='/api/tag'&&method==='POST')reject(410,'Refresh the editor and use taxonomy management');
    if(p==='/api/publish'&&method==='POST'){
     const {song,sha}=await body(req);return reply(200,await publishRecord(song,sha,env,s,profile,t));
    }
    if(p==='/api/delete'&&method==='POST'){
     requireManager(s);const {id,sha}=await body(req);if(typeof id!=='string'||!ID.test(id)||!isSHA(sha))reject(400,'Invalid ID or revision');
     const snap=await snapshot(t),old=snap.records.find(x=>x.song.id===id);if(old?.sha!==sha)reject(409,'Revision conflict');
     const commit=await commitFiles(snap,[{path:pathname(id),mode:'100644',type:'blob',sha:null}],'LyricOS: delete '+id,t,env,profile,true);
     const logged=await audit(env,s.email,'delete',id,commit);return reply(200,{commit,auditLogged:logged});
    }
    return reply(404,{error:'Not found'});
   }catch(e){
    if(e instanceof HttpError||e instanceof AccountError)return reply(e.status,{error:e.message});
    console.error('LyricOS request failed',e?.name||'Error');return reply(500,{error:'Unexpected service error'});
   }
  }
 };
}
export default createWorker();
