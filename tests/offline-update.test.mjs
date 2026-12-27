import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {startOfflineUpdates} from '../src/offline-update.mjs';

function serviceWorkerHarness({dataVersion='new',failDownload=false}={}){
 const cfg={base:'/lyricos/',version:'new',urls:['/lyricos/','/lyricos/data.json','/lyricos/404.html']};
 const handlers={},calls=[],oldCache='lyricos-/lyricos/-old',newCache='lyricos-/lyricos/-new';
 const cache={
  async addAll(requests){
   calls.push('download');
   for(const request of requests){assert.equal(new URL(request.url).searchParams.get('release'),'new');assert.equal(request.cache,'reload')}
   if(failDownload)throw Error('offline');
  },
  async match(path,options){assert.equal(options.ignoreSearch,true);calls.push('verify');return {json:async()=>({version:dataVersion})}}
 };
 const self={location:{origin:'https://example.test'},addEventListener:(type,fn)=>handlers[type]=fn,skipWaiting:async()=>calls.push('skipWaiting'),clients:{claim:async()=>calls.push('claim')}};
 const caches={open:async key=>{assert.equal(key,newCache);return cache},keys:async()=>[oldCache,newCache,'unrelated'],delete:async key=>calls.push('delete:'+key)};
 vm.runInNewContext(fs.readFileSync('src/sw.js','utf8').replace('__CONFIG__',JSON.stringify(cfg)),{self,caches,Request,URL,Error});
 const dispatch=type=>{let work;handlers[type]({waitUntil:p=>work=p});return work};
 return {calls,dispatch,oldCache,newCache};
}
test('new release activates automatically only after validating complete offline cache',async()=>{
 const h=serviceWorkerHarness();
 await h.dispatch('install');
 assert.deepEqual(h.calls,['download','verify','skipWaiting']);
 await h.dispatch('activate');
 assert.deepEqual(h.calls,['download','verify','skipWaiting','delete:'+h.oldCache,'claim']);
});
test('failed or stale downloads preserve the previously installed library',async()=>{
 for(const options of [{dataVersion:'old'},{failDownload:true}]){
  const h=serviceWorkerHarness(options);
  await assert.rejects(h.dispatch('install'));
  assert.ok(h.calls.includes('delete:'+h.newCache));
  assert.ok(!h.calls.includes('delete:'+h.oldCache));
  assert.ok(!h.calls.includes('skipWaiting'));
 }
});

function clientHarness({current='old',pageVersion='old',safe=true,storage=new Map(),waiting=null,failed=false}={}){
 let reloads=0,checks=0,registrationOptions;
 const sw=new EventTarget();
 sw.controller=current?{version:current}:null;
 const reg=new EventTarget();
 reg.waiting=waiting;
 reg.update=async()=>{checks++;if(failed)throw Error('offline')};
 sw.register=async (url,options)=>{assert.equal(url,'/lyricos/sw.js');registrationOptions=options;return reg};
 const updater=startOfflineUpdates({
  serviceWorker:sw,scriptURL:'/lyricos/sw.js',pageVersion,canAutoReload:()=>safe,
  reload:()=>reloads++,storage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  readStatus:async controller=>controller?{ready:true,version:controller.version}:null
 });
 const change=async version=>{sw.controller={version};sw.dispatchEvent(new Event('controllerchange'));await new Promise(resolve=>setImmediate(resolve))};
 return {updater,change,reg,reloads:()=>reloads,checks:()=>checks,options:()=>registrationOptions,storage};
}
test('every startup requests an update without cached service worker scripts',async()=>{
 const h=clientHarness();await h.updater.ready;
 assert.equal(h.checks(),1);assert.deepEqual(h.options(),{updateViaCache:'none'});assert.equal(h.reloads(),0);
});
test('new controller refreshes idle page once and never loops',async()=>{
 const h=clientHarness();await h.updater.ready;
 await h.change('new');await h.change('new');assert.equal(h.reloads(),1);
 const next=clientHarness({current:'new',storage:h.storage});await next.updater.ready;assert.equal(next.reloads(),0);
});
test('an already active newer release refreshes an idle page at startup',async()=>{
 const h=clientHarness({current:'new'});await h.updater.ready;assert.equal(h.reloads(),1);
});
test('first installation does not reload a page already using that release',async()=>{
 const h=clientHarness({current:null});await h.updater.ready;await h.change('old');assert.equal(h.reloads(),0);
});
test('reading, presentation or interaction prevents automatic reload; manual check still works',async()=>{
 const h=clientHarness({safe:false});await h.updater.ready;await h.change('new');
 assert.equal(h.reloads(),0);
 assert.equal(await h.updater.checkNow(),'updating');assert.equal(h.reloads(),1);
});
test('a waiting complete release is allowed to activate without a settings visit',async()=>{
 let activated=false;
 const h=clientHarness({waiting:{postMessage:msg=>{assert.equal(msg,'SKIP_WAITING');activated=true}}});
 await h.updater.ready;assert.equal(activated,true);
});
test('offline update check fails safely without reloading the current page',async()=>{
 const h=clientHarness({failed:true});await h.updater.ready;assert.equal(h.reloads(),0);
 assert.equal(await h.updater.checkNow(),'unavailable');
});
