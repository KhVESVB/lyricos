import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import fs from 'node:fs';
import {createWorker,verifyAccessToken} from '../admin/worker/worker.mjs';
const origin='https://admin.example.test',owner='owner@gmail.com',editor='editor@gmail.com',other='other@gmail.com',team='https://example-team.cloudflareaccess.com',aud='d'.repeat(64);
const keyPair=generateKeyPairSync('rsa',{modulusLength:2048});
const accessKeys=generateKeyPairSync('rsa',{modulusLength:2048});
const sha='a'.repeat(40),nextSHA='b'.repeat(40);
const fixture=JSON.parse(fs.readFileSync('tests/fixtures/demo-fellowship.json','utf8'));
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function idToken(email,sub,patch={}){
 const n=Math.floor(Date.now()/1000);
 const text=encode({alg:'RS256',kid:'test-access'})+'.'+encode({iss:team,aud:[aud],type:'app',email,sub,iat:n,exp:n+300,...patch});
 return text+'.'+sign('RSA-SHA256',Buffer.from(text),accessKeys.privateKey).toString('base64url');
}
const jwk={...accessKeys.publicKey.export({format:'jwk'}),alg:'RS256',use:'sig',kid:'test-access'};
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
function d1(){
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('admin/worker/schema.sql','utf8'));
 const prepare=sql=>{const st=db.prepare(sql);let args=[];const o={bind(...x){args=x;return o},async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}},async run(){return st.run(...args)}};return o};
 return {prepare,async batch(stmts){db.exec('BEGIN');try{const result=[];for(const stmt of stmts)result.push(await stmt.run());db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}},db};
}
function harness(){
 const DB=d1(),calls=[];
 let previous={song:structuredClone(fixture),sha},head=sha,pending=[],cat=[{id:'fellowship',uk:'Спільність',ro:'Părtășie'}],tag=[{id:'peace',uk:'Мир',ro:'Pace'}],extra=[];
 const blob=text=>createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex');
 const mock=async(url,opts={})=>{
  const u=new URL(url),method=opts.method||'GET';
  if(url===team+'/cdn-cgi/access/certs')return response({keys:[jwk]});
  assert.equal(u.origin,'https://api.github.com');
  const data=opts.body?JSON.parse(opts.body):null;calls.push({path:u.pathname,method,data});
  if(u.pathname==='/app/installations/456/access_tokens'){
   assert.deepEqual(data,{repositories:['lyricos'],permissions:{contents:'write'}});
   return response({token:'fake-installation-token',expires_at:new Date(Date.now()+3600000).toISOString()});
  }
  assert.equal(opts.headers.Authorization,'Bearer fake-installation-token');
  if(u.pathname==='/graphql')return response({data:{repository:{object:{entries:[...(previous?[previous]:[]),...extra].map(r=>({name:r.song.id+'.json',oid:r.sha,object:{text:JSON.stringify(r.song)}}))}}}});
  const git='/repos/KhVESVB/lyricos/git';
  if(u.pathname===git+'/ref/heads/main')return response({object:{sha:head}});
  if(u.pathname.startsWith(git+'/commits/')&&method==='GET')return response({tree:{sha}});
  if(u.pathname===git+'/trees'&&method==='POST'){pending=data.tree;return response({sha:nextSHA})}
  if(u.pathname===git+'/commits'&&method==='POST'){assert.deepEqual(data.parents,[head]);return response({sha:nextSHA})}
  if(u.pathname===git+'/refs/heads/main'&&method==='PATCH'){
   assert.equal(data.force,false);head=data.sha;
   for(const e of pending){if(e.path.endsWith('/categories.json'))cat=JSON.parse(e.content);else if(e.path.endsWith('/tags.json'))tag=JSON.parse(e.content);else if(e.path==='/content/songs/'+fixture.id+'.json'||e.path==='content/songs/'+fixture.id+'.json')previous=e.sha===null?null:{song:JSON.parse(e.content),sha:blob(e.content)};else if(e.path.startsWith('content/songs/'))extra.push({song:JSON.parse(e.content),sha:blob(e.content)})}
   return response({object:{sha:head}});
  }
  if(u.pathname.endsWith('/content/taxonomy/categories.json'))return response({encoding:'base64',sha,content:Buffer.from(JSON.stringify(cat)).toString('base64')});
  if(u.pathname.endsWith('/content/taxonomy/tags.json'))return response({encoding:'base64',sha,content:Buffer.from(JSON.stringify(tag)).toString('base64')});
  if(u.pathname.endsWith('/content/songs/'+fixture.id+'.json')){
   if(method==='GET')return previous?response({encoding:'base64',sha:previous.sha,content:Buffer.from(JSON.stringify(previous.song)).toString('base64')}):response({},404);
   if(method==='PUT'){assert.equal(data.branch,'main');assert.equal(data.sha,previous.sha);previous={song:JSON.parse(Buffer.from(data.content,'base64').toString()),sha:nextSHA};assert.equal(previous.song.id,fixture.id);return response({content:{sha:nextSHA},commit:{sha:nextSHA}})}
   if(method==='DELETE'){assert.equal(data.sha,previous.sha);previous=null;return response({commit:{sha:nextSHA}})}
  }
  throw Error('Unexpected repository call: '+url+' '+method);
 };
 const env={ADMIN_ORIGIN:origin,BOOTSTRAP_ADMIN_EMAIL:owner,ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud,GITHUB_APP_ID:'123',GITHUB_INSTALLATION_ID:'456',GITHUB_PRIVATE_KEY:keyPair.privateKey.export({type:'pkcs1',format:'pem'}),DB,ASSETS:{fetch:async()=>new Response('<!doctype html><title>Admin</title>',{headers:{'Content-Type':'text/html'}})}};
 const w=createWorker(mock);
 const request=(path,{method='GET',cookie,csrf,data,requestOrigin=origin,headers={}}={})=>w.fetch(new Request(origin+path,{method,headers:{...(cookie?{'Cf-Access-Jwt-Assertion':cookie}:{}),...(method==='POST'?{Origin:requestOrigin,'Content-Type':'application/json'}:{}),...(csrf?{'X-LyricOS-CSRF':csrf}:{}),...headers},...(method==='POST'?{body:JSON.stringify(data??{})}:{})}),env);
 async function login(email,sub,patch={}){
  const cookie=idToken(email,sub,patch);
  const r=await request('/api/session',{cookie});if(r.status!==200)return {r,cookie};
  const session=await r.json();return {r,cookie,csrf:session.csrf,session};
 }

 return {request,login,calls,DB,env,mock};
}
test('unconfigured service fails closed; static assets cannot expose credentials',async()=>{
 const h=harness(),bad={...h.env,ACCESS_AUD:''},w=createWorker(h.mock);
 assert.equal((await w.fetch(new Request(origin+'/api/session'),bad)).status,503);
 const r=await h.request('/');assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 assert.equal((await h.request('/api/songs')).status,401);
 assert.equal((await h.request('/api/publish',{method:'POST',data:{song:fixture}})).status,401);
 assert.equal(h.calls.length,0);
});
test('Access application JWT, issuer, audience, expiry, subject and signature are enforced',async()=>{
 const h=harness();
 for(const patch of [{aud:['wrong']},{type:'org'},{email:''},{exp:1},{iss:'https://untrusted.example'},{nbf:Math.floor(Date.now()/1000)+600},{sub:''},{common_name:'service'}])assert.equal((await h.login(owner,'owner-sub',patch)).r.status,403);
 const tok=idToken(owner,'owner-sub');const parts=tok.split('.');parts[2]=parts[2].replace(/^./,parts[2][0]==='A'?'B':'A');
 await assert.rejects(()=>verifyAccessToken(parts.join('.'),h.env,h.mock),/signature/);
 assert.equal((await h.request('/api/songs',{headers:{'Cf-Access-Authenticated-User-Email':owner}})).status,401);
 const guest=await h.login(other,'other-sub');assert.equal(guest.session.role,null);
 assert.equal((await h.request('/api/songs',{cookie:guest.cookie})).status,401);
});
test('invite-only roles bind to Access subject; CSRF, role change and revocation enforced',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub');assert.equal(a.session.role,'admin');assert.equal(a.session.owner,true);
 const post=(p,data,extra={})=>h.request(p,{method:'POST',cookie:a.cookie,csrf:a.csrf,data,...extra});
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'},{csrf:'wrong'})).status,403);
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'},{requestOrigin:'https://evil.example'})).status,403);
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'})).status,200);
 assert.equal((await post('/api/users',{action:'invite',email:editor,role:'editor'})).status,409);
 assert.equal((await post('/api/users',{action:'role',email:owner,role:'editor'})).status,403);
 const e=await h.login(editor,'editor-sub');assert.equal(e.session.role,'editor');
 assert.equal((await h.login(editor,'different-sub')).session.role,null);
 assert.equal((await h.request('/api/users',{cookie:e.cookie})).status,403);
 assert.equal((await post('/api/users',{action:'role',email:editor,role:'moderator'})).status,200);
 assert.equal((await h.request('/api/users',{cookie:e.cookie})).status,200);
 assert.equal((await post('/api/users/revoke',{email:editor})).status,200);
 assert.equal((await h.request('/api/songs',{cookie:e.cookie})).status,401);
 assert.equal((await h.login(editor,'editor-sub')).session.role,null);
 assert.equal((await post('/api/users/revoke',{email:owner})).status,403);
 assert.equal((await post('/api/logout',{})).status,200);
 // The actual Cloudflare browser logout removes/revokes its Access token.
 assert.equal((await h.request('/api/songs')).status,401);
});
test('sole configured administrator; moderators can invite and revoke editors but cannot manage other managers',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub'),post=(u,path,data)=>h.request(path,{method:'POST',cookie:u.cookie,csrf:u.csrf,data});
 const manager2='second-mod@example.test';
 assert.equal((await post(a,'/api/users',{action:'invite',email:other,role:'admin'})).status,403);
 assert.equal((await post(a,'/api/users',{action:'invite',email:other,role:'moderator'})).status,200);
 assert.equal((await post(a,'/api/users',{action:'invite',email:manager2,role:'moderator'})).status,200);
 // Legacy persisted admin values remain compatible; the owner is the only effective administrator.
 assert.equal(h.DB.db.prepare('SELECT role FROM members WHERE email=?').get(other).role,'admin');
 const m=await h.login(other,'moderator-sub');assert.equal(m.session.role,'moderator');assert.equal(m.session.owner,false);
 const m2=await h.login(manager2,'mod2-sub');assert.equal(m2.session.role,'moderator');
 const mp=(path,data)=>post(m,path,data);
 assert.equal((await mp('/api/users',{action:'invite',email:editor,role:'admin'})).status,403);
 assert.equal((await mp('/api/users',{action:'invite',email:editor,role:'moderator'})).status,403);
 assert.equal((await mp('/api/users',{action:'invite',email:editor,role:'editor'})).status,200);
 const e=await h.login(editor,'editor-sub');assert.equal(e.session.role,'editor');
 assert.equal((await mp('/api/users',{action:'role',email:editor,role:'moderator'})).status,403);
 assert.equal((await mp('/api/users',{action:'role',email:manager2,role:'editor'})).status,403);
 for(const email of [owner,other,manager2])assert.equal((await mp('/api/users/revoke',{email})).status,403);
 const {users}=await (await h.request('/api/users',{cookie:m.cookie})).json();
 assert.equal(users.filter(x=>x.role==='admin').length,1);
 assert.equal(users.find(x=>x.email===owner).owner,true);
 assert.equal(users.filter(x=>x.role==='moderator').length,2);
 assert.equal((await mp('/api/taxonomy',{kind:'tags',action:'create',id:'moderator-tag',uk:'Тег',ro:'Etichetă'})).status,200);
 assert.equal((await h.request('/api/activity',{cookie:m.cookie})).status,200);
 const unpublished=await mp('/api/publish',{song:{...fixture,status:'unpublished'},sha});assert.equal(unpublished.status,200);
 assert.equal((await mp('/api/delete',{id:fixture.id,sha:(await unpublished.json()).sha})).status,200);
 assert.equal((await mp('/api/users/revoke',{email:editor})).status,200);
 assert.equal((await h.request('/api/songs',{cookie:e.cookie})).status,401);
 assert.equal((await post(a,'/api/users',{action:'role',email:other,role:'editor'})).status,200);
 assert.equal((await h.request('/api/users',{cookie:m.cookie})).status,403);
 assert.equal((await mp('/api/users',{action:'invite',email:editor,role:'editor'})).status,403);
 assert.equal((await post(a,'/api/users/revoke',{email:manager2})).status,200);
 assert.equal((await h.request('/api/songs',{cookie:m2.cookie})).status,401);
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
 const r=await p('/api/publish',{song:{...fixture,status:'published'},sha});assert.equal(r.status,200);const result=await r.json();assert.equal(result.status,'committed-not-deployed');
 const write=h.calls.find(x=>x.path.endsWith('/git/trees'));assert.equal(write.data.tree[0].path,'content/songs/'+fixture.id+'.json');assert(!JSON.stringify(write.data).includes(editor));
 assert.equal((await p('/api/publish',{song:{...fixture,status:'published'},sha})).status,409);
 const del=await h.request('/api/delete',{method:'POST',cookie:a.cookie,csrf:a.csrf,data:{id:fixture.id,sha:result.sha}});assert.equal(del.status,200);
 assert(h.DB.db.prepare("SELECT count(*) AS n FROM audit WHERE action='publish'").get().n===1);
});

