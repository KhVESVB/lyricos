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
function harness(){
 const env={ACCOUNTS:d1(),COUNTS:d1(),REQUEST_LIMIT:{limit:async()=>({success:true})}},worker=createPopularityWorker(['a','b','c']);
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
 assert.deepEqual(await h.req('/v1/popular',{token:a.token}).then(r=>r.json()),{ranking:['a'],counts:[{id:'a',opens:9}]});
 assert.deepEqual(await h.req('/v1/popular').then(r=>r.json()),{ranking:['a']});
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
