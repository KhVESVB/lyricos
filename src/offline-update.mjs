// The service worker activates only after the complete new library is cached.
// Refresh an idle startup page once; never interrupt someone's reading or projection.
export function readWorkerStatus(controller, timeout=1200){
 if(!controller)return Promise.resolve(null);
 return new Promise(resolve=>{
  const channel=new MessageChannel();
  let timer;
  const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value)};
  timer=setTimeout(()=>finish(null),timeout);
  channel.port1.onmessage=e=>finish(e.data);
  try{controller.postMessage('STATUS',[channel.port2])}catch{finish(null);channel.port2.close()}
 });
}

export function startOfflineUpdates({serviceWorker,scriptURL,pageVersion,canAutoReload,reload,storage,report=()=>{},unavailable=()=>{},readStatus=readWorkerStatus,now=Date.now}){
 const reloadKey='lyricos-auto-reload-v1';
 let registration,reloading=false,manualUntil=0;
 const watched=new WeakSet();
 async function sync(){
  const controller=serviceWorker.controller;
  const info=await readStatus(controller);
  if(controller!==serviceWorker.controller)return false;
  report(info);
  if(!info?.ready||typeof info.version!=='string'||info.version===pageVersion||reloading)return false;
  const manual=manualUntil>now();
  if(!manual&&!canAutoReload())return false;
  if(!manual){
   try{if(storage?.getItem(reloadKey)===info.version)return false;storage?.setItem(reloadKey,info.version)}catch{}
  }
  reloading=true;
  reload();
  return true;
 }
 function applyWaiting(){
  // Also handles any fully installed release already waiting from an older visit.
  registration?.waiting?.postMessage('SKIP_WAITING');
 }
 function watchInstalling(){
  const worker=registration?.installing;
  if(!worker||watched.has(worker))return;
  watched.add(worker);
  worker.addEventListener('statechange',()=>{
   if(worker.state==='installed')applyWaiting();
  });
 }
 serviceWorker.addEventListener('controllerchange',()=>void sync());
 const ready=(async()=>{
  try{
   registration=await serviceWorker.register(scriptURL,{updateViaCache:'none'});
   registration.addEventListener('updatefound',watchInstalling);
   watchInstalling();
   applyWaiting();
   void sync();
   await registration.update().catch(()=>{});
   watchInstalling();
   applyWaiting();
   await sync();
  }catch{unavailable()}
 })();
 return {
  ready,
  async checkNow(){
   manualUntil=now()+60000;
   await ready;
   if(!registration)return 'unavailable';
   try{
    await registration.update();
    watchInstalling();
    applyWaiting();
    return (await sync())||reloading||registration.waiting||registration.installing?'updating':'current';
   }catch{return 'unavailable'}
  }
 };
}
