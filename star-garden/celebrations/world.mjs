import * as T from '../vendor/three.module.js';
import {OrbitControls} from '../vendor/OrbitControls.js';
import {buildGarden,cameraSetup} from './scenery.mjs';

export function createCelebrationWorld(host,design,{shirt,onAnchors,onLost}){
 let renderer,controls,stage,observer,frame=0,disposed=false;
 const scene=new T.Scene(),doc=host.ownerDocument;
 const camera=new T.PerspectiveCamera(38,1,.1,70);
 const [initial,look]=cameraSetup(design.index);
 function dispose(){
  if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer?.disconnect();controls?.dispose();
  doc.removeEventListener('visibilitychange',visibility);renderer?.domElement.removeEventListener('webglcontextlost',lost);
  const materials=new Set(),geometry=new Set();
  stage?.traverse(o=>{if(o.geometry)geometry.add(o.geometry);if(o.isInstancedMesh)o.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);});
  for(const g of geometry)g.dispose();for(const m of materials)m.dispose();
  if(renderer){renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
 }
 function lost(e){e.preventDefault();onLost();}
 function draw(){frame=0;if(disposed||doc.hidden)return;renderer.render(scene,camera);}
 function invalidate(){if(!frame&&!disposed&&!doc.hidden)frame=requestAnimationFrame(draw);}
 function visibility(){if(doc.hidden){cancelAnimationFrame(frame);frame=0;}else invalidate();}
 function anchors(){
  camera.updateMatrixWorld();
  return (stage.userData.anchors||[]).map(([x,y,z])=>{const v=new T.Vector3(x,y,z).project(camera);return [(1+v.x)*50,(1-v.y)*50];});
 }
 function resize(){
  if(disposed)return;
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(19))*Math.max(.95,.76/camera.aspect)));
  camera.updateProjectionMatrix();onAnchors(anchors());invalidate();
 }
 try{
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.44;
  renderer.domElement.setAttribute('aria-hidden','true');host.append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost',lost);
  scene.background=new T.Color(design.sky);scene.fog=new T.FogExp2(design.fog,.041);
  camera.position.set(...initial);
  controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,look,0);
  controls.enablePan=false;controls.enableDamping=false;controls.minDistance=5;controls.maxDistance=22;
  controls.minPolarAngle=.25;controls.maxPolarAngle=Math.PI*.53;controls.update();controls.saveState();controls.enabled=false;
  controls.addEventListener('change',invalidate);
  scene.add(new T.HemisphereLight(design.light,'#38324f',1.7));
  const key=new T.DirectionalLight(design.light,2.35);key.position.set(-4,6,-3);scene.add(key);
  const rim=new T.DirectionalLight('#b4d8ff',.86);rim.position.set(6,4,3);scene.add(rim);
  stage=buildGarden(design,shirt);scene.add(stage);
  stage.userData.update({p:0,done:false});
  observer=new ResizeObserver(resize);observer.observe(host);resize();
  renderer.render(scene,camera); // A real first frame before dropping the loading state.
  doc.addEventListener('visibilitychange',visibility);
  return {
   update(state){
    const raw=state.point,point=new T.Vector3();
    const ray=raw?new T.Raycaster():null;
    if(ray){ray.setFromCamera(new T.Vector2(raw[0]*2-1,1-raw[1]*2),camera);ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.7),point);}
    stage.userData.update({...state,worldPoint:ray?point:null});invalidate();
   },
   inspect(active){controls.enabled=active;if(!active){controls.reset();onAnchors(anchors());}invalidate();},
   orbit(delta){const offset=camera.position.clone().sub(controls.target).applyAxisAngle(new T.Vector3(0,1,0),delta*.25);camera.position.copy(controls.target).add(offset);controls.update();invalidate();},
   zoom(delta){const v=camera.position.clone().sub(controls.target);v.setLength(Math.max(5,Math.min(22,v.length()*(delta>0?.86:1.16))));camera.position.copy(controls.target).add(v);controls.update();invalidate();},
   reset(){controls.reset();invalidate();},
   dispose
  };
 }catch(error){dispose();throw error;}
}
