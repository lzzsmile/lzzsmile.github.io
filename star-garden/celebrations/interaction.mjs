import {SCENES} from './catalog.mjs';
import {fallbackArt,FLAT_ANCHORS} from './fallback.mjs';
import {angle,angularDelta,BRIDGE_RADIUS,clamp,distance,focusValue,HOLD_MS} from './gestures.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(key,label,extra='')=>`<button type="button" data-celebration="${key}" ${extra}>${label}</button>`;
const target=(key,label,i,glyph='')=>btn(key,glyph,`class="celebration-target" data-anchor="${i}" aria-label="${label}"`);
const DEFAULT_STATE=Object.freeze({p:0,step:0,choice:null,done:false,releasing:false,launchFrom:0,point:null,phase:0});
const POINT='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3v18M3 12h18m-12-3 3-6 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></svg>';
const HANDLE='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 12h16m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const NAMES=['第一','第二','第三'];
const flatButton=(d,key='main')=>btn(key,d.cue,'class="celebration-primary"');
const gestureMechanics=new Set(['hold','bridge','swipe','dial','pull','trace']);
export function celebrationMarkup(id,entry,{replay=false,returnLabel='今日清单'}={}){
 const d=SCENES[id];if(!d)return '';
 let targets='',main='';
 if(d.mechanic==='choice'){
  targets=target('spiral','选择海螺',0)+target('fan','选择扇贝',1);
  main=`<div class="celebration-choice">${btn('spiral','海螺','class="celebration-primary"')}${btn('fan','扇贝','class="celebration-primary other"')}</div>`;
 }else if(d.mechanic==='sequence'){
  targets=NAMES.map((name,i)=>target('star-'+i,'点亮'+name+'颗星',i,i+1)).join('');
  main=flatButton(d);
 }else if(d.mechanic==='focus'){
  main='<label class="celebration-range"><span>滑动焦距，找到远山</span><input type="range" data-focus-range min="0" max="100" value="12" aria-label="远山焦距"></label>';
 }else {
  targets=target('main',gestureMechanics.has(d.mechanic)?d.alternative:d.cue,0,d.mechanic==='swipe'?HANDLE:POINT);
  if(d.mechanic==='dial')targets+='<span class="celebration-slot" data-anchor="1" data-dial-center aria-hidden="true"></span>';
  if(d.mechanic==='bridge')targets+='<span class="celebration-slot" data-anchor="1" aria-hidden="true"></span>';
  main=flatButton(d);
 }
 return `<section class="celebration" data-celebration-scene="${id}" data-growth-entry="${esc(entry?.id)}" data-mechanic="${d.mechanic}" data-mode="loading" style="--celebration-sky:${d.sky};--celebration-accent:${d.accent};--celebration-ink:${d.ink}">
 <header class="celebration-heading">
  <p class="celebration-record">${replay?'已记录 · 重温':'已记录 · +1 步'}<span class="visually-hidden">，记录已保存</span></p>
  <h3 data-celebration-title>${d.title}</h3><p class="celebration-task">${esc(entry?.title)}</p>
 </header>
 <div class="celebration-stage">
  <div class="celebration-flat">${fallbackArt(d,DEFAULT_STATE)}</div><div class="celebration-canvas"></div>
  <svg class="celebration-trace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" hidden><path vector-effect="non-scaling-stroke"/></svg>
  <div class="celebration-targets">${targets}</div>
  <div class="celebration-load" role="status"><span>准备场景…</span><progress max="3" value="0" aria-label="场景加载进度"></progress></div>
 </div>
 <div class="celebration-deck">
  <div class="celebration-toolbar"><p data-mode-label role="status"></p>${btn('camera','视角','class="celebration-view" aria-pressed="false" hidden')}</div>
  <div class="celebration-camera" hidden aria-label="调整视角">${btn('left','左转')}${btn('right','右转')}${btn('out','−','aria-label="缩小场景"')}${btn('in','+','aria-label="放大场景"')}${btn('reset','复位')}</div>
  <div class="celebration-actions">${main}${d.alternative?btn('alternative',d.alternative,'class="celebration-alt"'):''}</div>
  <p class="celebration-feedback" role="status"></p>
  <button type="button" class="celebration-return" data-action="close" data-scene-end>返回${returnLabel}</button>
 </div></section>`;
}
export function mountCelebration(container,{id,settings={},onComplete=()=>{},onFinishFocus=()=>{}}){
 const d=SCENES[id],root=container?.querySelector('[data-celebration-scene]');if(!root||!d)return ()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,abort=new AbortController(),opts={signal:abort.signal};
 const get=s=>root.querySelector(s),stage=get('.celebration-stage'),host=get('.celebration-canvas');
 const flat=get('.celebration-flat'),loading=get('.celebration-load'),loadText=loading.querySelector('span'),prog=loading.querySelector('progress');
 const targets=get('.celebration-targets'),markers=[...targets.querySelectorAll('[data-anchor]')],acts=get('.celebration-actions');
 const view=get('.celebration-view'),camera=get('.celebration-camera'),title=get('[data-celebration-title]'),status=get('.celebration-feedback'),modeLabel=get('[data-mode-label]');
 const returnButton=get('.celebration-return'),primary=acts.querySelector('[data-celebration="main"]'),motion=win.matchMedia('(prefers-reduced-motion: reduce)');
 const s={...DEFAULT_STATE},trail=[];const trace=get('.celebration-trace'),trailPath=trace.querySelector('path');let world,timer,anim=0,generation=0,disposed=false,inspect=false,drag,flatQueued=0;
 const isGesture=gestureMechanics.has(d.mechanic);
 const alt=acts.querySelector('[data-celebration="alternative"]');
 const message=t=>{if(status.textContent!==t)status.textContent=t;};
 function position(pts){for(const item of markers){const [x,y]=pts[item.dataset.anchor]||[50,50];item.style.setProperty('--target-x',clamp(x,9,91)+'%');item.style.setProperty('--target-y',clamp(y,9,91)+'%');}}
 position(FLAT_ANCHORS[d.index]);
 function paint(){
  if(d.mechanic==='hold')root.style.setProperty('--charge',Math.round(s.p*100)+'%');
  world?.update(s);
  if(!world&&!flatQueued){flatQueued=win.requestAnimationFrame(()=>{flatQueued=0;if(!disposed)flat.innerHTML=fallbackArt(d,s);});}
 }
 function animate(end,duration,{from=s.p,releasing=false}={}){
  win.cancelAnimationFrame(anim);s.releasing=releasing;s.p=from;s.phase=0;
  if(motion.matches||doc.hidden||duration===0){s.p=end;s.phase=1;paint();return;}
  const start=win.performance.now();
  function frame(now){if(disposed)return;const n=clamp((now-start)/duration);s.p=from+(end-from)*(1-(1-n)**3);s.phase=n;paint();if(n<1)anim=win.requestAnimationFrame(frame);else anim=0;}
  anim=win.requestAnimationFrame(frame);
 }
 function hud(){
  const wasIn=acts.contains(doc.activeElement)||targets.contains(doc.activeElement);
  const locked=s.done||inspect;
  acts.hidden=locked;camera.hidden=!inspect;targets.hidden=locked;trace.hidden=inspect||!trail.length;
  if(s.done){root.dataset.finished='';returnButton.classList.add('is-complete');}
  if(s.done&&wasIn)onFinishFocus(inspect?view:returnButton);
  if(d.mechanic==='sequence'){
   markers.forEach((a,i)=>{a.disabled=i!==s.step;a.dataset.lit=String(i<s.step);});
   if(primary)primary.textContent=s.step<3?'点亮'+NAMES[s.step]+'颗星':'三颗星已点亮';
  }
 }
 function finish(){
  if(s.done||disposed)return;
  const snapped=d.mechanic==='bridge'&&Boolean(s.point)&&root.dataset.near==='true';
  if(d.mechanic==='pull')s.launchFrom=s.p;
  endDrag(false);
  s.done=true;s.point=null;
  animate(1,d.mechanic==='pull'?660:450,{releasing:d.mechanic==='pull',from:d.mechanic==='pull'?0:snapped?1:s.p});
  title.textContent=d.end;message(d.end);hud();onComplete();
 }
 function fire(key){
  if(s.done||inspect)return;
  if(d.mechanic==='sequence'){
   if(key!=='main'&&key!=='star-'+s.step)return;
   const wasStar=markers.includes(doc.activeElement);s.step++;
   if(s.step>=3){finish();return;}
   message('再点亮'+NAMES[s.step]+'颗星');hud();paint();
   if(wasStar)onFinishFocus(markers[s.step]);
   return;
  }
  if(d.mechanic==='choice'){
   if(!['spiral','fan'].includes(key))return;s.choice=key;
  }
  finish();
 }
 function releaseCapture(active){try{if(active.el.hasPointerCapture(active.id))active.el.releasePointerCapture(active.id);}catch{}}
 function endDrag(revert){
  if(!drag)return;
  const active=drag;drag=null;win.cancelAnimationFrame(active.tick||0);releaseCapture(active);
  root.removeAttribute('data-dragging');delete root.dataset.near;s.point=null;
  if(revert){
   if(['bridge','pull'].includes(d.mechanic))animate(0,180);
   else paint();
  }
 }
 const bridgeNear=(x,y)=>{const r=markers[1].getBoundingClientRect();return distance([x,y],[r.x+r.width/2,r.y+r.height/2])<=BRIDGE_RADIUS;};
 function onDown(e){
  if(disposed||inspect||s.done||!isGesture||e.button!==0||!e.isPrimary||drag)return;
  const target=e.target.closest('button[data-celebration="main"]');
  if(!target||!root.contains(target))return;
  const rect=stage.getBoundingClientRect();
  const center=markers[1]?.getBoundingClientRect();
  if(d.mechanic==='dial'&&(!center||target===primary))return;
  e.preventDefault();
  win.cancelAnimationFrame(anim);anim=0;
  drag={el:target,id:e.pointerId,x:e.clientX,y:e.clientY,prev:[e.clientX,e.clientY],rect,tick:0,base:s.p,travel:0,turn:0,moved:false};
  if(center){drag.cx=center.x+center.width/2;drag.cy=center.y+center.height/2;drag.a=angle(e.clientX,e.clientY,drag.cx,drag.cy);}
  try{target.setPointerCapture(e.pointerId);}catch{}
  root.setAttribute('data-dragging','');
  if(d.mechanic==='hold'){
   const start=win.performance.now(),original=s.p;
   const active=drag;
   function hold(now){
    if(drag!==active||disposed||doc.hidden)return;
    s.p=clamp(original+(now-start)/HOLD_MS);paint();
    if(s.p>=1){finish();return;}
    active.tick=win.requestAnimationFrame(hold);
   }
   active.tick=win.requestAnimationFrame(hold);
  }
 }
 function onMove(e){
  if(!drag||drag.id!==e.pointerId||s.done||inspect)return;
  const {x,y,rect}=drag,dx=e.clientX-x,dy=e.clientY-y;
  drag.moved ||= Math.hypot(dx,dy)>5;
  if(d.mechanic==='hold'){
   if(Math.hypot(dx,dy)>55)endDrag(true);
   return;
  }
  if(d.mechanic==='bridge'){
   if(drag.moved){
    const near=bridgeNear(e.clientX,e.clientY),slot=markers[1].getBoundingClientRect();
    if(near){s.point=[(slot.x+slot.width/2-rect.x)/rect.width,(slot.y+slot.height/2-rect.y)/rect.height];}
    else s.point=[clamp((e.clientX-rect.x)/rect.width),clamp((e.clientY-rect.y)/rect.height)];
    root.dataset.near=String(near);message(near?'松手，就能放下':'');
   }
  }
  if(d.mechanic==='swipe'){s.p=clamp(drag.base+dx/Math.min(160,rect.width*.42));if(s.p>=.74){finish();return;}}
  if(d.mechanic==='dial'){
   const a=angle(e.clientX,e.clientY,drag.cx,drag.cy);
   if(distance([e.clientX,e.clientY],[drag.cx,drag.cy])>21)drag.turn+=angularDelta(drag.a,a);
   drag.a=a;s.p=clamp(drag.base+Math.max(0,-drag.turn)/.95);
   if(s.p>.78){finish();return;}
  }
  if(d.mechanic==='pull'){s.p=clamp(dy/85);if(s.p>.12)message('松手就能飞');}
  if(d.mechanic==='trace'){
   const moved=distance(drag.prev,[e.clientX,e.clientY]);
   if(moved>2&&trail.length<80){
    const point=[clamp((e.clientX-rect.x)/rect.width)*100,clamp((e.clientY-rect.y)/rect.height)*100];
    trail.push((drag.hasStroke?'L':'M')+point.map(a=>a.toFixed(1)).join(' '));drag.hasStroke=true;
    trailPath.setAttribute('d',trail.join(' '));trace.hidden=false;
   }
   drag.travel+=moved;s.p=clamp(drag.base+drag.travel/Math.min(185,rect.width*.46));
   if(s.p>=.87){finish();return;}
  }
  drag.prev=[e.clientX,e.clientY];paint();
 }
 function onUp(e){
  if(!drag||e.pointerId!==drag.id)return;
  const complete=d.mechanic==='bridge'&&drag.moved&&bridgeNear(e.clientX,e.clientY)||d.mechanic==='pull'&&s.p>.12;
  if(complete)finish();else {endDrag(true);if(d.mechanic==='bridge')message('');}
 }
 function onCancel(e){if(e.pointerId===drag?.id)endDrag(true);}
 root.addEventListener('pointerdown',onDown,opts);
 root.addEventListener('pointermove',onMove,opts);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(type,type==='pointerup'?onUp:onCancel,opts);
 doc.addEventListener('pointerdown',e=>{if(drag&&drag.id!==e.pointerId)endDrag(true);},{...opts,capture:true});
 root.addEventListener('click',e=>{
  const button=e.target.closest('button[data-celebration]');if(!button)return;
  const key=button.dataset.celebration;
  if(key==='camera'&&world){endDrag(true);inspect=!inspect;world.inspect(inspect);view.setAttribute('aria-pressed',String(inspect));view.textContent=inspect?'返回互动':'视角';modeLabel.textContent=inspect?'拖动旋转 · 双指或滚轮缩放':'';hud();return;}
  if(inspect){if(key==='left'||key==='right')world?.orbit(key==='left'?-1:1);else if(key==='in'||key==='out')world?.zoom(key==='in'?1:-1);else if(key==='reset')world?.reset();return;}
  if(key==='alternative'){fire('main');return;}
  // A physical gesture must meet its own threshold. Enter, Space and assistive
  // activation (detail===0) still invoke the equivalent action immediately.
  if(isGesture&&key==='main'&&e.detail>0&&!(d.mechanic==='dial'&&button===primary))return;
  fire(key);
 },opts);
 get('[data-focus-range]')?.addEventListener('input',e=>{if(s.done||inspect)return;s.p=focusValue(Number(e.target.value));if(s.p>=.96){finish();return;}paint();},opts);
 function fallback(copy){
  const restoreFocus=camera.contains(doc.activeElement)||view===doc.activeElement;
  generation++;win.clearTimeout(timer);world?.dispose();world=undefined;inspect=false;root.dataset.mode='flat';
  loading.hidden=true;view.hidden=true;view.setAttribute('aria-pressed','false');view.textContent='视角';modeLabel.textContent=copy;position(FLAT_ANCHORS[d.index]);hud();paint();if(restoreFocus)onFinishFocus(s.done?returnButton:acts.querySelector('button,input')||returnButton);
 }
 function visible(event){
  if(!doc.hidden&&event?.type!=='pagehide')return;
  endDrag(true);
  if(anim){win.cancelAnimationFrame(anim);anim=0;if(s.done){s.p=1;s.phase=1;paint();}}
 }
 doc.addEventListener('visibilitychange',visible,opts);win.addEventListener('pagehide',visible,opts);
 motion.addEventListener('change',()=>{if(motion.matches&&!disposed){endDrag(true);if(anim){win.cancelAnimationFrame(anim);anim=0;if(s.done){s.p=1;s.phase=1;}}fallback('减少动态效果');}},opts);
 async function start(){
  if(motion.matches){fallback('减少动态效果');return;}
  const token=++generation,valid=()=>!disposed&&generation===token;
  try{
   prog.value=0;loadText.textContent='加载 3D 引擎…';
   timer=win.setTimeout(()=>{if(valid())fallback('平面模式');},4200);
   const {createCelebrationWorld}=await import('./world.mjs');if(!valid())return;
   loadText.textContent='生成花园…';prog.value=1;
   await new Promise(resolve=>win.requestAnimationFrame(resolve));if(!valid())return;
   world=createCelebrationWorld(host,d,{shirt:settings.shirt,onAnchors:position,onLost:()=>fallback('平面模式')});
   prog.value=2;loadText.textContent='准备第一帧…';paint();prog.value=3;loading.hidden=true;root.dataset.mode='3d';view.hidden=false;win.clearTimeout(timer);
  }catch{if(valid())fallback('平面模式');}
 }
 if(d.mechanic==='focus')s.p=focusValue(12);
 paint();hud();void start();
 return ()=>{disposed=true;generation++;win.clearTimeout(timer);win.cancelAnimationFrame(anim);win.cancelAnimationFrame(flatQueued);endDrag(false);abort.abort();world?.dispose();};
}
