import * as T from '../vendor/three.module.js';
const V=(x,y,z)=>new T.Vector3(x,y,z), tau=Math.PI*2;

function color(c){return new T.Color(c)}
let materialCache;
function g3(geo,c,x=0,y=0,z=0,o={}){
 const key=JSON.stringify([c,o]);let material=materialCache.get(key);
 if(!material){material=new T.MeshStandardMaterial({color:c,roughness:.7,...o});materialCache.set(key,material);}

 const a=new T.Mesh(geo,material);a.position.set(x,y,z);return a;
}
function box(w,h,d,c,x,y,z,o){return g3(new T.BoxGeometry(w,h,d),c,x,y,z,o)}
function sphere(r,c,x,y,z,o){return g3(new T.SphereGeometry(r,20,12),c,x,y,z,o)}
function crystal(r,c,x,y,z,o){return g3(new T.OctahedronGeometry(r),c,x,y,z,o)}
function rock(r,c,x,y,z,sx=1,sy=1,sz=1){let a=g3(new T.IcosahedronGeometry(r,0),c,x,y,z);a.scale.set(sx,sy,sz);return a}
function cyl(a,b,h,c,x,y,z,n=32,o){return g3(new T.CylinderGeometry(a,b,h,n),c,x,y,z,o)}
function ring(r,t,c,x,y,z,o){return g3(new T.TorusGeometry(r,t,8,80),c,x,y,z,o)}
function line(p,c,t=.025){return g3(new T.TubeGeometry(new T.CatmullRomCurve3(p),32,t,6),c,0,0,0,{emissive:c,emissiveIntensity:.35});}
const glow=(c,h=.75)=>({emissive:c,emissiveIntensity:h});
function flatRing(r,t,c,x,y,z,o){let a=ring(r,t,c,x,y,z,o);a.rotation.x=-Math.PI/2;return a}
function rand(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
function grass(s,r,n,c){
 for(let i=0;i<n;i++){
 const x=(r()-.5)*8,z=(r()-.5)*5;
 if(Math.abs(x)<1.25&&Math.abs(z)<1.5)continue;
 let hi=.08+r()*.38,a=cyl(0,.024,hi,c,x,hi*.5-.03,z,3);
 a.rotation.z=(r()-.5)*.8;s.add(a);
 }
}
function traveller(s,x,z,scl,c){
 const a=new T.Group();a.position.set(x,.02,z);a.scale.setScalar(scl);a.add(cyl(.15,.26,.44,c,0,.24,0,12),sphere(.18,'#e9ba91',0,.59,0),sphere(.195,'#432b48',0,.65,-.045),box(.11,.2,.12,'#e6ae75',-.17,.4,0),cyl(.04,.055,.1,'#473043',-.1,.05,0,12),cyl(.04,.055,.1,'#473043',.1,.05,0,12));a.children[0].name='companion-coat';s.add(a);return a;
}
function particles(s,r,c,n,ymin,ymax,xspan,zspan,o={}){
 let p=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:c}),n);
 for(let i=0;i<n;i++){const a=new T.Object3D();a.position.set((r()-.5)*xspan,ymin+r()*(ymax-ymin),(r()-.5)*zspan);a.scale.setScalar((.7+r()*.6)*(o.size||.018));a.updateMatrix();p.setMatrixAt(i,a.matrix);}
 s.add(p);return p;
}
function path(s,p,c,intensity){
 for(let i=0;i<p.length;i++) {const [x,y,z]=p[i];const o=i===p.length-1?glow(c,intensity):{};let a=cyl(.31,.39,.1,i===p.length-1?c:'#868084',x,y,z,6,o);a.rotation.y=i*.37;s.add(a)}
}
function mountain(s,c,x,y,z,w,h){let a=cyl(0,1,1,c,x,y,z,5);a.scale.set(w,h,w*.58);a.rotation.y=.3;s.add(a)}
const looks=[
 [[3.3,3.0,9.2],1.45], [[3.1,2.9,8.3],1.3], [[4.5,4.5,8.6],.85], [[2.0,2.6,9.5],1.55], [[2.7,4.0,8.7],.78],
 [[1.6,3.1,8.8],1.35], [[2.1,2.8,9.1],1.48], [[3.6,2.7,8.8],1.44], [[1.4,2.6,8.8],1.5], [[2.4,2.7,9.2],1.64]
];
const scenes=[
 function dawnWindow(s,d,r){
  const cx=.15, cy=1.74, zz=-.35,W=2.65,H=2.8;
  for(const z of [-.5,-.35])s.add(box(W+.43,.17,.25,'#a88777',cx,.37,z),box(W,.18,.18,'#d1997c',cx,cy+H/2,z));
  for(const side of [-1,1]){
   const a=new T.Group();a.position.set(cx+side*W/2,cy,zz);
   const dx=-side*.64;
   for(const x of [-.58,.58])a.add(box(.12,H,.12,'#986e75',dx+x,0,.05));
   for(const y of [-1.33,0,1.33])a.add(box(1.24,.13,.13,'#c58c77',dx,y,.05));
   a.add(box(1.12,2.58,.034,'#6f738e',dx,0,0,{transparent:true,opacity:.66,...glow(d.light,.1)}),sphere(.105,d.accent,dx-side*.39,-.13,.18,glow(d.accent,.42)));
   a.name="door"+side;s.add(a);s.add(box(.18,H+.33,.28,'#c79783',cx+side*(W/2+.06),cy,zz-.08));
  }
  s.add(sphere(.66,d.light,-.15,2.18,-3,glow(d.light,1.2)));
  for(let i=0;i<4;i++){let a=box(.18+i*.17,.008,4,d.light,-.55+i*.38,.023,1.38,{transparent:true,opacity:0,...glow(d.light,.8)});a.rotation.y=-.3+i*.12;a.name="beam"+i;s.add(a)}
  path(s,[[-.95,.1,3],[-.65,.1,2.25],[-.39,.1,1.54],[.1,.1,.82]],d.accent,.08);
  s.userData.anchors=[[.15,1.60,-.12]];s.userData.update=({p})=>{for(const side of [-1,1])s.getObjectByName('door'+side).rotation.y=side*p*1.39;for(let j=0;j<4;j++){const beam=s.getObjectByName('beam'+j);beam.material.opacity=p*.48;}const stone=s.children.find(o=>o.position.x===.1&&o.position.z===.82);stone.material.emissiveIntensity=.08+p*1.15;};
  grass(s,r,90,'#4c505c')
 },
 function fireflyLamp(s,d,r){
  s.add(cyl(.82,1.05,.27,'#37534c',0,.14,0),cyl(.39,.55,1.35,'#1c454b',0,.79,0),cyl(.89,.91,.13,'#6ba99b',0,1.46,0),cyl(.63,.77,.14,'#2c6154',0,1.55,0));
  let dome=sphere(1,'#89cab4',0,2,0,{transparent:true,opacity:.18,metalness:.25,roughness:.18});dome.scale.set(.77,.84,.77);s.add(dome);
  s.add(ring(.79,.032,'#93eeb9',0,1.96,0,glow(d.accent,.35)));
  const flies=particles(s,r,'#caee9a',75,1.62,2.58,1.05,1.05,{size:.028});
  const heart=sphere(.2,d.accent,0,2.1,0,glow(d.accent,1.5));s.add(heart);s.userData.anchors=[[0,1.75,.6]];s.userData.update=({p})=>{flies.count=10+Math.floor(65*p);heart.scale.setScalar(Math.max(.02,p*p));heart.visible=p>.05;};
  for(let i=0;i<7;i++)s.add(cyl(.11,.15,.4+r(), '#577b63',-3+i*.93,.24,-1.7+r(),9));
  grass(s,r,85,'#366e66')
 },
 function bridgeStone(s,d,r){
  s.add(box(16,.055,3.6,'#286d76',0,.03,-.12,{metalness:.15,roughness:.32}));
  for(let i=0;i<21;i++){let x=(r()-.5)*11,z=(r()-.5)*3.2;s.add(box(.16+r()*.58,.006,.014,'#8ed2bb',x,.065,z,glow('#67b7af',.08)))}
  for(let i=0;i<7;i++){if(i===3)continue;const x=(i-3)*.84;const a=box(.78,.215,.92,'#729c8b',x,.58,0);a.rotation.y=.1*Math.sin(i*3);s.add(a);}
  const stone=box(.74,.20,.89,'#e3c785',-.56,.27,1.7,glow(d.accent,.26));s.add(stone);
  const slots=[-.47,.47].map(z=>box(.78,.025,.023,d.accent,0,.67,z,glow(d.accent,.9)));s.add(...slots);
  const join=line([V(-2.6,.71,.2),V(0,.71,.21),V(2.6,.71,.2)],d.accent,.015);s.add(join);
  s.userData.anchors=[[-.56,.36,1.7],[0,.7,0]];
  s.add(rock(.61,'#7d9981',1.72,.17,-1.46,1.18,.61,1.17));
  const companion=traveller(s,1.72,-1.46,1.18,'#eacb9d');companion.position.y=.48;
  const arm=new T.Group();arm.position.set(-.16,.39,0);arm.add(cyl(.048,.063,.21,'#eacb9d',0,-.10,0,10),sphere(.046,'#e9ba91',0,-.215,0));arm.children[0].name='companion-coat';companion.add(arm);
  s.userData.update=({p,done,worldPoint,phase=0})=>{
   if(worldPoint&&!done)stone.position.set(worldPoint.x,worldPoint.y,worldPoint.z);
   else stone.position.set(-.56*(1-p),.27+.31*p+Math.sin(p*Math.PI)*.25,1.7*(1-p));
   join.visible=done;slots.forEach(a=>a.visible=!done);
   arm.rotation.z=done?-(2.2+.35*Math.sin(phase*4*Math.PI)*(1-phase)):0;
  };
  for(let i=0;i<30;i++){const x=(r()-.5)*9,z=(r()>.5?1:-1)*(1.8+r()*1.3);s.add(rock(.14+r()*.24,'#53695b',x,.1,z,1.4,.7,1));}
 },
 function cloudCurtain(s,d,r){
  const sun=sphere(.74,'#ffc493',0,2.65,-3,glow('#ffc59a',1.4));s.add(sun);
  for(let i=0;i<13;i++){const x=-7+i*1.04;mountain(s,i%2?'#816987':'#9c7890',x,.26,-3.65+(r()-.5)*.3,1+r(),2.2+r()*2.4)}
  for(let i=0;i<7;i++)mountain(s,'#625a78',-5+i*1.55,.04,-1.35,1.04,1.6+r()*1.7)
  const cloud=new T.Group();s.add(cloud);const offset=0;
  for(let i=0;i<29;i++){
   let x=(r()-.5)*6+offset,y=.95+r()*1.8,z=.55+r()*.64;
   const a=rock(.44+r()*.45,'#b498a0',x,y,z,1.6,.48,.68);cloud.add(a);
  }
  const handle=box(.13,.48,.15,d.accent,.05,1.46,1.58,glow(d.accent,.8));handle.rotation.z=-.22;cloud.add(handle);s.userData.anchors=[[.05,1.46,1.58]];s.userData.update=({p,done})=>{cloud.position.x=p*3.85;handle.visible=!done;};
  path(s,[[-1,.09,3],[-.55,.09,2.5],[-.06,.09,1.9],[.1,.09,1.45]],d.accent,0)
 },
 function tideShells(s,d,r){
  const shells=[-.96,1.15];
  s.add(cyl(2.6,2.72,.14,'#566188',.03,.09,-.08,10),cyl(2.28,2.35,.039,'#657db0',.03,.174,-.08,48,{metalness:.21}));
  for(let i=0;i<15;i++){const a=i/15*tau,x=Math.sin(a)*2.25,z=Math.cos(a)*2.25;s.add(rock(.2+.15*r(),'#787399',x,.2,z,1.35,1,1));}
  const spiral=[];for(let i=0;i<=60;i++){let a=i/60*2.3*tau,b=.043+i/60*.58;spiral.push(V(shells[0]+Math.cos(a)*b,1+Math.sin(a)*b,0.08+.005*i));}s.add(line(spiral,'#f3b399',.103));
  for(let i=0;i<11;i++){const a=(i-5)*.145;const petal=sphere(.56,i%2?'#bca6de':'#d8c4ef',shells[1]+Math.sin(a)*.42,.73+Math.cos(a)*.19,.04);petal.scale.set(.19,1.16,.33);petal.rotation.z=-a;s.add(petal)}
  const waves=new T.Group(),wings=new T.Group();s.add(waves,wings);
  for(let i=0;i<5;i++){const mat=glow(d.accent,.48);waves.add(flatRing(.36+i*.29,.014,d.accent,shells[0],.215,.1,mat));for(const sign of [-1,1]){
   const pts=Array.from({length:16},(_,j)=>{const a=j/15;return V(shells[1]+sign*(.10+a*(.55+i*.14)),.22,.07+(.32+i*.13)*Math.sin(a*2.4));});
   wings.add(line(pts,d.accent,.014));
  }}
  s.userData.anchors=[[shells[0],1,.25],[shells[1],.85,.22]];
  s.userData.update=({p,choice})=>{waves.visible=p>0&&choice!=='fan';wings.visible=p>0&&choice==='fan';for(const g of [waves,wings])g.children.forEach((a,j)=>a.visible=(j+1)/g.children.length<=p+.24);};
  s.add(sphere(.35,'#d9d1ff',-.62,2.55,-3.5,glow('#d6cbff',.78)));particles(s,r,d.ink,38,.38,3,9,4)
 },
 function threeStars(s,d,r){
  s.add(cyl(2.8,3,.27,'#5b597c',0,.13,.05,10),cyl(2.45,2.5,.08,'#6a668d',0,.29,.05,10),flatRing(2.08,.017,'#c1b8e7',0,.338,.05,glow('#aaa6d8',.32)));
  const points=[[-1.42,.85,.68],[-.08,1.48,.18],[1.25,2.13,-.56]];
  const stars=points.map(([x,y,z],i)=>{const star=crystal(.3+.04*i,'#6973a4',x,y,z,glow('#6073a6',.16));star.material=star.material.clone();s.add(star,flatRing(.18,.019,d.accent,x,.36,z,glow(d.accent,.15)));return star;});
  const joins=points.slice(1).map((point,i)=>line([V(...points[i]),V(...point)],d.accent,.032));s.add(...joins);
  s.userData.anchors=points;s.userData.update=({p,step=0})=>{stars.forEach((a,i)=>{a.material.color.set(i<step?d.accent:'#6973a4');a.material.emissive.set(i<step?d.accent:'#6073a6');a.material.emissiveIntensity=i<step?1.2:.16;});joins.forEach((a,i)=>a.visible=step>i+1);};
  traveller(s,1.97,1.04,1.15,'#a08fca');particles(s,r,d.ink,65,.55,4,10,5);
 },
 function brassDial(s,d,r){
  const x=0,y=1.76,z=-.04;
  s.add(cyl(1.27,1.8,.27,'#604250',0,.15,0,10),box(.24,1.6,.34,'#744b5a',-.94,.95,-.4),box(.24,1.6,.34,'#744b5a',.94,.95,-.4));
  let plate=cyl(1.39,1.4,.12,'#634754',x,y,z,64);plate.rotation.x=Math.PI/2;s.add(plate);
  s.add(ring(1.42,.065,'#b87560',x,y,z+.1),ring(1.17,.036,'#eeb18c',x,y,z+.12),ring(.55,.026,'#744b60',x,y,z+.14));
  const plateRing=new T.Group();plateRing.position.set(x,y,z);s.add(plateRing);s.add(box(.13,.24,.065,d.accent,0,y+1.5,z+.15,glow(d.accent,.84)));
  for(let i=0;i<24;i++){const a=tau*i/24;const b=box(.035,i%3===0?.13:.059,.055,'#e5a07c',Math.sin(a)*1.29,Math.cos(a)*1.29,.13);b.rotation.z=-a;plateRing.add(b);}
  const marker=crystal(.145,d.accent,0,1,.17,glow(d.accent,1));plateRing.add(marker);
  const pts=[[-.78,.14],[-.1,.45],[.38,.03],[.55,-.52],[-.26,-.62],[-.78,.14]].map(([a,b])=>V(a,b,.25));
  pts.forEach(p=>plateRing.add(sphere(.049,'#ddbd9c',p.x,p.y,p.z,glow(d.accent,.25))));
  const stars=line(pts,d.accent,.018);plateRing.add(stars);
  s.userData.anchors=[[.81,y+.57,z+.17],[0,y,z+.2]];s.userData.update=({p,done})=>{plateRing.rotation.z=-.95*(1-p);stars.visible=done;};
  particles(s,r,d.ink,35,.5,3.5,10,5)
 },
 function letterKite(s,d,r){
  for(let i=0;i<11;i++)mountain(s,i%2?'#6d8b8a':'#5b807f',-7+i*1.42,-.03,-3.3,1+r(),1.2+r()*1.6);
  grass(s,r,150,'#a6a272');
  const a=new T.Group();a.rotation.y=.15;
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute([0,.81,0,-.69,.13,0,0,.05,.26, .69,.13,0,0,.81,0,0,.05,.26, -.69,.13,0,0,-.67,0,0,.05,.26, 0,-.67,0,.69,.13,0,0,.05,.26],3));geom.computeVertexNormals();
  const colors=['#f1b480','#f0d1a0','#b3726d','#edaa80'];for(let i=0;i<4;i++)geom.addGroup(i*3,3,i);
  a.add(new T.Mesh(geom,colors.map(c=>new T.MeshStandardMaterial({color:c,side:T.DoubleSide,roughness:.82}))));
  a.add(line([V(0,-.62,0),V(-.10,-1,.1),V(.19,-1.22,.18),V(.01,-1.57,.14)],'#f8d4ab',.021));s.add(a);
  const cord=line([V(-.37,.49,1.42),V(-.38,.71,.82),V(-.3,1.25,.15)],d.light,.016);
  const tail=line([V(-2.1,.53,.12),V(-1.28,1.21,.04),V(-.32,1.59,-.04),V(1.32,2.03,-.45)],d.light,.023);s.add(cord,tail);
  s.userData.anchors=[[-.35,1.10,.37]];s.userData.update=({p,done,releasing,launchFrom=0})=>{const flying=done||releasing;const load=flying?launchFrom*(1-p):p;a.position.set(-.3+.17*load+(flying?1.62*p:0),1.72-.62*load+(flying?1.16*p:0),.13+.37*load-(flying?.58*p:0));a.rotation.z=-.22+(flying?-.25*p:.13*p);cord.visible=!flying;tail.visible=done||flying&&p>.78;};
  path(s,[[-1.1,.09,3.2],[-.66,.09,2.58],[-.36,.09,1.9]],d.accent,.37);
 },
 function farFocus(s,d,r){
  const x=0,y=1.65,z=.45;
  for(let i=0;i<10;i++){let c=['#c0949d','#8b758b','#a584a0'][i%3];mountain(s,c,-6+i*1.35,.19,-3+.18*i,1.23,2.3+r()*1.98)}
  let mount=cyl(.54,.83,.20,'#6e566c',0,.14,.45,8);s.add(mount,box(.19,1.32,.23,'#846a83',0,.83,.55),ring(1.27,.07,'#d6abac',0,1.91,.52),ring(1.09,.023,'#9b839e',0,1.91,.57,glow(d.accent,0)));
  const profiles=[];
  for(let j=0;j<3;j++){const a=line([V(x-.88,y-.28,z+.33+j*.02),V(x-.45,y+.12,z+.33+j*.02),V(x-.08,y+.72,z+.33+j*.02),V(x+.34,y+.14,z+.33+j*.02),V(x+.8,y-.17,z+.33+j*.02)],['#e0abc9','#ffceb5','#a6a8e0'][j],.025);s.add(a);profiles.push(a);}
  const peak=sphere(.07,d.accent,-.08,2.37,.88,glow(d.accent,1.3));s.add(peak);
  s.userData.update=({p,done})=>{profiles.forEach((a,i)=>{a.position.set((i-1)*.28*(1-p),(i-1)*.16*(1-p),0);});peak.visible=done;};

 },
 function auroraTrace(s,d,r){
  particles(s,r,'#d3ece0',58,1.3,4.2,11,8);
  for(let i=0;i<11;i++)mountain(s,i%2?'#355d60':'#294e59',-7+i*1.44,-.04,-2.8,1.1+r(),1.2+r()*1.07)
  const make=(j)=>{
   const p=[];for(let i=0;i<=34;i++){let a=i/34;p.push(V(-2.3+4.7*a,1.65+.40*Math.sin(a*tau*.89+j*.23)+a*.55+j*.14,-.08+Math.sin(a*tau+j*.28)*.55-j*.13))};
   return p;
  };
  const lead=make(0);s.add(line(lead.slice(0,18),d.accent,.02));
  const tip=crystal(.105,d.accent,0,0,0,glow(d.accent,1.1));s.add(tip);
  const ribbons=Array.from({length:7},(_,j)=>{const p=make(j);const ac=j%3?'#73d7be':'#b7ffce';const strands=line(p,ac,.035);const geom=new T.BufferGeometry(),v=[];for(let i=1;i<p.length;i++){let a=p[i-1],b=p[i],lift=.055+.23*Math.sin(i/p.length*Math.PI);v.push(...a.toArray(),...b.toArray(),b.x,b.y+lift,b.z,...a.toArray(),a.x,a.y+lift,a.z,b.x,b.y+lift,b.z);}geom.setAttribute('position',new T.Float32BufferAttribute(v,3));let g=new T.Group();g.add(strands,new T.Mesh(geom,new T.MeshBasicMaterial({color:'#40bdaa',opacity:.23,transparent:true,side:T.DoubleSide})));s.add(g);return g;});
  s.userData.anchors=[[-1.61,1.92,.03]];s.userData.update=({p,done})=>{tip.position.copy(lead[Math.min(34,Math.floor(p*34))]);tip.visible=!done;ribbons.forEach((a,i)=>a.visible=(i+1)/7<=p+.02&&p>.12);};
  grass(s,r,120,'#3a7162');traveller(s,1.66,1.27,.95,'#699a87')
 }
];

