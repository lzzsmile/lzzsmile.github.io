/* One complete, immutable app shell per release. Never touches user data. */
const VERSION='0.8.0';
const BASE=new URL('./',self.location.href).href;
const PREFIX=`starwish-garden:${BASE}:`;
// BEGIN GENERATED RELEASE
const RELEASE_ID='59fdb5436eb9d237';
const ASSET_ENTRIES=[["./celebrations/celebration.css","sha256-rqkAM3UtqWINert9XDd0ivm9IvcinqxFWCFncXSpxhs="],["./celebrations/catalog.mjs","sha256-pXTOqm5i/hXL4RK9YeoN3MjOEihMvdBNxEzd7Gz3dME="],["./celebrations/fallback.mjs","sha256-OtYWiO/m4LCxcyWZj/c9jo4o26RUIcfvxESX20ZxzwI="],["./celebrations/gestures.mjs","sha256-YDV/HarZ1vxNkeZvjYsDgXQHC/JleWPmq2x6vPlgMx4="],["./celebrations/interaction.mjs","sha256-1dOFQUoMHWh5CxFSeeqxbY33ohI+9kIZqU8ZxcH0rr8="],["./celebrations/scenery.mjs","sha256-Ru+eh3wL6X1FTpESjCAlmk3wOBCa8EmBzvVQJC/WdH4="],["./celebrations/world.mjs","sha256-y1MN0l5uRzzC4uBYNUX3p8LmfOAClZUzbTCl/O83IJY="],["./three-interactions.mjs","sha256-oyzcnFt6xILuRWWiyqG/Vl1/dGQspB/XduN+Kac2LXk="],["./scene3d/components.mjs","sha256-yQcM9UhQowsBJlXzZCFVizZ72/KdExXVUhkzEKJ6N/4="],["./scene3d/world.mjs","sha256-HWq0GxopyuaWBSS8Heu4TVaCf9lKKsiO5XiZhvcncsw="],["./vendor/three.module.js","sha256-yCEcaTRdLplJ3HqKyWk4BJeqBgClqKxqRZyM0C3Zy4o="],["./vendor/three.core.js","sha256-lDN7vN5j5h65VPANKtctEi0cw9w+DeaOVyd+yj0wr0c="],["./vendor/OrbitControls.js","sha256-BoZKD8tkdzC/vGkLbCWhIRmdcWo+KZpAFYUJy9JHw78="],["./","sha256-jTV6f8E46WuVel8lVfFEx4mXSoV8ZkLA/CQy1JuHrRA="],["./index.html","sha256-jTV6f8E46WuVel8lVfFEx4mXSoV8ZkLA/CQy1JuHrRA="],["./growth-app.mjs","sha256-HM1yb4fy8uoE5XC7khLg/QyHfHVA9yOIt9lBXkqb4ww="],["./home-companion.mjs","sha256-eYZeJ9OMHS2lXGCgVsIxz/dESqKTHuWZEdW4x3bl6YQ="],["./growth-model.mjs","sha256-JGHjvV/6c4IQGOtlaZLqAI/aVOQ2VrUOGJlhs0fJpbk="],["./growth.css","sha256-GTEDDjVVpbpu3LZba7sbDOxB3YtYjentzrmXr4weuUU="],["./star-path.css","sha256-SbuCUhFCntP36tMPiMbGFMGyl6DgYlMmYH/7H8CQZgM="],["./star-path.mjs","sha256-qtzV7G4xPbQnZ+PI30KMQSbNxK9PgZ4fNiQrSTFe4Q4="],["./growth-interactions.mjs","sha256-BGZnnGnPj5JRbXGWrdv/EJN5f/LD03JhXTiLUdK0aEE="],["./growth-interactions.css","sha256-q1Qyo+tUMWOxXUTz3YVK8gzQ2XkwqMSdejVUjC3ssik="],["./update.mjs","sha256-tVx+Ei+uHsNotc75kVAtmXuE1ooiFm16Da5xyUqjWsQ="],["./model.mjs","sha256-gCx8uulU2i/OylfcaTlpnszUXXVb9UaI9CTHAiwhQFo="],["./art.mjs","sha256-sFgFCIWCuA+TAJ8krHPO2luktKFy1rLqLjwtK/y/PMQ="],["./companion-photo.mjs","sha256-fwvlj+lzHYgZEC8UUyoU334Dby+flsNSbyxXkTi+J/w="],["./photo-decode-worker.mjs","sha256-CnZVhAkyoSvy8IHTa+FWHKKIxaOPWZeeUbfky2qwdKc="],["./manifest.webmanifest","sha256-hTVSCmZNyRGWcFaSc8veMNPfBAc4TsGQ6Jcf+xCw81g="],["./assets/icon.svg","sha256-GNeZ0FYD6sL86ZHxsCVQHX6Q1d/oxs4ouAMs8H6EkUk="],["./assets/icon-192.png","sha256-7uO+CSVAnYpLdJ0B5FLX2hyPFO4DrAf2Ud/Ti3lfQ1Y="],["./assets/icon-512.png","sha256-AXxi0gStWqN/UM/sbZy/fA+mydHPE/pjQAxr2pBk5Us="],["./assets/apple-touch-icon.png","sha256-qGOiacSS4Y1ajBGX14fylUVOBQm0yfMW7ycq4akx9RE="]];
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
