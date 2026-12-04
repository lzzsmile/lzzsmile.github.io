// Shared WebGL Stage: Three.js Renderer, Delay-Reverb WebAudio Synth, Spark Pool & 3D Companion/Photo Medallion.
import * as T from '../vendor/three.module.js';
import {shade} from '../art.mjs';
import {createScene,glowTex} from './scenery.mjs';

T.ColorManagement.enabled=false;
const TAU=Math.PI*2;

export function makeAudio(enabled=true){
 let ac,master,on=enabled;
 const init=()=>{
  if(ac||!on)return;
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AC)return;
  ac=new AC();master=ac.createGain();master.gain.value=.78;
  const dl=ac.createDelay();dl.delayTime.value=.27;
  const fb=ac.createGain();fb.gain.value=.36;
  const wet=ac.createGain();wet.gain.value=.32;
  master.connect(ac.destination);master.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(wet);wet.connect(ac.destination);
 };
 const api={
  unlock(){init();if(ac?.state==='suspended')ac.resume().catch(()=>{});},
  set enabled(v){on=Boolean(v);if(on)api.unlock();if(master)master.gain.value=on?.78:0;},
  get enabled(){return on;},
  bell(f,{t=0,dur=2.3,g=.13}={}){
   if(!on)return;init();if(!ac)return;
   const n=ac.currentTime+t,gn=ac.createGain();
   [[1,1],[2.003,.28],[3.01,.08]].forEach(([m,a])=>{
    const o=ac.createOscillator(),og=ac.createGain();
    o.frequency.value=f*m;og.gain.value=a;o.connect(og).connect(gn);o.start(n);o.stop(n+dur);
   });
   gn.gain.setValueAtTime(.0001,n);gn.gain.linearRampToValueAtTime(g,n+.008);gn.gain.exponentialRampToValueAtTime(.0001,n+dur);gn.connect(master);
  },
  chord(fs,step=.07,opt={}){fs.forEach((f,i)=>api.bell(f,{t:i*step,...opt}));},
  drone(){
   if(!on)return {set(){},stop(){}};
   init();if(!ac)return {set(){},stop(){}};
   const o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();
   o.type='sawtooth';o2.type='sine';o.frequency.value=110;o2.frequency.value=220;f.type='lowpass';f.frequency.value=280;g.gain.value=0;
   o.connect(f);o2.connect(f);f.connect(g).connect(master);o.start();o2.start();
   let stopped=false;
   return {
    set(v){if(stopped||!ac)return;const n=ac.currentTime;g.gain.setTargetAtTime(v*.065,n,.08);o.frequency.setTargetAtTime(110+v*110,n,.1);o2.frequency.setTargetAtTime(220+v*220,n,.1);f.frequency.setTargetAtTime(280+v*2200,n,.1);},
    stop(){if(stopped||!ac)return;stopped=true;const n=ac.currentTime;g.gain.setTargetAtTime(0,n,.05);try{o.stop(n+.35);o2.stop(n+.35);}catch{}}
   };
  },
  close(){try{ac?.close?.();}catch{}}
 };
 return api;
}