// Static pieces are flattened by material so grass, repeated rocks and trim
// do not take one draw call per object. Interactive groups remain independent.
function mergeStatic(group, objects){
 const batches=new Map();
 for(const mesh of objects){
  if(!mesh.isMesh||mesh.isInstancedMesh||Array.isArray(mesh.material)||mesh.material.transparent)continue;
  const material=mesh.material, entry=batches.get(material)||[];entry.push(mesh);batches.set(material,entry);
 }
 for(const [material,meshes] of batches){
  if(meshes.length<3)continue;
  const positions=[],normals=[];
  for(const mesh of meshes){
   mesh.updateMatrix();const geom=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();geom.applyMatrix4(mesh.matrix);
   const p=geom.getAttribute('position').array,n=geom.getAttribute('normal').array;
   for(const v of p)positions.push(v);for(const v of n)normals.push(v);
   geom.dispose();mesh.geometry.dispose();group.remove(mesh);
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));geom.setAttribute('normal',new T.Float32BufferAttribute(normals,3));group.add(new T.Mesh(geom,material));
 }
}
export function buildGarden(d,shirt){
 materialCache=new Map();
 const stage=new T.Group(),r=rand(346+d.index*41);
 stage.add(cyl(4.15,4.28,.32,d.base,0,-.23,0,24));
 for(let j=0;j<23;j++){const x=(r()-.5)*14,z=-5-r()*12;stage.add(rock(.3+r()*.98,d.fog,x,.14,z,1.5,1.2,1));}
 particles(stage,r,d.ink,38,1,4,15,13,{size:.018});
 mergeStatic(stage,[...stage.children]);
 const props=new T.Group();
 scenes[d.index](props,d,r);
 // Explicit named exceptions isolate mutable foreground meshes. Geometry for
 // scene actions is authored as groups, never regenerated during a gesture.
 const ground=props.children.filter(o=>o.isMesh&&o.position.y<.23&&o.geometry.type==='CylinderGeometry');
 mergeStatic(props,ground);
 stage.add(props);stage.userData=props.userData;
 if(shirt)props.traverse(o=>{if(o.name==='companion-coat'){o.material=o.material.clone();o.material.color.set(shirt);}});
 materialCache=null;
 return stage;
}
export const cameraSetup=index=>looks[index];
