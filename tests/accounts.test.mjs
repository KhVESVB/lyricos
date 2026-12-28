import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createPopularityWorker} from '../popularity/counter.mjs';
import {issueTicket,digest,random,managerAction,managerList,ORIGIN} from '../accounts/store.mjs';
import {activeAccount,createAccounts,replay,diff} from '../src/accounts.mjs';
function d1(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 return {db,prepare(sql){const st=db.prepare(sql);let args=[];const a={bind(...x){args=x;return a},async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}},async run(){return st.run(...args)}};return a}};
}
function harness(now=()=>Date.parse('2026-12-27T12:00:00Z')){
 const env={ACCOUNTS:d1(),COUNTS:d1(),REQUEST_LIMIT:{limit:async()=>({success:true})}},worker=createPopularityWorker(['a','b','c'],{now});
 const req=(path,{data,token,origin=ORIGIN,method}={})=>worker.fetch(new Request('https://lyricos-popularity.scet-35c.workers.dev'+path,{method:method||(data===undefined?'GET':'POST'),headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})}),env);
 const api=(p,opts)=>req('/v1/account/'+p,opts);
 async function verified(email='one@example.test',sub='one'){
  const verifier=random(),code=await issueTicket(env.ACCOUNTS,{email,sub},await digest(verifier));
  const res=await api('exchange',{data:{code,verifier}});assert.equal(res.status,200);
  return res.json();
 }
 async function registered(email,sub){const a=await verified(email,sub);const res=await api('register',{token:a.token,data:{firstName:'Test',lastName:'User',phone:'+1 555 010 1234',consent:true}});assert.equal(res.status,200);return {...a,profile:(await res.json()).profile}}
 return {env,req,api,verified,registered};
}
test('email verification exchange is bound to challenge and one-time use; guest cannot access private data',async()=>{
 const h=harness(),verifier=random(),code=await issueTicket(h.env.ACCOUNTS,{email:'verified@example.test',sub:'id'},await digest(verifier));
 assert.equal((await h.api('exchange',{data:{code,verifier:random()}})).status,401);
 assert.equal((await h.api('exchange',{data:{code,verifier},origin:'https://evil.example'})).status,403);
 assert.equal((await h.api('exchange',{data:{code,verifier}})).status,200);
 assert.equal((await h.api('exchange',{data:{code,verifier}})).status,401);
 assert.equal((await h.api('me')).status,401);
});
test('pending users have no counts or cloud data; manager approval grants access and first decision wins',async()=>{
 const h=harness(),a=await h.registered('one@example.test','one');
 assert.equal(a.profile.status,'pending');
 assert.equal((await h.api('sync',{token:a.token,data:{ops:[]}})).status,403);
 assert.equal((await h.api('me',{token:a.token}).then(r=>r.json())).state,undefined);
 assert.equal((await h.req('/v1/popular',{token:a.token}).then(r=>r.json())).counts,undefined);
 await managerAction(h.env.ACCOUNTS,a.profile.id,'approve','staff@example.test');
 await assert.rejects(managerAction(h.env.ACCOUNTS,a.profile.id,'reject','other@example.test'),/already changed/);
 await h.env.COUNTS.prepare('CREATE TABLE IF NOT EXISTS song_opens(song_id TEXT PRIMARY KEY,opens INTEGER)').run();
 await h.env.COUNTS.prepare("INSERT INTO song_opens VALUES('a',9)").run();
 assert.deepEqual(await h.req('/v1/popular',{token:a.token}).then(r=>r.json()),{year:2026,ranking:['a'],counts:[{id:'a',opens:9}]});
 assert.deepEqual(await h.req('/v1/popular').then(r=>r.json()),{year:2026,ranking:['a']});
 await managerAction(h.env.ACCOUNTS,a.profile.id,'suspend','staff@example.test');
 assert.equal((await h.api('sync',{token:a.token,data:{ops:[]}})).status,403);
 assert.equal((await h.req('/v1/popular',{token:a.token}).then(r=>r.json())).counts,undefined);
});
test('offline operations merge on server, are replay-safe, isolated per account and persist after sign-in',async()=>{
 const h=harness(),a=await h.registered('one@example.test','one'),b=await h.registered('two@example.test','two');
 for(const u of [a,b])await managerAction(h.env.ACCOUNTS,u.profile.id,'approve','staff@example.test');
 const second=await h.verified('one@example.test','one');
 const op={opId:'operation-1',type:'fav',id:'a',value:true};
 const run=(token,ops)=>h.api('sync',{token,data:{ops}}).then(r=>r.json());
 assert.deepEqual((await run(a.token,[op])).state.favs,['a']);
 assert.deepEqual((await run(second.token,[{opId:'operation-2',type:'fav',id:'b',value:true}])).state.favs,['a','b']);
 await run(second.token,[{opId:'operation-3',type:'fav',id:'a',value:false}]);
 assert.deepEqual((await run(a.token,[op])).state.favs,['b']);
 assert.deepEqual((await h.api('me',{token:b.token}).then(r=>r.json())).state.favs,[]);
 const row=(await managerList(h.env.ACCOUNTS))[0];assert.ok(!('payload' in row)&&!('subject' in row));
});
test('profile changes require valid phone, verified new email, deletion request and staff deletion revoke access',async()=>{
 const h=harness(),a=await h.registered('one@example.test','one');await managerAction(h.env.ACCOUNTS,a.profile.id,'approve','staff@example.test');
 assert.equal((await h.api('profile',{token:a.token,data:{firstName:'X',lastName:'Y',phone:'x'}})).status,400);
 const verifier=random(),code=await issueTicket(h.env.ACCOUNTS,{email:'new@example.test',sub:'new'},await digest(verifier));
 assert.equal((await h.api('email',{token:a.token,data:{code,verifier}})).status,200);
 const r=await h.api('delete-request',{token:a.token,data:{}});assert.equal((await r.json()).profile.deletionRequested,true);
 await managerAction(h.env.ACCOUNTS,a.profile.id,'delete','staff@example.test');
 assert.equal((await h.api('me',{token:a.token})).status,401);
});
test('local account state and offline replay are isolated; expiry hides private content',()=>{
 const n=Date.now(),profile={status:'active',expires:n/1000+1000};
 assert.equal(activeAccount({profile,verifiedAt:n,token:'x'},n),true);
 assert.equal(activeAccount({profile:{...profile,status:'pending'},verifiedAt:n,token:'x'},n),false);
 assert.equal(activeAccount({profile,verifiedAt:n-8*86400000,token:'x'},n),false);
 const empty={favs:[],collections:[],recentSongs:[]},changed={favs:['a'],collections:[{id:'c',name:'My songs',entries:[]}],recentSongs:['b']};
 const ops=diff(empty,changed);assert.deepEqual(replay(empty,ops),changed);
});
test('exactly 49 registration slots including pending and suspended; concurrent submissions cannot exceed capacity and existing users still sign in',async()=>{
 const h=harness();
 // Establish 50 independently verified, incomplete users, then submit together.
 const candidates=[];
 for(let i=0;i<50;i++)candidates.push(await h.verified('cap'+i+'@example.test','sub'+i));
 const results=await Promise.all(candidates.map(a=>h.api('register',{token:a.token,data:{firstName:'First',lastName:'Last',phone:'+1 555 012 1234',consent:true}})));
 assert.equal(results.filter(r=>r.status===200).length,49);
 assert.equal(results.filter(r=>r.status===409).length,1);
 const users=await managerList(h.env.ACCOUNTS);
 assert.equal(users.length,49);
 assert.equal((await h.api('health').then(r=>r.json())).registrationFull,true);
 const approved=users[0];await managerAction(h.env.ACCOUNTS,approved.id,'approve','staff@example.test');await managerAction(h.env.ACCOUNTS,approved.id,'suspend','staff@example.test');
 assert.equal((await h.api('health').then(r=>r.json())).registrationFull,true);
 const existing=candidates.find(a=>a.profile.id===approved.id);
 assert.equal((await h.api('me',{token:existing.token})).status,200);
 const newVerifier=random(),newCode=await issueTicket(h.env.ACCOUNTS,{email:'newcap@example.test',sub:'newcap'},await digest(newVerifier));
 assert.equal((await h.api('exchange',{data:{code:newCode,verifier:newVerifier}})).status,409);
 await managerAction(h.env.ACCOUNTS,approved.id,'delete','staff@example.test');
 assert.equal((await h.api('health').then(r=>r.json())).registrationFull,false);
 const unused=candidates.find(a=>!users.some(u=>u.id===a.profile.id));
 assert.equal((await h.api('register',{token:unused.token,data:{firstName:'First',lastName:'Last',phone:'+1 555 012 1234',consent:true}})).status,200);
 assert.equal((await managerList(h.env.ACCOUNTS)).length,49);
});

