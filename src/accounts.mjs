// Local private state is namespaced to one verified account, never to a visitor.
import {POPULARITY_API,validRankingYear,rankingYear} from './popularity.mjs';
const LOGIN='https://lyricos-login.scet-35c.workers.dev', KEY='lyricos-account-v1', FLOW='lyricos-login-flow-v1';
const rnd=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const empty=()=>({favs:[],collections:[],recentSongs:[]});
const clone=x=>structuredClone(x);
export const activeAccount=(account,now=Date.now())=>!!(account?.profile?.status==='active'&&account.profile.expires*1000>now&&account.verifiedAt+7*86400000>now&&account.token);
export function replay(state,ops){
 const next=clone(state||empty());
 for(const op of ops){
  if(op.type==='fav')next.favs=op.value?[...new Set([...next.favs,op.id])]:next.favs.filter(x=>x!==op.id);
  if(op.type==='collection-remove')next.collections=next.collections.filter(x=>x.id!==op.id);
  if(op.type==='collection-put'){const i=next.collections.findIndex(c=>c.id===op.value.id);if(i<0)next.collections.push(clone(op.value));else next.collections[i]=clone(op.value)}
  if(op.type==='recent')next.recentSongs=[op.id,...next.recentSongs.filter(x=>x!==op.id)].slice(0,20);
  if(op.type==='recent-clear')next.recentSongs=[];
 }
 return next;
}
export function diff(before,after,makeId=()=>crypto.randomUUID()){
 const ops=[],add=(type,details={})=>ops.push({opId:makeId(),type,...details});
 for(const id of new Set([...before.favs,...after.favs]))if(before.favs.includes(id)!==after.favs.includes(id))add('fav',{id,value:after.favs.includes(id)});
 for(const c of before.collections)if(!after.collections.some(x=>x.id===c.id))add('collection-remove',{id:c.id});
 for(const c of after.collections)if(JSON.stringify(before.collections.find(x=>x.id===c.id))!==JSON.stringify(c))add('collection-put',{value:clone(c)});
 if(JSON.stringify(before.recentSongs)!==JSON.stringify(after.recentSongs)){
  if(!after.recentSongs.length)add('recent-clear');
  else if(after.recentSongs[0])add('recent',{id:after.recentSongs[0]});
 }
 return ops;
}
export function passkeysSupported(){try{return !!globalThis.SimpleWebAuthnBrowser?.browserSupportsWebAuthn()}catch{return false}}
export function createAccounts({storage,sessionStorage,fetcher=fetch,now=Date.now,notify=()=>{}}={}){
 let value=null,busy=null;try{value=JSON.parse(storage?.getItem(KEY)||'null')}catch{}
 const persist=()=>{try{if(value)storage?.setItem(KEY,JSON.stringify(value));else storage?.removeItem(KEY)}catch{}};
 const clear=()=>{value=null;persist();notify()};
 const active=()=>activeAccount(value,now()),state=()=>active()?replay(value.state,value.pending||[]):empty();
 async function request(path,data,token=value?.token){
  const res=await fetcher(POPULARITY_API+'/v1/account/'+path,{method:data===undefined?'GET':'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),headers:{...(data===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
  const result=await res.json();if(!res.ok){const e=Error(result.error||'Account service unavailable');e.status=res.status;throw e}return result;
 }
 async function refresh(){
  if(!value?.token)return;
  if(busy)return busy;
  const token=value.token;
  busy=(async()=>{
   try{
    const result=await request('me',undefined,token);if(value?.token!==token)return;
    value.profile=result.profile;value.verifiedAt=now();
    if(result.profile.status!=='active'){value.state=empty();value.pending=[];value.counts=[];value.countsByYear={};persist();notify();return}
    value.state=result.state||empty();persist();notify();
    while(value?.token===token&&value.pending?.length){
     const batch=value.pending.slice(0,100),ids=new Set(batch.map(x=>x.opId));
     const r=await request('sync',{ops:batch},token);if(value?.token!==token)return;
     value.state=r.state;value.pending=value.pending.filter(x=>!ids.has(x.opId));persist();notify();
    }
   }catch(e){if(value?.token===token&&(e.status===401||e.status===403)){clear()}else throw e}
  })().finally(()=>busy=null);return busy;
 }
 return {
  active,state,availability:()=>request('health',undefined,null),profile:()=>value?.profile||null,token:()=>active()?value.token:null,
  cachedCounts:year=>active()&&Array.isArray(value.countsByYear?.[year])?value.countsByYear[year]:null,
  setCounts:(year,counts)=>{if(active()&&validRankingYear(year,rankingYear(now()))){value.countsByYear={...(value.countsByYear||{}),[year]:counts};delete value.counts;persist()}},
  pending:()=>value?.pending?.length||0,refresh,
  change(after){if(!active())return;const ops=diff(state(),after);if(!ops.length)return;value.pending=[...(value.pending||[]),...ops];persist();if(typeof navigator==='undefined'||navigator.onLine)void refresh().catch(()=>{})},
  async begin(mode='login'){
   const verifier=rnd(),state=rnd(),challenge=await digest(verifier);
   sessionStorage.setItem(FLOW,JSON.stringify({verifier,state,mode,at:now(),userId:value?.profile?.id}));
   const url=LOGIN+'/login?'+new URLSearchParams({challenge,state});
   // Force a new email verification when changing email or switching accounts.
   return LOGIN+'/cdn-cgi/access/logout?returnTo='+encodeURIComponent(url);
  },
  async finish(fragment){
   const f=new URLSearchParams(fragment.replace(/^#/,''));if(!f.has('code'))return false;
   let flow;try{flow=JSON.parse(sessionStorage.getItem(FLOW)||'null')}catch{}
   sessionStorage.removeItem(FLOW);
   if(!flow||flow.state!==f.get('state')||now()-flow.at>15*60000)throw Error('Sign-in expired. Please try again.');
   const data={code:f.get('code'),verifier:flow.verifier};
   if(flow.mode==='email'){if(!active()||flow.userId!==value.profile.id)throw Error('Sign in again');const r=await request('email',data);value.profile=r.profile;value.verifiedAt=now()}
   else{const r=await request('exchange',data,null);value={token:r.token,profile:r.profile,verifiedAt:now(),state:empty(),pending:[],counts:[]}}
   persist();notify();await refresh();return ['email','passkey-enroll'].includes(flow.mode)?flow.mode:'login';
  },
  passkeys:()=>request('passkeys'),
  async passkeyRegister(){
   if(!passkeysSupported()||!active())throw Error('Passkeys unavailable');
   const {options}=await request('passkeys/register-options',{});
   const response=await globalThis.SimpleWebAuthnBrowser.startRegistration({optionsJSON:options});
   return request('passkeys/register',{challenge:options.challenge,response});
  },
  async passkeyRemove(id){return request('passkeys/remove',{id})},
  async passkeySignIn(){
   if(!passkeysSupported())throw Error('Passkeys unavailable');
   const {options}=await request('passkeys/login-options',{},null);
   const response=await globalThis.SimpleWebAuthnBrowser.startAuthentication({optionsJSON:options});
   const r=await request('passkeys/login',{challenge:options.challenge,response},null);
   value={token:r.token,profile:r.profile,verifiedAt:now(),state:empty(),pending:[],counts:[]};
   persist();notify();await refresh();return active();
  },
  async update(path,data){const r=await request(path,data);value.profile=r.profile;value.verifiedAt=now();persist();notify();return r.profile},
  async logout(){if(!value)return;if(value.pending?.length)await refresh();if(value.pending?.length)throw Error('Unsynchronized changes');await request('logout',{});clear()},
  clearLocal:clear
 };
}
