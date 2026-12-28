import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import fs from 'node:fs';
test('all primary and song routes render expected text in a lightweight DOM harness',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));const sample=data.songs[0];assert.ok(sample);
 for(const path of ['','songs/','popularity/','categories/','authors/','themes/','scripture/','favourites/','collections/','settings/','account/','about/','songs/'+sample.id+'/'+sample.slug+'/','presentation/']){
  const script=`
    import fs from 'node:fs';
    const root={innerHTML:''};
    globalThis.location={pathname:'/lyricos/'+${JSON.stringify(path)},search:'',href:'http://localhost/lyricos/'+${JSON.stringify(path)}};
    globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
    globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{}},documentElement:{lang:''},addEventListener(){}};
    globalThis.fetch=async()=>({ok:true,json:async()=>JSON.parse(fs.readFileSync('dist/data.json','utf8'))});
    await import('./dist/app.mjs');
    if(location.pathname==='/lyricos/'&&!root.innerHTML.includes('Найпопулярніші пісні'))throw Error('popularity section missing');
    if(!root.innerHTML.includes('class="shell"')||!root.innerHTML.includes('<h1>'))throw Error('route failed');
    console.log('ok');
  `;
  assert.ok(execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'}).includes('ok'),path);
 }
});

test('homepage shows at most ten ranked songs, archive shows all, guests can open a count-registration dialog',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 for(const active of [false,true])for(const archive of [false,true]){
 const script=`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const active=${active},archive=${archive},data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));
  Date.now=()=>Date.parse('2027-01-02T12:00:00Z');
  const root={innerHTML:''},popular={innerHTML:''},events={};
  const counts=data.songs.slice(0,12).map((s,i)=>({id:s.id,opens:73-i})),ranking=counts.map(x=>x.id);
  const p={id:'test',status:'active',email:'user@example.test',expires:Date.now()/1000+3600};
  const state={favs:[],collections:[],recentSongs:[]};
  const account={token:'a'.repeat(64),profile:p,state,pending:[],verifiedAt:Date.now(),counts:[]};
  const saved=new Map();if(active)saved.set('lyricos-account-v1',JSON.stringify(account));
  const dialog={innerHTML:'',setAttribute(){},addEventListener(){},showModal(){this.open=true},remove(){}};
  globalThis.location={origin:'https://khvesvb.github.io',pathname:'/lyricos/'+(archive?'popularity/':''),search:archive?'?year=2026':'',href:'https://khvesvb.github.io/lyricos/'};
  globalThis.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:s===(archive?'#annual-popular':'#home-popular')?popular:null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{},append(){}},documentElement:{lang:''},createElement:()=>dialog,addEventListener:(k,fn)=>events[k]=fn};
  globalThis.fetch=async (url,opts)=>({ok:true,json:async()=>url.includes('/v1/popular?year=')?{year:Number(new URL(url).searchParams.get('year')),ranking,...(opts?.headers?.Authorization?{counts}:{})}:url.endsWith('/account/me')?{profile:p,state}:data});
  await import('./dist/app.mjs');
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(root.innerHTML.includes('Найпопулярніші пісні '+(archive?2026:2027)+' року'));
  assert.ok(root.innerHTML.includes('Рейтинг пісень'));
  assert.equal((popular.innerHTML.match(/class="song-row"/g)||[]).length,archive?12:10);
  if(archive){assert.ok(root.innerHTML.includes('id="ranking-year"'));assert.ok(root.innerHTML.includes('value="2027"'))}
  else assert.ok(root.innerHTML.includes('popularity/?year=2026'));
  if(active){
    assert.ok(popular.innerHTML.includes('Відкриттів: 73'));
    assert.ok(popular.innerHTML.includes('count-eye'));
  }else{
    assert.equal((popular.innerHTML.match(/data-action="view-count"/g)||[]).length,archive?12:10);
    assert.ok(!popular.innerHTML.includes('🔒'));assert.ok(!popular.innerHTML.includes('Відкриттів: 73'));
    await events.click({target:{closest:s=>s==='[data-action]'?{dataset:{action:'view-count'}}:null}});
    assert.equal(dialog.open,true);
    assert.ok(dialog.innerHTML.includes('Зареєструватися'));assert.ok(dialog.innerHTML.includes('Увійти'));assert.ok(dialog.innerHTML.includes('Закрити'));
    assert.equal(location.href,'https://khvesvb.github.io/lyricos/');
  }
 `;
 execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
 }
});

