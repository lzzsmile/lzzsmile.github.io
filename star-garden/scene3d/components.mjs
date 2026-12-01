import * as T from '../vendor/three.module.js';
const mat=(color)=>new T.MeshStandardMaterial({color,roughness:.82});
function mesh(g,color,x=0,y=0,z=0){const o=new T.Mesh(g,mat(color));o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;return o;}
export function createTerrain(){const g=new T.Group();g.add(mesh(new T.CylinderGeometry(6,5,1.1,48),'#749a70',0,-.6));for(let i=0;i<14;i++)g.add(mesh(new T.CylinderGeometry(.32,.38,.08,8),'#e2d3ac',Math.sin(i*.48)*1.3,.02,4-i*.6));return g;}
export function createTrees(){const g=new T.Group();for(let i=0;i<15;i++){let a=i/15*Math.PI*2,r=4.6+(i%3)*.25;const t=new T.Group();t.add(mesh(new T.CylinderGeometry(.1,.15,1.4,7),'#866549',0,.7));t.add(mesh(new T.ConeGeometry(.7,1.8,7),i%2?'#3e7861':'#568961',0,1.7));t.position.set(Math.cos(a)*r,0,Math.sin(a)*r);t.scale.setScalar(.7+(i%4)*.15);g.add(t);}return g;}
export function createCompanion(color='#ef956b'){const g=new T.Group();g.add(mesh(new T.CapsuleGeometry(.3,.5,4,8),color,0,.85));g.add(mesh(new T.SphereGeometry(.32,16,12),'#f5d7b6',0,1.55));for(const x of [-.12,.12])g.add(mesh(new T.SphereGeometry(.035,8,6),'#393f44',x,1.59,.29));for(const x of [-.2,.2]){g.add(mesh(new T.CapsuleGeometry(.09,.38,3,6),'#394a63',x,.27));const arm=mesh(new T.CapsuleGeometry(.09,.45,3,6),color,x*2,.95);arm.rotation.z=x>0?-.35:.35;g.add(arm);}return g;}
export function createLandmark(kind){const g=new T.Group();if(kind==='plant'){g.add(mesh(new T.CylinderGeometry(.06,.06,1.4,8),'#4f9764',0,.7));for(let i=0;i<8;i++){const a=i*Math.PI/4;g.add(mesh(new T.SphereGeometry(.25,12,8),'#f4ad9b',Math.cos(a)*.32,1.4+Math.sin(a)*.32));}g.add(mesh(new T.SphereGeometry(.2,12,8),'#ffd475',0,1.4,.12));}
else if(kind==='wind'){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,-.8,0,0,.5,0,0,.5,1,0,-.8,.35,.3,.1],3));geo.computeVertexNormals();const plane=mesh(geo,'#fff4d6',0,1.8);plane.material.side=T.DoubleSide;g.add(plane);}
else if(kind==='postcard'){g.add(mesh(new T.BoxGeometry(1.3,.85,.08),'#ffefd4',0,1.2));const seal=mesh(new T.SphereGeometry(.15,12,8),'#df8b7c',0,1.2,.08);g.add(seal);}
else if(kind==='highfive'){g.add(mesh(new T.BoxGeometry(.65,.65,.18),'#f5d7b6',0,1.3));for(let i=0;i<5;i++)g.add(mesh(new T.CapsuleGeometry(.07,.35+i%2*.13,3,8),'#f5d7b6',-.3+i*.15,1.8));}
else if(kind==='rhythm'){for(let i=0;i<5;i++)g.add(mesh(new T.BoxGeometry(.35,.3+i*.17,.4),['#f4ba78','#e49caa','#a9c79b','#8bbfc6','#b7a2d2'][i],(i-2)*.45,.2+i*.085));}
else {
 const metal='#46584b';
 g.add(mesh(new T.CylinderGeometry(.25,.33,.12,12),metal,0,.06),
       mesh(new T.CylinderGeometry(.045,.067,1.32,10),metal,0,.75),
       mesh(new T.CylinderGeometry(.27,.23,.11,8),metal,0,1.38),
       mesh(new T.ConeGeometry(.34,.21,8),metal,0,2.02));
 const glass=mesh(new T.CylinderGeometry(.21,.24,.5,8),'#e7dfad',0,1.67);
 glass.name='lantern-glass';glass.material.emissive.set('#ffbf59');glass.material.emissiveIntensity=.08;
 g.add(glass);
 for(let i=0;i<4;i++){const a=Math.PI*.5*i;g.add(mesh(new T.CylinderGeometry(.019,.019,.52,6),metal,Math.cos(a)*.224,1.66,Math.sin(a)*.224));}
 const glow=new T.PointLight('#ffd87b',0,6,2);glow.position.set(0,1.62,0);glow.name='lantern-light';g.add(glow);
 }return g;}
export function createFireflies(){const positions=[];for(let i=0;i<100;i++)positions.push(Math.sin(i*12.34)*6,.3+(i%13)/4,Math.cos(i*7.31)*6);const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));return new T.Points(geo,new T.PointsMaterial({color:'#fff3b9',size:.045,transparent:true,opacity:.7}));}
