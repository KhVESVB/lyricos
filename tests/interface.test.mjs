import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolveInterface,mobileEntry,clearMobileEntry,recentItems,availableHistory} from '../src/interface.mjs';
test('automatic and manually overridden device layouts',()=>{
 assert.equal(resolveInterface('auto',true),'mobile');
 assert.equal(resolveInterface('auto',false),'desktop');
 assert.equal(resolveInterface('desktop',true),'desktop');
 assert.equal(resolveInterface('mobile',false),'mobile');
 assert.equal(resolveInterface('unexpected',true),'mobile');
});
test('shared mobile links override only the current browser session and can be cleared',()=>{
 const values=new Map(),session={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 assert.equal(mobileEntry('',session),false);
 assert.equal(mobileEntry('?interface=desktop',session),false);
 assert.equal(mobileEntry('?view=search&interface=mobile',session),true);
 assert.equal(mobileEntry('',session),true);
 assert.equal(mobileEntry('',undefined),false);
 clearMobileEntry(session);
 assert.equal(mobileEntry('',session),false);
 const denied={setItem(){throw Error('Denied')},getItem(){throw Error('Denied')}};
 assert.equal(mobileEntry('?interface=mobile',denied),true);
 assert.equal(mobileEntry('',denied),false);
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
  {path:'',search:'?interface=mobile',mobile:false,prefs:{interfaceMode:'desktop'},mode:'mobile',expect:['mobile-nav','dashboard-mobile-personal']},
  {path:'songs/',search:'?view=search&interface=mobile',mobile:false,prefs:{interfaceMode:'desktop'},mode:'mobile',expect:['list-search','mobile-nav']},
  {path:'categories/',search:'?interface=mobile',mobile:false,prefs:{interfaceMode:'desktop'},mode:'mobile',expect:['mobile-nav','Категорії']},
  {path:'popularity/',search:'?interface=mobile',mobile:false,prefs:{interfaceMode:'desktop'},mode:'mobile',expect:['mobile-nav','Рейтинг пісень']},
  {path:'settings/',search:'?interface=mobile',mobile:false,prefs:{interfaceMode:'desktop'},mode:'mobile',expect:['interface-mode','mobile-nav']},
  {path:'songs/',search:'?view=search',sessionMobile:true,mobile:false,prefs:{interfaceMode:'desktop'},mode:'mobile',expect:['list-search','mobile-nav']},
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
   const sessionValues=new Map(c.sessionMobile?[['lyricos-mobile-entry-v1','1']]:[]);
   globalThis.window={sessionStorage:{getItem:k=>sessionValues.get(k),setItem:(k,v)=>sessionValues.set(k,v),removeItem:k=>sessionValues.delete(k)},addEventListener(){}};
   globalThis.setInterval=()=>0;
   globalThis.history={replaceState:(_a,_b,url)=>{location.search=new URL(url,'http://localhost').search}};
   globalThis.matchMedia=q=>({matches:q.includes('max-width')&&c.mobile,addEventListener(){}});
   globalThis.localStorage={getItem:k=>k==='lyricos-v1'?stored:null,setItem:(k,v)=>{if(k==='lyricos-v1')stored=v}};
   globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:null,body,documentElement:{lang:''},addEventListener:(event,fn)=>handlers[event]=fn};
   globalThis.fetch=async()=>({ok:true,json:async()=>data});
   await import('./dist/app.mjs');
   assert.equal(body.dataset.interface,c.mode);
   if(c.search?.includes('interface=mobile')||c.sessionMobile){
    assert.equal(JSON.parse(stored).interfaceMode,'desktop');
    assert.equal(sessionValues.get('lyricos-mobile-entry-v1'),'1');
   }
   assert.equal(body.dataset.visual,c.prefs.visualStyle==='modern'?'modern':'classic');
   for(const part of c.expect)assert.ok(root.innerHTML.includes(part),part);
   if(c.path===''){
    const order=['class="dashboard-popular"','<h2>Категорії</h2>','class="dashboard-recent"','class="dashboard-favourites"','class="footer"'].map(part=>root.innerHTML.indexOf(part));
    assert.ok(order.every(i=>i>=0));
    const [popular,categories,recent,favourites,footer]=order;
    assert.ok(popular<recent&&recent<favourites&&favourites<footer);
    if(c.mode==='mobile'){assert.ok(popular<categories&&categories<recent);assert.ok(root.innerHTML.includes('dashboard-mobile-personal'))}
    else{assert.ok(favourites<categories);assert.ok(!root.innerHTML.includes('dashboard-mobile-personal'))}
   }

   if(c.path.startsWith('songs/')&&c.path!=='songs/')assert.equal(JSON.parse(stored).recentSongs,undefined);
   if(c.path==='settings/'){
    handlers.change({target:{id:'interface-mode',value:'desktop'}});
    assert.equal(body.dataset.interface,'desktop');
    assert.equal(sessionValues.has('lyricos-mobile-entry-v1'),false);
    assert.equal(new URLSearchParams(location.search).has('interface'),false);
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

test('automatic homepage viewport changes move the same personal cards after categories only on mobile',()=>{
 execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});
 const script=`
  import assert from 'node:assert/strict';
  import fs from 'node:fs';
  const data=JSON.parse(fs.readFileSync('dist/data.json','utf8')),root={innerHTML:''},body={dataset:{},classList:{toggle(){},remove(){}},style:{}};
  const id=data.songs[0].id,profile={id:'test',status:'active',expires:Date.now()/1000+3600},state={favs:[id],collections:[],recentSongs:[id]};
  const saved=new Map([['lyricos-account-v1',JSON.stringify({token:'a'.repeat(64),profile,state,pending:[],verifiedAt:Date.now()})]]),field={id:'home-search',value:'Тест',focus(){}};
  let device={matches:false,addEventListener:(event,fn)=>device.change=fn};
  globalThis.location={pathname:'/lyricos/',search:'',href:'http://localhost/lyricos/'};
  globalThis.matchMedia=()=>device;
  globalThis.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  globalThis.document={querySelector:s=>s.includes('meta')?{content:'/lyricos/'}:s==='#app'?root:s==='#home-search'?field:null,body,documentElement:{lang:''},activeElement:field,addEventListener(){}};
  globalThis.window={addEventListener(){}};
  globalThis.setInterval=()=>0;
  globalThis.fetch=async url=>({ok:true,json:async()=>url.endsWith('/account/me')?{profile,state}:data});
  await import('./dist/app.mjs');await new Promise(resolve=>setImmediate(resolve));
  function verify(mobile){
   assert.equal(body.dataset.interface,mobile?'mobile':'desktop');
   const html=root.innerHTML,category=html.indexOf('<h2>Категорії</h2>'),recent=html.indexOf('class="dashboard-recent"'),fav=html.indexOf('class="dashboard-favourites"');
   assert.ok(category>=0&&recent>=0&&fav>recent);
   assert.equal(category<recent,mobile);
   assert.ok(html.slice(recent,fav).includes('data-id="'+id+'"'));
   assert.ok(html.slice(fav).includes('data-id="'+id+'"'));
   assert.equal(field.value,'Тест');
  }
  verify(false);
  device.matches=true;device.change();verify(true);
  device.matches=false;device.change();verify(false);
 `;
 execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'});
});
