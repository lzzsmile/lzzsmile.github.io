import {INTERACTION_SCENES} from './growth-interactions.mjs';
import {icon} from './art.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const valid=kind=>Object.hasOwn(INTERACTION_SCENES,kind)?kind:'sunrise';
const action=(data,copy,classes='button secondary',attrs='')=>`<button type="button" ${data} class="${classes}" ${attrs}>${copy}</button>`;
const beatNames=['左一步','右一步','转个圈'];
export function celebrationStep(kind,step,gesture){
 kind=valid(kind);
 if(kind==='plant')return gesture==='water'?Math.min(3,step+1):step;
 if(kind==='rhythm')return step<3&&gesture===`beat-${step}`?step+1:step;
 if(kind==='postcard')return step===0&&gesture==='letter'?1:step===1&&gesture==='keep'?2:step;
 if(kind==='wind')return gesture==='launch'?1:step;
 if(kind==='highfive')return gesture==='palm'?1:step;
 return gesture==='lamp'?1:step;
}
export const goalFor=kind=>kind==='postcard'?2:['plant','rhythm'].includes(kind)?3:1;
function gestureMarkup(kind){
 const btn=(g,t)=>action(`data-gesture="${g}"`,t,'button gi-start', 'data-celebrate');
 const wrap=body=>`<div class="three-gesture-actions">${body}</div>`;
 if(kind==='sunrise')return wrap(btn('lamp',icon('spark')+' 点亮路灯'));
 if(kind==='highfive')return wrap(btn('palm','和同行者击掌'));
 if(kind==='plant')return wrap(btn('water','浇一点水 · 0 / 3'));
 if(kind==='wind')return `<label>给纸飞机一点风<input type="range" min="0" max="100" value="0" step="10" data-wind></label>${wrap(btn('launch','直接放飞'))}`;
 if(kind==='postcard')return `<div class="three-postcard" data-letter hidden></div>${wrap(btn('letter','拆开来信'))}`;
 return wrap(beatNames.map((name,i)=>action(`data-gesture="beat-${i}"`,name,'button gi-start',`data-celebrate${i?' disabled':''}`)).join(''));
}
export function sceneMarkup(kind,settings={},entry={}){
 kind=valid(kind);const s=INTERACTION_SCENES[kind];
 return `<section class="three-interaction" data-three-kind="${kind}">
 <header class="gi-heading"><h2>${kind==='sunrise'?'点亮下一盏灯':s.title}</h2><p>${escape(entry.title||'又向前一步')}</p></header>
 <div class="three-viewport"><div class="three-loading" role="status"><span data-load-label>准备花园</span><progress max="4" value="0" aria-label="场景加载进度"></progress></div></div>
 <div class="three-toolbar"><span data-view-hint>拖动环视，双指或滚轮缩放</span><div class="three-toolbar-actions">${action('data-orbit="-1"','左转','button secondary','disabled')}${action('data-orbit="1"','右转','button secondary','disabled')}${action('data-zoom="-1"','−','button secondary','disabled aria-label="缩小场景"')}${action('data-zoom="1"','+','button secondary','disabled aria-label="放大场景"')}${action('data-reset','复位','button secondary','disabled')}</div></div>
 <p data-feedback role="status">${escape(settings.companion||'同行者')}，和你一起向前。</p>
 <div class="three-gesture">${gestureMarkup(kind)}</div>
 ${action('data-scene-end data-action="close"','结束庆祝','button secondary')}
 </section>`;
}
export function mountInteraction(container,{kind,settings={},entry={},onComplete=()=>{}}={}){
 const root=container.matches?.('[data-three-kind]')?container:container.querySelector('[data-three-kind]');if(!root)return()=>{};
 kind=valid(kind||root.dataset.threeKind);
 let disposed=false,world,done=false,step=0;
 const host=root.querySelector('.three-viewport'),loading=root.querySelector('.three-loading'),progress=root.querySelector('progress'),label=root.querySelector('[data-load-label]'),feedback=root.querySelector('[data-feedback]'),hint=root.querySelector('[data-view-hint]'),end=root.querySelector('[data-scene-end]');
 const controller=new AbortController(),opts={signal:controller.signal};
 const motions=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 const setReady=ready=>root.querySelectorAll('[data-orbit],[data-zoom],[data-reset]').forEach(b=>{b.disabled=!ready;});
 function advance(gesture,clicked){
   if(done||disposed)return;
   const next=celebrationStep(kind,step,gesture);
   if(next===step)return;step=next;world?.celebrate(step/goalFor(kind));
   if(kind==='plant'&&step<3)clicked.textContent=`浇一点水 · ${step} / 3`;
   if(kind==='postcard'&&step===1){
      const letter=root.querySelector('[data-letter]');letter.textContent=settings.dedication||INTERACTION_SCENES.postcard.ending;letter.hidden=false;
      clicked.textContent='收下这封信';clicked.dataset.gesture='keep';
   }
   if(kind==='rhythm'&&step<3){
     const nextBeat=root.querySelector(`[data-gesture="beat-${step}"]`);
     nextBeat.disabled=false;clicked.textContent+=' ✓';clicked.disabled=true;nextBeat.focus({preventScroll:true});
   }
   if(step<goalFor(kind))return;
   done=true;root.dataset.sceneDone='true';
   if(root.contains(root.ownerDocument.activeElement))end.focus({preventScroll:true});
   for(const b of root.querySelectorAll('[data-gesture],[data-wind]'))b.disabled=true;
   feedback.textContent=kind==='postcard'?'这封信已收藏。':INTERACTION_SCENES[kind].ending;
   if(kind==='plant')clicked.textContent='开花了 · 3 / 3';
   if(kind==='rhythm')clicked.textContent+=' ✓';
   end.textContent='继续走';
   void onComplete({kind,entry});
 }
 root.addEventListener('click',event=>{
   const button=event.target.closest('button');
   if(!button||button.disabled)return;
   if(button.dataset.gesture)advance(button.dataset.gesture,button);
   if(button.hasAttribute('data-reset'))world?.reset();
   if(button.dataset.orbit)world?.orbit(Number(button.dataset.orbit));
   if(button.dataset.zoom)world?.zoom(Number(button.dataset.zoom));
 },opts);
 const wind=root.querySelector('[data-wind]');
 wind?.addEventListener('input',()=>{const value=Number(wind.value);world?.celebrate(Math.min(.85,value/100));if(value===100)advance('launch',root.querySelector('[data-gesture="launch"]'));},opts);
 const fallback=message=>{
   world?.dispose();world=undefined;setReady(false);
   loading.hidden=false;loading.classList?.add('is-static');progress.hidden=true;label.textContent=message;
   hint.textContent='可以继续下方的互动';
 };
 async function start(){
   if(motions?.matches){fallback('静态星径 · 已减少动态效果');return;}
   try{
     progress.value=1;label.textContent='加载 3D 引擎…';
     const {createWorld}=await import('./scene3d/world.mjs');
     if(disposed||motions?.matches)return;
     progress.value=2;label.textContent='生成场景…';await new Promise(requestAnimationFrame);
     if(disposed||motions?.matches)return;
     world=createWorld(host,{kind,shirt:settings.shirt||'#ef956b'});
     world.celebrate(step/goalFor(kind));
     world.canvas?.addEventListener('webglcontextlost',event=>{event.preventDefault();if(!disposed)fallback('3D 暂不可用');},opts);
     progress.value=3;label.textContent='准备第一帧…';await new Promise(requestAnimationFrame);
     if(disposed||!world)return;
     progress.value=4;loading.hidden=true;setReady(true);
   }catch(error){if(!disposed)fallback('3D 暂不可用');}
 }
 motions?.addEventListener?.('change',event=>{if(event.matches&&!disposed)fallback('静态星径 · 已减少动态效果');},opts);
 const loadingTimer=setTimeout(()=>{if(!disposed&&!loading.hidden)hint.textContent='仍在加载，也可以先体验下方互动';},3500);
 void start();return()=>{disposed=true;clearTimeout(loadingTimer);controller.abort();world?.dispose();};
}
