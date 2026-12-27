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