function buddyTexture(settings={}){
 const color=/^#[0-9a-fA-F]{6}$/.test(settings.shirt)?settings.shirt:'#ffb38a';
 const c=document.createElement('canvas');c.width=c.height=256;
 const g=c.getContext('2d'),tex=new T.CanvasTexture(c);
 const drawDefault=()=>{
  g.clearRect(0,0,256,256);
  const gr0=g.createRadialGradient(128,140,30,128,140,114);gr0.addColorStop(0,color+'88');gr0.addColorStop(1,color+'00');
  g.fillStyle=gr0;g.fillRect(0,0,256,256);
  g.strokeStyle=shade(color,-30);g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(128,96);g.quadraticCurveTo(124,76,132,62);g.stroke();
  g.fillStyle='#fff4c2';g.beginPath();
  for(let i=0;i<10;i++){const r=i%2?6:14,a=-Math.PI/2+i*Math.PI/5;g.lineTo(134+Math.cos(a)*r,54+Math.sin(a)*r);}
  g.closePath();g.fill();
  const gr1=g.createRadialGradient(108,124,6,128,150,74);gr1.addColorStop(0,'#fff');gr1.addColorStop(.32,color);gr1.addColorStop(1,shade(color,-30));
  g.fillStyle=gr1;g.beginPath();g.ellipse(128,152,64,58,0,0,TAU);g.fill();
  const dot=(x,y,rx,ry,col)=>{g.fillStyle=col;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill();};
  dot(106,152,7,9.5,'#2b2233');dot(150,152,7,9.5,'#2b2233');dot(108.5,148,2.6,2.6,'#fff');dot(152.5,148,2.6,2.6,'#fff');
  dot(92,168,10,6,'rgba(255,123,154,.5)');dot(164,168,10,6,'rgba(255,123,154,.5)');
  g.strokeStyle='#2b2233';g.lineWidth=4;g.beginPath();g.arc(128,164,9,.2*Math.PI,.8*Math.PI);g.stroke();
  tex.needsUpdate=true;
 };
 if(settings.avatar?.type==='photo'&&settings.avatar.dataUrl){
  drawDefault();
  const img=new Image();
  img.onload=()=>{
   g.clearRect(0,0,256,256);
   const halo=g.createRadialGradient(128,132,58,128,132,122);halo.addColorStop(0,color+'aa');halo.addColorStop(1,color+'00');
   g.fillStyle=halo;g.fillRect(0,0,256,256);
   g.save();g.beginPath();g.arc(128,136,74,0,TAU);g.closePath();g.clip();
   g.drawImage(img,54,62,148,148);g.restore();
   g.strokeStyle='#fff6cf';g.lineWidth=6;g.beginPath();g.arc(128,136,75,0,TAU);g.stroke();
   g.fillStyle='#fff4c2';g.beginPath();
   for(let i=0;i<10;i++){const r=i%2?7:16,a=-Math.PI/2+i*Math.PI/5;g.lineTo(128+Math.cos(a)*r,42+Math.sin(a)*r);}
   g.closePath();g.fill();
   tex.needsUpdate=true;
  };
  img.src=settings.avatar.dataUrl;
  return tex;
 }
 drawDefault();
 return tex;
}

