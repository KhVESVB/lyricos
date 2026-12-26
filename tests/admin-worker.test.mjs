import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,sign} from 'node:crypto';
import fs from 'node:fs';
import {createWorker,verifyGoogleIdToken} from '../admin/worker/worker.mjs';
const origin='https://admin.example.test',owner='owner@gmail.com',editor='editor@gmail.com',other='other@gmail.com',client='example-client.apps.googleusercontent.com';
const keyPair=generateKeyPairSync('rsa',{modulusLength:2048});
const googleKeys=generateKeyPairSync('rsa',{modulusLength:2048});
const sha='a'.repeat(40),nextSHA='b'.repeat(40);
const fixture=JSON.parse(fs.readFileSync('tests/fixtures/demo-fellowship.json','utf8'));
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function idToken(email,sub,nonce,patch={}){
 const n=Math.floor(Date.now()/1000);
 const text=encode({alg:'RS256',kid:'test-google'})+'.'+encode({iss:'https://accounts.google.com',aud:client,email,email_verified:true,sub,nonce,iat:n,exp:n+300,...patch});
 return text+'.'+sign('RSA-SHA256',Buffer.from(text),googleKeys.privateKey).toString('base64url');
}
const jwk={...googleKeys.publicKey.export({format:'jwk'}),alg:'RS256',use:'sig',kid:'test-google'};
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
function d1(){
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('admin/worker/schema.sql','utf8'));
 const prepare=sql=>{const st=db.prepare(sql);let args=[];const o={bind(...x){args=x;return o},async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}},async run(){return st.run(...args)}};return o};
 return {prepare,async batch(stmts){db.exec('BEGIN');try{const result=[];for(const stmt of stmts)result.push(await stmt.run());db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}},db};
}
function harness(){
 const DB=d1(),calls=[],issued=new Map();
 let previous={song:structuredClone(fixture),sha};
 const mock=async(url,opts={})=>{
  const u=new URL(url),method=opts.method||'GET';
  if(url==='https://www.googleapis.com/oauth2/v3/certs')return response({keys:[jwk]});
  if(url==='https://oauth2.googleapis.com/token'){const code=opts.body.get('code');const token=issued.get(code);if(!token)return response({error:'invalid_grant'},400);issued.delete(code);return response({id_token:token})}
  assert.equal(u.origin,'https://api.github.com');
  const data=opts.body?JSON.parse(opts.body):null;calls.push({path:u.pathname,method,data});
  if(u.pathname==='/app/installations/456/access_tokens'){
   assert.deepEqual(data,{repositories:['lyricos'],permissions:{contents:'write'}});
   return response({token:'fake-installation-token',expires_at:new Date(Date.now()+3600000).toISOString()});
  }
  assert.equal(opts.headers.Authorization,'Bearer fake-installation-token');
  if(u.pathname==='/graphql')return response({data:{repository:{object:{entries:[{name:fixture.id+'.json',object:{text:JSON.stringify(fixture)}}]}}}});
  if(u.pathname.endsWith('/content/taxonomy/tags.json'))return response({encoding:'base64',sha,content:Buffer.from(JSON.stringify([{id:'peace',uk:'Мир',ro:'Pace'}])).toString('base64')});
  if(u.pathname.endsWith('/content/songs/'+fixture.id+'.json')){
   if(method==='GET')return previous?response({encoding:'base64',sha:previous.sha,content:Buffer.from(JSON.stringify(previous.song)).toString('base64')}):response({},404);
   if(method==='PUT'){assert.equal(data.branch,'main');assert.equal(data.sha,previous.sha);previous={song:JSON.parse(Buffer.from(data.content,'base64').toString()),sha:nextSHA};assert.equal(previous.song.id,fixture.id);return response({content:{sha:nextSHA},commit:{sha:nextSHA}})}
   if(method==='DELETE'){assert.equal(data.sha,previous.sha);previous=null;return response({commit:{sha:nextSHA}})}
  }
  throw Error('Unexpected repository call: '+url+' '+method);
 };
 const env={ADMIN_ORIGIN:origin,BOOTSTRAP_ADMIN_EMAIL:owner,GOOGLE_CLIENT_ID:client,GOOGLE_CLIENT_SECRET:'test-secret',GITHUB_APP_ID:'123',GITHUB_INSTALLATION_ID:'456',GITHUB_PRIVATE_KEY:keyPair.privateKey.export({type:'pkcs1',format:'pem'}),DB,ASSETS:{fetch:async()=>new Response('<!doctype html><title>Admin</title>',{headers:{'Content-Type':'text/html'}})}};
 const w=createWorker(mock);
 const request=(path,{method='GET',cookie,csrf,data,requestOrigin=origin,headers={}}={})=>w.fetch(new Request(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='POST'?{Origin:requestOrigin,'Content-Type':'application/json'}:{}),...(csrf?{'X-LyricOS-CSRF':csrf}:{}),...headers},...(method==='POST'?{body:JSON.stringify(data??{})}:{})}),env);
 async function begin(email,sub,patch={}){
  const start=await request('/login');assert.equal(start.status,303);
  const target=new URL(start.headers.get('Location'));assert.equal(target.origin,'https://accounts.google.com');assert.equal(target.searchParams.get('code_challenge_method'),'S256');
  const code=crypto.randomUUID();issued.set(code,idToken(email,sub,target.searchParams.get('nonce'),patch));
  return {callback:'/google-callback?'+new URLSearchParams({state:target.searchParams.get('state'),code}),cookie:start.headers.get('Set-Cookie').split(';')[0]};
 }
 async function login(email,sub,patch={}){
  const flow=await begin(email,sub,patch);const r=await request(flow.callback,{cookie:flow.cookie});if(r.status!==303)return {r,flow};
  const cookies=r.headers.getSetCookie();const sessionCookie=cookies.find(x=>x.startsWith('__Host-lyricos-admin=')).split(';')[0];
  const session=await (await request('/api/session',{cookie:sessionCookie})).json();return {r,flow,cookie:sessionCookie,csrf:session.csrf,session};
 }
 return {request,begin,login,calls,DB,env,mock};
}
test('unconfigured service fails closed; static assets cannot expose credentials',async()=>{
 const h=harness(),bad={...h.env,GOOGLE_CLIENT_SECRET:''},w=createWorker(h.mock);
 assert.equal((await w.fetch(new Request(origin+'/login'),bad)).status,503);
 const r=await h.request('/');assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 assert.equal((await h.request('/api/songs')).status,401);
 assert.equal((await h.request('/api/publish',{method:'POST',data:{song:fixture}})).status,401);
 assert.equal(h.calls.length,0);
});
test('Google state, nonce, signature, verified email, expiry and audience enforced',async()=>{
 const h=harness();
 const flow=await h.begin(owner,'owner-sub');assert.equal((await h.request(flow.callback,{cookie:'__Host-lyricos-state=wrong'})).status,403);
 assert.equal((await h.request(flow.callback,{cookie:flow.cookie})).status,303);
 assert.equal((await h.request(flow.callback,{cookie:flow.cookie})).status,403);
 for(const patch of [{aud:'wrong'},{nonce:'bad'},{email_verified:false},{exp:1},{iss:'https://untrusted.example'}])assert.equal((await h.login(owner,'owner-sub',patch)).r.status,403);
 const tok=idToken(owner,'owner-sub','nonce');const parts=tok.split('.');parts[2]=parts[2].replace(/^./,parts[2][0]==='A'?'B':'A');
 await assert.rejects(()=>verifyGoogleIdToken(parts.join('.'),h.env,'nonce',h.mock),/signature/);
 assert.equal((await h.login(other,'other-sub')).r.status,403);
});
test('invite-only roles bind to Google subject; CSRF, role change and revocation enforced',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub');assert.equal(a.session.role,'admin');assert.equal(a.session.owner,true);
 const post=(p,data,extra={})=>h.request(p,{method:'POST',cookie:a.cookie,csrf:a.csrf,data,...extra});
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'},{csrf:'wrong'})).status,403);
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'},{requestOrigin:'https://evil.example'})).status,403);
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'})).status,200);
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'})).status,409);
 assert.equal((await post('/api/users',{action:'role',email:owner,role:'editor'})).status,403);
 const e=await h.login(editor,'editor-sub');assert.equal(e.session.role,'editor');
 assert.equal((await h.login(editor,'different-sub')).r.status,403);
 assert.equal((await h.request('/api/users',{cookie:e.cookie})).status,403);
 assert.equal((await post('/api/users',{action:'role',email:editor,role:'admin'})).status,200);
 assert.equal((await h.request('/api/users',{cookie:e.cookie})).status,200);
 assert.equal((await post('/api/users/revoke',{email:editor})).status,200);
 assert.equal((await h.request('/api/songs',{cookie:e.cookie})).status,401);
 assert.equal((await h.login(editor,'editor-sub')).r.status,403);
 assert.equal((await post('/api/users/revoke',{email:owner})).status,403);
 assert.equal((await post('/api/logout',{})).status,200);
 assert.equal((await h.request('/api/songs',{cookie:a.cookie})).status,401);
});
test('editor publishing commits only valid song revision to scoped repository; no private drafts',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub');
 assert.equal((await h.request('/api/users',{method:'POST',cookie:a.cookie,csrf:a.csrf,data:{action:'invite',email:editor,role:'editor'}})).status,200);
 const e=await h.login(editor,'editor-sub'),p=(path,data)=>h.request(path,{method:'POST',cookie:e.cookie,csrf:e.csrf,data});
 assert.equal((await h.request('/api/songs',{cookie:e.cookie})).status,200);
 assert.equal((await p('/api/publish',{song:{...fixture,status:'draft'},sha})).status,400);
 assert.equal((await p('/api/publish',{song:{...fixture,status:'unpublished'},sha})).status,403);
 assert.equal((await p('/api/delete',{id:fixture.id,sha})).status,403);
 assert.equal((await p('/api/publish',{song:{...fixture,tags:['nonexistent']},sha})).status,400);
 assert.equal((await p('/api/publish',{song:{...fixture,id:'../outside'},sha})).status,400);
 assert.equal((await p('/api/publish',{song:{...fixture,status:'published'},sha:'c'.repeat(40)})).status,409);
 assert.equal((await p('/api/publish',{song:{...fixture,slug:'different',status:'published'},sha})).status,400);
 const r=await p('/api/publish',{song:{...fixture,status:'published'},sha});assert.equal(r.status,200);assert.equal((await r.json()).status,'committed-not-deployed');
 const write=h.calls.find(x=>x.method==='PUT');assert.equal(write.path,'/repos/KhVESVB/lyricos/contents/content/songs/'+fixture.id+'.json');assert(!write.data.message.includes(editor));
 assert.equal((await p('/api/publish',{song:{...fixture,status:'published'},sha})).status,409);
 const del=await h.request('/api/delete',{method:'POST',cookie:a.cookie,csrf:a.csrf,data:{id:fixture.id,sha:nextSHA}});assert.equal(del.status,200);
 assert(h.DB.db.prepare("SELECT count(*) AS n FROM audit WHERE action='publish'").get().n===1);
});
