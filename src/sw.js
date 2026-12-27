const cfg=__CONFIG__,prefix='lyricos-'+cfg.base+'-',cacheName=prefix+cfg.version;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 try{
  const c=await caches.open(cacheName);
  // Bypass stale HTTP caches and require the data for this exact release.
  await c.addAll(cfg.urls.map(u=>{
   const url=new URL(u,self.location.origin);
   url.searchParams.set('release',cfg.version);
   return new Request(url,{cache:'reload'});
  }));
  const data=await c.match(cfg.base+'data.json',{ignoreSearch:true});
  if(!data||(await data.json()).version!==cfg.version)throw Error('Incomplete or stale library release');
 }catch(error){
  await caches.delete(cacheName);
  throw error;
 }
 // A failed install never replaces the currently available offline library.
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('message',e=>{
 if(e.data==='SKIP_WAITING')e.waitUntil(self.skipWaiting());
 if(e.data==='STATUS')e.ports[0]?.postMessage({version:cfg.version,ready:true});
});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(cfg.base))return;
 const canonical=u.pathname.endsWith('/index.html')?u.pathname.slice(0,-10):u.pathname;
 e.respondWith((async()=>{
  const c=await caches.open(cacheName);
  const hit=await c.match(canonical,{ignoreSearch:true});
  if(hit)return hit;
  try{return await fetch(e.request)}catch{
   if(e.request.mode==='navigate')return (await c.match(cfg.base+'404.html',{ignoreSearch:true}))||Response.error();
   return Response.error();
  }
 })());
});
