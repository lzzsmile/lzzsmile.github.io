import {SCENES} from './catalog.mjs';
import {fallbackArt} from './fallback.mjs';
import {companion,icon} from '../art.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const HAND={
 hold:[{transform:'scale(.82)',opacity:0},{transform:'scale(1)',opacity:.9,offset:.2},{transform:'scale(.62)',opacity:.9,offset:.8},{transform:'scale(.62)',opacity:0}],
 'swipe-up':[{transform:'translateY(58px)',opacity:0},{transform:'translateY(58px)',opacity:.9,offset:.2},{transform:'translateY(-88px)',opacity:0}],
 harp:[{transform:'translateX(-115px)',opacity:0},{transform:'translateX(-115px)',opacity:.9,offset:.15},{transform:'translateX(115px)',opacity:0}],
 spin:[{transform:'translate(-68px,54px)',opacity:0},{transform:'translate(-68px,54px)',opacity:.9,offset:.15},{transform:'translate(68px,54px)',opacity:0}],
 fireworks:[{transform:'translateY(68px)',opacity:0},{transform:'translateY(68px)',opacity:.9,offset:.2},{transform:'translateY(-92px)',opacity:0}],
 dial:[{transform:'translate(-68px,0px)',opacity:0},{transform:'translate(-68px,0px)',opacity:.9,offset:.15},{transform:'translate(68px,0px)',opacity:0}],
 ripple:[{transform:'scale(1.5)',opacity:0},{transform:'scale(.9)',opacity:.9,offset:.45},{transform:'scale(.72)',opacity:0}],
 swirl:[{transform:'translate(-46px,-26px)',opacity:0},{transform:'translate(46px,-26px)',opacity:.9,offset:.33},{transform:'translate(24px,46px)',opacity:.9,offset:.66},{transform:'translate(-46px,-26px)',opacity:0}],
 grow:[{transform:'scale(.82)',opacity:0},{transform:'scale(1)',opacity:.9,offset:.2},{transform:'scale(.62)',opacity:.9,offset:.8},{transform:'scale(.62)',opacity:0}]
};

export function celebrationMarkup(id,entry,{replay=false,settings={},steps=1}={}){
 const d=SCENES[id];if(!d)return '';
 const who=esc(settings.companion||'阿星');
 const dateLabel=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
 return `<section class="celebration cele-shell" data-celebration-scene="${id}" data-growth-entry="${esc(entry?.id)}" data-mechanic="${d.mechanic}" data-mode="loading" style="--celebration-sky:${d.sky};--celebration-accent:${d.accent};--celebration-ink:${d.ink}">
  <div class="cele-stage">
   <div class="cele-flat">${fallbackArt(d,{p:0,step:0,done:false})}</div>
   <div class="cele-canvas"></div>
   <div class="cele-veil" aria-hidden="true"></div>
   <div class="cele-layer" aria-hidden="true"></div>
   <span class="cele-hand" aria-hidden="true"></span>
  </div>
  <header class="cele-top">
   <div class="cele-title">
    <small class="cele-record">${replay?'已记录 · 重温':'已记录 · +1 步'}<span class="visually-hidden">，记录已保存</span></small>
    <h3 data-celebration-title>${d.title}</h3>
    <p class="cele-task">${esc(entry?.title)}</p>
   </div>
   <div class="cele-btns">
    <button type="button" data-celebration="sound" aria-label="音效开关" aria-pressed="true">${icon('soundOn')}</button>
    <button type="button" data-action="close" aria-label="关闭">${icon('close')}</button>
   </div>
  </header>
  <div class="cele-hint">
   <span class="cele-cue">${d.cue}</span>
   <div class="cele-bar"><i data-cele-bar></i></div>
   <button type="button" class="cele-fallback-btn" data-celebration="instant" hidden>${d.alternative||'点亮星光'}</button>
  </div>
  <div class="cele-end" data-cele-end>
   <div class="cele-says">
    <button type="button" class="cele-end-av" data-celebration="medallion" aria-label="${who}">${companion(settings,'hug',{medallion:true})}</button>
    <div class="cele-says-copy"><b>${who}</b><p>${d.end}</p></div>
   </div>
   <div class="cele-meta"><span>✦ 第 ${steps} 颗星</span><span>${dateLabel} · 和${who}一起</span></div>
   <div class="cele-acts">
    <button type="button" class="cele-btn-ghost" data-celebration="again">再玩一次</button>
    <button type="button" class="cele-btn-main" data-action="close" data-scene-end>收下这颗星</button>
   </div>
  </div>
 </section>`;
}

