import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolveInterface,recentItems,availableHistory} from '../src/interface.mjs';
test('automatic and manually overridden device layouts',()=>{
 assert.equal(resolveInterface('auto',true),'mobile');
 assert.equal(resolveInterface('auto',false),'desktop');
 assert.equal(resolveInterface('desktop',true),'desktop');
 assert.equal(resolveInterface('mobile',false),'mobile');
 assert.equal(resolveInterface('unexpected',true),'mobile');
});
test('local history is deduplicated, bounded, most recent first and excludes removed songs',()=>{
 assert.deepEqual(recentItems(['a','b','c'],'b',2),['b','a']);
 assert.deepEqual(recentItems(null,'  search  ',8),['search']);
 assert.deepEqual(availableHistory(['missing','b','b','a'],[{id:'a'},{id:'b'}]),[{id:'b'},{id:'a'}]);
});
test('public interfaces share data, preserve old preferences, expose search, history, mobile tools and settings',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));
 const song=data.songs[0],songPath='songs/'+song.id+'/'+song.slug+'/';
 const cases=[
  {path:'',mobile:true,prefs:{recentSongs:[song.id],favs:[song.id]},mode:'mobile',expect:['Нещодавно відкриті','dashboard-favourites','home-popular','view=search','mobile-nav','data-key="presentation"']},
  {path:'',mobile:false,prefs:{interfaceMode:'mobile',visualStyle:'modern',favs:[song.id]},mode:'mobile',expect:['dashboard-grid']},
  {path:'',mobile:true,prefs:{interfaceMode:'desktop',visualStyle:'classic'},mode:'desktop',expect:['sidebar','dashboard-grid']},
  {path:'songs/',search:'?view=search',mobile:true,prefs:{recentSearches:['Тестовий пошук']},mode:'mobile',expect:['list-search','category-filter','language-filter','Тестовий пошук']},
  {path:songPath,mobile:true,prefs:{},mode:'mobile',expect:['reader-primary','reader-extra','reader-tools','data-action="full"']},
  {path:'settings/',mobile:true,prefs:{visualStyle:'modern'},mode:'mobile',expect:['interface-mode','visual-style','Встановити додаток','Android','iPhone / iPad','offline-status']},
  {path:'presentation/',mobile:true,prefs:{},mode:'mobile',expect:['op-song','projector-open','op-next']}
 ];
 for(const c of cases){
  const script=`
   import assert from 'node:assert/strict';
   import fs from 'node:fs';
   const c=${JSON.stringify(c)},data=JSON.parse(fs.readFileSync('dist/data.json','utf8')),root={innerHTML:''},body={dataset:{},classList:{toggle(){},remove(){}},style:{}},handlers={};
   let stored=JSON.stringify(c.prefs);
   globalThis.location={pathname:'/lyricos/'+c.path,search:c.search||'',href:'http://localhost/lyricos/'+c.path};
   globalThis.matchMedia=q=>({matches:q.includes('max-width')&&c.mobile,addEventListener(){}});
   globalThis.localStorage={getItem:k=>k==='lyricos-v1'?stored:null,setItem:(k,v)=>{if(k==='lyricos-v1')stored=v}};
   globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:null,body,documentElement:{lang:''},addEventListener:(event,fn)=>handlers[event]=fn};
   globalThis.fetch=async()=>({ok:true,json:async()=>data});
   await import('./dist/app.mjs');
   assert.equal(body.dataset.interface,c.mode);
   assert.equal(body.dataset.visual,c.prefs.visualStyle==='modern'?'modern':'classic');
   for(const part of c.expect)assert.ok(root.innerHTML.includes(part),part);
   if(c.path.startsWith('songs/')&&c.path!=='songs/')assert.equal(JSON.parse(stored).recentSongs[0],data.songs[0].id);
   if(c.path==='settings/'){
    handlers.change({target:{id:'interface-mode',value:'desktop'}});
    assert.equal(body.dataset.interface,'desktop');
    handlers.change({target:{id:'visual-style',value:'classic'}});
    assert.equal(body.dataset.visual,'classic');
    assert.equal(JSON.parse(stored).interfaceMode,'desktop');
    assert.equal(JSON.parse(stored).visualStyle,'classic');
   }
  `;
  execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
 }
});

test('live search filters and submitted history work without server requests',()=>{
 const script=`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const data=JSON.parse(fs.readFileSync('dist/data.json','utf8')),root={innerHTML:''},results={innerHTML:''},recent={innerHTML:''},global={value:''},field={value:''},handlers={};
  let stored='{}';
  globalThis.location={pathname:'/lyricos/songs/',search:'?view=search',href:'http://localhost/lyricos/songs/?view=search'};
  globalThis.history={replaceState:(_a,_b,url)=>{location.search=new URL(url,'http://localhost').search}};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.localStorage={getItem:k=>k==='lyricos-v1'?stored:null,setItem:(k,v)=>{if(k==='lyricos-v1')stored=v}};
  const map={'#app':root,'#results':results,'#recent-searches':recent,'#global-search':global,'#list-search':field};
  globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:map[s]||null,body:{dataset:{},classList:{toggle(){},remove(){}},style:{}},documentElement:{lang:''},addEventListener:(event,fn)=>handlers[event]=fn};
  globalThis.fetch=async()=>({ok:true,json:async()=>data});
  await import('./dist/app.mjs');
  const sample=data.songs.find(s=>s.categories.length),t=Object.values(sample.translations)[0].title;
  handlers.input({target:{id:'list-search',value:t}});
  assert.ok(results.innerHTML.includes('<mark>'));assert.ok(results.innerHTML.includes(sample.id));assert.equal(global.value,t);
  handlers.submit({target:{id:'list-search-form'},preventDefault(){}});
  assert.equal(JSON.parse(stored).recentSearches[0],t);
  assert.equal(new URLSearchParams(location.search).get('q'),t);
  handlers.change({target:{id:'category-filter',value:sample.categories[0]}});
  assert.equal(new URLSearchParams(location.search).get('category'),sample.categories[0]);
  handlers.change({target:{id:'language-filter',value:Object.keys(sample.translations)[0]}});
  assert.ok(new URLSearchParams(location.search).get('langfilter'));
 `;
 execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
});