test('bulk and taxonomy writes use atomic non-force commits with server-side role checks',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub'),p=(path,data)=>h.request(path,{method:'POST',cookie:a.cookie,csrf:a.csrf,data});
 await p('/api/users',{action:'invite',email:editor,role:'editor'});const e=await h.login(editor,'editor-sub'),ep=(path,data)=>h.request(path,{method:'POST',cookie:e.cookie,csrf:e.csrf,data});
 const create={kind:'tags',action:'create',id:'new-tag',uk:'Нова',ro:'Nou'};
 assert.equal((await ep('/api/taxonomy',create)).status,403);
 assert.equal((await h.request('/api/activity',{cookie:e.cookie})).status,403);
 assert.equal((await p('/api/taxonomy',create)).status,200);
 assert.equal((await ep('/api/classify',{kind:'tags',action:'add',id:'new-tag',items:[{id:fixture.id,sha:'c'.repeat(40)}]})).status,409);
 assert.equal((await ep('/api/classify',{kind:'tags',action:'add',id:'new-tag',items:[{id:fixture.id,sha}]})).status,200);
 assert.equal((await p('/api/taxonomy',{kind:'tags',action:'merge',id:'new-tag',target:'peace'})).status,200);
 const lastTree=h.calls.filter(c=>c.path.endsWith('/git/trees')).at(-1).data.tree;
 assert.equal(lastTree.length,2);
 assert.deepEqual(JSON.parse(lastTree.find(x=>x.path.includes('/songs/')).content).tags,['peace']);
 assert.equal((await ep('/api/bulk-publish',{songs:[fixture]})).status,409);
 const news={...fixture,id:'new-song',slug:'new-song',tags:[]};
 assert.equal((await ep('/api/bulk-publish',{songs:[news]})).status,200);
 const activity=await h.request('/api/activity',{cookie:a.cookie});assert.equal(activity.status,200);
 assert((await activity.json()).some(x=>x.action==='bulk-publish'));
 assert(h.calls.filter(c=>c.method==='PATCH').every(c=>c.data.force===false));
});
test('private workspace drafts synchronize only to the owner, protect concurrent revisions and never write public files',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub'),p=(path,data)=>h.request(path,{method:'POST',cookie:a.cookie,csrf:a.csrf,data});
 await p('/api/users',{action:'invite',email:editor,role:'editor'});await p('/api/users',{action:'invite',email:other,role:'editor'});
 const e=await h.login(editor,'editor-sub'),o=await h.login(other,'other-sub'),ep=(path,data)=>h.request(path,{method:'POST',cookie:e.cookie,csrf:e.csrf,data});
 const draft=structuredClone(fixture);draft.translations[Object.keys(draft.translations)[0]].title='';
 const payload={song:draft,sha,lang:Object.keys(draft.translations)[0],wizard:true,step:2};
 const before=h.calls.length;
 const created=await ep('/api/workspace/draft',payload);assert.equal(created.status,200);const d=await created.json();assert.match(d.revision,/^[a-f0-9-]{36}$/);
 assert.equal(h.calls.length,before);
 assert.equal((await ep('/api/workspace/draft',payload)).status,409);
 const remote=await h.request('/api/workspace/draft/'+draft.id,{cookie:e.cookie});assert.equal(remote.status,200);assert.equal((await remote.json()).step,2);
 for(const u of [a,o]){const r=await h.request('/api/workspace/drafts',{cookie:u.cookie});assert.deepEqual(await r.json(),[]);assert.equal((await h.request('/api/workspace/draft/'+draft.id,{cookie:u.cookie})).status,404)}
 assert.equal((await h.request('/api/workspace/draft',{method:'POST',cookie:e.cookie,csrf:'bad',data:{...payload,revision:d.revision}})).status,403);
 const updated=await ep('/api/workspace/draft',{...payload,revision:d.revision,step:3});assert.equal(updated.status,200);const d2=await updated.json();
 assert.equal((await ep('/api/workspace/draft/delete',{id:draft.id,revision:d.revision})).status,409);
 assert.equal((await ep('/api/workspace/draft/delete',{id:draft.id,revision:d2.revision})).status,200);
 assert.deepEqual(await (await h.request('/api/workspace/drafts',{cookie:e.cookie})).json(),[]);
 assert.equal(h.calls.length,before);
});
test('submissions remain private, only managers decide, returning does not publish, approving commits once',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub'),p=(path,data)=>h.request(path,{method:'POST',cookie:a.cookie,csrf:a.csrf,data});
 await p('/api/users',{action:'invite',email:editor,role:'editor'});await p('/api/users',{action:'invite',email:other,role:'editor'});
 const e=await h.login(editor,'editor-sub'),o=await h.login(other,'other-sub'),ep=(path,data)=>h.request(path,{method:'POST',cookie:e.cookie,csrf:e.csrf,data});
 const data={song:structuredClone(fixture),sha,note:'Please review'};
 const r=await ep('/api/workspace/review/submit',data);assert.equal(r.status,200);const {id}=await r.json();
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,0);
 assert.equal((await ep('/api/workspace/review/submit',data)).status,409);
 assert.equal((await h.request('/api/workspace/review/'+id,{cookie:o.cookie})).status,404);
 assert.equal((await h.request('/api/workspace/review/'+id,{cookie:a.cookie})).status,200);
 assert.deepEqual(await (await h.request('/api/workspace/reviews?all=1',{cookie:o.cookie})).json(),[]);
 assert.equal((await ep('/api/workspace/review/decision',{id,action:'approve'})).status,403);
 assert.equal((await p('/api/workspace/review/decision',{id,action:'return'})).status,400);
 assert.equal((await p('/api/workspace/review/decision',{id,action:'return',feedback:'Check spelling'})).status,200);
 let own=await (await h.request('/api/workspace/reviews',{cookie:e.cookie})).json();assert.equal(own[0].status,'returned');assert.equal(own[0].feedback,'Check spelling');
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,0);
 const second=await ep('/api/workspace/review/submit',data);assert.equal(second.status,200);const sid=(await second.json()).id;
 const approve=await p('/api/workspace/review/decision',{id:sid,action:'approve',feedback:'Approved'});assert.equal(approve.status,200);assert.equal((await approve.json()).status,'approved');
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,1);
 assert.equal((await p('/api/workspace/review/decision',{id:sid,action:'approve'})).status,409);
 own=await (await h.request('/api/workspace/reviews',{cookie:e.cookie})).json();assert(own.some(r=>r.status==='approved'&&r.commit_sha));
 const recent=await (await h.request('/api/workspace/recent',{cookie:e.cookie})).json();assert(recent.some(x=>x.id===fixture.id));
 assert.equal((await ep('/api/workspace/review/submit',data)).status,409);
});