// Exercise the actual verifier using a synthetic WebAuthn authenticator that
// generates an independent P-256 keypair and signs assertions with it.
import {generateKeyPairSync,createHash,randomBytes,sign} from 'node:crypto';
import {isoCBOR} from '@simplewebauthn/server/helpers';
function virtualPasskey(){
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const jwk=publicKey.export({format:'jwk'}),id=randomBytes(32),idJSON=id.toString('base64url');
 const cose=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]]));
 const rpHash=createHash('sha256').update(new URL(ORIGIN).hostname).digest();
 let userHandle,counter=0;
 const client=(type,challenge,origin)=>Buffer.from(JSON.stringify({type,challenge,origin,crossOrigin:false}));
 function header(flags,count){const b=Buffer.alloc(5);b[0]=flags;b.writeUInt32BE(count,1);return Buffer.concat([rpHash,b])}
 return {
  id:idJSON,
  create(options,{origin=ORIGIN,uv=true}={}){
   userHandle=options.user.id;const len=Buffer.alloc(2);len.writeUInt16BE(id.length);
   const authData=Buffer.concat([header(0x41|(uv?4:0),0),Buffer.alloc(16),len,id,cose]);
   const att=isoCBOR.encode(new Map([['fmt','none'],['authData',authData],['attStmt',new Map()]]));
   return {id:idJSON,rawId:idJSON,type:'public-key',clientExtensionResults:{},response:{clientDataJSON:client('webauthn.create',options.challenge,origin).toString('base64url'),attestationObject:Buffer.from(att).toString('base64url'),transports:['internal']}};
  },
  assert(options,{origin=ORIGIN,uv=true,handle=userHandle,key=privateKey}={}){
   const auth=header(1|(uv?4:0),++counter),cd=client('webauthn.get',options.challenge,origin);
   const sig=sign('sha256',Buffer.concat([auth,createHash('sha256').update(cd).digest()]),key);
   return {id:idJSON,rawId:idJSON,type:'public-key',clientExtensionResults:{},response:{clientDataJSON:cd.toString('base64url'),authenticatorData:auth.toString('base64url'),signature:sig.toString('base64url'),userHandle:handle}};
  }
 };
}
test('passkeys require approved account and recent verified email, authenticate cryptographic assertions and revoke sessions',async()=>{
 const h=harness(),a=await h.registered('one@example.test','one'),b=await h.registered('two@example.test','two');
 const key=virtualPasskey();
 const post=(p,data={},token)=>h.api('passkeys/'+p,{token,data});
 const options=async(p,token)=>{const r=await post(p,{},token);assert.equal(r.status,200,await r.clone().text());return (await r.json()).options};
 assert.equal((await post('register-options',{},a.token)).status,403);
 await managerAction(h.env.ACCOUNTS,a.profile.id,'approve','staff@example.test');
 await managerAction(h.env.ACCOUNTS,b.profile.id,'approve','staff@example.test');
 // An enrollment challenge is bound to the exact user's email-verified session.
 const reg=await options('register-options',a.token);
 const response=key.create(reg);
 const payload={challenge:reg.challenge,response};
 assert.equal((await post('register',payload,b.token)).status,401);
 const added=await post('register',payload,a.token);assert.equal(added.status,200,await added.clone().text());
 assert.equal((await added.json()).passkeys[0].id,key.id);
 assert.equal((await post('register',payload,a.token)).status,401);
 assert.deepEqual((await h.api('passkeys',{token:b.token}).then(r=>r.json())).passkeys,[]);
 const second=await options('register-options',a.token);
 const noUV=virtualPasskey();assert.equal((await post('register',{challenge:second.challenge,response:noUV.create(second,{uv:false})},a.token)).status,400);
 const wrongOrigin=await options('register-options',a.token);
 assert.equal((await post('register',{challenge:wrongOrigin.challenge,response:virtualPasskey().create(wrongOrigin,{origin:'https://evil.example'})},a.token)).status,400);
 const bad=async(overrides)=>{const opts=await options('login-options');return post('login',{challenge:opts.challenge,response:key.assert(opts,overrides)})};
 assert.equal((await bad({origin:'https://evil.example'})).status,401);
 assert.equal((await bad({uv:false})).status,401);
 assert.equal((await bad({handle:'d3Jvbmc'})).status,401);
 assert.equal((await bad({key:generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey})).status,401);
 const auth=await options('login-options');
 const signed={challenge:auth.challenge,response:key.assert(auth)};
 const login=await post('login',signed);assert.equal(login.status,200,await login.clone().text());
 const session=await login.json();assert.equal(session.profile.id,a.profile.id);
 assert.equal((await h.api('me',{token:session.token})).status,200);
 assert.equal((await post('login',signed)).status,401);
 assert.equal((await post('register-options',{},session.token)).status,403);
 assert.equal((await post('remove',{id:key.id},session.token)).status,403);
 await managerAction(h.env.ACCOUNTS,a.profile.id,'suspend','staff@example.test');
 assert.equal((await bad({})).status,401);
 assert.equal((await h.api('sync',{token:session.token,data:{ops:[]}})).status,403);
 await managerAction(h.env.ACCOUNTS,a.profile.id,'reactivate','staff@example.test');
 assert.equal((await post('remove',{id:key.id},b.token)).status,404);
 const removed=await post('remove',{id:key.id},a.token);assert.equal(removed.status,200);
 assert.equal((await h.api('me',{token:session.token})).status,401);
 assert.equal((await bad({})).status,401);
 assert.equal((await h.api('me',{token:a.token})).status,200);
});
test('expired enrollment grants and challenges are rejected, account deletion removes passkeys',async()=>{
 const h=harness(),a=await h.registered('one@example.test','one');
 await managerAction(h.env.ACCOUNTS,a.profile.id,'approve','staff@example.test');
 const post=(p,data={},token)=>h.api('passkeys/'+p,{token,data});
 const key=virtualPasskey(),reg=(await post('register-options',{},a.token).then(r=>r.json())).options;
 await h.env.ACCOUNTS.prepare('UPDATE public_passkey_challenges SET expires=0').run();
 assert.equal((await post('register',{challenge:reg.challenge,response:key.create(reg)},a.token)).status,401);
 await h.env.ACCOUNTS.prepare('UPDATE public_passkey_email_auth SET expires=0').run();
 assert.equal((await post('register-options',{},a.token)).status,403);
 const refreshed=await h.verified('one@example.test','one'),opts=(await post('register-options',{},refreshed.token).then(r=>r.json())).options;
 assert.equal((await post('register',{challenge:opts.challenge,response:key.create(opts)},refreshed.token)).status,200);
 await managerAction(h.env.ACCOUNTS,a.profile.id,'delete','staff@example.test');
 assert.equal((await h.env.ACCOUNTS.prepare('SELECT COUNT(*) AS count FROM public_passkeys').first()).count,0);
 const login=(await post('login-options').then(r=>r.json())).options;
 assert.equal((await post('login',{challenge:login.challenge,response:key.assert(login)})).status,401);
});

