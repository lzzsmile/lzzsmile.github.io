// Ten Three.js WebGL Shader & GPU Particle 3D Check-In Rituals.
// All geometry, particles, and GLSL shaders are generated locally (no external assets).
import * as T from '../vendor/three.module.js';

const TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{const x=clamp(t);return x*x*(3-2*x);};
const easeOut=t=>1-Math.pow(1-clamp(t),3);
const PENTA=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.5];

let GLOW_TEX;
export function glowTex(){
 if(GLOW_TEX)return GLOW_TEX;
 const c=document.createElement('canvas');c.width=c.height=128;
 const g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);
 gr.addColorStop(0,'rgba(255,255,255,1)');
 gr.addColorStop(.18,'rgba(255,255,255,.78)');
 gr.addColorStop(.44,'rgba(255,255,255,.22)');
 gr.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=gr;g.fillRect(0,0,128,128);
 return GLOW_TEX=new T.CanvasTexture(c);
}

export function glow(color,size=1,opacity=1){
 const s=new T.Sprite(new T.SpriteMaterial({map:glowTex(),color,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity}));
 s.scale.setScalar(size);return s;
}

export function skyDome(top,mid,bot){
 const m=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{a:{value:new T.Color(top)},b:{value:new T.Color(mid)},c:{value:new T.Color(bot)}},
  vertexShader:`varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`uniform vec3 a,b,c;varying vec3 vP;void main(){float y=vP.y;vec3 col=y>0.0?mix(b,a,smoothstep(0.0,0.55,y)):mix(b,c,smoothstep(0.0,-0.25,y));gl_FragColor=vec4(col,1.0);}`
 });
 const mesh=new T.Mesh(new T.SphereGeometry(150,32,16),m);mesh.renderOrder=-10;return mesh;
}

export function starfield(n,r,{minY=-1,size=1,pr=1}={}){
 const pos=new Float32Array(n*3),ph=new Float32Array(n),sz=new Float32Array(n);
 for(let i=0;i<n;i++){
  const y=lerp(minY,1,Math.random()),a=Math.random()*TAU,q=Math.sqrt(Math.max(0,1-y*y)),rr=r*(.85+Math.random()*.15);
  pos.set([Math.cos(a)*q*rr,y*rr,Math.sin(a)*q*rr],i*3);
  ph[i]=Math.random()*TAU;sz[i]=(Math.pow(Math.random(),4)*5+1.2)*size;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(pos,3));
 g.setAttribute('aPhase',new T.BufferAttribute(ph,1));
 g.setAttribute('aSize',new T.BufferAttribute(sz,1));
 const m=new T.ShaderMaterial({
  uniforms:{uTime:{value:0},uPR:{value:pr},uTex:{value:glowTex()}},
  blending:T.AdditiveBlending,transparent:true,depthWrite:false,
  vertexShader:`attribute float aPhase;attribute float aSize;uniform float uTime;uniform float uPR;varying float vA;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;vA=0.45+0.55*(0.5+0.5*sin(uTime*(1.2+fract(aPhase)*1.6)+aPhase*7.0));gl_PointSize=aSize*uPR*(0.8+vA*0.4);}`,
  fragmentShader:`uniform sampler2D uTex;varying float vA;void main(){float a=texture2D(uTex,gl_PointCoord).a*vA;gl_FragColor=vec4(vec3(1.0,0.96,0.9)*a,a);}`
 });
 const p=new T.Points(g,m);p.renderOrder=-5;p.tick=t=>{m.uniforms.uTime.value=t;};return p;
}

function iridescentMaterial(uTimeRef,uGlowRef){
 return new T.ShaderMaterial({
  uniforms:{uTime:uTimeRef,uGlow:uGlowRef},
  transparent:true,side:T.DoubleSide,depthWrite:false,
  vertexShader:`varying vec3 vN;varying vec3 vV;varying vec2 vUv;void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.0);vN=normalize((modelMatrix*vec4(normal,0.0)).xyz);vV=normalize(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`,
  fragmentShader:`uniform float uTime,uGlow;varying vec3 vN;varying vec3 vV;varying vec2 vUv;vec3 pal(float t){return 0.5+0.5*cos(6.28318*(t+vec3(0.0,0.33,0.67)));}
   void main(){vec3 n=normalize(vN);float f=pow(max(0.0,1.0-abs(dot(n,vV))),1.4);vec3 ir=pal(f*0.9+vUv.y*0.35+uTime*0.05);vec3 base=mix(vec3(0.45,0.6,1.0),vec3(1.0,0.62,0.92),vUv.y);
   ir=mix(vec3(dot(ir,vec3(0.33))),ir,0.58);vec3 c=mix(base*0.28,ir*1.12,0.28+0.6*f)+uGlow*vec3(1.0,0.88,0.8)*(1.0-vUv.y)*0.6;float edge=smoothstep(0.8,1.0,abs(vUv.x-0.5)*2.0);c+=edge*0.45;
   gl_FragColor=vec4(c,0.34+0.5*f+edge*0.25);}`
 });
}

/* ======================== 01. firefly-lamp · 星尘聚光 (长按) ======================== */
function stardust(ctx){
 const {scene,camera,audio,buddy}=ctx;
 scene.background=new T.Color('#04051a');
 scene.add(skyDome('#04051a','#0d0a2e','#04051a'),starfield(900,70,{pr:ctx.pr}));
 [['#5a3d8f',-4,2,-14,16],['#1d4f9a',5,-1,-16,18],['#c0558f',0,4,-20,14]].forEach(([c,x,y,z,s])=>{const n=glow(c,s,.35);n.position.set(x,y,z);scene.add(n);});
 camera.position.set(0,2.4,7.4);camera.lookAt(0,0,0);
 const N=4200,pos=new Float32Array(N*3),col=new Float32Array(N*3),R=new Float32Array(N),A=new Float32Array(N),Y=new Float32Array(N),Tp=new Float32Array(N*3),V=new Float32Array(N*3),K=new Float32Array(N);
 const cIn=new T.Color('#fff2d8'),cMid=new T.Color('#ff8fd0'),cOut=new T.Color('#6fb6ff'),gold=new T.Color('#ffe2a2'),tmp=new T.Color();
 const gauss=()=>(Math.random()+Math.random()+Math.random()-1.5)/1.5;
 const star=[];for(let i=0;i<10;i++){const r=i%2?.52:1.28,a=Math.PI/2+i*Math.PI/5;star.push([Math.cos(a)*r,Math.sin(a)*r+.3]);}
 for(let i=0;i<N;i++){
  const r=Math.pow(Math.random(),.75)*2.7+.1,arm=i%3;
  R[i]=r;A[i]=arm*TAU/3+r*1.55+gauss()*.42/(r*.4+.6);Y[i]=gauss()*.16*(1.3-r/4);K[i]=Math.random();
  const t=clamp(r/2.8);tmp.copy(cIn).lerp(cMid,smooth(t*2)).lerp(cOut,smooth(t*2-1));if(Math.random()<.06)tmp.set('#ffffff');col.set([tmp.r,tmp.g,tmp.b],i*3);
  const e=Math.floor(Math.random()*10),f=Math.random(),[x1,y1]=star[e],[x2,y2]=star[(e+1)%10];let tx=lerp(x1,x2,f),ty=lerp(y1,y2,f);
  if(Math.random()<.3){const s=Math.random();tx*=s;ty=lerp(.3,ty,s);}
  Tp.set([tx+gauss()*.05,ty+gauss()*.05,gauss()*.14],i*3);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));
 const mat=new T.PointsMaterial({size:.075,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
 const pts=new T.Points(g,mat);pts.frustumCulled=false;const holder=new T.Group();holder.add(pts);scene.add(holder);
 const core=glow('#fff0cf',.4,.7),flash=glow('#ffffff',.1,0);
 const ring=new T.Mesh(new T.RingGeometry(.95,1,96),new T.MeshBasicMaterial({color:'#ffd9a8',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
 scene.add(core,flash,ring);
 buddy.pin(-.5,-.22,3);
 let g0=0,holding=false,phase='gather',pt=0,drone=null;const tilt=.5,ct=Math.cos(tilt),st=Math.sin(tilt),camBase=camera.position.clone();
 return {
  down(){holding=true;if(!drone)drone=audio.drone();},
  up(){holding=false;},
  complete(){g0=1;holding=true;},
  update(dt,t){
   pt+=dt;
   if(phase==='gather'){
    g0=holding?Math.min(1,g0+dt/1.85):Math.max(0,g0-dt/1.1);ctx.progress(g0);drone?.set(g0);const ge=smooth(g0);
    for(let i=0;i<N;i++){A[i]+=dt*(.22/(R[i]+.35))*(1+ge*12);const r=R[i]*(1-.965*ge),y=Y[i]*(1-ge);
     const x=Math.cos(A[i])*r,z=Math.sin(A[i])*r;pos[i*3]=x;pos[i*3+1]=y*ct-z*st;pos[i*3+2]=y*st+z*ct;}
    core.scale.setScalar(.35+ge*2.6+Math.sin(t*20)*ge*.08);core.material.opacity=.55+ge*.45;
    camera.position.set(camBase.x+(Math.random()-.5)*.05*clamp((g0-.6)/.4),camBase.y+(Math.random()-.5)*.05*clamp((g0-.6)/.4),camBase.z-ge*.8);
    mat.size=.075+ge*.03;
    if(g0>=1){
     phase='burst';pt=0;drone?.stop();drone=null;ctx.hideHint();
     for(let i=0;i<N;i++){const u=Math.random()*2-1,a=Math.random()*TAU,q=Math.sqrt(1-u*u),s=2.5+Math.random()*7;V.set([Math.cos(a)*q*s,u*s,Math.sin(a)*q*s],i*3);}
     flash.material.opacity=1;flash.scale.setScalar(4);ring.material.opacity=1;ring.scale.setScalar(.2);
     audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[5],PENTA[7]],.05,{g:.12,dur:3.4});ctx.haptic();
    }
   }else if(phase==='burst'){
    for(let i=0;i<N*3;i++){pos[i]+=V[i]*dt;V[i]*=Math.exp(-dt*2.6);}
    if(pt>.72){phase='form';pt=0;}
   }else{
    const k=phase==='form'?pt:2;
    for(let i=0;i<N;i++){
     const s=1-Math.exp(-dt*(1.6+K[i]*2.4)*clamp(k*1.5-K[i]*.6)*3);
     for(let j=0;j<3;j++)pos[i*3+j]+=(Tp[i*3+j]-pos[i*3+j])*s;
     col[i*3]+=(gold.r-col[i*3])*dt*.28;col[i*3+1]+=(gold.g-col[i*3+1])*dt*.28;col[i*3+2]+=(gold.b-col[i*3+2])*dt*.28;
    }
    g.attributes.color.needsUpdate=true;
    holder.rotation.y=Math.sin(t*.6)*.35;mat.size=.068+Math.sin(t*3)*.008;
    core.scale.setScalar(lerp(core.scale.x,1.6,dt*2));core.position.y=lerp(core.position.y,.25,dt*2);
    camera.position.lerp(new T.Vector3(0,.9,6.2),dt*1.2);camera.lookAt(0,.1,0);
    if(phase==='form'&&pt>1.65){phase='done';buddy.show();ctx.done();}
   }
   flash.material.opacity*=Math.exp(-dt*3);flash.scale.multiplyScalar(1+dt*1.5);
   ring.scale.multiplyScalar(1+dt*4.5);ring.material.opacity*=Math.exp(-dt*2.2);ring.lookAt(camera.position);
   g.attributes.position.needsUpdate=true;
  },
  dispose(){drone?.stop();}
 };
}

/* ======================== 02. letter-kite · 同放天灯 (上滑) ======================== */
function lantern(ctx){
 const {scene,camera,audio,buddy}=ctx;
 scene.background=new T.Color('#060c22');scene.fog=new T.Fog('#0a1430',14,90);
 scene.add(skyDome('#040818','#1a2550','#0a1430'),starfield(1300,90,{minY:.02,pr:ctx.pr}));
 const moon=glow('#dfe8ff',18,.5);moon.position.set(-14,20,-70);const moonC=glow('#fff6e0',5,1);moonC.position.copy(moon.position);scene.add(moon,moonC);
 [['#0d1838',-60,0,1.3],['#0a132c',-45,.4,1]].forEach(([c,z,seed,h])=>{
  const sh=new T.Shape();sh.moveTo(-90,0);for(let x=-90;x<=90;x+=6)sh.lineTo(x,(Math.sin(x*.07+seed*9)*2.2+Math.sin(x*.19+seed)*1.3+3)*h);sh.lineTo(90,0);
  const m=new T.Mesh(new T.ShapeGeometry(sh),new T.MeshBasicMaterial({color:c}));m.position.z=z;scene.add(m);
 });
 const water=new T.Mesh(new T.PlaneGeometry(400,400),new T.MeshBasicMaterial({color:'#081230',transparent:true,opacity:.8,depthWrite:false}));
 water.rotation.x=-Math.PI/2;water.renderOrder=5;scene.add(water);
 const prof=[[0,0],[.3,.02],[.42,.22],[.5,.62],[.52,1],[.47,1.32],[.34,1.52],[.02,1.56]].map(([x,y])=>new T.Vector2(x,y));
 const lgeo=new T.LatheGeometry(prof,28);
 const lmat=new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,uniforms:{uB:{value:1}},
  vertexShader:`varying vec2 vUv;varying float vF;void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.0);vec3 n=normalize((modelMatrix*vec4(normal,0.0)).xyz);vF=abs(dot(n,normalize(cameraPosition-wp.xyz)));gl_Position=projectionMatrix*viewMatrix*wp;}`,
  fragmentShader:`uniform float uB;varying vec2 vUv;varying float vF;void main(){float h=vUv.y;vec3 a=vec3(1.0,0.45,0.16),b=vec3(1.0,0.86,0.55);vec3 c=mix(b,a,smoothstep(0.0,1.0,h))*(0.55+0.6*vF)*(1.25-h*0.55)*uB;float rib=0.85+0.15*smoothstep(0.0,0.05,abs(fract(vUv.x*8.0)-0.5));gl_FragColor=vec4(c*rib,0.96);}`
 });
 const all=[];
 function makeLantern(s=1){
  const grp=new T.Group(),m=new T.Mesh(lgeo,lmat);grp.add(m);
  const halo=glow('#ffa64d',3.4,.5);halo.position.y=.7;const fl=glow('#fff1c4',.6,1);fl.position.y=.12;grp.add(halo,fl);
  grp.scale.setScalar(s);const refl=grp.clone();refl.scale.y=-s;scene.add(grp,refl);
  const L={grp,refl,fl,halo,s,vy:0,phase:Math.random()*TAU,rise:false,born:0,delay:0};all.push(L);return L;
 }
 const main=makeLantern(.55);main.grp.position.set(-.22,.42,4);
 const mine=makeLantern(.4);mine.grp.position.set(.5,.36,4.3);
 buddy.place(new T.Vector3(.92,.64,4.4));buddy.show();
 camera.position.set(0,1.1,9);const look=new T.Vector3(0,1.3,0);camera.lookAt(look);
 let pull=0,y0=null,vy=0,lastY=0,phase='wait',pt=0;
 function release(){
  if(phase!=='wait')return;
  phase='rise';pt=0;main.rise=true;ctx.hideHint();ctx.progress(1);
  audio.chord([PENTA[0],PENTA[2],PENTA[4]],.12,{g:.12});ctx.haptic();
  setTimeout(()=>{mine.rise=true;},480);
  const n=Math.min(64,Math.max(28,ctx.steps||28));
  for(let i=0;i<n;i++){
   const L=makeLantern(.4+Math.random()*.35),z=2-Math.pow(Math.random(),.7)*42,d=9-z;
   L.grp.position.set((Math.random()-.5)*d*.62,.3+Math.random()*d*.35,z);
   L.rise=true;L.vy=.25+Math.random()*.4;L.delay=.2+Math.random()*2.3;L.grp.visible=L.refl.visible=false;
  }
 }
 return {
  down(p){y0=lastY=p.y;audio.unlock();},
  move(p){if(y0===null||phase!=='wait')return;vy=lastY-p.y;lastY=p.y;pull=clamp((y0-p.y)/(ctx.H()*.33),-.15,1);ctx.progress(Math.max(0,pull));if(pull>=.88)release();},
  up(){if(phase==='wait'&&(pull>.35||vy>12))release();y0=null;},
  complete(){release();},
  update(dt,t){
   pt+=dt;
   if(phase==='wait'){const target=Math.max(0,pull)*.4;main.grp.position.y+=(.42+target-main.grp.position.y)*(1-Math.exp(-dt*10));if(y0===null)pull*=Math.exp(-dt*6);lmat.uniforms.uB.value=1+Math.max(0,pull)*.35;}
   for(const L of all){
    if(L.delay>0){L.delay-=dt;if(L.delay<=0){L.grp.visible=L.refl.visible=true;L.born=0;audio.bell(PENTA[Math.floor(Math.random()*5)]*.5,{g:.04,dur:2});}continue;}
    L.born+=dt;
    if(L.rise){if(L===main||L===mine)L.vy=Math.min(.6,L.vy+dt*.35);L.grp.position.y+=L.vy*dt;L.grp.position.x+=Math.sin(t*.7+L.phase)*dt*.12;}
    L.grp.rotation.z=Math.sin(t*.9+L.phase)*.06;const k=L.born<.8?easeOut(L.born/.8):1;
    L.grp.scale.setScalar(L.s*k);L.fl.material.opacity=.75+Math.random()*.25;
    L.refl.position.set(L.grp.position.x,-L.grp.position.y,L.grp.position.z);L.refl.rotation.z=-L.grp.rotation.z;L.refl.scale.set(L.s*k,-L.s*k,L.s*k);
   }
   if(phase!=='wait'){
    look.y=lerp(look.y,Math.min(4.8,1.3+main.grp.position.y*.7),dt*1.1);
    camera.position.y=lerp(camera.position.y,1.1+Math.min(2.6,pt*.15),dt*.6);camera.lookAt(look);
    buddy.place(new T.Vector3(mine.grp.position.x+.42,mine.grp.position.y+.28,mine.grp.position.z+.1));
    if(phase==='rise'&&pt>3.6){phase='done';buddy.show();ctx.done();}
   }
  }
 };
}

/* ======================== 03. three-stars · 连成北斗 (连线) ======================== */
function constellation(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#030614');
 scene.add(skyDome('#020412','#0a1336','#020412'),starfield(1600,80,{pr:ctx.pr}));
 [['#2a3f9a',-3,3,-18,22],['#5b2f8a',4,-3,-20,20],['#1f6a8a',0,0,-25,26]].forEach(([c,x,y,z,s])=>{const n=glow(c,s,.28);n.position.set(x,y,z);scene.add(n);});
 {const n=2400,p=new Float32Array(n*3);for(let i=0;i<n;i++){const u=(Math.random()-.5)*60,w=(Math.random()+Math.random()-1)*3.2;p.set([u*.7+w*.7,u*.7*-.6+w,-24-Math.random()*6],i*3);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));scene.add(new T.Points(g,new T.PointsMaterial({size:.12,map:glowTex(),color:'#8aa6ff',transparent:true,opacity:.35,blending:T.AdditiveBlending,depthWrite:false})));}
 const names=['摇光','开阳','玉衡','天权','天枢','天璇','天玑'];
 const raw=[[-3.2,-.2],[-2.2,.25],[-1.3,.35],[-.4,.2],[1.15,.45],[1,-.75],[-.3,-.6]],rot=-1.2,sc=.82;
 const P=raw.map(([x,y],i)=>new T.Vector3((x*Math.cos(rot)-y*Math.sin(rot))*sc+.2,(x*Math.sin(rot)+y*Math.cos(rot))*sc-.7,[.6,-.4,.3,-.7,.5,-.2,.9][i]));
 const seq=[0,1,2,3,4,5,6,3];
 const nodes=P.map((v,i)=>{
  const g=new T.Group();g.position.copy(v);
  const core=new T.Mesh(new T.SphereGeometry(.055,16,8),new T.MeshBasicMaterial({color:'#dfe9ff'}));
  const halo=glow('#8fb8ff',.9,.55);
  const ring=new T.Mesh(new T.RingGeometry(.2,.225,48),new T.MeshBasicMaterial({color:'#bcd4ff',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
  g.add(halo,core,ring);scene.add(g);
  const label=document.createElement('span');label.textContent=names[i];
  label.style.cssText='position:absolute;left:0;top:0;font-size:12px;color:#cfe0ff;letter-spacing:.18em;opacity:0;transition:opacity .6s;pointer-events:none;text-shadow:0 0 8px #4a7bff';
  ctx.layer.append(label);
  return {g,core,halo,ring,label,lit:0};
 });
 const beamGeo=new T.CylinderGeometry(1,1,1,8,1,true);beamGeo.translate(0,.5,0);
 const coreMat=new T.MeshBasicMaterial({color:'#eaf2ff',transparent:true,opacity:.95,blending:T.AdditiveBlending,depthWrite:false});
 const glowMat=new T.MeshBasicMaterial({color:'#5d8fff',transparent:true,opacity:.28,blending:T.AdditiveBlending,depthWrite:false});
 const up=new T.Vector3(0,1,0);
 function beam(){
  const g=new T.Group(),a=new T.Mesh(beamGeo,coreMat),b=new T.Mesh(beamGeo,glowMat);
  a.scale.set(.012,1,.012);b.scale.set(.05,1,.05);g.add(a,b);scene.add(g);
  g.set=(p,q)=>{const d=q.clone().sub(p),L=d.length();g.position.copy(p);g.quaternion.setFromUnitVectors(up,d.normalize());g.scale.set(1,Math.max(L,.0001),1);};
  return g;
 }
 const live=beam();live.visible=false;const flows=[];
 buddy.pin(-.5,-.22,3);
 camera.position.set(0,0,7.8);camera.lookAt(0,0,0);
 let k=0,down=false,phase='play',pt=0,ptr=null;
 const hit=p=>{if(k>=seq.length)return false;const s=ctx.project(P[seq[k]]);return Math.hypot(s.x-p.x,s.y-p.y)<48;};
 function connect(){
  const i=seq[k];if(k>0){const b=beam();b.set(P[seq[k-1]],P[i]);}
  nodes[i].lit=1;nodes[i].label.style.opacity='.88';
  sparks.emit(P[i],22,'#cfe0ff',1.4);audio.bell(PENTA[Math.min(7,k)],{g:.13});ctx.haptic();k++;ctx.progress(k/seq.length);
  if(k>=seq.length){
   phase='finale';pt=0;live.visible=false;ctx.hideHint();
   setTimeout(()=>audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[7]],.09,{g:.1,dur:3.5}),250);
   for(let s=1;s<seq.length;s++)for(let j=0;j<6;j++){const sp=glow('#ffffff',.22,.9);scene.add(sp);flows.push({sp,a:P[seq[s-1]],b:P[seq[s]],t:j/6});}
  }
 }
 return {
  down(p){down=true;ptr=p;audio.unlock();if(hit(p))connect();},
  move(p){ptr=p;if(down&&phase==='play'&&hit(p))connect();},
  up(){down=false;live.visible=false;},
  complete(){while(k<seq.length)connect();},
  update(dt,t){
   pt+=dt;
   nodes.forEach((n,i)=>{
    const isNext=phase==='play'&&seq[k]===i,pulse=isNext?.5+.5*Math.sin(t*5):0;
    n.ring.material.opacity=isNext?.4+pulse*.6:0;n.ring.scale.setScalar(1+pulse*.5);n.ring.lookAt(camera.position);
    n.halo.scale.setScalar(.7+n.lit*.9+pulse*.3+(phase!=='play'?Math.sin(t*3+i)*.15+.4:0));
    n.halo.material.color.set(n.lit?'#cfe0ff':'#7aa2ff');n.halo.material.opacity=.45+n.lit*.4;
    const s=ctx.project(n.g.position);n.label.style.transform=`translate(${s.x+14}px,${s.y-8}px)`;
   });
   if(phase==='play'&&down&&k>0&&ptr){const from=P[seq[k-1]],w=ctx.rayZ(ptr,from.z);if(w){live.visible=true;live.set(from,w);}}
   if(phase!=='play'){
    const orbit=Math.sin(Math.min(pt,6)/6*Math.PI)*.75;
    const dz=lerp(7.8,10.2,smooth(pt/1.6)),ly=lerp(0,-1.3,smooth(pt/1.6));
    camera.position.set(Math.sin(orbit)*dz,Math.sin(orbit)*.8+ly,Math.cos(orbit)*dz);camera.lookAt(0,ly,0);
    flows.forEach(f=>{f.t=(f.t+dt*.5)%1;f.sp.position.lerpVectors(f.a,f.b,f.t);f.sp.material.opacity=Math.sin(f.t*Math.PI);});
    if(phase==='finale'&&pt>2.3){phase='done';buddy.show();ctx.done();}
   }else{camera.position.x=Math.sin(t*.25)*.25;camera.position.y=Math.cos(t*.2)*.15;camera.lookAt(0,0,0);}
  },
  dispose(){nodes.forEach(n=>n.label.remove());}
 };
}

/* ======================== 04. aurora-trace · 极光竖琴 (拨弦) ======================== */
function aurora(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#020812');
 scene.add(skyDome('#01050d','#05202c','#0b3540'),starfield(1200,90,{minY:-.05,pr:ctx.pr}));
 [['#081822',-30,1.6,.2],['#050f17',-18,1,.7],['#03090e',1.2,.5,1.4]].forEach(([c,z,h,seed])=>{
  const sh=new T.Shape();sh.moveTo(-60,-20);for(let x=-60;x<=60;x+=2.5)sh.lineTo(x,-2+(Math.abs(Math.sin(x*.09+seed*3))*4+Math.sin(x*.31+seed)*.8)*h);sh.lineTo(60,-20);
  const m=new T.Mesh(new T.ShapeGeometry(sh),new T.MeshBasicMaterial({color:c}));m.position.z=z;scene.add(m);
 });
 const vs=`uniform float uTime,uPluck,uAmp,uSeed;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float y=uv.y;
  p.x+=sin(y*2.4+uTime*0.8+uSeed)*0.22*uAmp+sin(y*5.1-uTime*1.3+uSeed*2.0)*0.07+uPluck*sin(y*20.0-uTime*30.0)*0.2*sin(3.14159*y);
  p.z+=cos(y*1.7+uTime*0.5+uSeed)*0.35;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`;
 const fs=`uniform vec3 uC1,uC2;uniform float uTime,uPluck,uSeed,uLit,uAmp;varying vec2 vUv;void main(){float e=pow(max(0.0,1.0-abs(vUv.x-0.5)*2.0),1.4);
  float v=smoothstep(0.05,0.3,vUv.y)*(1.0-smoothstep(0.5,1.0,vUv.y));float rays=0.55+0.45*sin(vUv.x*18.0+uTime*2.0+uSeed*5.0+vUv.y*7.0);float flow=0.7+0.3*sin(vUv.y*16.0-uTime*3.5+uSeed);
  vec3 c=mix(uC1,uC2,smoothstep(0.2,0.9,vUv.y));float a=e*v*rays*flow*(0.42+uLit*0.65+uPluck*1.3)*uAmp;gl_FragColor=vec4(c*a*2.1,a);}`;
 const ribbons=[],X=[-1.2,-.8,-.4,0,.4,.8,1.2];
 const c1=['#3dffb0','#40ffd0','#4de8ff','#5cffb4','#48f0c8','#3dffa0','#5fe1ff'],c2=['#9b6bff','#c46bff','#7a7bff','#ff7ad9','#a77bff','#7e6bff','#d07bff'];
 X.forEach((x,i)=>{
  const u={uTime:{value:0},uPluck:{value:0},uAmp:{value:1},uSeed:{value:i*1.7},uLit:{value:0},uC1:{value:new T.Color(c1[i])},uC2:{value:new T.Color(c2[i])}};
  const m=new T.Mesh(new T.PlaneGeometry(.62,7.5,1,90),new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));
  m.position.set(x,2.5,-Math.abs(x)*.4);m.renderOrder=3;scene.add(m);ribbons.push({m,u,x});
 });
 const cu={uTime:{value:0},uPluck:{value:0},uAmp:{value:0},uSeed:{value:3},uLit:{value:1},uC1:{value:new T.Color('#2dffa8')},uC2:{value:new T.Color('#b06bff')}};
 const curtain=new T.Mesh(new T.PlaneGeometry(40,16,1,120),new T.ShaderMaterial({uniforms:cu,vertexShader:vs.replace('*0.22*uAmp','*2.2'),fragmentShader:fs,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));
 curtain.position.set(0,6,-16);curtain.rotation.z=.12;scene.add(curtain);
 buddy.pin(-.5,-.22,3);
 camera.position.set(0,.2,6.6);const look=new T.Vector3(0,1.4,0);camera.lookAt(look);
 const lit=new Set();let prev=null,phase='play',pt=0;
 function pluck(i,p){
  const r=ribbons[i];r.u.uPluck.value=1;const first=!lit.has(i);lit.add(i);r.u.uLit.value=Math.max(r.u.uLit.value,.01);
  audio.bell(PENTA[i],{g:.15,dur:2.8});ctx.haptic();
  const w=(p&&ctx.rayZ(p,r.m.position.z))||r.m.position;sparks.emit(new T.Vector3(r.x,w.y,r.m.position.z),first?26:12,c1[i],1.3);
  ctx.progress(lit.size/7);
  if(lit.size===7&&phase==='play'){phase='finale';pt=0;ctx.hideHint();setTimeout(()=>audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[5],PENTA[7]],.11,{g:.1,dur:4}),360);}
 }
 return {
  down(p){audio.unlock();prev=p;ribbons.forEach((r,i)=>{const s=ctx.project(new T.Vector3(r.x,1,r.m.position.z));if(Math.abs(s.x-p.x)<22)pluck(i,p);});},
  move(p){if(!prev)return;ribbons.forEach((r,i)=>{const sx=ctx.project(new T.Vector3(r.x,1,r.m.position.z)).x;if(prev.x!==p.x&&(prev.x-sx)*(p.x-sx)<=0)pluck(i,p);});prev=p;},
  up(){prev=null;},
  complete(){for(let i=0;i<7;i++)pluck(i,null);},
  update(dt,t){
   pt+=dt;
   ribbons.forEach(r=>{r.u.uTime.value=t;r.u.uPluck.value*=Math.exp(-dt*2.2);if(lit.size&&r.u.uLit.value>0)r.u.uLit.value=Math.min(1,r.u.uLit.value+dt*2);});
   cu.uTime.value=t*.6;
   if(phase!=='play'){
    const k=smooth(pt/2.4);cu.uAmp.value=k*1.1;ribbons.forEach(r=>{r.u.uAmp.value=1+k*.8;});
    look.y=lerp(1.4,3.2,k);camera.position.z=lerp(6.6,7.6,k);camera.lookAt(look);
    if(Math.random()<dt*40)sparks.emit(new T.Vector3((Math.random()-.5)*8,5+Math.random()*2,-Math.random()*3),1,Math.random()<.5?'#bfffe8':'#e3ccff',.15,-.6);
    if(phase==='finale'&&pt>2.6){phase='done';buddy.show();ctx.done();}
   }
  }
 };
}

/* ======================== 05. dawn-window · 水晶花开 (旋转) ======================== */
function bloom(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#0a0514');
 scene.add(skyDome('#07030f','#1a0d2e','#0a0514'),starfield(900,80,{pr:ctx.pr}));
 scene.add(new T.AmbientLight('#6a5a9a',.6));
 const pl=new T.PointLight('#d8b8ff',6,8,1.6);pl.position.set(0,1,0);scene.add(pl);
 const ped=new T.Mesh(new T.CylinderGeometry(1,1.15,.24,64),new T.MeshStandardMaterial({color:'#1b1030',metalness:.5,roughness:.35}));ped.position.y=-.14;scene.add(ped);
 const pedRing=new T.Mesh(new T.RingGeometry(.9,.94,96),new T.MeshBasicMaterial({color:'#b48cff',transparent:true,opacity:.35,blending:T.AdditiveBlending,depthWrite:false}));
 pedRing.rotation.x=-Math.PI/2;pedRing.position.y=.005;scene.add(pedRing);
 const uTime={value:0},uGlow={value:0},imat=iridescentMaterial(uTime,uGlow);
 const pg=new T.PlaneGeometry(.7,1.5,8,14),pa=pg.attributes.position;
 for(let i=0;i<pa.count;i++){const x=pa.getX(i),t=(pa.getY(i)+.75)/1.5,w=Math.sin(Math.PI*Math.pow(t,.75))*(1-.25*t)+.04,nx=x*w*1.6;pa.setXYZ(i,nx,t*1.5,-nx*nx*1.5+t*t*.3);}
 pg.computeVertexNormals();
 const flower=new T.Group();flower.position.y=.05;flower.scale.setScalar(.64);scene.add(flower);
 const layers=[{n:7,s:1.1,open:1.02,start:0},{n:6,s:.88,open:.72,start:.28},{n:5,s:.66,open:.4,start:.55}].map((L,li)=>{
  L.p=[];for(let i=0;i<L.n;i++){const pivot=new T.Group(),m=new T.Mesh(pg,imat);pivot.rotation.y=i/L.n*TAU+li*.4;m.scale.setScalar(L.s);m.position.z=.06*li;pivot.add(m);flower.add(pivot);L.p.push(m);m.rotation.x=.08;}
  L.chimed=false;return L;
 });
 const core=new T.Mesh(new T.IcosahedronGeometry(.26,0),imat);core.position.y=.42;flower.add(core);
 const coreGlow=glow('#f2d6ff',.8,.6);coreGlow.position.y=.45;flower.add(coreGlow);
 const PN=700,pp=new Float32Array(PN*3),pd=[];for(let i=0;i<PN;i++){pd.push({a:Math.random()*TAU,r:Math.random()*.3,y:Math.random()*-3,s:.4+Math.random()*.9});pp[i*3+1]=-99;}
 const pgeo=new T.BufferGeometry();pgeo.setAttribute('position',new T.BufferAttribute(pp,3));
 const pollen=new T.Points(pgeo,new T.PointsMaterial({size:.06,map:glowTex(),color:'#ffe9ff',transparent:true,blending:T.AdditiveBlending,depthWrite:false}));pollen.frustumCulled=false;scene.add(pollen);
 buddy.pin(-.55,-.34,3);
 camera.position.set(0,2.2,5);const _look=new T.Vector3(0,.6,0);camera.lookAt(_look);
 let vel=.25,bl=0,phase='play',pt=0,lastX=null,flash=0;
 return {
  down(p){lastX=p.x;audio.unlock();},
  move(p){if(lastX===null)return;const dx=p.x-lastX;lastX=p.x;vel=clamp(vel+dx*.012,-14,14);},
  up(){lastX=null;},
  complete(){bl=1;vel=3;},
  update(dt,t){
   pt+=dt;uTime.value=t;flower.rotation.y+=vel*dt;vel*=Math.exp(-dt*(phase==='play'?1.2:.6));
   if(phase==='play'){bl=Math.min(1,bl+Math.min(Math.abs(vel),9)*dt*.078);ctx.progress(bl);if(Math.abs(vel)>1)ctx.hideHint(true);}
   if(phase!=='play')vel=lerp(vel,.6,dt);
   layers.forEach((L,li)=>{
    const k=smooth((bl-L.start)/.45);L.p.forEach((m,i)=>{m.rotation.x=lerp(.08,L.open,easeOut(k))+Math.sin(t*1.5+i)*.02*k;});
    if(k>.5&&!L.chimed){L.chimed=true;audio.chord([PENTA[li*2],PENTA[li*2+2]],.08,{g:.11});ctx.haptic();sparks.emit(new T.Vector3(0,.6,0),30,['#9ef0ff','#d8a8ff','#ffd0f0'][li],1.6,.6);}
   });
   core.rotation.y+=dt*.8;core.rotation.x+=dt*.3;coreGlow.scale.setScalar(.6+bl*1.2+flash*3);pl.intensity=4+bl*6+flash*20;pedRing.material.opacity=.25+bl*.4;
   if(bl>=1&&phase==='play'){phase='finale';pt=0;flash=1;ctx.hideHint();audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[5],PENTA[7]],.06,{g:.1,dur:4});ctx.haptic();}
   flash*=Math.exp(-dt*2.5);uGlow.value=phase==='play'?bl*.3:lerp(uGlow.value,1,dt*2);
   if(phase!=='play'){
    for(let i=0;i<PN;i++){const d=pd[i];if(d.y<-2.5)d.y=-Math.random()*.2;d.y+=dt*d.s*(pt<.5?.2:1);d.a+=dt*(1.2-d.y*.1);const r=d.r+d.y*.35;
     pp[i*3]=Math.cos(d.a)*r;pp[i*3+1]=d.y<0?-99:.45+d.y;pp[i*3+2]=Math.sin(d.a)*r;if(d.y>4.5)d.y=0;}
    pgeo.attributes.position.needsUpdate=true;
    camera.position.lerp(new T.Vector3(0,2.5,4.4),dt*.8);_look.lerp(new T.Vector3(0,-.2,0),dt*.8);camera.lookAt(_look);
    if(phase==='finale'&&pt>2.2){phase='done';buddy.show();ctx.done();}
   }
  }
 };
}

/* ======================== 06. cloud-curtain · 花火星雨 (上划) ======================== */
function fireworks(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#050618');
 scene.add(skyDome('#040514','#140d2b','#080d22'),starfield(1100,85,{minY:.02,pr:ctx.pr}));
 const water=new T.Mesh(new T.PlaneGeometry(300,300),new T.MeshBasicMaterial({color:'#070c20',transparent:true,opacity:.78,depthWrite:false}));
 water.rotation.x=-Math.PI/2;water.position.y=-.2;scene.add(water);
 const N=3600,pos=new Float32Array(N*3),col=new Float32Array(N*3),rPos=new Float32Array(N*3),vel=new Float32Array(N*3),cTo=new Float32Array(N*3),life=new Float32Array(N);
 for(let i=0;i<N;i++){pos[i*3+1]=-999;rPos[i*3+1]=-999;}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(rPos,3));rg.setAttribute('color',new T.BufferAttribute(col,3));
 const pts=new T.Points(g,new T.PointsMaterial({size:.11,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
 const rpts=new T.Points(rg,new T.PointsMaterial({size:.12,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,opacity:.32,depthWrite:false}));
 pts.frustumCulled=rpts.frustumCulled=false;scene.add(pts,rpts);
 const flash=glow('#ffdca8',10,0);flash.position.set(0,3.2,-1);scene.add(flash);
 buddy.pin(-.5,-.24,3);
 camera.position.set(0,1.5,8.8);camera.lookAt(0,2.2,0);
 let head=0,launched=0,y0=null,phase='play',pt=0;const shells=[];
 function detonate(sx,sy,sz,c1,c2,count=950,saturn=false){
  flash.material.opacity=.7;audio.chord([PENTA[0],PENTA[3],PENTA[5],PENTA[7]],.04,{g:.12,dur:3});ctx.haptic();
  const a=new T.Color(c1),b=new T.Color(c2);
  for(let k=0;k<count;k++){
   const i=head++%N;let vx,vy,vz;
   if(saturn&&k%3===0){const th=(k/count)*TAU*3;vx=Math.cos(th)*4.2;vy=Math.sin(th)*.55;vz=Math.sin(th)*4.2;}
   else{const u=Math.random()*2-1,th=Math.random()*TAU,q=Math.sqrt(1-u*u),sp=2.2+Math.random()*3.2;vx=Math.cos(th)*q*sp;vy=u*sp;vz=Math.sin(th)*q*sp;}
   pos.set([sx,sy,sz],i*3);vel.set([vx,vy,vz],i*3);col.set([a.r,a.g,a.b],i*3);cTo.set([b.r,b.g,b.b],i*3);life[i]=1+Math.random()*.45;
  }
 }
 function launch(){
  if(phase!=='play')return;
  launched++;ctx.progress(Math.min(1,launched/2));
  const pal=[['#ffd875','#ff7eb6'],['#7ef9ff','#b98eff']][(launched-1)%2];
  const tx=(launched===1?-1.1:1.1)*(.75+Math.random()*.35);
  shells.push({x:tx*.3,y:0,z:-1,vx:tx*.7,vy:5.3,c1:pal[0],c2:pal[1],saturn:false});
  audio.bell(PENTA[launched+2],{g:.09,dur:1});
  if(launched>=2){
   phase='finale';pt=0;ctx.hideHint();
   setTimeout(()=>shells.push({x:0,y:0,z:-1.5,vx:0,vy:6,c1:'#fff0a8',c2:'#ff85b3',saturn:true}),520);
  }
 }
 return {
  down(p){y0=p.y;audio.unlock();},
  move(p){if(y0!==null&&y0-p.y>55){y0=p.y;launch();}},
  up(p){if(y0!==null&&p&&y0-p.y>20)launch();y0=null;},
  complete(){launch();launch();},
  update(dt,t){
   pt+=dt;
   for(let s=shells.length-1;s>=0;s--){
    const sh=shells[s];sh.x+=sh.vx*dt;sh.y+=sh.vy*dt;sh.vy-=2.8*dt;
    sparks.emit(new T.Vector3(sh.x,sh.y,sh.z),3,'#ffe49e',.4,-.5);
    if(sh.vy<=.85){detonate(sh.x,sh.y,sh.z,sh.c1,sh.c2,sh.saturn?1350:950,sh.saturn);shells.splice(s,1);}
   }
   for(let i=0;i<N;i++){
    if(life[i]<=0)continue;life[i]-=dt*.42;
    if(life[i]<=0){pos[i*3+1]=-999;rPos[i*3+1]=-999;continue;}
    for(let j=0;j<3;j++){pos[i*3+j]+=vel[i*3+j]*dt;vel[i*3+j]*=Math.exp(-dt*1.45);col[i*3+j]+=(cTo[i*3+j]-col[i*3+j])*dt*1.3;}
    vel[i*3+1]-=.95*dt;
    rPos[i*3]=pos[i*3]+Math.sin(t*6+i)*.08;rPos[i*3+1]=-Math.abs(pos[i*3+1])*.55-.35;rPos[i*3+2]=pos[i*3+2];
   }
   g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=rg.attributes.position.needsUpdate=true;
   flash.material.opacity*=Math.exp(-dt*3.5);
   if(phase==='finale'&&pt>3.1){phase='done';buddy.show();ctx.done();}
  }
 };
}

/* ======================== 07. brass-dial · 天球星盘 (拨转) ======================== */
function astrolabe(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#0d0818');
 scene.add(skyDome('#090512','#241432','#0d0818'),starfield(1000,80,{pr:ctx.pr}));
 const uTime={value:0},uGlow={value:.4},mat=iridescentMaterial(uTime,uGlow);
 const rings=[1.85,1.38,.92].map((r,i)=>{const m=new T.Mesh(new T.TorusGeometry(r,.055-i*.005,16,72),mat);m.position.y=.2;scene.add(m);return m;});
 const core=glow('#ffe59e',1.2,.85);core.position.y=.2;scene.add(core);
 const beam=new T.Mesh(new T.CylinderGeometry(.22,.22,16,20,1,true),new T.MeshBasicMaterial({color:'#ffeec2',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
 scene.add(beam);
 const N=1600,pos=new Float32Array(N*3),col=new Float32Array(N*3);const c1=new T.Color('#ffd88a'),c2=new T.Color('#9ef0ff');
 for(let i=0;i<N;i++){const a=Math.random()*TAU,r=.6+Math.random()*3.2;pos.set([Math.cos(a)*r,(Math.random()-.5)*1.4,Math.sin(a)*r],i*3);const c=i%2?c1:c2;col.set([c.r,c.g,c.b],i*3);}
 const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(pos,3));dg.setAttribute('color',new T.BufferAttribute(col,3));
 const dust=new T.Points(dg,new T.PointsMaterial({size:.07,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,opacity:.75,depthWrite:false}));
 dust.position.y=.2;scene.add(dust);
 buddy.pin(-.5,-.22,3);
 camera.position.set(0,1.8,6.4);camera.lookAt(0,.2,0);
 let p=0,lastX=null,phase='play',pt=0,lock=0;
 function advance(delta){
  if(phase!=='play')return;
  p=Math.min(1,p+delta);ctx.progress(p);
  const st=Math.floor(p*3);
  if(st>lock){lock=st;audio.bell(PENTA[st*2],{g:.13});ctx.haptic();sparks.emit(new T.Vector3(0,.2,0),26,'#ffd88a',2);}
  if(p>=1){phase='finale';pt=0;ctx.hideHint();audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[5],PENTA[7]],.06,{g:.13,dur:3.8});}
 }
 return {
  down(pt0){lastX=pt0.x;audio.unlock();},
  move(pt0){if(lastX===null)return;const dx=Math.abs(pt0.x-lastX);lastX=pt0.x;advance(dx/320);},
  up(){lastX=null;},
  complete(){advance(1);},
  update(dt,t){
   pt+=dt;uTime.value=t;uGlow.value=.4+p*.7;
   const m=1-smooth(p);
   rings[0].rotation.set(m*1.15,t*.4,m*.5);
   rings[1].rotation.set(-m*1.35,-t*.55,-m*.9);
   rings[2].rotation.set(m*.85,t*.8,m*1.5);
   dust.rotation.y+=dt*(.25+p*.9);core.scale.setScalar(1+p*1.2);
   if(phase!=='play'){
    const k=smooth(pt/1.2);beam.scale.set(k,1,k);beam.material.opacity=k*.65;
    camera.position.lerp(new T.Vector3(0,2.5,7.4),dt);camera.lookAt(0,.2,0);
    if(phase==='finale'&&pt>2.2){phase='done';buddy.show();ctx.done();}
   }
  }
 };
}

/* ======================== 08. tide-shells · 星海跃鲸 (点水) ======================== */
function whale(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#020a18');
 scene.add(skyDome('#010612','#06203a','#020a18'),starfield(1100,85,{minY:.02,pr:ctx.pr}));
 const uSea={uTime:{value:0},uGlow:{value:.8},uR0:{value:new T.Vector4(0,0,-99,0)},uR1:{value:new T.Vector4(0,0,-99,0)},uR2:{value:new T.Vector4(0,0,-99,0)}};
 const seaGeo=new T.PlaneGeometry(22,22,56,56);seaGeo.rotateX(-Math.PI/2);
 const seaMat=new T.ShaderMaterial({
  uniforms:uSea,transparent:true,
  vertexShader:`uniform float uTime;uniform vec4 uR0,uR1,uR2;varying float vCrest;
   float rip(vec2 p,vec4 r){float d=length(p-r.xy);float age=uTime-r.z;return r.w*sin(d*4.5-age*7.0)*exp(-d*0.35)*step(0.0,age);}
   void main(){vec3 p=position;float w=rip(p.xz,uR0)+rip(p.xz,uR1)+rip(p.xz,uR2);float g=sin(p.x*0.9+uTime*1.2)*cos(p.z*0.9-uTime*0.9)*0.06;p.y+=w+g;vCrest=clamp(abs(w)*3.2+max(0.0,g*3.0),0.0,1.4);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
  fragmentShader:`uniform float uGlow;varying float vCrest;void main(){vec3 deep=vec3(0.02,0.08,0.18),neon=vec3(0.22,0.95,1.0);vec3 c=mix(deep,neon,clamp(vCrest,0.0,1.0))+neon*pow(vCrest,2.0)*0.6*uGlow;gl_FragColor=vec4(c,0.9);}`
 });
 scene.add(new T.Mesh(seaGeo,seaMat));
 // 2600-particle sculpted glowing Constellation Whale
 const WN=2600,wPos=new Float32Array(WN*3),wCol=new Float32Array(WN*3),cCyan=new T.Color('#67f3ff'),cWarm=new T.Color('#fff5d0');
 for(let i=0;i<WN;i++){
  const s=Math.random(),bodyR=Math.sin(Math.pow(s,.65)*Math.PI)*.48*(1-s*.42),a=Math.random()*TAU;
  let lx=Math.cos(a)*bodyR,ly=Math.sin(a)*bodyR*.82,lz=(.5-s)*3.4;
  if(s>.86){const side=i%2?1:-1,wing=Math.random();lx=side*wing*.95;ly=(Math.random()-.5)*.06;lz=-1.25-wing*.45;}
  else if(i%9===0&&s>.28&&s<.48){const side=i%2?1:-1,fin=Math.random();lx=side*(.35+fin*.95);ly=-.2-fin*.35;lz=.35-fin*.4;}
  wPos.set([lx,ly,lz],i*3);const c=Math.random()<.24?cWarm:cCyan;wCol.set([c.r,c.g,c.b],i*3);
 }
 const wg=new T.BufferGeometry();wg.setAttribute('position',new T.BufferAttribute(wPos,3));wg.setAttribute('color',new T.BufferAttribute(wCol,3));
 const wMat=new T.PointsMaterial({size:.09,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,opacity:0,depthWrite:false});
 const whaleObj=new T.Points(wg,wMat);whaleObj.rotation.y=Math.PI*.5;scene.add(whaleObj);
 buddy.pin(-.5,-.22,3);
 camera.position.set(0,2.3,7.4);const look=new T.Vector3(0,.4,0);camera.lookAt(look);
 let taps=0,phase='play',pt=0,curT=0;
 function tapAt(p){
  if(phase!=='play')return;
  const w=(p&&ctx.rayZ(p,0))||new T.Vector3((taps-1)*1.4,0,0);
  [uSea.uR0,uSea.uR1,uSea.uR2][taps%3].value.set(clamp(w.x,-4,4),clamp(w.z,-4,3),curT,.28);
  sparks.emit(new T.Vector3(clamp(w.x,-3,3),.1,0),26,'#5ef2ff',1.6,.8);
  audio.chord([PENTA[taps*2],PENTA[taps*2+2]],.07,{g:.13});ctx.haptic();
  taps++;ctx.progress(taps/3);
  if(taps>=3){phase='finale';pt=0;ctx.hideHint();setTimeout(()=>audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[5],PENTA[7]],.09,{g:.12,dur:4}),320);}
 }
 return {
  down(p){audio.unlock();tapAt(p);},
  complete(){while(taps<3)tapAt(null);},
  update(dt,t){
   curT=t;pt+=dt;uSea.uTime.value=t;uSea.uGlow.value=phase==='play'?.85:1.6;
   if(phase!=='play'){
    const u=(pt*.34)%1.35,arcX=(u-.62)*5.6,arcY=Math.sin(clamp(u/1.25)*Math.PI)*3.1-.65,pitch=-Math.cos(clamp(u/1.25)*Math.PI)*.72;
    whaleObj.position.set(arcX,arcY,-.5);whaleObj.rotation.set(pitch,Math.PI*.5,0,'YXZ');
    wMat.opacity=clamp(Math.sin(clamp(u/1.25)*Math.PI)*1.7);
    if(arcY>0&&Math.random()<dt*45)sparks.emit(new T.Vector3(arcX,arcY,-.5),2,'#9ef7ff',.9,-.5);
    look.y=lerp(look.y,1.2,dt);camera.lookAt(look);
    if(phase==='finale'&&pt>2.7){phase='done';buddy.show();ctx.done();}
   }
  }
 };
}

