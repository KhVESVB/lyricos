import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import fs from 'node:fs';
test('all primary and song routes render expected text in a lightweight DOM harness',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));const sample=data.songs[0];assert.ok(sample);
 for(const path of ['','songs/','categories/','authors/','themes/','scripture/','favourites/','collections/','settings/','about/','songs/'+sample.id+'/'+sample.slug+'/','presentation/']){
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

test('homepage renders ten popularity rows with actual count beside language, including zero and unavailable states',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const script=`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));
  const root={innerHTML:''},popular={innerHTML:''};
  const counts=[{id:data.songs[2].id,opens:73},{id:data.songs[0].id,opens:12}];
  globalThis.location={origin:'https://khvesvb.github.io',pathname:'/lyricos/',search:'',href:'https://khvesvb.github.io/lyricos/'};
  globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
  globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:s==='#home-popular'?popular:null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{}},documentElement:{lang:''},addEventListener(){}};
  globalThis.fetch=async url=>({ok:true,json:async()=>url.endsWith('/v1/popular')?{counts}:data});
  await import('./dist/app.mjs');
  assert.ok(root.innerHTML.includes('Кількість відкриттів недоступна'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal((popular.innerHTML.match(/class="song-row"/g)||[]).length,10);
  assert.equal((popular.innerHTML.match(/class="open-count"/g)||[]).length,10);
  assert.ok(popular.innerHTML.includes('Відкриттів: 73'));
  assert.ok(popular.innerHTML.includes('Відкриттів: 12'));
  assert.ok(popular.innerHTML.includes('Відкриттів: 0'));
  assert.ok(popular.innerHTML.indexOf('Відкриттів: 73')<popular.innerHTML.indexOf('Відкриттів: 12'));
  assert.ok(/class="langs"[^>]*>[^<]+<\\/span><span class="open-count"/.test(popular.innerHTML));
 `;
 execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
});