test('client passkey sign-in uses a server challenge and anonymous verifier request then restores account state',async()=>{
 const data={favs:['a'],collections:[],recentSongs:[]},profile={id:'device-test',status:'active',expires:Date.now()/1000+3600};
 const calls=[],saved=new Map(),storage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
 const options={challenge:'challenge'},response={id:'test-response'};
 globalThis.SimpleWebAuthnBrowser={browserSupportsWebAuthn:()=>true,startAuthentication:async args=>{assert.equal(args.optionsJSON,options);return response}};
 try{
  const accounts=createAccounts({storage,fetcher:async(url,opts)=>{
   const path=url.split('/v1/account/')[1];calls.push({path,headers:opts.headers,body:opts.body?JSON.parse(opts.body):null});
   const result=path==='passkeys/login-options'?{options}:path==='passkeys/login'?{profile,token:'a'.repeat(64)}:{profile,state:data};
   return {ok:true,json:async()=>result};
  }});
  assert.equal(await accounts.passkeySignIn(),true);
  assert.equal(calls[0].path,'passkeys/login-options');assert.equal(calls[0].headers.Authorization,undefined);
  assert.equal(calls[1].path,'passkeys/login');assert.equal(calls[1].headers.Authorization,undefined);
  assert.deepEqual(calls[1].body,{challenge:'challenge',response});
  assert.equal(calls[2].headers.Authorization,'Bearer '+'a'.repeat(64));
  assert.deepEqual(accounts.state(),data);
 }finally{delete globalThis.SimpleWebAuthnBrowser}
});

