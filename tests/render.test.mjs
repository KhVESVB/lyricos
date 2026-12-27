import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import fs from 'node:fs';
test('all primary and song routes render expected text in a lightweight DOM harness',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));const sample=data.songs[0];assert.ok(sample);
 for(const path of ['','songs/','categories/','authors/','themes/','scripture/','favourites/','collections/','settings/','account/','about/','songs/'+sample.id+'/'+sample.slug+'/','presentation/']){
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

test('guest homepage ranks ten songs but never exposes numerical counts; active account sees counts',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 for(const active of [false,true]){
 const script=`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const active=${active},data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));
  const root={innerHTML:''},popular={innerHTML:''};
  const counts=[{id:data.songs[2].id,opens:73},{id:data.songs[0].id,opens:12}],ranking=counts.map(x=>x.id);
  const p={id:'test',status:'active',email:'user@example.test',expires:Date.now()/1000+3600};
  const state={favs:[],collections:[],recentSongs:[]};
  const account={token:'a'.repeat(64),profile:p,state,pending:[],verifiedAt:Date.now(),counts:[]};
  globalThis.location={origin:'https://khvesvb.github.io',pathname:'/lyricos/',search:'',href:'https://khvesvb.github.io/lyricos/'};
  globalThis.localStorage={getItem:k=>active&&k==='lyricos-account-v1'?JSON.stringify(account):null,setItem:()=>{},removeItem:()=>{}};
  globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:s==='#home-popular'?popular:null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{}},documentElement:{lang:''},addEventListener(){}};
  globalThis.fetch=async (url,opts)=>({ok:true,json:async()=>url.endsWith('/v1/popular')?{ranking,...(opts?.headers?.Authorization?{counts}:{})}:url.endsWith('/account/me')?{profile:p,state}:data});
  await import('./dist/app.mjs');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal((popular.innerHTML.match(/class="song-row"/g)||[]).length,10);
  if(active){
    assert.ok(popular.innerHTML.includes('Відкриттів: 73'));
    assert.ok(popular.innerHTML.includes('Відкриттів: 12'));
    assert.ok(popular.innerHTML.includes('Відкриттів: 0'));
  }else{
    assert.equal((popular.innerHTML.match(/locked-count/g)||[]).length,10);
    assert.ok(!popular.innerHTML.includes('Відкриттів: 73'));
    assert.ok(root.innerHTML.includes('Зареєструватися'));
  }
 `;
 execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
 }
});
