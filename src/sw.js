const cfg=__CONFIG__,cacheName='lyricos-'+cfg.base+'-'+cfg.version;
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(cacheName);await c.addAll(cfg.urls.map(u=>new Request(u,{cache:'reload'})))} )()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('lyricos-'+cfg.base+'-')&&k!==cacheName)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting();if(e.data==='STATUS')e.ports[0]?.postMessage({version:cfg.version,ready:true})});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(cfg.base))return;
const canonical=u.pathname.endsWith('/index.html')?u.pathname.slice(0,-10):u.pathname;
e.respondWith((async()=>{const c=await caches.open(cacheName);const hit=await c.match(canonical,{ignoreSearch:true});if(hit)return hit;try{return await fetch(e.request)}catch{if(e.request.mode==='navigate')return (await c.match(cfg.base+'404.html'))||Response.error();return Response.error()}})());
});