test('collection song picker filters immediately, handles empty results, and adds the selected song',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const script=`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const data=JSON.parse(fs.readFileSync('dist/data.json','utf8')),sample=data.songs[0];
  const profile={id:'test',status:'active',email:'user@example.test',expires:Date.now()/1000+3600};
  const state={favs:[],collections:[{id:'test-collection',name:'Test collection',entries:[]}],recentSongs:[]};
  const account={token:'a'.repeat(64),profile,state,pending:[],verifiedAt:Date.now(),counts:[]};
  const saved=new Map([['lyricos-account-v1',JSON.stringify(account)]]);
  const root={innerHTML:''},select={innerHTML:'',value:'',disabled:false},add={disabled:false},status={textContent:''},events={};
  globalThis.location={origin:'https://khvesvb.github.io',pathname:'/lyricos/collections/',search:'?collection=test-collection',href:'https://khvesvb.github.io/lyricos/collections/?collection=test-collection'};
  globalThis.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:s==='#add-song'?select:s==='[data-action="add-entry"]'?add:s==='#collection-search-status'?status:null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{}},documentElement:{lang:''},addEventListener:(name,handler)=>events[name]=handler};
  globalThis.fetch=async url=>({ok:true,json:async()=>url.endsWith('/account/me')?{profile,state}:data});
  await import('./dist/app.mjs');
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(root.innerHTML.includes('id="collection-search"'));
  const input=value=>events.input({target:{id:'collection-search',value}});
  input(Object.values(sample.translations)[0].title);
  assert.ok(select.innerHTML.includes('value="'+sample.id+'"'));
  assert.ok((select.innerHTML.match(/<option/g)||[]).length<data.songs.length);
  assert.equal(add.disabled,false);
  assert.ok(status.textContent.startsWith('Знайдено:'));
  input('zzzxxyyvvvqqqq0000');
  assert.ok(select.innerHTML.includes('Нічого не знайдено'));
  assert.equal(select.disabled,true);assert.equal(add.disabled,true);
  input('');
  assert.equal((select.innerHTML.match(/<option/g)||[]).length,data.songs.length);
  assert.equal(add.disabled,false);
  input(Object.values(sample.translations)[0].title);
  select.value=sample.id;
  await events.click({target:{closest:s=>s==='[data-action]'?{dataset:{action:'add-entry'}}:null}});
  const pending=JSON.parse(saved.get('lyricos-account-v1')).pending;
  assert.ok(pending.some(op=>op.type==='collection-put'&&op.value.entries[0]?.songId===sample.id));
  assert.ok(root.innerHTML.includes('data-entry-lang='));
 `;
 execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
});

test('successful approved-user login returns home; registration, inactive states, manual profiles and email changes stay on profile',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 for(const scenario of ['active','incomplete','pending','suspended','manual','email','passkey-enroll','guest']){
  const script=`
   import assert from 'node:assert/strict';
   import fs from 'node:fs';
   const scenario=${JSON.stringify(scenario)},data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));
   const profile={id:'test',status:['manual','email','passkey-enroll'].includes(scenario)?'active':scenario,email:'user@example.test',expires:Date.now()/1000+3600};
   const state={favs:[],collections:[],recentSongs:[]};
   const account={token:'a'.repeat(64),profile,state,pending:[],verifiedAt:Date.now(),counts:[]};
   const saved=new Map(['manual','email'].includes(scenario)?[['lyricos-account-v1',JSON.stringify(account)]]:[]);
   const flow=new Map([['lyricos-login-flow-v1',JSON.stringify({mode:['email','passkey-enroll'].includes(scenario)?scenario:'login',state:'state',verifier:'verifier',at:Date.now(),userId:'test'})]]);
   const storage=map=>({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
   const root={innerHTML:''};let redirect='',cleared=false;
   globalThis.location={origin:'https://khvesvb.github.io',pathname:'/lyricos/account/',search:'',hash:['manual','guest'].includes(scenario)?'':'#code=test&state=state',href:'https://khvesvb.github.io/lyricos/account/',replace:url=>{redirect=url}};
   globalThis.history={replaceState:()=>{cleared=true;location.hash=''}};
   globalThis.localStorage=storage(saved);globalThis.window={sessionStorage:storage(flow),addEventListener(){}};
   globalThis.setInterval=()=>0;
   globalThis.SimpleWebAuthnBrowser={browserSupportsWebAuthn:()=>true};
   globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{}},documentElement:{lang:''},addEventListener(){}};
   globalThis.fetch=async url=>({ok:true,json:async()=>url.endsWith('/account/exchange')?{profile,token:account.token}:url.endsWith('/account/email')?{profile}:url.endsWith('/account/me')?{profile,state}:data});
   await import('./dist/app.mjs');
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(redirect,scenario==='active'?'/lyricos/':'');
   assert.equal(cleared,!['manual','guest'].includes(scenario));
   if(scenario!=='active'){
    assert.ok(root.innerHTML.includes('class="btn account-home" href="/lyricos/"'));
    assert.ok(root.innerHTML.includes('На головну'));
    if(scenario==='incomplete')assert.ok(root.innerHTML.includes('Надіслати заявку'));
    if(scenario==='pending')assert.ok(root.innerHTML.includes('Очікує схвалення'));
    if(scenario==='suspended')assert.ok(root.innerHTML.includes('Доступ неактивний'));
    if(['manual','email','passkey-enroll'].includes(scenario)){
     assert.ok(root.innerHTML.includes('Швидкий вхід'));
     assert.ok(root.innerHTML.indexOf('Швидкий вхід')<root.innerHTML.indexOf('user@example.test'));
    }
    if(scenario==='guest'){
     assert.ok(root.innerHTML.includes('Швидкий вхід'));
     assert.ok(root.innerHTML.indexOf('Швидкий вхід')<root.innerHTML.indexOf('Особистий пісенник'));
    }
   }
  `;
  execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
 }
});