/* ======================== 09. bridge-stone · 流星纺车 (画圈) ======================== */
function meteor(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#06081c');
 scene.add(skyDome('#040616','#1b1742','#06081c'),starfield(1200,85,{pr:ctx.pr}));
 const N=2200,pos=new Float32Array(N*3),col=new Float32Array(N*3),ang=new Float32Array(N),rad=new Float32Array(N),hy=new Float32Array(N);
 const c1=new T.Color('#ff9ec7'),c2=new T.Color('#8fc5ff');
 for(let i=0;i<N;i++){ang[i]=Math.random()*TAU;rad[i]=.25+Math.pow(Math.random(),.8)*2.8;hy[i]=(Math.random()-.5)*1.6;const c=i%2?c1:c2;col.set([c.r,c.g,c.b],i*3);}
 const vg=new T.BufferGeometry();vg.setAttribute('position',new T.BufferAttribute(pos,3));vg.setAttribute('color',new T.BufferAttribute(col,3));
 const vMat=new T.PointsMaterial({size:.085,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,opacity:.9,depthWrite:false});
 const vortex=new T.Points(vg,vMat);vortex.frustumCulled=false;scene.add(vortex);
 const comet=glow('#ffe0f0',1,.9);scene.add(comet);
 // 45 Meteors x 16 trail points
 const MN=45,TL=16,mPos=new Float32Array(MN*TL*3),mCol=new Float32Array(MN*TL*3);
 for(let i=0;i<MN*TL;i++)mPos[i*3+1]=-999;
 const meteors=Array.from({length:MN},(_,i)=>({x:-6+Math.random()*10,y:4+Math.random()*6,z:-2-Math.random()*10,spd:4.5+Math.random()*3.5,delay:Math.random()*2.2,c:i%2?new T.Color('#ffd8ec'):new T.Color('#b8e1ff')}));
 const mg=new T.BufferGeometry();mg.setAttribute('position',new T.BufferAttribute(mPos,3));mg.setAttribute('color',new T.BufferAttribute(mCol,3));
 const mPts=new T.Points(mg,new T.PointsMaterial({size:.14,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
 mPts.frustumCulled=false;scene.add(mPts);
 buddy.pin(-.5,-.22,3);
 camera.position.set(0,.5,7.4);camera.lookAt(0,.4,0);
 let p=0,lastPtr=null,phase='play',pt=0;const cPos=new T.Vector3(0,.4,0);
 function finishSwirl(){
  if(phase!=='play')return;
  p=1;ctx.progress(1);phase='finale';pt=0;ctx.hideHint();
  audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[6],PENTA[7]],.07,{g:.12,dur:3.8});ctx.haptic();
 }
 return {
  down(ptr){lastPtr=ptr;audio.unlock();},
  move(ptr){
   if(!lastPtr)return;const d=Math.hypot(ptr.x-lastPtr.x,ptr.y-lastPtr.y);lastPtr=ptr;
   const w=ctx.rayZ(ptr,0);if(w){cPos.copy(w);sparks.emit(w,3,'#ffd0e8',.8);}
   if(phase==='play'){p=Math.min(1,p+d/520);ctx.progress(p);if(Math.random()<.16)audio.bell(PENTA[Math.floor(p*7)],{g:.06,dur:1.2});if(p>=1)finishSwirl();}
  },
  up(){lastPtr=null;},
  complete(){finishSwirl();},
  update(dt){
   pt+=dt;const spin=.6+p*6.5;
   for(let i=0;i<N;i++){ang[i]+=dt*(spin/(rad[i]*.5+.4));const r=rad[i]*(phase==='play'?1-p*.45:1+Math.min(2,pt*.8));
    pos.set([Math.cos(ang[i])*r+cPos.x*.25*(1-p),hy[i]+cPos.y*.25*(1-p),Math.sin(ang[i])*r],i*3);}
   vg.attributes.position.needsUpdate=true;
   vMat.opacity=phase==='play'?.9:Math.max(.22,1-pt*.25);comet.visible=phase==='play';comet.position.copy(cPos);
   if(phase!=='play'){
    meteors.forEach((m,mi)=>{
     const mt=pt-m.delay;
     for(let k=0;k<TL;k++){
      const idx=mi*TL+k,age=(mt%1.9)-k*.022;
      if(mt<0||age<0){mPos[idx*3+1]=-999;continue;}
      mPos.set([m.x+age*m.spd,m.y-age*m.spd*.72,m.z],idx*3);
      const fade=1-k/TL;mCol.set([m.c.r*fade,m.c.g*fade,m.c.b*fade],idx*3);
     }
    });
    mg.attributes.position.needsUpdate=mg.attributes.color.needsUpdate=true;
    if(phase==='finale'&&pt>2.6){phase='done';buddy.show();ctx.done();}
   }
  }
 };
}

/* ======================== 10. far-focus · 萤火星树 (长按) ======================== */
function startree(ctx){
 const {scene,camera,audio,sparks,buddy}=ctx;
 scene.background=new T.Color('#040f14');
 scene.add(skyDome('#030a0e','#0f2c30','#040f14'),starfield(1000,80,{minY:.01,pr:ctx.pr}));
 const branches=[];
 function branch(x,y,z,dx,dy,dz,len,depth){
  const nx=x+dx*len,ny=y+dy*len,nz=z+dz*len;
  branches.push({x1:x,y1:y,z1:z,x2:nx,y2:ny,z2:nz,depth});
  if(depth>0)for(let k=0;k<3;k++){const a=(k/3)*TAU+depth*1.1;branch(nx,ny,nz,dx*.4+Math.cos(a)*.52,dy*.85+.15,dz*.4+Math.sin(a)*.52,len*.72,depth-1);}
 }
 branch(0,-1.3,0,0,1,0,1.15,3);
 const tips=branches.filter(b=>b.depth===0);
 const TN=3600,pos=new Float32Array(TN*3),col=new Float32Array(TN*3),target=new Float32Array(TN*3),seedH=new Float32Array(TN);
 const cTrunk=new T.Color('#ffd88a'),cPink=new T.Color('#ff9ec4'),cGold=new T.Color('#fff2b2');
 for(let i=0;i<TN;i++){
  if(i<900){
   const b=branches[i%branches.length],u=Math.random(),ty=lerp(b.y1,b.y2,u);
   target.set([lerp(b.x1,b.x2,u)+(Math.random()-.5)*.06,ty,lerp(b.z1,b.z2,u)+(Math.random()-.5)*.06],i*3);
   seedH[i]=clamp((ty+1.3)/3.4);col.set([cTrunk.r,cTrunk.g,cTrunk.b],i*3);
  }else{
   const tip=tips[i%tips.length],u=Math.random()*2-1,a=Math.random()*TAU,q=Math.sqrt(1-u*u),r=Math.pow(Math.random(),.5)*.78;
   target.set([tip.x2+Math.cos(a)*q*r,tip.y2+u*r*.68,tip.z2+Math.sin(a)*q*r],i*3);
   seedH[i]=.65+Math.random()*.35;const c=i%3===0?cGold:cPink;col.set([c.r,c.g,c.b],i*3);
  }
  pos.set([(Math.random()-.5)*.2,-1.3,(Math.random()-.5)*.2],i*3);
 }
 const tg=new T.BufferGeometry();tg.setAttribute('position',new T.BufferAttribute(pos,3));tg.setAttribute('color',new T.BufferAttribute(col,3));
 const tree=new T.Points(tg,new T.PointsMaterial({size:.09,map:glowTex(),vertexColors:true,blending:T.AdditiveBlending,transparent:true,opacity:.95,depthWrite:false}));
 tree.frustumCulled=false;scene.add(tree);
 const ring=new T.Mesh(new T.RingGeometry(.85,.92,72),new T.MeshBasicMaterial({color:'#8fe6d2',transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
 ring.rotation.x=-Math.PI/2;ring.position.y=-1.3;scene.add(ring);
 const aura=glow('#ffd1dc',1.6,.35);aura.position.y=-1.1;scene.add(aura);
 buddy.pin(-.5,-.22,3);
 camera.position.set(0,.7,6.8);camera.lookAt(0,.45,0);
 let g0=0,holding=false,drone=null,phase='grow',pt=0;
 return {
  down(){holding=true;if(!drone)drone=audio.drone();},
  up(){holding=false;},
  complete(){g0=1;holding=true;},
  update(dt){
   pt+=dt;
   if(phase==='grow'){
    g0=holding?Math.min(1,g0+dt/1.85):Math.max(0,g0-dt*.35);ctx.progress(g0);drone?.set(g0);
    if(g0>=1){phase='finale';pt=0;drone?.stop();drone=null;ctx.hideHint();audio.chord([PENTA[0],PENTA[2],PENTA[4],PENTA[5],PENTA[7]],.06,{g:.13,dur:4});ctx.haptic();}
   }
   const prog=phase==='grow'?g0:1,s=1-Math.exp(-dt*5.5);
   for(let i=0;i<TN;i++){
    const k=easeOut(clamp((prog*1.15-seedH[i]*.85)*3.2));
    pos[i*3]+=(lerp(0,target[i*3],k)-pos[i*3])*s;
    pos[i*3+1]+=(lerp(-1.3,target[i*3+1],k)-pos[i*3+1])*s;
    pos[i*3+2]+=(lerp(0,target[i*3+2],k)-pos[i*3+2])*s;
   }
   tg.attributes.position.needsUpdate=true;
   tree.rotation.y+=dt*(phase==='grow'?.18:.34);
   aura.position.y=-1.2+prog*1.6;aura.scale.setScalar(1.4+prog*2.4);
   if(phase!=='grow'){
    if(Math.random()<dt*32)sparks.emit(new T.Vector3((Math.random()-.5)*2.8,1.2+Math.random()*1.2,(Math.random()-.5)*2),1,'#ffb8d2',.25,-.5);
    camera.position.z=lerp(camera.position.z,7.3,dt);
    if(phase==='finale'&&pt>2.0){phase='done';buddy.show();ctx.done();}
   }
  },
  dispose(){drone?.stop();}
 };
}

const REGISTRY={
 'firefly-lamp':stardust,
 'letter-kite':lantern,
 'three-stars':constellation,
 'aurora-trace':aurora,
 'dawn-window':bloom,
 'cloud-curtain':fireworks,
 'brass-dial':astrolabe,
 'tide-shells':whale,
 'bridge-stone':meteor,
 'far-focus':startree
};

export function createScene(design,ctx){
 return (REGISTRY[design.id]||stardust)(ctx);
}

// Pure headless geometry builder kept for Node unit test compatibility.
export function buildGarden(d,shirt='#ffb38a'){
 const group=new T.Group();
 const base=new T.Mesh(new T.CylinderGeometry(2.8,3,.24,24),new T.MeshStandardMaterial({color:d.base}));
 const hero=new T.Mesh(new T.OctahedronGeometry(.65),new T.MeshStandardMaterial({color:d.accent}));
 const companionMesh=new T.Mesh(new T.SphereGeometry(.3,16,12),new T.MeshStandardMaterial({color:shirt}));
 companionMesh.name='companion-coat';companionMesh.position.set(1.2,.4,.6);
 group.add(base,hero,companionMesh);
 group.userData={
  anchors:[[0,1.2,0]],
  update({p=0,done=false}){
   const k=done?1:clamp(p);
   hero.position.set(0,.8+k*.9,0);
   hero.rotation.y=k*TAU;
   companionMesh.position.y=.4+(done?.25:k*.1);
  }
 };
 return group;
}
export const cameraSetup=()=>[[0,2,7.2],.5];