test('archive count privacy and exact legacy baseline totals persist across Kyiv New Year',async()=>{
 let now=Date.parse('2026-12-31T21:59:59Z');
 const h=harness(()=>now),a=await h.registered('archive@example.test','archive');
 await managerAction(h.env.ACCOUNTS,a.profile.id,'approve','staff@example.test');
 await h.req('/health');
 await h.env.COUNTS.prepare("INSERT INTO song_opens VALUES('a',9)").run();
 await h.env.COUNTS.prepare("INSERT INTO annual_song_opens VALUES(2026,'a',2),(2026,'b',4)").run();
 now+=1000;
 await h.env.COUNTS.prepare("INSERT INTO annual_song_opens VALUES(2027,'b',1)").run();
 assert.deepEqual(await h.req('/v1/popular?year=2026',{token:a.token}).then(r=>r.json()),{year:2026,ranking:['a','b'],counts:[{id:'a',opens:11},{id:'b',opens:4}]});
 assert.deepEqual(await h.req('/v1/popular',{token:a.token}).then(r=>r.json()),{year:2027,ranking:['b'],counts:[{id:'b',opens:1}]});
 assert.deepEqual(await h.req('/v1/popular?year=2026').then(r=>r.json()),{year:2026,ranking:['a','b']});
 await managerAction(h.env.ACCOUNTS,a.profile.id,'suspend','staff@example.test');
 assert.deepEqual(await h.req('/v1/popular?year=2026',{token:a.token}).then(r=>r.json()),{year:2026,ranking:['a','b']});
});
test('private opening-count caches are year-scoped and old lifetime cache is not reused',()=>{
 const now=Date.parse('2027-01-02T12:00:00Z'),saved=new Map([['lyricos-account-v1',JSON.stringify({token:'t',profile:{status:'active',expires:now/1000+3600},verifiedAt:now,counts:[{id:'a',opens:100}]})]]);
 const storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
 const accounts=createAccounts({storage,now:()=>now});
 assert.equal(accounts.cachedCounts(2027),null);
 accounts.setCounts(2026,[{id:'a',opens:100}]);accounts.setCounts(2027,[{id:'a',opens:1}]);
 assert.deepEqual(accounts.cachedCounts(2026),[{id:'a',opens:100}]);
 assert.deepEqual(accounts.cachedCounts(2027),[{id:'a',opens:1}]);
 accounts.setCounts(2027,null);assert.equal(accounts.cachedCounts(2027),null);
 accounts.clearLocal();assert.equal(accounts.cachedCounts(2026),null);
});