test('administrator and moderator share the queue; first successful approval claims the review once',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub'),p=(u,path,data)=>h.request(path,{method:'POST',cookie:u.cookie,csrf:u.csrf,data});
 await p(a,'/api/users',{action:'invite',email:editor,role:'editor'});
 await p(a,'/api/users',{action:'invite',email:other,role:'moderator'});
 const e=await h.login(editor,'editor-sub'),m=await h.login(other,'mod-sub');
 const submit=()=>p(e,'/api/workspace/review/submit',{song:structuredClone(fixture),sha,note:'Please review'});
 let submitted=await submit();assert.equal(submitted.status,200);let {id}=await submitted.json();
 const queue=await (await h.request('/api/workspace/reviews?all=1',{cookie:m.cookie})).json();assert.equal(queue[0].id,id);
 assert.equal((await h.request('/api/workspace/review/'+id,{cookie:m.cookie})).status,200);
 assert.equal((await p(m,'/api/workspace/review/decision',{id,action:'return',feedback:'Please revise'})).status,200);
 assert.equal((await p(a,'/api/workspace/review/decision',{id,action:'approve'})).status,409);
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,0);
 submitted=await submit();assert.equal(submitted.status,200);id=(await submitted.json()).id;
 const results=await Promise.all([p(m,'/api/workspace/review/decision',{id,action:'approve'}),p(a,'/api/workspace/review/decision',{id,action:'approve'})]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,1);
 const detail=await (await h.request('/api/workspace/review/'+id,{cookie:e.cookie})).json();
 assert.equal(detail.status,'approved');assert.equal(detail.decision_by,results[0].status===200?other:owner);
 assert(detail.commit_sha);
 assert.equal((await p(m,'/api/workspace/review/decision',{id,action:'approve'})).status,409);
 assert.equal((await p(a,'/api/workspace/review/decision',{id,action:'return',feedback:'Late feedback'})).status,409);
});
test('public registered users are managed only by staff managers; editor cannot view contacts or approve',async()=>{
 const h=harness(),a=await h.login(owner,'owner-sub');
 const post=(path,data)=>h.request(path,{method:'POST',cookie:a.cookie,csrf:a.csrf,data});
 await post('/api/users',{action:'invite',email:editor,role:'editor'});
 const e=await h.login(editor,'editor-sub');
 h.env.ACCOUNTS=d1();
 assert.equal((await h.request('/api/registered-users',{cookie:e.cookie})).status,403);
 assert.equal((await h.request('/api/registered-users',{method:'POST',cookie:e.cookie,csrf:e.csrf,data:{id:'sample',action:'approve'}})).status,403);
 assert.equal((await h.request('/api/registered-users',{cookie:a.cookie})).status,200);
 assert.equal((await h.request('/api/registered-users',{method:'POST',cookie:a.cookie,csrf:'invalid',data:{id:'sample',action:'approve'}})).status,403);
});