function makeBuddy(scene,camera,settings,size=.58){
 const tex=buddyTexture(settings);
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
 s.scale.setScalar(.0001);s.renderOrder=20;scene.add(s);
 let shown=0,target=0,hop=0,pin=null;const base=new T.Vector3();
 return {
  obj:s,
  place(v){pin=null;base.copy(v);s.position.copy(v);},
  show(){target=1;hop=1;},
  pin(nx,ny,dist=3){pin=[nx,ny,dist];},
  update(dt,t){
   if(pin){base.set(pin[0],pin[1],.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(pin[2]).add(camera.position);}
   shown+=(target-shown)*(1-Math.exp(-dt*6));hop=Math.max(0,hop-dt*1.4);
   const k=shown*(1+Math.sin(hop*Math.PI*3)*hop*.25);
   s.scale.set(size*k,size*k*(1-Math.sin(t*3)*.02),1);
   s.position.set(base.x,base.y+Math.sin(t*1.8)*.05+Math.sin(hop*Math.PI)*.38,base.z);
  }
 };
}

function sparkPool(scene,n=240,size=.09){
 const pos=new Float32Array(n*3),col=new Float32Array(n*3),vel=new Float32Array(n*3),life=new Float32Array(n);let head=0;
 for(let i=0;i<n;i++)pos[i*3+1]=-999;
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));
 const p=new T.Points(g,new T.PointsMaterial({size,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
 p.frustumCulled=false;scene.add(p);const c=new T.Color();
 return {
  emit(at,count=18,color='#fff',speed=1.6,up=0){
   c.set(color);
   for(let k=0;k<count;k++){
    const i=head++%n,u=Math.random()*2-1,a=Math.random()*TAU,q=Math.sqrt(1-u*u),s=speed*(.3+Math.random());
    pos.set([at.x,at.y,at.z],i*3);vel.set([Math.cos(a)*q*s,u*s+up,Math.sin(a)*q*s],i*3);life[i]=1;col.set([c.r,c.g,c.b],i*3);
   }
  },
  update(dt){
   for(let i=0;i<n;i++){
    if(life[i]<=0)continue;life[i]-=dt*.9;
    if(life[i]<=0){pos[i*3+1]=-999;continue;}
    for(let j=0;j<3;j++){pos[i*3+j]+=vel[i*3+j]*dt;vel[i*3+j]*=Math.exp(-dt*1.8);}
    vel[i*3+1]-=dt*.3;col[i*3]*=.985;col[i*3+1]*=.985;col[i*3+2]*=.985;
   }
   g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
  }
 };
}

export function createCelebrationWorld(host,design,{settings={},layer,sound=true,steps=1,onProgress=()=>{},onHideHint=()=>{},onDone=()=>{},onLost=()=>{}}={}){
 let renderer,raf=0,stage,observer,disposed=false;
 const doc=host.ownerDocument,scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.05,400);
 const audio=makeAudio(sound);
 const W=()=>host.clientWidth||374,H=()=>host.clientHeight||740;
 const v=new T.Vector3(),ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,0,1),0);
 const haptic=()=>{
  try{navigator.vibrate?.(14);}catch{}
  try{const l=doc.createElement('label');l.style.cssText='position:fixed;opacity:0;pointer-events:none;left:-99px';l.innerHTML='<input type="checkbox" switch>';doc.body.append(l);l.click();l.remove();}catch{}
 };

 function dispose(){
  if(disposed)return;disposed=true;cancelAnimationFrame(raf);observer?.disconnect();
  stage?.dispose?.();audio.close();
  renderer?.domElement.removeEventListener('webglcontextlost',lost);
  const geometries=new Set(),materials=new Set();
  scene.traverse(o=>{
   if(o.geometry)geometries.add(o.geometry);
   for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);
  });
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
  if(renderer){renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
 }
 function lost(e){e.preventDefault();onLost();}
 function resize(){
  if(disposed||!renderer)return;
  const w=W(),h=H();if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
 }

 try{
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.LinearSRGBColorSpace;
  const pr=Math.min(globalThis.devicePixelRatio||1,2);
  renderer.setPixelRatio(pr);renderer.setSize(W(),H(),false);
  renderer.domElement.setAttribute('aria-hidden','true');
  host.append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost',lost);
  camera.aspect=W()/H();camera.updateProjectionMatrix();

  const sparks=sparkPool(scene),buddy=makeBuddy(scene,camera,settings,.56);
  const ctx={
   scene,camera,renderer,audio,sparks,buddy,layer:layer||host,pr,steps,W,H,haptic,
   progress:onProgress,hideHint:onHideHint,done:onDone,
   project(p){v.copy(p).project(camera);return {x:(v.x+1)/2*W(),y:(1-v.y)/2*H()};},
   rayZ(p,z){ray.setFromCamera({x:p.x/W()*2-1,y:-(p.y/H())*2+1},camera);plane.constant=-z;const o=new T.Vector3();return ray.ray.intersectPlane(plane,o)?o:null;}
  };
  stage=createScene(design,ctx);
  observer=new ResizeObserver(resize);observer.observe(host);
  const clock=new T.Clock();let t=0;
  const loop=()=>{
   if(disposed)return;
   raf=requestAnimationFrame(loop);
   if(doc.hidden)return;
   const dt=Math.min(clock.getDelta(),.05);t+=dt;
   scene.traverse(o=>o.tick?.(t));
   sparks.update(dt);stage.update(dt,t);buddy.update(dt,t);
   renderer.render(scene,camera);
  };
  renderer.render(scene,camera);
  loop();

  return {
   canvas:renderer.domElement,
   down:p=>stage.down?.(p),
   move:p=>stage.move?.(p),
   up:p=>stage.up?.(p),
   complete:()=>stage.complete?.(),
   setSound(v){audio.enabled=v;},
   getSound:()=>audio.enabled,
   dispose
  };
 }catch(error){dispose();throw error;}
}