export function mountCelebration(container,{id,settings={},steps=1,sound=true,onSoundChange=()=>{},onComplete=()=>{},onFinishFocus=()=>{},onReplay=()=>{}}={}){
 const d=SCENES[id],root=container?.querySelector('[data-celebration-scene]');
 if(!root||!d)return ()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,abort=new AbortController(),opts={signal:abort.signal};
 const get=s=>root.querySelector(s);
 const canvasHost=get('.cele-canvas'),flat=get('.cele-flat'),layer=get('.cele-layer');
 const hand=get('.cele-hand'),hint=get('.cele-hint'),bar=get('[data-cele-bar]');
 const endCard=get('[data-cele-end]'),soundBtn=get('[data-celebration="sound"]');
 const instantBtn=get('[data-celebration="instant"]'),closeBtn=get('[data-scene-end]');
 const motion=win.matchMedia?.('(prefers-reduced-motion: reduce)');
 let world,disposed=false,done=false,soundOn=Boolean(sound),timer=0;
 if(soundBtn){soundBtn.setAttribute('aria-pressed',String(soundOn));soundBtn.innerHTML=icon(soundOn?'soundOn':'soundOff');}

 function hideHint(soft=false){
  hand?.getAnimations?.().forEach(a=>a.cancel());
  if(hand)hand.style.opacity='0';
  if(!soft)hint?.classList.add('hide');
 }

 function finish(){
  if(done||disposed)return;
  done=true;root.dataset.finished='';
  hideHint(false);
  if(bar)bar.style.width='100%';
  endCard?.classList.add('on');
  onComplete();
  setTimeout(()=>{if(!disposed&&closeBtn)onFinishFocus(closeBtn);},380);
 }

 function fallback(){
  win.clearTimeout(timer);world?.dispose();world=undefined;
  root.dataset.mode='flat';
  if(instantBtn)instantBtn.hidden=false;
  flat.innerHTML=fallbackArt(d,{p:done?1:0,step:done?3:0,done});
 }

 const toLocal=e=>{
  const r=canvasHost.getBoundingClientRect();
  return {x:e.clientX-r.left,y:e.clientY-r.top};
 };

 canvasHost.addEventListener('pointerdown',e=>{
  if(!world||disposed)return;
  try{canvasHost.setPointerCapture(e.pointerId);}catch{}
  hideHint(true);
  world.down(toLocal(e));
 },opts);
 canvasHost.addEventListener('pointermove',e=>{
  if(!world||disposed)return;
  if(e.buttons||e.pointerType==='touch')world.move(toLocal(e));
 },opts);
 const up=e=>{if(world&&!disposed)world.up(toLocal(e));};
 canvasHost.addEventListener('pointerup',up,opts);
 canvasHost.addEventListener('pointercancel',up,opts);

 root.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-celebration]');
  if(!btn)return;
  const k=btn.dataset.celebration;
  if(k==='sound'){
   soundOn=!soundOn;world?.setSound(soundOn);
   soundBtn.setAttribute('aria-pressed',String(soundOn));
   soundBtn.innerHTML=icon(soundOn?'soundOn':'soundOff');
   onSoundChange(soundOn);
  }else if(k==='instant'){
   if(world)world.complete();
   else {flat.innerHTML=fallbackArt(d,{p:1,step:3,done:true});finish();}
  }else if(k==='again'){
   onReplay();
  }else if(k==='medallion'){
   const med=btn.querySelector('.sg-medallion');
   if(med){med.classList.remove('is-burst');void med.offsetWidth;med.classList.add('is-burst');}
  }
 },opts);

 async function start(){
  if(motion?.matches){fallback();flat.innerHTML=fallbackArt(d,{p:1,step:3,done:true});finish();return;}
  try{
   timer=win.setTimeout(()=>{if(!disposed&&!world)fallback();},4500);
   const {createCelebrationWorld}=await import('./world.mjs');
   if(disposed||motion?.matches)return;
   world=createCelebrationWorld(canvasHost,d,{
    settings,layer,sound:soundOn,steps,
    onProgress:p=>{if(bar)bar.style.width=`${Math.max(0,Math.min(1,p))*100}%`;},
    onHideHint:hideHint,
    onDone:()=>setTimeout(()=>{if(!disposed)finish();},420),
    onLost:fallback
   });
   win.clearTimeout(timer);
   root.dataset.mode='3d';
   const kf=HAND[d.mechanic];
   if(kf&&hand?.animate)hand.animate(kf,{duration:1850,iterations:Infinity,easing:'cubic-bezier(.4,0,.2,1)',delay:450});
  }catch{if(!disposed)fallback();}
 }

 void start();
 return ()=>{
  disposed=true;win.clearTimeout(timer);
  hand?.getAnimations?.().forEach(a=>a.cancel());
  abort.abort();world?.dispose();
 };
}
