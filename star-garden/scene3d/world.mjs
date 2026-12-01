import * as T from '../vendor/three.module.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {createTerrain,createTrees,createCompanion,createLandmark,createFireflies} from './components.mjs';
export function createWorld(host,{kind='sunrise',shirt='#ef956b',reducedMotion=false}={}){
 const sky={sunrise:'#263e43',plant:'#c8dcc6',wind:'#b9d6e3',postcard:'#d4c1d8',highfive:'#f1d1b0',rhythm:'#b5bdde'}[kind]||'#e8c5a5';
 const scene=new T.Scene();scene.background=new T.Color(sky);scene.fog=new T.FogExp2(sky,.038);
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.outputColorSpace=T.SRGBColorSpace;
 const canvas=renderer.domElement;canvas.tabIndex=0;canvas.setAttribute('aria-label','3D 花园，拖动旋转，滚轮或双指缩放');host.append(canvas);
 const camera=new T.PerspectiveCamera(45,1,.1,100);camera.position.set(9,6.5,11);
 const controls=new OrbitControls(camera,canvas);controls.target.set(0,1,0);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=5;controls.maxDistance=24;controls.minPolarAngle=.25;controls.maxPolarAngle=Math.PI/2-.05;controls.update();controls.saveState();
 scene.add(new T.HemisphereLight('#ffefd9','#536a65',2));
 const sun=new T.DirectionalLight('#ffdda1',3);sun.position.set(-4,9,4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});sun.shadow.bias=-.001;scene.add(sun);
 const rim=new T.DirectionalLight('#adc9ff',1.1);rim.position.set(5,5,-5);scene.add(rim);
 const companion=createCompanion(shirt),landmark=createLandmark(kind),flies=createFireflies();companion.position.set(-1.4,0,1);landmark.position.set(1.3,0,0);scene.add(createTerrain(),createTrees(),companion,landmark,flies);
 function orbit(direction){
  const delta=camera.position.clone().sub(controls.target);
  delta.applyAxisAngle(new T.Vector3(0,1,0),direction*Math.PI/10);
  camera.position.copy(controls.target).add(delta);controls.update();
 }
 function zoom(direction){camera.position.sub(controls.target).multiplyScalar(direction>0?.9:1.11).add(controls.target);controls.update();}
 function resize(){const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(host);resize();let frame,disposed=false,amount=0;
 function tick(t){if(disposed)return;frame=requestAnimationFrame(tick);if(document.hidden)return;if(!reducedMotion){companion.rotation.z=Math.sin(t*.0018)*.025;if(kind!=='sunrise')landmark.rotation.y=Math.sin(t*.0007)*.2;flies.rotation.y=t*.00002;}if(kind!=='sunrise')landmark.scale.setScalar(1+amount*.25);if(kind==='wind')landmark.position.y=amount*2;sun.intensity=3+amount*.7;controls.update();renderer.render(scene,camera);}
 tick(0);
 const lantern=landmark.getObjectByName('lantern-glass'),glow=landmark.getObjectByName('lantern-light');
 const key=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();orbit(e.key==='ArrowLeft'?-1:1);return;}if(e.key==='+'||e.key==='-'){e.preventDefault();zoom(e.key==='+'?1:-1);}};canvas.addEventListener('keydown',key);
 return {canvas,orbit,zoom,reset:()=>controls.reset(),celebrate:value=>{amount=value;if(lantern){lantern.material.emissiveIntensity=.08+2*value;glow.intensity=7*value;}renderer.shadowMap.needsUpdate=true;},dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();canvas.removeEventListener('keydown',key);controls.dispose();scene.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());});renderer.dispose();renderer.forceContextLoss();canvas.remove();}};
}
