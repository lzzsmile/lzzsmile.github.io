/* One complete, immutable app shell per release. Never touches user data. */
const VERSION='0.9.11';
const BASE=new URL('./',self.location.href).href;
const PREFIX=`starwish-garden:${BASE}:`;
// BEGIN GENERATED RELEASE
const RELEASE_ID='1bb18114cbd22e9f';
const ASSET_ENTRIES=[["./celebrations/celebration.css","sha256-2OHCq6oQ69ViQqlnqxj4U3NUMc767n22KutnnpL1eCA="],["./celebrations/catalog.mjs","sha256-cjNsmIdzR294RoqJTcgsHxEanswfr2GMqb2a61ScVlw="],["./celebrations/fallback.mjs","sha256-Z1ejvR2WYETgvN52prxanB61yGf78CL6oETpdRsg+5o="],["./celebrations/gestures.mjs","sha256-YDV/HarZ1vxNkeZvjYsDgXQHC/JleWPmq2x6vPlgMx4="],["./celebrations/interaction.mjs","sha256-nRr1Jj/dYTnoXZoTOqmeLXfxpoojSn0vOpb03B/ma40="],["./celebrations/scenery.mjs","sha256-/WlqZsnmmE4IYG99Xogc334DEsieMjLnnoApnPanAYk="],["./celebrations/world.mjs","sha256-sE/ApnqueSa7gFwpwEUSXw+Uy0SRsQLUxtRupX2dEZk="],["./three-interactions.mjs","sha256-oyzcnFt6xILuRWWiyqG/Vl1/dGQspB/XduN+Kac2LXk="],["./scene3d/components.mjs","sha256-yQcM9UhQowsBJlXzZCFVizZ72/KdExXVUhkzEKJ6N/4="],["./scene3d/world.mjs","sha256-HWq0GxopyuaWBSS8Heu4TVaCf9lKKsiO5XiZhvcncsw="],["./vendor/three.module.js","sha256-yCEcaTRdLplJ3HqKyWk4BJeqBgClqKxqRZyM0C3Zy4o="],["./vendor/three.core.js","sha256-lDN7vN5j5h65VPANKtctEi0cw9w+DeaOVyd+yj0wr0c="],["./vendor/OrbitControls.js","sha256-BoZKD8tkdzC/vGkLbCWhIRmdcWo+KZpAFYUJy9JHw78="],["./","sha256-WuKaLTtuWzNdeeDn3Ya1cNjUIMC38F7wsZPsD60u9+4="],["./index.html","sha256-WuKaLTtuWzNdeeDn3Ya1cNjUIMC38F7wsZPsD60u9+4="],["./growth-app.mjs","sha256-l9Pktrel2T6zawiva+Nrtq95PsvaP/jS2xxOzwb7w/Y="],["./home-companion.mjs","sha256-PRObQM9BqFucBxsGAp4srGTc4gtWo+JmTCj4IMZX0TU="],["./growth-model.mjs","sha256-GXxoLGMNqoNB1QlgtYkjvrboFKKWuHqcJh+R7lItIkE="],["./growth.css","sha256-GTEDDjVVpbpu3LZba7sbDOxB3YtYjentzrmXr4weuUU="],["./star-path.css","sha256-rLWQSyqjpUJHaXNiqHlBZHq7iXqNXQP1HVABEpdKUUQ="],["./star-path.mjs","sha256-qtzV7G4xPbQnZ+PI30KMQSbNxK9PgZ4fNiQrSTFe4Q4="],["./growth-interactions.mjs","sha256-BGZnnGnPj5JRbXGWrdv/EJN5f/LD03JhXTiLUdK0aEE="],["./growth-interactions.css","sha256-q1Qyo+tUMWOxXUTz3YVK8gzQ2XkwqMSdejVUjC3ssik="],["./update.mjs","sha256-vLkib7d//r6hqHh7oXH0jx77DCMtDUmMEEYGFhSb9qM="],["./model.mjs","sha256-gCx8uulU2i/OylfcaTlpnszUXXVb9UaI9CTHAiwhQFo="],["./art.mjs","sha256-b0zS9fUJbJQ3pH/m2BoOCO/5O8AEQyeXzDrXaYqRLfU="],["./companion-photo.mjs","sha256-fwvlj+lzHYgZEC8UUyoU334Dby+flsNSbyxXkTi+J/w="],["./photo-decode-worker.mjs","sha256-CnZVhAkyoSvy8IHTa+FWHKKIxaOPWZeeUbfky2qwdKc="],["./manifest.webmanifest","sha256-8QCj/E6GWmrIdFmu93aHY/53QiZH6uH/4tO0YOwYa+U="],["./assets/icon.svg","sha256-UpHGZGkSwkYVgr9mvNdvnTptHeH3WzEyG0FaP4DHKRI="],["./assets/icon-192.png","sha256-ISVeSdqVX1L94161FjW2/uNM42j9yoJ7qLxIMicXiIc="],["./assets/icon-512.png","sha256-5pV02KxjXDSo/lfb3ntgbp068nL9FYO1CNaokBr+UMM="],["./assets/apple-touch-icon.png","sha256-BAYovzVCxZ1U88/Qq/1lp+ENBwFS+u89PqM4Je7+kZQ="]];
// END GENERATED RELEASE
const CACHE=PREFIX+'v'+VERSION+'-'+RELEASE_ID;
const INTEGRITY=new Map(ASSET_ENTRIES.map(([path,integrity])=>[new URL(path,BASE).href,integrity]));
const ASSETS=[...INTEGRITY.keys()];
self.addEventListener('install',event=>event.waitUntil(
  // Bypass HTTP caches as well as the old worker. addAll fails atomically if any asset fails.
  caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload',integrity:INTEGRITY.get(url)}))))
));
// A new release waits until the user chooses it, or all old windows have closed.
self.addEventListener('message',event=>{
  if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());
  if(event.data?.type==='GET_VERSION')event.ports[0]?.postMessage({version:VERSION});
});
self.addEventListener('activate',event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(BASE))return;
  const navigation=request.mode==='navigate';
  const entry=new URL(url);entry.search='';entry.hash='';
  if(navigation&&![BASE,new URL('./index.html',BASE).href].includes(entry.href))return;
  if(!navigation&&!ASSETS.includes(url.href))return;
  const key=navigation?BASE:url.href;
  event.respondWith((async()=>{
    // A page and its modules/styles come from the same complete release, online or offline.
    const cached=await (await caches.open(CACHE)).match(key);
    if(cached)return cached;
    try{return await fetch(new Request(request,{cache:'no-store',integrity:INTEGRITY.get(key)}));}catch{return Response.error();}
  })());
});
