import {STORAGE_KEY,emptyState,localDate,addTask,updateTask,tasksForDate,checkIn,chooseInteraction,undoEntry,archiveTask,deleteTask,history as entriesHistory,stats,validateState,parseBackup,migrateV1,finishInteraction,updateEntryNote,INTERACTIONS,hasConfiguredCompanion,monthDates,weekDates,shiftDate,shiftMonth,isDate} from './growth-model.mjs';
import {STORAGE_KEY as LEGACY_KEY,BACKUP_KEY as LEGACY_BACKUP,MAX_BACKUP_BYTES,validateState as validateLegacy,DEFAULT_AVATAR} from './model.mjs';
import {icon,companion,lanternSVG} from './art.mjs';
import {openCompanionPhoto,mountPhotoCrop} from './companion-photo.mjs';
import {sceneMarkup,mountInteraction} from './three-interactions.mjs';
import {SCENES,SCENE_IDS,isNewCelebration} from './celebrations/catalog.mjs';
import {celebrationMarkup,mountCelebration} from './celebrations/interaction.mjs';
import {APP_VERSION,createUpdater} from './update.mjs';
import {createHomeCompanionSession,gardenTitle,COMPANION_KEY,COMPANION_BACKUP_KEY,WISH_COST,WISH_THEMES,WISH_THEME_IDS,chooseWishTheme,cryptoRandom,drawFromShuffleBag,DEFAULT_CAPSULES,DEFAULT_WHISPERS,MOOD_OPTIONS,emptyCompanionState,validateCompanionState,starlightSummary,newlyReachedMilestone,redeemWishCard,toggleWishFulfilled,deleteCustomCapsule,deleteCustomWhisper,encodeStarlightGift,applyStarlightGift,specialDayInfo,gardenFloraSVG,dataUrlToBlob,shareOrDownloadFile,safeAsciiFilename,copyImageBlobToClipboard} from './home-companion.mjs';
import {remainingToday} from './star-path.mjs';

const CALENDAR_MIN='0001-01-01';
const BACKUP_KEY='starwish-garden:growth:before-restore:v2',MIGRATION_KEY='starwish-garden:growth:legacy-snapshot:v1',PREFS_KEY='starwish-garden:prefs:v1';
const THEME_MODES=[['auto','自动'],['dawn','清晨'],['day','白天'],['dusk','黄昏'],['night','夜晚']];
const THEME_LABELS=Object.fromEntries(THEME_MODES);
const SWATCHES=['#ffb38a','#7fdcc0','#b9a3ff','#86c8ff','#ffd36e','#f294b6'];
const TAP_WHISPERS=['嘿嘿，被你发现我在看星星啦。','摸摸头～今天也谢谢你。','我一直都在你身边，慢慢来。','要不要一起深呼吸？吸——呼——','你比自己想象的更棒。','累了就靠一下我吧。'];
const $=s=>document.querySelector(s),app=$('#app'),modal=$('#modal');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labelDate=(date,withYear=false)=>new Date(date+'T12:00:00').toLocaleDateString('zh-CN',{...(withYear?{year:'numeric'}:{}),month:'long',day:'numeric',weekday:'short'});
const scheduleName=t=>({once:'仅这一天',daily:'每天',weekdays:'周一至周五'})[t.schedule];
const button=(text,action,cls='primary',attrs='')=>`<button type="button" class="button ${cls}" data-action="${action}" ${attrs}>${text}</button>`;

let state=emptyState(),companionBox=emptyCompanionState(),prefs={interaction:'auto',theme:'auto',wishTheme:'auto',sound:true,sceneBag:[],wishBag:[]},storageError='',legacyRaw='',legacyError='',view='today',selectedDate=localDate(),visibleMonth=localDate().slice(0,7),weekAnchor=localDate(),calendarExpanded=false,dayWhenOpened=localDate(),cleanup=()=>{},dialogKind='',opener=null,lastPageTrigger=null,inputMethod='keyboard',suppressPop=false,mutationBusy=false,toastTimer,updateStatus={supported:'serviceWorker' in navigator},updater,updateDeferred=false,resonating=false,tapIdx=0,typeTimer=0;
const homeCompanion=createHomeCompanionSession();
let photoController,photoCleanup,photoGeneration=0,draftAvatar,draftShirt,settingsSnapshot,importCandidate,importCompanionRaw=null,importExpected,deleteCandidate,dialogEpoch=0,hapticEl=null,postTab='receive',postBonus=0,postIcon='💌',lastGeneratedCode='',lastGeneratedSummary='',returnToPrefs=false,lastSpecialScene=null,previewSceneBag=[],previewWishBag=[],lastPreviewScene=null,lastPreviewWish=null;

// Gentle crystal chime for companion badge taps (WebAudio, zero external assets)
let chimeCtx=null;
function playGentleChime(noteIndex=0){
 if(!prefs.sound)return;
 try{
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!AC)return;
  if(!chimeCtx)chimeCtx=new AC();
  if(chimeCtx.state==='suspended')chimeCtx.resume().catch(()=>{});
  const scale=[523.25,587.33,659.25,783.99,880,1046.5];
  const f=scale[((noteIndex%scale.length)+scale.length)%scale.length],now=chimeCtx.currentTime;
  const o=chimeCtx.createOscillator(),g=chimeCtx.createGain();
  o.type='sine';o.frequency.setValueAtTime(f,now);
  g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(.075,now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+.9);
  o.connect(g).connect(chimeCtx.destination);o.start(now);o.stop(now+.95);
 }catch{}
}
function playSoundShowcase(){
 if(!prefs.sound)return;
 const notes=[0,1,2,3,5];
 notes.forEach((n,i)=>setTimeout(()=>playGentleChime(n),i*105));
 setTimeout(()=>playGentleChime(3),520);
 const wave=modal.querySelector('.sg-sound-wave');
 if(wave){
  wave.classList.remove('is-playing');void wave.offsetWidth;wave.classList.add('is-playing');
  setTimeout(()=>wave.classList.remove('is-playing'),1200);
 }
}
function triggerHaptic(){
 try{
  navigator.vibrate?.(12);
  if(!hapticEl&&document.body?.append){hapticEl=document.createElement('label');hapticEl.style.cssText='position:fixed;opacity:0;pointer-events:none;left:-99px';hapticEl.innerHTML='<input type="checkbox" switch>';document.body.append(hapticEl);}
  hapticEl?.click?.();
 }catch{}
}

function loadPrefs(){
 try{
  const raw=localStorage.getItem(PREFS_KEY);if(!raw)return;
  const p=JSON.parse(raw);
  if(p&&typeof p==='object'){
   if(p.interaction==='auto'||SCENE_IDS.includes(p.interaction))prefs.interaction=p.interaction;
   if(Object.hasOwn(THEME_LABELS,p.theme))prefs.theme=p.theme;
   if(p.wishTheme==='auto'||WISH_THEME_IDS.includes(p.wishTheme))prefs.wishTheme=p.wishTheme;
   if(typeof p.sound==='boolean')prefs.sound=p.sound;
   if(Array.isArray(p.sceneBag))prefs.sceneBag=p.sceneBag.filter(id=>SCENE_IDS.includes(id));
   if(Array.isArray(p.wishBag))prefs.wishBag=p.wishBag.filter(id=>WISH_THEME_IDS.includes(id));
  }
 }catch{}
}
function savePrefs(patch){
 prefs={...prefs,...patch};
 try{localStorage.setItem(PREFS_KEY,JSON.stringify(prefs));}catch{}
 applyTimeTheme();
 if(view==='settings'){
  const sub=app.querySelector('[data-focus-key="preferences"] small');
  if(sub)sub.textContent=prefsSummary();
 }
}
function prefsSummary(){
 const inter=prefs.interaction==='auto'?'随机互动':(SCENES[prefs.interaction]?.title||'随机互动');
 const card=prefs.wishTheme==='auto'?'随机心愿卡':(WISH_THEMES[prefs.wishTheme]?.label||'随机心愿卡');
 return `${inter} · ${THEME_LABELS[prefs.theme]||'自动'} · ${card} · ${prefs.sound?'音效开':'静音'}`;
}
function resolvedTimeTheme(mode=prefs.theme){
 if(mode!=='auto'&&Object.hasOwn(THEME_LABELS,mode))return mode;
 const h=new Date().getHours();
 return h>=5&&h<9?'dawn':h<16?'day':h<19?'dusk':'night';
}
function applyTimeTheme(){
 const theme=resolvedTimeTheme(prefs.theme);
 if(document.documentElement?.dataset)document.documentElement.dataset.theme=theme;
 const meta=document.querySelector?.('meta[name="theme-color"]');
 if(meta)meta.content={dawn:'#2b1f38',day:'#1c3d44',dusk:'#241a35',night:'#0b1222'}[theme];
 return theme;
}

function loadCompanion(){
 try{const raw=localStorage.getItem(COMPANION_KEY);companionBox=raw?validateCompanionState(JSON.parse(raw)):emptyCompanionState();}
 catch{companionBox=emptyCompanionState();}
}
function saveCompanion(next){
 companionBox=validateCompanionState(next);
 try{localStorage.setItem(COMPANION_KEY,JSON.stringify(companionBox));}catch{}
}

function load(){loadPrefs();loadCompanion();try{const raw=localStorage.getItem(STORAGE_KEY);state=raw?validateState(JSON.parse(raw)):emptyState();legacyRaw=localStorage.getItem(LEGACY_KEY)||'';if(legacyRaw){try{validateLegacy(JSON.parse(legacyRaw));legacyError='';}catch{legacyError='旧版记录暂时无法解析。原始内容已保留，请先导出备份。';}}storageError='';}catch{storageError='无法读取本地记录。为保护数据，已暂停写入。请导出备份或恢复有效备份。';}}
load();
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3800);}
function errorText(error){return error.name==='QuotaExceededError'?'设备空间不足，这次操作没有保存。请先导出备份，再释放空间。':error.message||'没有保存成功，请检查浏览器存储权限。';}
function modalError(error){const node=modal.querySelector('.modal-error');if(node){node.textContent=errorText(error);node.scrollIntoView({block:'nearest'});}else toast(errorText(error));}
function safeLock(work){if(!navigator.locks?.request)throw Error('当前浏览器不支持安全的多页面保存。请使用支持 Web Locks 的新版 Safari、Chrome 或 Edge，在 HTTPS 网站打开；现有记录仍可查看和导出。');return navigator.locks.request(STORAGE_KEY,work);}
function needsMigration(){try{return localStorage.getItem(STORAGE_KEY)===null&&Boolean(legacyRaw)&&localStorage.getItem('starwish-garden:growth:migration-prompt:v1')===null;}catch{return false;}}
async function commit(change){if(mutationBusy)throw Error('正在保存，请稍等。');if(storageError)throw Error(storageError);mutationBusy=true;try{const work=()=>{const raw=localStorage.getItem(STORAGE_KEY),next=raw?validateState(JSON.parse(raw)):emptyState();const result=change(next);next.updatedAt=new Date().toISOString();validateState(next);localStorage.setItem(STORAGE_KEY,JSON.stringify(next));state=next;render();return result;};return await safeLock(work);}finally{mutationBusy=false;}}
function focusKey(el){return el?.dataset?.focusKey||null;}
function rememberFocus(element){
 if(!element?.matches('button,a[href],input,select,textarea,summary')||!app.contains(element))return null;
 return {element,key:focusKey(element),className:element.className,data:Object.fromEntries(Object.entries(element.dataset).filter(([key])=>key!=='pointerFocus'))};
}
function pageFocusTarget(saved){
 if(saved?.element?.isConnected&&app.contains(saved.element)&&!saved.element.disabled)return saved.element;
 if(saved?.key){const found=[...app.querySelectorAll('[data-focus-key]')].find(el=>el.dataset.focusKey===saved.key&&!el.disabled);if(found)return found;}
 if(saved?.data.action){const matches=[...app.querySelectorAll('[data-action]')].filter(el=>!el.disabled&&Object.entries(saved.data).every(([key,value])=>el.dataset[key]===value));const found=matches.find(el=>el.className===saved.className)||matches[0];if(found)return found;}
 if(view==='today'&&saved?.data.action==='check-in'){
  return app.querySelector('[data-today] [data-action="check-in"]')||app.querySelector('[data-today] [data-action="entry"]')||app.querySelector('[data-focus-key="new-task"]');
 }
 return app.querySelector(view==='today'?'[data-focus-key="new-task"]':'[data-focus-key="nav-today"]')||$('#main');
}
function focusControl(el){if(!el)return;el.toggleAttribute('data-pointer-focus',inputMethod==='pointer'&&el.matches('button,a[href],summary,[tabindex="-1"]'));el.focus({preventScroll:true});}
function syncHomeCompanion(visible=!document.hidden){return homeCompanion.sync({view,configured:hasConfiguredCompanion(state.settings),visible,modalOpen:modal.open});}

const STAGE_STARS=Array.from({length:28},(_,i)=>{
 const x=((i*37+11)%94)+3,y=((i*29+7)%56)+4,s=(1+(i%3)*.7).toFixed(1),d=(2.4+(i%4)*.9).toFixed(1),dl=(-((i*1.3)%5)).toFixed(1);
 return `<i style="left:${x}%;top:${y}%;--s:${s}px;--d:${d}s;--dl:${dl}s"></i>`;
}).join('');

function render(){
 applyTimeTheme();
 syncHomeCompanion();
 const activeFocus=!modal.open?rememberFocus(document.activeElement):null,s=stats(state,view==='journey'?selectedDate:localDate()),title=gardenTitle(state.settings);
 document.title=(view==='today'?'':view==='journey'?'星空 · ':'星伴 · ')+title;
 app.innerHTML=`<div class="app-shell star-shell star-${view}">
  <header class="topbar star-topbar">
   <span class="brand star-brand"><span class="brand-title">${esc(title)}</span></span>
   <div class="header-meta">
    <span data-update-entry></span>
    <button type="button" class="sg-step-chip" data-action="tap-companion" data-focus-key="header-companion" aria-label="${esc(state.settings.companion||'星伴')}">
     <span class="sg-mini-av">${companion(state.settings,'normal',{medallion:false})}</span>
     <span>✦ ${s.total}</span>
     <span data-update-dot class="update-dot" hidden aria-hidden="true"></span>
    </button>
   </div>
  </header>
  <main id="main" tabindex="-1">
   ${!navigator.locks?.request?'<section class="notice warning"><p>当前浏览器暂不支持安全保存，记录仍可查看和导出。</p></section>':''}
   ${storageError?`<section class="notice warning" role="alert"><p>${esc(storageError)}</p>${button('数据与备份','backup','text')}</section>`:''}
   <div data-update-notice aria-live="polite"></div>
   ${view==='today'?todayPage(s):view==='journey'?journeyPage(s):settingsPage(s)}
  </main>
  <nav class="sg-dock" aria-label="主导航">
   <a href="#today" data-action="nav" data-view="today" data-focus-key="nav-today" aria-label="返回星径" ${view==='today'?'aria-current="page"':''}>${icon('home')}<span>今天</span></a>
   <a href="#journey" data-action="nav" data-view="journey" data-focus-key="nav-journey" ${view==='journey'?'aria-current="page"':''}>${icon('star')}<span>星空</span></a>
   <a href="#settings" data-action="nav" data-view="settings" data-focus-key="nav-settings" ${view==='settings'?'aria-current="page"':''}>${icon('heart')}<span>星伴</span></a>
  </nav>
 </div>`;
 renderUpdateStatus();
 if(activeFocus)focusControl(pageFocusTarget(activeFocus));
}

const activeDate=()=>view==='journey'?selectedDate:localDate();

function activeMood(){
 const today=localDate();
 return companionBox.moodDate===today?MOOD_OPTIONS.find(m=>m.id===companionBox.moodId)||null:null;
}

function stageCopy(s,doneCount,totalCount){
 if(resonating)return '正在和你同频呼吸，此刻我陪着你就很好。';
 const mood=activeMood();
 if(mood)return mood.reply;
 const configured=hasConfiguredCompanion(state.settings);
 if(configured&&homeCompanion.current)return homeCompanion.current.text;
 if(totalCount>0&&doneCount===totalCount)return '今天的小事都点亮啦，灯暖暖的。';
 if(doneCount>0)return `已经点亮 ${doneCount} 盏光了，慢慢来。`;
 return '今天想先从哪件小事开始？我就在旁边。';
}

function homeStage(s,doneCount,totalCount){
 const today=localDate(),ratio=totalCount?doneCount/totalCount:0;
 const who=esc(state.settings.companion||'星伴');
 const configured=hasConfiguredCompanion(state.settings);
 const greeting=homeCompanion.current;
 const copy=stageCopy(s,doneCount,totalCount);
 const mood=activeMood();
 const pose=resonating?'hug':(mood?.pose||'normal');
 const special=specialDayInfo({birthday:state.settings.birthday,anniversary:companionBox.anniversary,anniversaries:companionBox.anniversaries},today);
 const unreadCapsules=companionBox.customCapsules.filter(c=>!companionBox.openedCapsules.includes(c.id)).length;
 const dayTag=special.togetherDays?` · 在一起 ${special.togetherDays} 天`:(s.days?` · 相伴 ${s.days} 天`:'');
 return `${special.events.length?`<div class="sg-special-stack">${special.events.map(ev=>`<div class="sg-special-banner"><span>${esc(ev.label)}</span><button type="button" class="sg-special-btn" data-action="special-celebration" data-title="${esc(ev.title)}">开启庆典 ✨</button></div>`).join('')}</div>`:''}
 <section class="sg-stage ${resonating?'is-resonating':''}" data-mood="${mood?.id||''}" style="--g:${ratio.toFixed(3)}" ${greeting?`data-home-greeting="${greeting.id}" data-home-visit="${greeting.visit}"`:''}>
  <div class="sg-stage-stars" aria-hidden="true">${STAGE_STARS}</div>
  <span class="sg-orb" aria-hidden="true"></span>
  <div class="sg-mood-vfx" aria-hidden="true"></div>
  <div class="sg-bubble" role="status" aria-live="polite">
   <div class="sg-bubble-top">
    <span class="sg-bubble-who">${who}${dayTag}</span>
    <button type="button" class="sg-res-btn" data-action="toggle-resonance" aria-pressed="${resonating}">${resonating?'同频中':'同频呼吸'}</button>
   </div>
   <p class="sg-bubble-txt" data-bubble-txt>${esc(copy)}</p>
   ${configured&&state.settings.dedication?`<p class="sg-bubble-ded">${esc(state.settings.dedication)}</p>`:''}
  </div>
  <svg class="sg-hills" viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true">
   <path d="M0 72 Q65 34 135 64 T270 52 T400 42 V150 H0Z" fill="var(--hill1)" opacity=".88"/>
   <path d="M0 108 Q95 74 195 98 T400 84 V150 H0Z" fill="var(--hill2)"/>
   ${gardenFloraSVG(s.total)}
  </svg>
  <div class="sg-stage-cast">
   <button type="button" class="sg-companion-btn" data-action="tap-companion" data-focus-key="stage-companion" aria-label="和${who}互动">
    ${companion(state.settings,pose,{medallion:true})}
    ${mood?`<span class="sg-mood-tag" aria-hidden="true">${mood.icon}</span>`:''}
   </button>
   <div class="sg-lantern" aria-hidden="true"><span class="sg-lantern-glow"></span>${lanternSVG()}</div>
  </div>
  <div class="sg-stage-meta">
   <span class="sg-stage-pill">✦ ${s.total} 步</span>
   <button type="button" class="sg-capsule-pill" data-action="open-capsules" data-focus-key="open-capsules">💌 锦囊${companionBox.customCapsules.length?` · ${companionBox.customCapsules.length}`:''}${unreadCapsules?`<i class="sg-unread-dot" aria-label="有新来信"></i>`:''}</button>
  </div>
 </section>
 <div class="sg-mood-bar" role="group" aria-label="今天的状态">
  ${MOOD_OPTIONS.map(m=>`<button type="button" class="sg-mood-chip" data-action="pick-mood" data-mood="${m.id}" aria-pressed="${mood?.id===m.id}">${m.icon} ${m.label}</button>`).join('')}
 </div>`;
}

function renderHomeGreeting(){
 const txt=app.querySelector('[data-bubble-txt]');
 if(!txt||!homeCompanion.current||resonating)return;
 txt.textContent=homeCompanion.current.text;
}

function typeBubble(text){
 const el=app.querySelector('[data-bubble-txt]');if(!el)return;
 clearInterval(typeTimer);
 if(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches){el.textContent=text;return;}
 let i=0;el.innerHTML='<span class="sg-caret"></span>';
 typeTimer=setInterval(()=>{
  i++;
  if(!el.isConnected){clearInterval(typeTimer);return;}
  el.innerHTML=esc(text.slice(0,i))+(i<text.length?'<span class="sg-caret"></span>':'');
  if(i>=text.length)clearInterval(typeTimer);
 },34);
}

function playMoodAudio(moodId){
 if(moodId==='hug'){playGentleChime(0);setTimeout(()=>playGentleChime(2),90);setTimeout(()=>playGentleChime(4),190);setTimeout(triggerHaptic,150);}
 else if(moodId==='happy'){[0,2,3,5].forEach((n,i)=>setTimeout(()=>playGentleChime(n),i*75));}
 else if(moodId==='tired'){playGentleChime(1);setTimeout(()=>playGentleChime(3),160);}
 else if(moodId==='sleep'){playGentleChime(4);setTimeout(()=>playGentleChime(2),180);setTimeout(()=>playGentleChime(0),380);}
}

function playMoodVFX(moodId){
 const stage=app.querySelector('.sg-stage');if(!stage)return;
 const vfx=stage.querySelector('.sg-mood-vfx');
 const btn=stage.querySelector('.sg-companion-btn');
 const med=stage.querySelector('.sg-medallion');
 playMoodAudio(moodId);
 if(med){med.classList.remove('is-burst');void med.offsetWidth;med.classList.add('is-burst');}
 if(btn){
  btn.classList.remove('is-anim-hug','is-anim-happy','is-anim-tired','is-anim-sleep');
  void btn.offsetWidth;
  btn.classList.add(`is-anim-${moodId}`);
  setTimeout(()=>btn.classList.remove(`is-anim-${moodId}`),2200);
 }
 if(!vfx)return;
 vfx.innerHTML='';
 if(moodId==='hug'){
  vfx.innerHTML=`<div class="sg-hug-embrace">
   <div class="sg-hug-glow"></div>
   <div class="sg-hug-ring sg-hug-ring-1"></div>
   <div class="sg-hug-ring sg-hug-ring-2"></div>
   <svg class="sg-hug-arms" viewBox="0 0 260 180" aria-hidden="true">
    <defs>
     <linearGradient id="sgHugArmG" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffd8a8" stop-opacity=".95"/>
      <stop offset=".55" stop-color="#ff9eb8" stop-opacity=".92"/>
      <stop offset="1" stop-color="#ffe7b8" stop-opacity=".95"/>
     </linearGradient>
    </defs>
    <path class="sg-hug-arm-l" d="M-12 72 C32 54, 72 86, 128 106 C144 112, 140 132, 120 128 C70 118, 26 98, -14 112 Z" fill="url(#sgHugArmG)"/>
    <path class="sg-hug-arm-r" d="M272 72 C228 54, 188 86, 132 106 C116 112, 120 132, 140 128 C190 118, 234 98, 274 112 Z" fill="url(#sgHugArmG)"/>
   </svg>
  </div>`;
  const syms=['💛','🫂','💖','✨','🤍','💛','✨','💖','🫂','💛'];
  syms.forEach((sym,i)=>{
   setTimeout(()=>{
    if(!stage.isConnected)return;
    const p=document.createElement('span');p.className='sg-vfx-particle sg-vfx-heart';
    p.textContent=sym;
    p.style.left=`${42+(Math.random()-.5)*40}%`;
    p.style.top=`${68+(Math.random()-.5)*14}%`;
    p.style.setProperty('--dx',`${Math.round((Math.random()-.5)*96)}px`);
    p.style.setProperty('--dy',`${-76-Math.round(Math.random()*58)}px`);
    stage.append(p);setTimeout(()=>p.remove(),1500);
   },i*80);
  });
 }else if(moodId==='happy'){
  vfx.innerHTML='<div class="sg-happy-corona"></div>';
  const syms=['✨','🌟','🌸','💛','🎉','💫','☀️','✨','🌸','🌟','💛','💫','🎉','✨'];
  syms.forEach((sym,i)=>{
   setTimeout(()=>{
    if(!stage.isConnected)return;
    const p=document.createElement('span');p.className='sg-vfx-particle sg-vfx-confetti';
    p.textContent=sym;
    const angle=(-Math.PI*0.88)+(i/(syms.length-1))*Math.PI*0.76;
    const dist=78+Math.random()*55;
    p.style.left='43%';p.style.top='66%';
    p.style.setProperty('--dx',`${Math.round(Math.cos(angle)*dist)}px`);
    p.style.setProperty('--dy',`${Math.round(Math.sin(angle)*dist)-20}px`);
    stage.append(p);setTimeout(()=>p.remove(),1400);
   },i*45);
  });
 }else if(moodId==='tired'){
  vfx.innerHTML='<div class="sg-heal-dome"></div>';
  for(let i=0;i<10;i++){
   setTimeout(()=>{
    if(!stage.isConnected)return;
    const p=document.createElement('span');p.className='sg-vfx-particle sg-vfx-bubble';
    const sz=12+Math.round(Math.random()*16);
    p.style.width=`${sz}px`;p.style.height=`${sz}px`;
    p.style.left=`${24+Math.random()*52}%`;p.style.top=`${76+Math.random()*12}%`;
    p.style.setProperty('--dx',`${Math.round((Math.random()-.5)*46)}px`);
    p.style.setProperty('--dy',`${-90-Math.round(Math.random()*60)}px`);
    stage.append(p);setTimeout(()=>p.remove(),1900);
   },i*110);
  }
 }else if(moodId==='sleep'){
  vfx.innerHTML='<div class="sg-sleep-veil"><span class="sg-sleep-moon">🌙</span></div>';
  ['Z','z','✦','z','🌙','✦'].forEach((sym,i)=>{
   setTimeout(()=>{
    if(!stage.isConnected)return;
    const p=document.createElement('span');p.className='sg-vfx-particle sg-vfx-zzz';
    p.textContent=sym;
    p.style.left=`${46+i*3}%`;p.style.top=`${56-(i%2)*5}%`;
    p.style.setProperty('--dx',`${18+Math.round(Math.random()*28)}px`);
    p.style.setProperty('--dy',`${-66-Math.round(Math.random()*36)}px`);
    stage.append(p);setTimeout(()=>p.remove(),1900);
   },i*220);
  });
 }
 setTimeout(()=>{if(vfx.isConnected&&stage.dataset.mood===moodId)vfx.classList.add('is-settled');},1900);
}

function burstCompanionBadge(){
 triggerHaptic();
 const isPhoto=state.settings.avatar?.type==='photo';
 playGentleChime(isPhoto?5:tapIdx);
 if(isPhoto)setTimeout(()=>playGentleChime(7),90);
 app.querySelectorAll('.sg-medallion').forEach(m=>{m.classList.remove('is-burst');void m.offsetWidth;m.classList.add('is-burst');});
 const stage=app.querySelector('.sg-stage');
 if(stage){
  const syms=['✦','✨','💛','💫'];
  for(let i=0;i<5;i++){
   setTimeout(()=>{
    if(!stage.isConnected)return;
    const sp=document.createElement('span');sp.className='sg-spark-pop';
    sp.textContent=syms[i%syms.length];
    sp.style.left=`${38+(Math.random()-.5)*14}%`;
    sp.style.top=`${62+(Math.random()-.5)*8}%`;
    sp.style.setProperty('--dx',`${Math.round((Math.random()-.5)*70)}px`);
    stage.append(sp);setTimeout(()=>sp.remove(),1200);
   },i*90);
  }
  const pool=[...companionBox.customWhispers,...DEFAULT_WHISPERS,...TAP_WHISPERS];
  typeBubble(pool[tapIdx++%pool.length]);
 }else{
  toast(`${state.settings.companion||'星伴'}：我一直都在。`);
 }
}

function todayPage(s){
 const today=localDate(),tasks=tasksForDate(state,today),done=state.entries.filter(e=>e.date===today),remaining=remainingToday(tasks,done);
 const ratio=tasks.length?done.length/tasks.length:0;
 return `${homeStage(s,done.length,tasks.length)}
 <section class="daily-section" id="today-panel" data-today="${today}" aria-labelledby="today-heading">
  <div class="sg-section-head">
   <h2 id="today-heading" tabindex="-1">今天的小事 <span>${done.length}/${tasks.length}</span></h2>
   <button type="button" class="sg-add-fab" data-action="new-task" data-focus-key="new-task" aria-label="添加事项">${icon('plus')}</button>
  </div>
  <div class="sg-progress" aria-hidden="true"><i style="width:${Math.round(ratio*100)}%"></i></div>
  ${remaining.length?`<div class="task-list">${remaining.map(taskRow).join('')}</div>`:done.length?`<div class="sg-note-card"><span class="sg-mini-av">${companion(state.settings,'hug',{medallion:false})}</span><span>${esc(state.settings.dedication||'今天都点亮啦。')}</span></div>`:`<div class="sg-empty-card"><div class="suggestions" aria-label="快速添加">${['读书 10 分钟','出门走一走','认真喝杯水'].map(title=>button(title,'quick-task','chip',`data-title="${title}"`)).join('')}</div></div>`}
  ${done.length?`<p class="done-heading">已经点亮</p><div class="task-list completed-list">${done.map(e=>entryRow(e)).join('')}</div>`:''}
 </section>`;
}

function taskRow(task){return `<article class="task-card"><button class="check-control" data-action="check-in" data-date="${activeDate()}" data-id="${esc(task.id)}" data-focus-key="task-${esc(task.id)}" aria-label="完成：${esc(task.title)}">${icon('check')}</button><button class="task-label" data-action="task-detail" data-date="${activeDate()}" data-id="${esc(task.id)}" data-focus-key="task-detail-${esc(task.id)}"><strong>${esc(task.title)}</strong><span>${esc(task.note)||scheduleName(task)}</span></button><span class="task-frequency">${task.schedule==='once'?'单次':task.schedule==='daily'?'每日':'工作日'}</span></article>`;}

function entryRow(entry,journey=false){
 const sc=SCENES[entry.interaction];
 return `<article class="task-card is-done"><button class="check-control done" data-action="entry" data-id="${esc(entry.id)}" data-focus-key="entry-check-${esc(entry.id)}" aria-label="查看已完成：${esc(entry.title)}">${icon('check')}</button><button class="task-label" data-action="entry" data-id="${esc(entry.id)}" data-focus-key="entry-${esc(entry.id)}"><strong>${esc(entry.title)}</strong><span>${journey?new Date(entry.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+' · ':''}${sc?sc.title:(entry.completedAt?'已收藏':'已完成')}${entry.taskDeleted?' · 事项已删除':''}</span>${entry.note?`<em class="sg-entry-note">${esc(entry.note)}</em>`:''}</button><button class="sg-replay-pill" data-action="replay" data-id="${esc(entry.id)}" data-focus-key="entry-replay-${esc(entry.id)}" aria-label="重温${esc(entry.title)}">${sc?sc.emoji+' 重温':'✦ 重温'}</button></article>`;
}

function journeyCalendar(){
 const today=localDate(),counts=new Map();for(const entry of state.entries)counts.set(entry.date,(counts.get(entry.date)||0)+1);
 const week=weekDates(weekAnchor),days=calendarExpanded?monthDates(visibleMonth):week;
 const first=week.find(Boolean),last=week.findLast(Boolean),prev=calendarExpanded?shiftMonth(visibleMonth,-1):shiftDate(first,-7),next=calendarExpanded?shiftMonth(visibleMonth,1):shiftDate(first,7);
 const month=calendarExpanded?visibleMonth:weekAnchor.slice(0,7),title=new Date(month+'-01T12:00:00Z').toLocaleDateString('zh-CN',{timeZone:'UTC',year:'numeric',month:'long'});
 const short=date=>`${first.slice(0,4)!==last.slice(0,4)?Number(date.slice(0,4))+'.':''}${Number(date.slice(5,7))}.${Number(date.slice(8))}`;
 const range=calendarExpanded?'整月':`${short(first)} – ${short(last)}`;
 return `<section class="journey-calendar ${calendarExpanded?'is-expanded':'is-collapsed'}" aria-label="旅途日历"><div class="calendar-heading"><button type="button" class="icon-button" data-action="${calendarExpanded?'month':'week'}-prev" data-focus-key="calendar-prev" aria-label="${calendarExpanded?'上个月':'上一周'}" ${prev&&prev>=(calendarExpanded?CALENDAR_MIN.slice(0,7):CALENDAR_MIN)?'':'disabled'}>${icon('back')}</button><div class="calendar-heading-copy"><h2 id="calendar-title" aria-live="polite">${title}</h2><p id="calendar-range" aria-live="polite">${range}</p></div><button type="button" class="icon-button" data-action="${calendarExpanded?'month':'week'}-next" data-focus-key="calendar-next" aria-label="${calendarExpanded?'下个月':'下一周'}" ${!next||next>(calendarExpanded?today.slice(0,7):today)?'disabled':''}>${icon('arrow')}</button></div><div class="calendar-weekdays" aria-hidden="true">${['一','二','三','四','五','六','日'].map(d=>`<span>${d}</span>`).join('')}</div><div id="journey-calendar-days" class="calendar-days" role="group" aria-labelledby="calendar-title calendar-range">${days.map(date=>date?`<button type="button" class="calendar-day ${date===selectedDate?'selected':''} ${date===today?'is-today':''} ${counts.has(date)?'has-entries':''} ${date.slice(0,7)!==month?'other-month':''}" data-action="choose-date" data-date="${date}" data-focus-key="calendar-${date}" aria-label="${esc(labelDate(date,true))}${date===today?'，今天':''}，${counts.has(date)?'有足迹，':'暂无足迹，'}${counts.get(date)||0} 步" aria-pressed="${date===selectedDate}" ${date===today?'aria-current="date"':''} ${date>today?'disabled':''}><span>${Number(date.slice(8))}</span><span class="calendar-mark" aria-hidden="true">${counts.has(date)?'<i></i>':' '}</span></button>`:'<span class="calendar-blank" aria-hidden="true"></span>').join('')}</div><button type="button" class="calendar-toggle" data-action="calendar-toggle" data-focus-key="calendar-toggle" aria-expanded="${calendarExpanded}" aria-controls="journey-calendar-days" aria-label="${calendarExpanded?'收起月历':'展开整月日历'}"><span class="calendar-grip" aria-hidden="true"></span><span>${calendarExpanded?'收起为一周':'展开整月'}</span><span class="calendar-chevron" aria-hidden="true">${calendarExpanded?'⌃':'⌄'}</span></button></section>`;
}

function journeyPage(s){
 const allStats=stats(state,localDate()),lumens=starlightSummary(allStats.total,companionBox);
 const entries=entriesHistory(state,selectedDate),pending=tasksForDate(state,selectedDate).filter(t=>!t.archived&&!entries.some(e=>e.taskId===t.id));
 const prevSteps=lumens.reached.length?lumens.reached[lumens.reached.length-1].steps:0;
 const nextRatio=lumens.next?Math.max(0,Math.min(1,(allStats.total-prevSteps)/Math.max(1,lumens.next.steps-prevSteps))):1;
 return `<section class="sg-sky-hero">
  <div>
   <div class="sg-sky-big">${allStats.total}<small>步星途 · 和${esc(state.settings.companion||'星伴')}一起</small></div>
   <p class="sg-sky-sub">相伴 ${allStats.days} 天 · 已许愿 ${companionBox.wishes.length} 次</p>
  </div>
  <button type="button" class="journey-badge" data-action="tap-companion" aria-label="${esc(state.settings.companion||'星伴')}">${companion(state.settings,'hug',{medallion:true})}</button>
 </section>
 <section class="sg-wish-hub" aria-label="星光心愿屋">
  <div class="sg-wish-hub-top">
   <div>
    <div class="sg-lumen-balance">✦ ${lumens.available}<small>可用星光</small></div>
    <p class="sg-wish-next">${lumens.next?`下一里程碑 · ${lumens.next.icon} ${lumens.next.title}（${allStats.total}/${lumens.next.steps} 步 · +${lumens.next.reward}✦）`:'所有星轨持续点亮中'}</p>
   </div>
   <button type="button" class="button ${lumens.canRedeem?'primary':'secondary'} sg-wish-open-btn" data-action="wish-house" data-focus-key="wish-house">${lumens.canRedeem?'兑换心愿卡':'心愿屋'}</button>
  </div>
  <div class="sg-progress" aria-hidden="true"><i style="width:${Math.round(nextRatio*100)}%"></i></div>
 </section>
 ${journeyCalendar()}
 <section class="journey-day" aria-labelledby="journey-day-title">
  <div class="section-heading"><h2 id="journey-day-title">${labelDate(selectedDate,true)}</h2><span class="muted" aria-live="polite">${entries.length} 步</span></div>
  ${entries.length?`<div class="journey-line">${entries.map(e=>entryRow(e,true)).join('')}</div>`:`<div class="empty-day small-empty"><h3>这一天没有足迹</h3></div>`}
  <div class="journey-checklist"><div class="section-heading"><h3>${selectedDate===localDate()?'今日清单':'补记这一天'}</h3>${button(icon('plus')+' 添加','new-task','small','data-focus-key="new-task"')}</div>${pending.length?`<div class="task-list">${pending.map(t=>taskRow(t)).join('')}</div>`:''}</div>
 </section>`;
}

function settingsPage(s){
 const activeCount=state.tasks.filter(t=>!t.archived&&!t.deletedAt).length;
 const unread=companionBox.customCapsules.filter(c=>!companionBox.openedCapsules.includes(c.id)).length;
 return `<button class="profile-card" data-action="personalize" data-focus-key="personalize">
  <span class="profile-avatar">${companion(state.settings,'hug',{medallion:true})}</span>
  <span><strong>${hasConfiguredCompanion(state.settings)?esc(state.settings.companion||'星伴'):'设置星伴'}</strong><small>${s.days?`相伴 ${s.days} 天 · ${s.total} 步`:'形象、称呼与纪念日'}</small></span>
  ${icon('edit')}
 </button>
 <div class="settings-group">
  ${settingsRow('starlight-post','spark','星光信箱',unread?`有 ${unread} 封未读来信`:'收下星光密令 · 制作专属投喂')}
  ${settingsRow('preferences','settings','设置',prefsSummary())}
  ${settingsRow('manage-tasks','grid','清单管理',`${activeCount} 项`)}
  ${settingsRow('backup','download','数据与备份','导出与恢复')}
 </div>
 <footer class="settings-footer"><p class="settings-version">版本 ${APP_VERSION}</p><div data-update-actions>${button('检查更新','check-update','secondary','data-focus-key="check-update"')}${button('更新到最新版','apply-update','primary','data-focus-key="apply-update" hidden')}</div><p data-update-status role="status" aria-live="polite"></p></footer>`;
}

function settingsRow(action,i,title,subtitle){return `<button class="settings-row" data-action="${action}" data-focus-key="${action}">${icon(i)}<span><strong>${title}</strong><small>${subtitle}</small></span><b aria-hidden="true">›</b></button>`;}
function routeHash(){return view==='journey'?`#journey?date=${selectedDate}`:`#${view}`;}
function parseRoute(){const route=location.hash.slice(1).split('?')[0];view=['today','journey','settings'].includes(route)?route:'today';const date=new URLSearchParams(location.hash.split('?')[1]||'').get('date');if(view==='journey'){if(isDate(date)&&date>=CALENDAR_MIN&&date<=localDate())selectedDate=date;visibleMonth=selectedDate.slice(0,7);weekAnchor=selectedDate;}if(location.hash!==routeHash())history.replaceState(history.state,'',routeHash());}
function navigate(next){const replacing=modal.open;if(replacing)closeModal(true);const previous=view;view=['today','journey','settings'].includes(next)?next:'today';if(view==='journey'){visibleMonth=selectedDate.slice(0,7);weekAnchor=selectedDate;}if(replacing||previous===view)history.replaceState(null,'',routeHash());else history.pushState(null,'',routeHash());render();window.scrollTo({top:0,behavior:'instant'});if(inputMethod==='keyboard')focusControl($('#main'));}
function setDate(date){if(view!=='journey'||modal.open)return;if(!isDate(date)||date<CALENDAR_MIN||date>localDate()){render();toast('请选择今天或以前的日期。');return;}selectedDate=date;visibleMonth=date.slice(0,7);weekAnchor=date;history.replaceState(null,'',routeHash());render();}
function setMonth(month){if(view!=='journey'||modal.open)return;if(!isDate(month+'-01')||month<CALENDAR_MIN.slice(0,7)||month>localDate().slice(0,7)){render();toast('请选择本月或以前的月份。');return;}visibleMonth=month;calendarExpanded=true;render();}
function setWeek(delta){
 if(view!=='journey'||modal.open)return;
 const date=shiftDate(weekDates(weekAnchor).find(Boolean),delta*7);
 if(!date||date<CALENDAR_MIN||date>localDate())return;weekAnchor=date;visibleMonth=date.slice(0,7);render();
}
function setCalendarExpanded(expanded){
 if(view!=='journey'||modal.open||calendarExpanded===expanded)return;
 calendarExpanded=expanded;
 if(expanded)visibleMonth=weekAnchor.slice(0,7);else{weekAnchor=selectedDate;visibleMonth=selectedDate.slice(0,7);}
 render();const toggle=app.querySelector('[data-focus-key="calendar-toggle"]');focusControl(toggle);if(inputMethod==='keyboard')toggle.scrollIntoView({block:'nearest'});
}
function openModal(title,body,kind='',wide=false){dialogEpoch++;const wasOpen=modal.open;cleanup();cleanup=()=>{};stopPhoto();if(!wasOpen){opener=lastPageTrigger||rememberFocus(document.activeElement);lastPageTrigger=null;history.pushState({growthDialog:true},'',location.href);}dialogKind=kind;modal.className=wide==='celebration'?'celebration-dialog':wide?'interaction-dialog':'';modal.innerHTML=`<div class="modal-top"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" data-action="close" aria-label="关闭">${icon('close')}</button></div><div class="modal-body">${body}</div><p class="modal-error" role="alert"></p>`;if(inputMethod==='pointer')modal.querySelector('[autofocus]')?.removeAttribute('autofocus');if(!wasOpen)modal.showModal();document.body.classList.add('modal-open');modal.scrollTop=0;const initial=(inputMethod==='keyboard'&&modal.querySelector('[autofocus]'))||modal.querySelector('.modal-top button');focusControl(initial);}
function closeModal(fromHistory=false){if(!modal.open)return;if(!fromHistory&&returnToPrefs&&dialogKind!=='preferences'){returnToPrefs=false;openPreferences();return;}returnToPrefs=false;const wasCheckin=dialogKind==='interaction'&&modal.hasAttribute('data-new-checkin');modal.removeAttribute?.('data-new-checkin');dialogEpoch++;cleanup();cleanup=()=>{};stopPhoto();lastGeneratedCode='';lastGeneratedSummary='';modal.close();modal.innerHTML='';dialogKind='';importCandidate=null;importCompanionRaw=null;deleteCandidate=null;document.body.classList.remove('modal-open');if(syncHomeCompanion())renderHomeGreeting();if(!fromHistory&&history.state?.growthDialog){suppressPop=true;history.back();}focusControl(wasCheckin&&view==='today'?(app.querySelector('[data-today] [data-action="check-in"]')||app.querySelector('[data-focus-key="new-task"]')||pageFocusTarget(opener)):pageFocusTarget(opener));opener=null;}
function newTask(){openModal('添加小事',`<form id="task-form"><label>想做的事<input name="title" maxlength="60" placeholder="比如，读书 10 分钟" required autofocus></label><label>备注 <span>可选</span><input name="note" maxlength="300" placeholder="一句小提醒"></label><label>日期<input type="date" name="startDate" value="${activeDate()}" required></label><fieldset class="repeat-options"><legend>重复</legend>${[['once','仅这一天'],['daily','每天'],['weekdays','周一至周五']].map(([value,label],i)=>`<label><input type="radio" name="schedule" value="${value}" ${i===0?'checked':''}><span>${label}</span></label>`).join('')}</fieldset><button class="button primary full-width" type="submit">放进清单</button></form>`,'task');}
async function completeTask(id,date=activeDate()){if(view==='today'&&date!==localDate()){closeModal();render();toast('新的一天已经开始，请重新选择。');return;}const epoch=dialogEpoch,openedView=view,prevTotal=state.entries.length;try{triggerHaptic();let preferred=prefs.interaction==='auto'?null:prefs.interaction,nextSceneBag=null;if(!preferred){const draw=drawFromShuffleBag(prefs.sceneBag,SCENE_IDS,state.lastInteraction,cryptoRandom);preferred=draw.picked;nextSceneBag=draw.bag;}const entry=await commit(next=>checkIn(next,id,date,'',new Date(),cryptoRandom,preferred));if(nextSceneBag!==null)savePrefs({sceneBag:nextSceneBag});const ms=newlyReachedMilestone(prevTotal,state.entries.length);if(epoch===dialogEpoch&&view===openedView){showInteraction(entry.id);if(ms)setTimeout(()=>toast(`${ms.icon} 达成里程碑「${ms.title}」，获得 +${ms.reward} 星光！`),600);}else toast(ms?`已保存 · 达成「${ms.title}」+${ms.reward} 星光！`:'这一步已保存。');}catch(e){toast(errorText(e));}}
function entryDetails(id){
 const entry=state.entries.find(e=>e.id===id);if(!entry){toast('这条记录已在其他页面更改。');return;}
 const task=state.tasks.find(t=>t.id===entry.taskId);
 openModal('这一步',`<div class="entry-detail">
  <span class="eyebrow">${labelDate(entry.date,true)}</span>
  <h3>${esc(entry.title)}</h3>
  ${entry.taskDeleted?'<p class="field-help">事项已删除，足迹仍保留。</p>':''}
  <form id="entry-note-form" class="sg-entry-note-form" data-entry-id="${esc(id)}">
   <div class="cele-stickers" aria-label="心情贴纸">${['😊','🌸','🥳','🍵','💛'].map(s=>`<button type="button" class="cele-sticker" data-action="entry-sticker" data-sticker="${s}" aria-label="贴纸 ${s}">${s}</button>`).join('')}</div>
   <textarea name="entryNote" rows="2" maxlength="300" placeholder="补记一句当天的心情或小事…">${esc(entry.note||'')}</textarea>
   <button type="submit" class="button secondary full-width">保存心情小记</button>
  </form>
  <div class="entry-actions">
   ${button('重温 3D 奇迹','replay','primary',`data-id="${esc(id)}"`)}
   ${button('撤销这一次打卡','confirm-undo','text danger',`data-id="${esc(id)}"`)}
   ${task&&!task.deletedAt?button('删除这个事项','confirm-delete-task','text danger',`data-id="${esc(task.id)}" data-return="entry" data-entry-id="${esc(id)}"`):''}
  </div>
 </div>`,'entry');
}
function confirmUndo(id){const entry=state.entries.find(e=>e.id===id);if(!entry)return;const task=state.tasks.find(t=>t.id===entry.taskId);openModal('撤销这一步',`<p>将撤销 ${esc(labelDate(entry.date))} 的「${esc(entry.title)}」及对应的 1 步，其他事项和记录都不受影响。</p><p class="field-help">${entry.taskDeleted?'事项已删除，撤销只移除此次足迹。':task?.archived?'事项已归档，如需重做请先在清单管理恢复。':'事项仍保留在清单里。'}</p><div class="modal-actions">${button('保留','entry','secondary',`data-id="${esc(id)}"`)}${button('确认撤销','undo','danger',`data-id="${esc(id)}"`)}</div>`,'undo');}

function showInteraction(id,replay=false){
 const entry=state.entries.find(e=>e.id===id);if(!entry)return;
 const current=isNewCelebration(entry.interaction);
 const total=stats(state,localDate()).total;
 const body=current?celebrationMarkup(entry.interaction,entry,{replay,settings:state.settings,steps:total}):`<p class="interaction-saved" data-growth-entry="${esc(id)}">${icon('check')} 记录已保存</p>${sceneMarkup(entry.interaction,state.settings,entry)}`;
 openModal('点亮星光',body,'interaction',current?'celebration':true);
 modal.toggleAttribute('data-new-checkin',!replay);
 const epoch=dialogEpoch;
 const onComplete=async()=>{if(entry.completedAt)return;try{await commit(next=>finishInteraction(next,id));}catch(e){if(epoch===dialogEpoch)modalError(e);}};
 const mount=modal.querySelector('.modal-body');
 cleanup=current?mountCelebration(mount,{id:entry.interaction,settings:state.settings,steps:total,sound:prefs.sound,onSoundChange:on=>savePrefs({sound:on}),onNoteChange:note=>{void commit(next=>updateEntryNote(next,id,note)).catch(()=>{});},onComplete,onFinishFocus:focusControl,onReplay:()=>showInteraction(id,true)}):mountInteraction(mount,{kind:entry.interaction,settings:state.settings,entry,onComplete});
}

function showSpecialCelebration(customTitle='',prevScene=lastSpecialScene){
 const special=specialDayInfo({birthday:state.settings.birthday,anniversary:companionBox.anniversary,anniversaries:companionBox.anniversaries},localDate());
 const title=customTitle||special.events[0]?.title||special.banner||'专属纪念日庆典';
 const draw=drawFromShuffleBag(previewSceneBag,SCENE_IDS,prevScene,cryptoRandom);
 previewSceneBag=draw.bag;
 const sceneId=draw.picked;
 lastSpecialScene=sceneId;
 const sc=SCENES[sceneId],total=stats(state,localDate()).total;
 const body=celebrationMarkup(sceneId,{id:'',title},{replay:true,settings:state.settings,steps:total,allowNote:false,badgeText:'限定庆典'});
 openModal(sc.title,body,'interaction','celebration');
 const mount=modal.querySelector('.modal-body');
 cleanup=mountCelebration(mount,{id:sceneId,settings:state.settings,steps:total,sound:prefs.sound,onSoundChange:on=>savePrefs({sound:on}),onComplete:()=>{},onFinishFocus:focusControl,onReplay:()=>showSpecialCelebration(title,sceneId)});
}

function openCapsules(activeId=''){
 const custom=companionBox.customCapsules.map(c=>({...c,custom:true}));
 const all=[...custom,...DEFAULT_CAPSULES];
 const chosen=all.find(c=>c.id===activeId)||null;
 if(chosen&&chosen.custom&&!companionBox.openedCapsules.includes(chosen.id)){
  saveCompanion({...companionBox,openedCapsules:[...companionBox.openedCapsules,chosen.id]});
  render();
 }
 const who=esc(state.settings.companion||'星伴');
 const toName=esc(state.settings.recipient||'最爱的你');
 const renderItem=c=>{
  const unread=c.custom&&!companionBox.openedCapsules.includes(c.id);
  return `<button type="button" class="sg-capsule-item ${chosen?.id===c.id?'is-open':''} ${c.custom?'is-custom':''}" data-action="read-capsule" data-id="${esc(c.id)}">
   <span class="sg-cap-emo">${c.icon}</span>
   <span><strong>${esc(c.title)}</strong>${c.custom?`<small>${unread?'✦ 未读来信':'✦ 专属来信'}</small>`:''}</span>
  </button>`;
 };
 openModal('情绪锦囊',`<div class="sg-capsules">
  ${chosen?`<article class="sg-letter-card">
   <div class="sg-letter-head"><span>${chosen.icon} ${esc(chosen.title)}</span><small>致 ${toName}</small></div>
   <p class="sg-letter-body">${esc(chosen.body)}</p>
   <div class="sg-letter-foot">
    ${chosen.custom?`<button type="button" class="sg-letter-del" data-action="delete-capsule" data-id="${esc(chosen.id)}">删除这封来信</button>`:'<span></span>'}
    <span class="sg-letter-sign">— 永远陪着你的 ${who}</span>
   </div>
  </article>`:`<p class="sg-pref-sub">不需要打卡，想看的时候随时拆开一封。</p>`}
  ${custom.length?`<div class="sg-cap-section"><h4>✦ 收到的专属来信（${custom.length} 封）</h4><div class="sg-capsule-grid">${custom.map(renderItem).join('')}</div></div>`:''}
  <div class="sg-cap-section">${custom.length?'<h4>日常情绪锦囊</h4>':''}<div class="sg-capsule-grid">${DEFAULT_CAPSULES.map(renderItem).join('')}</div></div>
 </div>`,'capsules');
}

function openWishHouse(){
 const total=stats(state,localDate()).total,lumens=starlightSummary(total,companionBox);
 const milestones=[...lumens.reached,...(lumens.next?[lumens.next]:[])];
 openModal('星光心愿屋',`<div class="sg-wish-modal">
  <div class="sg-wish-summary">
   <div><span class="eyebrow">当前可用星光</span><div class="sg-lumen-big">✦ ${lumens.available}</div></div>
   <span class="sg-wish-rule">${WISH_COST} ✦ 兑 1 张心愿卡</span>
  </div>
  <div class="sg-ms-strip" aria-label="星光里程碑">
   ${milestones.map(m=>{const hit=total>=m.steps;return `<span class="sg-ms-chip ${hit?'is-hit':''}">${m.icon} ${m.title} · ${m.steps}步 +${m.reward}✦</span>`;}).join('')}
  </div>
  <form id="wish-form" class="sg-wish-form">
   <label>写下你想实现的愿望<textarea name="wishText" rows="2" maxlength="100" placeholder="比如：周末带我去吃草莓蛋糕 / 今晚帮我捏肩 20 分钟…" ${lumens.canRedeem?'required':''}></textarea></label>
   <p class="sg-wish-mode-note">${prefs.wishTheme==='auto'?'✦ 每次兑换随机抽取 10 款限定心愿卡（不重复）':`✦ 当前心愿卡：${WISH_THEMES[prefs.wishTheme]?.icon||''} ${WISH_THEMES[prefs.wishTheme]?.label||''}`}</p>
   <button type="submit" class="button primary full-width" ${lumens.canRedeem?'':'disabled'}>${lumens.canRedeem?`消耗 ${WISH_COST} 星光 · 抽取心愿卡`:`还差 ${WISH_COST-lumens.available} 星光可兑换`}</button>
  </form>
  ${companionBox.wishes.length?`<div class="sg-wish-history"><h3>我的心愿卡（点击查看与分享）</h3><div class="sg-wish-list">${companionBox.wishes.map(w=>`<button type="button" class="sg-wish-item ${w.fulfilled?'is-fulfilled':''}" data-action="open-voucher" data-id="${esc(w.id)}"><div><strong>${esc(w.text)}</strong><small>${WISH_THEMES[w.theme]?.label||'星光心愿卡'} · ${w.createdAt.slice(0,10)}</small></div><span class="sg-wish-tag">${w.fulfilled?'已兑现 💛':'查看凭证 ›'}</span></button>`).join('')}</div></div>`:''}
 </div>`,'wish-house');
}

function voucherDecor(themeId){
 if(themeId==='aurora-jade'){
  return `<div class="sg-v-aurora-a" aria-hidden="true"></div>
  <div class="sg-v-aurora-b" aria-hidden="true"></div>
  <div class="sg-v-prism-sheen" aria-hidden="true"></div>
  <svg class="sg-v-crystal-svg" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <polygon points="28,12 292,12 308,28 308,392 292,408 28,408 12,392 12,28" fill="none" stroke="rgba(126,242,217,.58)" stroke-width="1.3"/>
   <polygon points="35,20 285,20 300,35 300,385 285,400 35,400 20,385 20,35" fill="none" stroke="rgba(200,255,243,.24)" stroke-width=".9"/>
   <path d="M160 32l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#c8fff3" opacity=".9"/>
  </svg>`;
 }
 if(themeId==='rose-dawn'){
  return `<div class="sg-v-rose-glow" aria-hidden="true"></div>
  <div class="sg-v-petals" aria-hidden="true"><i>🌸</i><i>✿</i><i>🌸</i><i>✦</i><i>✿</i><i>🌸</i></div>
  <svg class="sg-v-arch-svg" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <path d="M20 404 V136 A140 120 0 0 1 300 136 V404 Z" fill="none" stroke="rgba(255,198,215,.62)" stroke-width="1.4"/>
   <path d="M28 396 V140 A132 112 0 0 1 292 140 V396 Z" fill="none" stroke="rgba(255,229,238,.28)" stroke-width=".9" stroke-dasharray="4 4"/>
   <g fill="none" stroke="#ffc6d7" stroke-width="1.3" opacity=".82">
    <path d="M126 32 Q144 20 160 28 Q176 20 194 32"/>
    <circle cx="160" cy="27" r="4.5" fill="#ff9ebb" stroke="#ffe5ee"/>
   </g>
  </svg>`;
 }
 if(themeId==='sakura-moon'){
  return `<div class="sg-v-fullmoon" aria-hidden="true"></div>
  <div class="sg-v-petals sg-v-sakura-fall" aria-hidden="true"><i>🌸</i><i>💮</i><i>🌸</i><i>🌸</i><i>💮</i><i>🌸</i></div>
  <svg class="sg-v-corners" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <rect x="14" y="14" width="292" height="392" rx="6" fill="none" stroke="rgba(255,180,200,.62)" stroke-width="2"/>
   <line x1="28" y1="14" x2="28" y2="406" stroke="rgba(255,228,204,.35)" stroke-width="1"/>
   <line x1="292" y1="14" x2="292" y2="406" stroke="rgba(255,228,204,.35)" stroke-width="1"/>
  </svg>`;
 }
 if(themeId==='ocean-whale'){
  return `<div class="sg-v-sea-glow" aria-hidden="true"></div>
  <svg class="sg-v-whale-svg" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <path class="sg-v-wave-a" d="M-20 342 Q60 320 140 342 T340 338 V430 H-20Z" fill="rgba(124,232,255,.14)"/>
   <path class="sg-v-wave-b" d="M-20 364 Q80 346 180 366 T340 360 V430 H-20Z" fill="rgba(124,232,255,.22)"/>
   <path class="sg-v-whale-body" d="M88 122 C112 96 174 92 214 112 C230 120 242 114 252 102 C250 116 244 126 232 132 C244 136 250 144 252 154 C240 146 226 142 210 144 C168 152 112 146 88 122Z" fill="rgba(124,232,255,.2)" stroke="rgba(210,247,255,.6)" stroke-width="1.2"/>
   <circle cx="122" cy="118" r="2.2" fill="#d2f7ff"/>
   <rect x="16" y="16" width="288" height="388" rx="18" fill="none" stroke="rgba(124,232,255,.45)" stroke-width="1.2"/>
  </svg>
  <div class="sg-v-bubbles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>`;
 }
 if(themeId==='cyber-prism'){
  return `<div class="sg-v-holo-ring" aria-hidden="true"></div>
  <div class="sg-v-prism-sheen" aria-hidden="true"></div>
  <svg class="sg-v-corners" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <path d="M16 16 H304 V194 A14 14 0 0 0 304 226 V404 H16 V226 A14 14 0 0 0 16 194 Z" fill="none" stroke="rgba(164,249,255,.7)" stroke-width="1.6"/>
   <line x1="28" y1="210" x2="292" y2="210" stroke="rgba(255,157,242,.35)" stroke-width="1" stroke-dasharray="6 6"/>
  </svg>`;
 }
 if(themeId==='amber-lantern'){
  return `<div class="sg-v-lantern-sky" aria-hidden="true"><span>🏮</span><span>🏮</span><span>🏮</span><span>🏮</span><span>🏮</span></div>
  <svg class="sg-v-corners" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <rect x="14" y="14" width="292" height="392" rx="10" fill="none" stroke="rgba(255,208,123,.65)" stroke-width="1.6"/>
   <path d="M24 44 V24 H44 V36 H32 M296 44 V24 H276 V36 H288 M24 376 V396 H44 V384 H32 M296 376 V396 H276 V384 H288" fill="none" stroke="#ffd07b" stroke-width="1.6"/>
  </svg>`;
 }
 if(themeId==='crystal-snow'){
  return `<div class="sg-v-prism-sheen" aria-hidden="true"></div>
  <svg class="sg-v-snow-mandala" viewBox="0 0 240 240" aria-hidden="true">
   <g stroke="#cce8ff" stroke-width="1.2" opacity=".45" fill="none">
    <line x1="120" y1="12" x2="120" y2="228"/><line x1="26" y1="66" x2="214" y2="174"/><line x1="214" y1="66" x2="26" y2="174"/>
    <polygon points="120,38 190,79 190,161 120,202 50,161 50,79"/>
    <polygon points="120,68 165,94 165,146 120,172 75,146 75,94"/>
   </g>
  </svg>
  <div class="sg-v-petals sg-v-snow-fall" aria-hidden="true"><i>❄</i><i>✦</i><i>❄</i><i>✧</i><i>❄</i><i>✦</i></div>
  <svg class="sg-v-corners" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <rect x="16" y="16" width="288" height="388" rx="16" fill="none" stroke="rgba(204,232,255,.58)" stroke-width="1.4"/>
  </svg>`;
 }
 if(themeId==='sunlit-garden'){
  return `<div class="sg-v-sunbeams" aria-hidden="true"></div>
  <div class="sg-v-petals sg-v-butterflies" aria-hidden="true"><i>🦋</i><i>✨</i><i>🌿</i><i>🦋</i><i>✨</i><i>🌸</i></div>
  <svg class="sg-v-arch-svg" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <path d="M18 402 V124 C18 44 102 18 160 18 C218 18 302 44 302 124 V402 Z" fill="none" stroke="rgba(232,220,141,.68)" stroke-width="1.6"/>
   <line x1="160" y1="18" x2="160" y2="80" stroke="rgba(232,220,141,.35)" stroke-width="1"/>
   <path d="M52 106 H268" stroke="rgba(232,220,141,.28)" stroke-width="1"/>
  </svg>`;
 }
 if(themeId==='galaxy-nebula'){
  return `<div class="sg-v-nebula-spin" aria-hidden="true"></div>
  <div class="sg-v-meteors" aria-hidden="true"><i></i><i></i></div>
  <svg class="sg-v-corners" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <rect x="16" y="16" width="288" height="388" rx="20" fill="none" stroke="rgba(226,184,255,.55)" stroke-width="1.4" stroke-dasharray="8 4"/>
   <ellipse cx="160" cy="40" rx="28" ry="8" fill="none" stroke="#ffe2b8" stroke-width="1.3" transform="rotate(-14 160 40)"/>
   <circle cx="160" cy="40" r="9" fill="#e2b8ff" opacity=".88"/>
  </svg>`;
 }
 return `<div class="sg-v-foil" aria-hidden="true"></div>
  <svg class="sg-v-astrolabe" viewBox="0 0 260 260" aria-hidden="true">
   <circle cx="130" cy="130" r="118" fill="none" stroke="#f5d08a" stroke-width=".9" stroke-dasharray="3 5" opacity=".45"/>
   <circle cx="130" cy="130" r="96" fill="none" stroke="#f5d08a" stroke-width="1.1" opacity=".38"/>
   <circle cx="130" cy="130" r="68" fill="none" stroke="#ffe6ab" stroke-width=".7" stroke-dasharray="6 4" opacity=".34"/>
   <line x1="130" y1="6" x2="130" y2="254" stroke="#f5d08a" stroke-width=".6" opacity=".24"/>
   <line x1="6" y1="130" x2="254" y2="130" stroke="#f5d08a" stroke-width=".6" opacity=".24"/>
   <circle cx="226" cy="130" r="4.5" fill="#ffe6ab"/>
   <path d="M130 12l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#ffe6ab"/>
  </svg>
  <svg class="sg-v-corners" viewBox="0 0 320 420" preserveAspectRatio="none" aria-hidden="true">
   <path d="M14 48 V14 H48 M272 14 H306 V48 M306 372 V406 H272 M48 406 H14 V372" fill="none" stroke="#f5d08a" stroke-width="2.2"/>
   <rect x="22" y="22" width="276" height="376" fill="none" stroke="rgba(245,208,138,.36)" stroke-width="1"/>
  </svg>`;
}

function triggerVoucherBurst(themeId){
 const card=modal.querySelector('.sg-voucher');if(!card)return;
 const t=WISH_THEMES[themeId]||WISH_THEMES['midnight-gold'];
 card.classList.remove('is-sparking');void card.offsetWidth;card.classList.add('is-sparking');
 const idx=WISH_THEME_IDS.indexOf(t.id);
 const chord=[idx%3,(idx+2)%5,(idx+4)%6];
 chord.forEach((n,i)=>setTimeout(()=>playGentleChime(n),i*85));
 const syms=t.sparks||['✦','✨','🌟','💛'];
 for(let i=0;i<12;i++){
  setTimeout(()=>{
   if(!card.isConnected)return;
   const p=document.createElement('span');p.className='sg-vfx-particle sg-v-spark';
   p.textContent=syms[i%syms.length];
   p.style.left=`${12+Math.random()*76}%`;p.style.top=`${18+Math.random()*66}%`;
   p.style.setProperty('--dx',`${Math.round((Math.random()-.5)*76)}px`);
   p.style.setProperty('--dy',`${-44-Math.round(Math.random()*50)}px`);
   card.append(p);setTimeout(()=>p.remove(),1350);
  },i*50);
 }
}

function voucherCardHTML(v,t){
 const toName=esc(state.settings.recipient||'最爱的你');
 const fromName=esc(state.settings.companion||'星伴');
 return `<article class="sg-voucher sg-voucher-${t.id}" data-action="spark-voucher" data-theme="${t.id}" style="--vb1:${t.bg[0]};--vb2:${t.bg[1]};--vb3:${t.bg[2]};--vborder:${t.border};--vaccent:${t.accent}">
  ${voucherDecor(t.id)}
  <div class="sg-voucher-frame">
   <div class="sg-voucher-crest">${t.crest}</div>
   <h3 class="sg-voucher-heading">${t.heading}</h3>
   <div class="sg-voucher-to">许愿人 · ${toName}</div>
   <blockquote class="sg-voucher-wish">${t.id==='rose-dawn'||t.id==='sakura-moon'?`“ ${esc(v.text)} ”`:`「${esc(v.text)}」`}</blockquote>
   <div class="sg-voucher-sign">
    <span class="sg-voucher-av">${companion(state.settings,'hug',{medallion:false})}</span>
    <div><b>专属兑现人：${fromName}</b><small>${v.createdAt.slice(0,10)}</small></div>
   </div>
   <div class="sg-voucher-seal-wrap">
    <span class="sg-voucher-stamp" aria-hidden="true">${t.emblem}</span>
    <span class="sg-voucher-seal">${v.fulfilled?'💛 心愿已甜蜜兑现':`${t.seal} · 凭此卡兑换`}</span>
   </div>
  </div>
 </article>`;
}

function openWishVoucher(id){
 const v=companionBox.wishes.find(w=>w.id===id);if(!v)return;
 const t=WISH_THEMES[v.theme]||WISH_THEMES['midnight-gold'];
 openModal('星光心愿凭证卡',`<div class="sg-voucher-wrap">
  ${voucherCardHTML(v,t)}
  <div class="sg-voucher-actions">
   ${button('复制图片去分享','copy-voucher-img','primary full-width sg-copy-btn',`data-id="${esc(v.id)}"`)}
   <p class="sg-copy-status" data-copy-status role="status" aria-live="polite"></p>
   <div class="modal-actions">
    ${button('返回心愿屋','wish-house','secondary')}
    ${button(v.fulfilled?'设回待兑现':'标记已兑现 💛','toggle-voucher','secondary',`data-id="${esc(v.id)}"`)}
   </div>
  </div>
 </div>`,'voucher');
 setTimeout(()=>triggerVoucherBurst(t.id),80);
}

function openWishPreview(themeId){
 const isRandom=!themeId||!Object.hasOwn(WISH_THEMES,themeId);
 let id=themeId;
 if(isRandom){
  const draw=drawFromShuffleBag(previewWishBag,WISH_THEME_IDS,lastPreviewWish,cryptoRandom);
  previewWishBag=draw.bag;id=draw.picked;lastPreviewWish=id;
 }
 const t=WISH_THEMES[id];
 const sample={text:'周末一起去看场日落电影，再吃一份草莓蛋糕',serial:'SG-PREVIEW-01',createdAt:localDate()+'T12:00:00Z',fulfilled:false};
 returnToPrefs=true;
 openModal(`预览心愿卡 · ${t.label}`,`<div class="sg-voucher-wrap">
  ${voucherCardHTML(sample,t)}
  <div class="sg-voucher-actions">
   <div class="modal-actions">
    ${isRandom?button('再随机抽一张 ✨','preview-pref-wish','secondary'):button('再看特效 ✨','spark-voucher','secondary',`data-theme="${t.id}"`)}
    ${button('返回设置','close','primary')}
   </div>
  </div>
 </div>`,'voucher-preview');
 setTimeout(()=>triggerVoucherBurst(t.id),80);
}

function openInteractionPreview(sceneId){
 const isRandom=!sceneId||!isNewCelebration(sceneId);
 let id=sceneId;
 if(isRandom){
  const draw=drawFromShuffleBag(previewSceneBag,SCENE_IDS,lastPreviewScene,cryptoRandom);
  previewSceneBag=draw.bag;id=draw.picked;lastPreviewScene=id;
 }
 const sc=SCENES[id],total=stats(state,localDate()).total;
 returnToPrefs=true;
 const body=celebrationMarkup(id,{id:'',title:sc.title},{replay:true,settings:state.settings,steps:total,allowNote:false,badgeText:'互动预览'});
 openModal(sc.title,body,'interaction','celebration');
 const mount=modal.querySelector('.modal-body');
 cleanup=mountCelebration(mount,{id,settings:state.settings,steps:total,sound:prefs.sound,onSoundChange:on=>savePrefs({sound:on}),onComplete:()=>{},onFinishFocus:focusControl,onReplay:()=>openInteractionPreview(isRandom?null:id)});
}

function wrapCanvasLines(ctx,text,maxWidth){
 const paragraphs=String(text||'').split(/\r?\n/),lines=[];
 for(const para of paragraphs){
  if(!para){lines.push('');continue;}
  let line='';
  for(const ch of [...para]){
   const test=line+ch;
   if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=ch;}
   else line=test;
  }
  if(line)lines.push(line);
 }
 return lines.length?lines:[''];
}

function drawRoundedRect(g,x,y,w,h,r){
 const rad=Math.min(r,w/2,h/2);
 g.beginPath();
 g.moveTo(x+rad,y);g.arcTo(x+w,y,x+w,y+h,rad);g.arcTo(x+w,y+h,x,y+h,rad);
 g.arcTo(x,y+h,x,y,rad);g.arcTo(x,y,x+w,y,rad);g.closePath();
}

function loadImage(src){
 return new Promise(resolve=>{
  if(!src){resolve(null);return;}
  const img=new Image();
  img.onload=()=>resolve(img);
  img.onerror=()=>resolve(null);
  img.src=src;
 });
}

function drawVoucherAvatar(g,cx,cy,r,borderColor,photoImg){
 g.save();
 g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.closePath();g.clip();
 if(photoImg&&photoImg.naturalWidth&&photoImg.naturalHeight){
  const iw=photoImg.naturalWidth,ih=photoImg.naturalHeight,scale=Math.max((r*2)/iw,(r*2)/ih);
  const dw=iw*scale,dh=ih*scale;
  g.drawImage(photoImg,cx-dw/2,cy-dh/2,dw,dh);
 }else{
  const bg=g.createRadialGradient(cx,cy-r*.25,r*.1,cx,cy,r);
  bg.addColorStop(0,'rgba(255,244,218,.95)');bg.addColorStop(1,'rgba(195,180,235,.85)');
  g.fillStyle=bg;g.fillRect(cx-r,cy-r,r*2,r*2);
  g.fillStyle=state.settings.shirt||'#ffb38a';
  g.beginPath();g.arc(cx,cy+r*.92,r*.78,Math.PI,0,false);g.fill();
  g.fillStyle='#ffe2c8';g.beginPath();g.arc(cx,cy-r*.08,r*.38,0,Math.PI*2);g.fill();
  g.fillStyle='#3b2d4a';
  g.beginPath();g.arc(cx-r*.14,cy-r*.1,r*.055,0,Math.PI*2);g.arc(cx+r*.14,cy-r*.1,r*.055,0,Math.PI*2);g.fill();
  g.strokeStyle='#c96d78';g.lineWidth=3.5;g.lineCap='round';
  g.beginPath();g.arc(cx,cy+r*.02,r*.11,.15*Math.PI,.85*Math.PI);g.stroke();
 }
 g.restore();
 g.save();
 g.strokeStyle=borderColor;g.lineWidth=4;g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.stroke();
 g.restore();
}

function drawFourPointStar(g,cx,cy,r,color){
 g.save();g.fillStyle=color;g.beginPath();
 for(let i=0;i<8;i++){const rad=i%2?r*.28:r,a=i*Math.PI/4;g.lineTo(cx+Math.cos(a)*rad,cy+Math.sin(a)*rad);}
 g.closePath();g.fill();g.restore();
}

async function renderVoucherCanvas(v){
 const t=WISH_THEMES[v.theme]||WISH_THEMES['midnight-gold'];
 const W=1200,H=1680,canvas=document.createElement('canvas');
 canvas.width=W;canvas.height=H;
 const g=canvas.getContext('2d');if(!g)return null;
 const photoSrc=state.settings.avatar?.type==='photo'?state.settings.avatar.dataUrl:'';
 const photoImg=photoSrc?await loadImage(photoSrc):null;

 const grad=g.createLinearGradient(0,0,W,H);
 grad.addColorStop(0,t.bg[0]);grad.addColorStop(.52,t.bg[1]);grad.addColorStop(1,t.bg[2]);
 g.fillStyle=grad;g.fillRect(0,0,W,H);

 if(t.id==='aurora-jade'){
  for(const [y0,c1,c2] of [[260,'rgba(111,255,233,.34)','rgba(114,239,221,0)'],[450,'rgba(184,146,255,.26)','rgba(126,242,217,0)']]){
   const ag=g.createLinearGradient(0,y0-180,0,y0+280);ag.addColorStop(0,c2);ag.addColorStop(.45,c1);ag.addColorStop(1,c2);
   g.fillStyle=ag;g.beginPath();g.moveTo(0,y0);
   g.bezierCurveTo(W*.28,y0-140,W*.68,y0+140,W,y0-45);
   g.lineTo(W,y0+240);g.bezierCurveTo(W*.65,y0+340,W*.3,y0+110,0,y0+260);g.closePath();g.fill();
  }
  const oct=(pad,lw,alpha)=>{
   const c=74;g.save();g.strokeStyle=t.border;g.lineWidth=lw;g.globalAlpha=alpha;g.beginPath();
   g.moveTo(pad+c,pad);g.lineTo(W-pad-c,pad);g.lineTo(W-pad,pad+c);g.lineTo(W-pad,H-pad-c);
   g.lineTo(W-pad-c,H-pad);g.lineTo(pad+c,H-pad);g.lineTo(pad,H-pad-c);g.lineTo(pad,pad+c);g.closePath();g.stroke();g.restore();
  };
  oct(58,4.5,.86);oct(80,2,.4);
  for(let i=0;i<40;i++){drawFourPointStar(g,((i*197+90)%1020)+90,((i*251+110)%1460)+110,(i%3)*4+6,`rgba(200,255,243,${0.2+(i%4)*0.12})`);}
  drawFourPointStar(g,W/2,146,28,t.accent);
 }else if(t.id==='rose-dawn'){
  const rg=g.createRadialGradient(W/2,H*.42,40,W/2,H*.42,620);
  rg.addColorStop(0,'rgba(255,190,212,.28)');rg.addColorStop(1,'rgba(255,190,212,0)');
  g.fillStyle=rg;g.fillRect(0,0,W,H);
  for(let i=0;i<26;i++){
   g.save();g.translate(((i*181+100)%1000)+100,((i*227+140)%1400)+140);g.rotate(i*.7);
   g.fillStyle=`rgba(255,198,215,${0.12+(i%4)*0.07})`;
   g.beginPath();g.ellipse(0,0,20+(i%3)*6,10+(i%2)*4,0,0,Math.PI*2);g.fill();g.restore();
  }
  const arch=(pad,ry,lw,alpha,dash=[])=>{
   g.save();g.strokeStyle=t.border;g.lineWidth=lw;g.globalAlpha=alpha;g.setLineDash(dash);g.beginPath();
   const rx=(W-pad*2)/2,cy=pad+ry;
   g.moveTo(pad,H-pad);g.lineTo(pad,cy);g.ellipse(W/2,cy,rx,ry,0,Math.PI,0,false);g.lineTo(W-pad,H-pad);g.closePath();g.stroke();g.restore();
  };
  arch(58,340,4.5,.84);arch(80,318,2,.44,[12,10]);
  g.save();g.fillStyle='#ff9ebb';
  for(let k=0;k<5;k++){const a=k*Math.PI*2/5;g.beginPath();g.arc(W/2+Math.cos(a)*16,148+Math.sin(a)*16,12,0,Math.PI*2);g.fill();}
  g.fillStyle='#fff3d6';g.beginPath();g.arc(W/2,148,8,0,Math.PI*2);g.fill();g.restore();
 }else if(t.id==='sakura-moon'){
  const mg=g.createRadialGradient(W/2,182,24,W/2,182,240);
  mg.addColorStop(0,'rgba(255,232,190,.55)');mg.addColorStop(.5,'rgba(255,180,200,.22)');mg.addColorStop(1,'rgba(255,180,200,0)');
  g.fillStyle=mg;g.fillRect(0,0,W,520);
  g.fillStyle='rgba(255,238,205,.86)';g.beginPath();g.arc(W/2,156,54,0,Math.PI*2);g.fill();
  g.strokeStyle=t.border;g.lineWidth=5;g.strokeRect(58,58,W-116,H-116);
  g.lineWidth=2;g.globalAlpha=.45;g.beginPath();g.moveTo(98,58);g.lineTo(98,H-58);g.moveTo(W-98,58);g.lineTo(W-98,H-58);g.stroke();g.globalAlpha=1;
  for(let i=0;i<28;i++){g.save();g.translate(((i*179+90)%1020)+90,((i*223+140)%1400)+140);g.rotate(i*.9);g.fillStyle='rgba(255,188,210,.32)';g.beginPath();g.ellipse(0,0,18,9,0,0,Math.PI*2);g.fill();g.restore();}
 }else if(t.id==='ocean-whale'){
  g.fillStyle='rgba(124,232,255,.14)';g.beginPath();g.moveTo(0,1320);g.bezierCurveTo(360,1240,800,1400,W,1300);g.lineTo(W,H);g.lineTo(0,H);g.closePath();g.fill();
  g.fillStyle='rgba(124,232,255,.22)';g.beginPath();g.moveTo(0,1440);g.bezierCurveTo(400,1360,820,1510,W,1410);g.lineTo(W,H);g.lineTo(0,H);g.closePath();g.fill();
  for(let i=0;i<34;i++){g.strokeStyle='rgba(210,247,255,.32)';g.lineWidth=2;g.beginPath();g.arc(((i*191+80)%1040)+80,((i*241+110)%1440)+110,6+(i%4)*5,0,Math.PI*2);g.stroke();}
  g.strokeStyle=t.border;g.lineWidth=4.5;g.strokeRect(58,58,W-116,H-116);
  g.lineWidth=1.8;g.globalAlpha=.42;g.strokeRect(80,80,W-160,H-160);g.globalAlpha=1;
  drawFourPointStar(g,W/2,146,24,t.accent);
 }else if(t.id==='cyber-prism'){
  const ng=g.createLinearGradient(0,0,W,H);ng.addColorStop(0,'#a4f9ff');ng.addColorStop(.5,'#ff9df2');ng.addColorStop(1,'#ffd08a');
  const notchY=1092,notchR=44;
  g.strokeStyle=ng;g.lineWidth=5;g.beginPath();
  g.moveTo(58,58);g.lineTo(W-58,58);g.lineTo(W-58,notchY-notchR);g.arc(W-58,notchY,notchR,-Math.PI/2,Math.PI/2,true);g.lineTo(W-58,H-58);
  g.lineTo(58,H-58);g.lineTo(58,notchY+notchR);g.arc(58,notchY,notchR,Math.PI/2,-Math.PI/2,true);g.closePath();g.stroke();
  g.save();g.strokeStyle='rgba(164,249,255,.34)';g.lineWidth=2;g.setLineDash([12,12]);
  g.beginPath();g.moveTo(116,notchY);g.lineTo(W-116,notchY);g.stroke();g.restore();
  for(let i=0;i<28;i++){drawFourPointStar(g,((i*187+100)%1000)+100,((i*233+100)%1460)+100,10+(i%3)*5,i%2?'rgba(164,249,255,.35)':'rgba(255,157,242,.35)');}
  drawFourPointStar(g,W/2,146,24,'#a4f9ff');
 }else if(t.id==='amber-lantern'){
  for(const [lx,ly,s] of [[220,300,1],[970,360,.85],[195,1230,.75],[995,1180,.95],[600,148,.75]]){
   const lg=g.createRadialGradient(lx,ly,8,lx,ly,90*s);lg.addColorStop(0,'rgba(255,220,130,.55)');lg.addColorStop(1,'rgba(255,160,80,0)');
   g.fillStyle=lg;g.beginPath();g.arc(lx,ly,90*s,0,Math.PI*2);g.fill();
   g.fillStyle='rgba(255,214,132,.85)';drawRoundedRect(g,lx-22*s,ly-30*s,44*s,58*s,10*s);g.fill();
  }
  g.strokeStyle=t.border;g.lineWidth=4.5;g.strokeRect(58,58,W-116,H-116);
  g.lineWidth=2;g.globalAlpha=.55;g.strokeRect(80,80,W-160,H-160);g.globalAlpha=1;
 }else if(t.id==='crystal-snow'){
  g.save();g.translate(W/2,760);g.strokeStyle=t.border;g.globalAlpha=.28;g.lineWidth=3.5;
  for(let k=0;k<6;k++){g.rotate(Math.PI/3);g.beginPath();g.moveTo(0,0);g.lineTo(0,-400);g.moveTo(0,-260);g.lineTo(-56,-315);g.moveTo(0,-260);g.lineTo(56,-315);g.stroke();}
  g.restore();
  for(let i=0;i<40;i++){drawFourPointStar(g,((i*173+90)%1020)+90,((i*229+100)%1460)+100,8+(i%3)*4,'rgba(238,248,255,.45)');}
  g.strokeStyle=t.border;g.lineWidth=4.5;g.strokeRect(58,58,W-116,H-116);
  g.lineWidth=1.8;g.globalAlpha=.4;g.strokeRect(80,80,W-160,H-160);g.globalAlpha=1;
  drawFourPointStar(g,W/2,146,24,t.accent);
 }else if(t.id==='sunlit-garden'){
  const sg=g.createLinearGradient(0,0,W*.85,H*.85);sg.addColorStop(0,'rgba(255,244,175,.3)');sg.addColorStop(.5,'rgba(232,220,141,.06)');sg.addColorStop(1,'rgba(232,220,141,0)');
  g.fillStyle=sg;g.fillRect(0,0,W,H);
  const arch=(pad,ry,lw,alpha)=>{
   g.save();g.strokeStyle=t.border;g.lineWidth=lw;g.globalAlpha=alpha;g.beginPath();
   const rx=(W-pad*2)/2,cy=pad+ry;
   g.moveTo(pad,H-pad);g.lineTo(pad,cy);g.ellipse(W/2,cy,rx,ry,0,Math.PI,0,false);g.lineTo(W-pad,H-pad);g.closePath();g.stroke();g.restore();
  };
  arch(60,340,4.5,.85);arch(82,318,2,.42);
  for(let i=0;i<28;i++){drawFourPointStar(g,((i*193+100)%1000)+100,((i*211+130)%1420)+130,7+(i%3)*4,'rgba(255,246,204,.4)');}
  drawFourPointStar(g,W/2,146,24,t.accent);
 }else if(t.id==='galaxy-nebula'){
  const cg=g.createRadialGradient(W/2,760,30,W/2,760,520);cg.addColorStop(0,'rgba(226,184,255,.32)');cg.addColorStop(.55,'rgba(110,48,180,.18)');cg.addColorStop(1,'rgba(13,8,33,0)');
  g.fillStyle=cg;g.fillRect(0,0,W,H);
  g.strokeStyle='rgba(255,226,184,.74)';g.lineWidth=3.5;
  g.beginPath();g.moveTo(250,180);g.lineTo(130,300);g.moveTo(1040,250);g.lineTo(900,390);g.stroke();
  g.strokeStyle=t.border;g.lineWidth=4;g.setLineDash([18,12]);g.strokeRect(58,58,W-116,H-116);g.setLineDash([]);
  for(let i=0;i<48;i++){drawFourPointStar(g,((i*167+75)%1050)+75,((i*241+85)%1500)+85,6+(i%3)*4,'rgba(255,232,200,.42)');}
  drawFourPointStar(g,W/2,146,24,t.accent);
 }else{
  g.save();g.translate(W/2,770);g.strokeStyle=t.border;
  for(const [r,a,d] of [[430,.28,[8,12]],[350,.34,[]],[260,.22,[14,10]]]){
   g.globalAlpha=a;g.lineWidth=2.5;g.setLineDash(d);g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
  }
  g.setLineDash([]);g.globalAlpha=.2;g.beginPath();g.moveTo(-460,0);g.lineTo(460,0);g.moveTo(0,-460);g.lineTo(0,460);g.stroke();
  g.globalAlpha=.9;g.fillStyle=t.accent;g.beginPath();g.arc(350,0,12,0,Math.PI*2);g.fill();
  g.restore();
  for(let i=0;i<48;i++){drawFourPointStar(g,((i*173+75)%1050)+75,((i*239+95)%1480)+95,(i%3)*3+5,`rgba(255,236,184,${0.18+(i%5)*0.11})`);}
  g.strokeStyle=t.border;g.lineWidth=6;
  const br=(x,y,dx,dy)=>{g.beginPath();g.moveTo(x,y+dy*96);g.lineTo(x,y);g.lineTo(x+dx*96,y);g.stroke();};
  br(58,58,1,1);br(W-58,58,-1,1);br(W-58,H-58,-1,-1);br(58,H-58,1,-1);
  g.globalAlpha=.42;g.lineWidth=2;g.strokeRect(84,84,W-168,H-168);g.globalAlpha=1;
  drawFourPointStar(g,W/2,146,24,t.border);
 }

 // Shared ceremonial typography tuned per theme
 g.fillStyle=t.border;g.textAlign='center';g.textBaseline='alphabetic';
 g.font='600 26px -apple-system,"PingFang SC",sans-serif';
 g.fillText(t.crest,W/2,248);
 g.font='700 60px -apple-system,"PingFang SC",sans-serif';
 g.fillStyle='#ffffff';
 g.fillText(t.heading,W/2,336);
 const toName=state.settings.recipient||'最爱的你';
 const fromName=state.settings.companion||'星伴';
 g.font='500 34px -apple-system,"PingFang SC",sans-serif';
 g.fillStyle=t.accent;g.fillText(`许愿人 · ${toName}`,W/2,408);

 // Rounded quote chamber with adaptive font sizing so wish text is never truncated
 const boxX=136,boxY=474,boxW=W-272,boxH=570;
 drawRoundedRect(g,boxX,boxY,boxW,boxH,32);
 g.fillStyle=t.id==='rose-dawn'?'rgba(255,235,242,0.11)':'rgba(255,255,255,0.08)';
 g.fill();
 g.strokeStyle=t.border;g.globalAlpha=.44;g.lineWidth=2.5;g.stroke();g.globalAlpha=1;

 const quoted=t.id==='rose-dawn'||t.id==='sakura-moon'?`“ ${v.text} ”`:`「${v.text}」`;
 let fontSize=52,lineH=82,lines=[];
 for(const size of [52,46,40,35,30,26]){
  fontSize=size;lineH=Math.round(size*1.55);
  g.font=`600 ${fontSize}px -apple-system,"PingFang SC",sans-serif`;
  lines=wrapCanvasLines(g,quoted,boxW-116);
  if(lines.length*lineH<=boxH-76)break;
 }
 g.fillStyle='#ffffff';g.textAlign='center';g.textBaseline='middle';
 const blockH=(lines.length-1)*lineH,firstY=boxY+boxH/2-blockH/2;
 lines.forEach((ln,idx)=>g.fillText(ln,W/2,firstY+idx*lineH));

 // Signature block with circular companion avatar (photo or illustrated)
 g.textBaseline='alphabetic';
 const signLine1=`专属兑现人：${fromName}`,signLine2=v.createdAt.slice(0,10);
 g.font='600 36px -apple-system,"PingFang SC",sans-serif';const w1=g.measureText(signLine1).width;
 g.font='400 26px -apple-system,"PingFang SC",sans-serif';const w2=g.measureText(signLine2).width;
 const avR=48,gap=28,textW=Math.max(w1,w2),totalSignW=avR*2+gap+textW;
 const signLeft=W/2-totalSignW/2,avCx=signLeft+avR,avCy=1192,textX=signLeft+avR*2+gap;
 drawVoucherAvatar(g,avCx,avCy,avR,t.border,photoImg);
 g.textAlign='left';
 g.fillStyle=t.accent;g.font='600 36px -apple-system,"PingFang SC",sans-serif';
 g.fillText(signLine1,textX,avCy-8);
 g.fillStyle='rgba(255,255,255,0.74)';g.font='400 26px -apple-system,"PingFang SC",sans-serif';
 g.fillText(signLine2,textX,avCy+34);

 // Theme wax/prism/gold seal circle
 g.save();
 const sealCy=1378;
 const sealFill=t.id==='rose-dawn'||t.id==='sakura-moon'?'#b83a5e':t.id==='amber-lantern'?'rgba(204,76,42,.55)':'rgba(255,255,255,0.14)';
 g.fillStyle=sealFill;g.beginPath();g.arc(W/2,sealCy,62,0,Math.PI*2);g.fill();
 g.strokeStyle=t.border;g.lineWidth=4;g.beginPath();g.arc(W/2,sealCy,62,0,Math.PI*2);g.stroke();
 g.lineWidth=1.8;g.globalAlpha=.65;g.beginPath();g.arc(W/2,sealCy,49,0,Math.PI*2);g.stroke();g.globalAlpha=1;
 g.fillStyle=t.id==='rose-dawn'||t.id==='sakura-moon'?'#ffe8f0':t.border;
 g.textAlign='center';g.textBaseline='middle';
 g.font='700 46px -apple-system,"PingFang SC",sans-serif';
 g.fillText(t.emblem,W/2,sealCy+2);
 g.restore();

 g.textAlign='center';g.textBaseline='alphabetic';
 g.fillStyle=t.border;g.font='700 30px -apple-system,"PingFang SC",sans-serif';
 g.fillText(v.fulfilled?'💛 心愿已甜蜜兑现':`${t.seal} · 凭此卡兑换`,W/2,1514);
 return canvas;
}

function openVoucherImagePreview(v,dataUrl){
 openModal('长按复制 / 保存心愿卡',`<div class="sg-poster-preview">
  <img class="sg-poster-img" src="${dataUrl}" alt="星光心愿凭证卡">
  <p class="sg-poster-tip">长按上方完整心愿卡，选择「拷贝」或「存储到“照片”」即可分享</p>
  ${button('返回凭证卡','open-voucher','secondary full-width',`data-id="${esc(v.id)}"`)}
 </div>`,'voucher-image');
}

async function copyVoucherImage(id,btn){
 const v=companionBox.wishes.find(w=>w.id===id);if(!v)return;
 triggerHaptic();
 const statusEl=modal.querySelector('[data-copy-status]');
 if(btn){
  clearTimeout(Number(btn.dataset.resetTimer)||0);
  btn.disabled=true;
  btn.classList.remove('is-copied');
  btn.classList.add('is-copying');
  btn.textContent='正在生成高清图片…';
 }
 if(statusEl){statusEl.textContent='';statusEl.classList.remove('is-visible');}
 let renderedCanvas=null;
 const blobPromise=(async()=>{
  renderedCanvas=await renderVoucherCanvas(v);
  if(!renderedCanvas)throw Error('Canvas unavailable');
  try{return dataUrlToBlob(renderedCanvas.toDataURL('image/png'));}catch{}
  const b=await new Promise(resolve=>renderedCanvas.toBlob(resolve,'image/png'));
  if(!b)throw Error('PNG export failed');
  return b;
 })();
 const copied=await copyImageBlobToClipboard({blobPromise,mimeType:'image/png'});
 if(copied){
  playGentleChime(4);setTimeout(()=>playGentleChime(6),95);
  triggerVoucherBurst(v.theme);
  if(btn&&btn.isConnected){
   btn.disabled=false;
   btn.classList.remove('is-copying');
   btn.classList.add('is-copied');
   btn.textContent='✓ 已复制高清图片，快去粘贴分享吧';
   const timer=setTimeout(()=>{
    if(btn.isConnected){btn.classList.remove('is-copied');btn.textContent='复制图片去分享';}
   },3200);
   btn.dataset.resetTimer=String(timer);
  }
  if(statusEl&&statusEl.isConnected){
   statusEl.textContent='✨ 完整高清心愿卡已存入剪贴板，直接粘贴即可分享';
   statusEl.classList.add('is-visible');
  }
  return;
 }
 if(btn&&btn.isConnected){
  btn.disabled=false;
  btn.classList.remove('is-copying','is-copied');
  btn.textContent='复制图片去分享';
 }
 try{await blobPromise;}catch{}
 if(renderedCanvas)openVoucherImagePreview(v,renderedCanvas.toDataURL('image/png'));
}

function starlightPostMarkup(){
 return `<div class="sg-post">
  <div class="sg-post-tabs" role="tablist">
   <button type="button" class="sg-post-tab" data-action="post-tab" data-tab="receive" aria-selected="${postTab==='receive'}">收下星光来信</button>
   <button type="button" class="sg-post-tab" data-action="post-tab" data-tab="compose" aria-selected="${postTab==='compose'}">制作投喂密令</button>
  </div>
  ${postTab==='receive'?`<form id="gift-receive-form" class="sg-post-pane">
   <label>粘贴微信收到的星光密令<textarea name="giftCode" rows="4" placeholder="支持直接粘贴整条微信消息（含 SG1:... 密令）" required></textarea></label>
   <button type="submit" class="button primary full-width">拆开星光来信</button>
  </form>${companionBox.customWhispers.length?`<div class="sg-whisper-box"><h4>已装入的专属悄悄话（${companionBox.customWhispers.length} 句）</h4><div class="sg-whisper-list">${companionBox.customWhispers.map((w,i)=>`<div class="sg-whisper-row"><span>${esc(w)}</span><button type="button" class="sg-anniv-del" data-action="delete-whisper" data-index="${i}" aria-label="删除悄悄话">✕</button></div>`).join('')}</div></div>`:''}`:lastGeneratedCode?`<div class="sg-post-pane sg-post-done">
   <div class="sg-letter-card">
    <div class="sg-letter-head"><span>✨ 新密令已生成</span><small>去微信粘贴发送给她</small></div>
    ${lastGeneratedSummary?`<p class="sg-pref-sub">${esc(lastGeneratedSummary)}</p>`:''}
    <textarea class="sg-code-output" readonly rows="4" aria-label="已生成的星光密令">${esc(lastGeneratedCode)}</textarea>
   </div>
   <div class="modal-actions">
    ${button('重新复制密令','copy-post-code','primary')}
    ${button('再写一封新密令','reset-post-compose','secondary')}
   </div>
  </div>`:`<form id="gift-compose-form" class="sg-post-pane">
   <div class="sg-pref-pills" aria-label="信封图标">${['💌','🌹','🎁','🧸','🍰','🌙'].map(ic=>`<button type="button" class="sg-pref-pill" data-action="pick-post-icon" data-icon="${ic}" aria-pressed="${postIcon===ic}">${ic}</button>`).join('')}</div>
   <label>新锦囊标题<input name="capsuleTitle" maxlength="40" placeholder="比如：周五下班拆开 / 想我的时候看"></label>
   <label>想对她说的悄悄话<textarea name="capsuleBody" rows="3" maxlength="500" placeholder="写一段装进锦囊的话…"></textarea></label>
   <label>新增日常戳一戳台词 <span>可选，每行一句</span><textarea name="whispers" rows="2" maxlength="400" placeholder="比如：今天漂亮老婆有没有按时吃饭呀？"></textarea></label>
   <div>
    <span class="sg-pref-sub">附赠星光积分红包（可用于兑换心愿卡）</span>
    <div class="sg-pref-pills">${[[0,'不附赠'],[50,'+50 ✦'],[100,'+100 ✦（1张卡）'],[200,'+200 ✦']].map(([val,lb])=>`<button type="button" class="sg-pref-pill" data-action="pick-post-bonus" data-bonus="${val}" aria-pressed="${postBonus===val}">${lb}</button>`).join('')}</div>
   </div>
   <button type="submit" class="button primary full-width">生成并复制微信密令</button>
  </form>`}
 </div>`;
}
function openStarlightPost(tab='receive'){postTab=tab;lastGeneratedCode='';lastGeneratedSummary='';postBonus=0;postIcon='💌';openModal('星光信箱',starlightPostMarkup(),'starlight-post');}

function themePreviewCard(mode){
 const resolved=resolvedTimeTheme(mode);
 const label={dawn:'清晨微光',day:'晴朗午后',dusk:'晚霞黄昏',night:'静谧星夜'}[resolved];
 return `<div class="sg-theme-preview sg-tp-${resolved}" data-theme-preview>
  <span class="sg-tp-orb" aria-hidden="true"></span>
  <span class="sg-tp-stars" aria-hidden="true">✦ · ✧ · ✦</span>
  <div class="sg-tp-hills" aria-hidden="true"></div>
  <div class="sg-tp-copy"><b>${label}</b><small>${mode==='auto'?'跟随你当前的晨昏自动变化':'已固定为此时段氛围'}</small></div>
 </div>`;
}

function prefPreviewLabel(kind){
 if(kind==='interaction')return prefs.interaction==='auto'?'▶ 随机预览':`▶ 预览「${SCENES[prefs.interaction]?.title||''}」`;
 return prefs.wishTheme==='auto'?'✦ 随机预览':`✦ 预览「${WISH_THEMES[prefs.wishTheme]?.label||''}」`;
}

function preferencesMarkup(){
 const interactionPills=[['auto','随机，不重复'],...SCENE_IDS.map(id=>[id,SCENES[id].title])];
 const wishPills=[['auto','随机，不重复'],...WISH_THEME_IDS.map(id=>[id,`${WISH_THEMES[id].icon} ${WISH_THEMES[id].label}`])];
 return `<div class="sg-prefs">
  <section class="sg-pref-section">
   <div class="sg-pref-head">
    <h3 class="sg-pref-title">打卡后的互动</h3>
    <button type="button" class="sg-pref-preview-btn" data-action="preview-pref-interaction">${prefPreviewLabel('interaction')}</button>
   </div>
   <div class="sg-pref-pills" role="group" aria-label="打卡后的互动">
    ${interactionPills.map(([val,label])=>`<button type="button" class="sg-pref-pill" data-action="pref-interaction" data-value="${val}" aria-pressed="${prefs.interaction===val}">${esc(label)}</button>`).join('')}
   </div>
  </section>
  <section class="sg-pref-section">
   <h3 class="sg-pref-title">花园时段</h3>
   <p class="sg-pref-sub">自动会跟着你的晨昏变化</p>
   ${themePreviewCard(prefs.theme)}
   <div class="sg-pref-pills" role="group" aria-label="花园时段">
    ${THEME_MODES.map(([val,label])=>`<button type="button" class="sg-pref-pill" data-action="pref-theme" data-value="${val}" aria-pressed="${prefs.theme===val}">${label}</button>`).join('')}
   </div>
  </section>
  <section class="sg-pref-section">
   <div class="sg-pref-head">
    <h3 class="sg-pref-title">心愿凭证卡</h3>
    <button type="button" class="sg-pref-preview-btn" data-action="preview-pref-wish">${prefPreviewLabel('wish')}</button>
   </div>
   <div class="sg-pref-pills" role="group" aria-label="心愿凭证卡">
    ${wishPills.map(([val,label])=>`<button type="button" class="sg-pref-pill" data-action="pref-wish-theme" data-value="${val}" aria-pressed="${prefs.wishTheme===val}">${esc(label)}</button>`).join('')}
   </div>
  </section>
  <section class="sg-pref-section sg-pref-switch-row">
   <div>
    <h3 class="sg-pref-title">互动音效</h3>
    <p class="sg-pref-sub">iPhone 静音时不会发声</p>
   </div>
   <div class="sg-sound-ctrl">
    <span class="sg-sound-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <button type="button" class="sg-pref-preview-btn" data-action="test-sound" ${prefs.sound?'':'hidden'}>♪ 试听</button>
    <button type="button" class="sg-switch" role="switch" aria-checked="${prefs.sound}" aria-label="互动音效" data-action="pref-sound"><span></span></button>
   </div>
  </section>
 </div>`;
}
function openPreferences(){returnToPrefs=false;openModal('设置',preferencesMarkup(),'preferences');}
function syncPreferencesUI(){
 modal.querySelectorAll('[data-action="pref-interaction"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===prefs.interaction)));
 modal.querySelectorAll('[data-action="pref-theme"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===prefs.theme)));
 modal.querySelectorAll('[data-action="pref-wish-theme"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===prefs.wishTheme)));
 const pi=modal.querySelector('[data-action="preview-pref-interaction"]');
 if(pi)pi.textContent=prefPreviewLabel('interaction');
 const pw=modal.querySelector('[data-action="preview-pref-wish"]');
 if(pw)pw.textContent=prefPreviewLabel('wish');
 const tp=modal.querySelector('[data-theme-preview]');
 if(tp){const wrap=document.createElement('div');wrap.innerHTML=themePreviewCard(prefs.theme);tp.replaceWith(wrap.firstElementChild);}
 const sw=modal.querySelector('[data-action="pref-sound"]');
 if(sw)sw.setAttribute('aria-checked',String(prefs.sound));
 const testBtn=modal.querySelector('[data-action="test-sound"]');
 if(testBtn)testBtn.hidden=!prefs.sound;
}

function manageTasks(){
 const visible=state.tasks.filter(t=>!t.deletedAt);
 openModal('清单管理',`<p class="field-help">归档或删除事项，已有足迹不会删除。</p>${visible.length?`<div class="managed-list">${visible.map(task=>`<div class="managed-task" data-task-id="${esc(task.id)}"><span><strong>${esc(task.title)}</strong><small>${scheduleName(task)} · ${task.startDate}${task.archived?' · 已归档':''}</small></span><div class="managed-task-actions">${button('编辑','edit-task','text',`data-id="${esc(task.id)}" data-return="manage" aria-label="编辑：${esc(task.title)}"`)}${button(task.archived?'恢复':'归档','archive-task','text',`data-id="${esc(task.id)}" data-archived="${task.archived?'false':'true'}" aria-label="${task.archived?'恢复':'归档'}：${esc(task.title)}"`)}${button('删除','confirm-delete-task','text danger',`data-id="${esc(task.id)}" data-return="manage" aria-label="删除：${esc(task.title)}"`)}</div></div>`).join('')}</div>`:'<p>清单里还没有事项。</p>'}${button('添加事项','new-task','primary full-width')}`,'manage');
}
function editTaskModal(id,origin='task-detail',date=activeDate()){
 const task=state.tasks.find(t=>t.id===id);if(!task||task.deletedAt){toast('这件事已删除或不存在。');return;}
 openModal('编辑事项',`<form id="edit-task-form" data-task-id="${esc(id)}" data-return="${esc(origin)}" data-date="${esc(date)}">
  <label>想做的事<input name="title" maxlength="60" value="${esc(task.title)}" required autofocus></label>
  <label>备注 <span>可选</span><input name="note" maxlength="300" value="${esc(task.note)}" placeholder="一句小提醒"></label>
  <label>开始日期<input type="date" name="startDate" value="${esc(task.schedule==='once'?(task.date||task.startDate):task.startDate)}" required></label>
  <fieldset class="repeat-options"><legend>重复</legend>${[['once','仅这一天'],['daily','每天'],['weekdays','周一至周五']].map(([value,label])=>`<label><input type="radio" name="schedule" value="${value}" ${task.schedule===value?'checked':''}><span>${label}</span></label>`).join('')}</fieldset>
  <div class="modal-actions">${button('取消',origin==='manage'?'manage-tasks':'task-detail','secondary',`data-id="${esc(id)}" data-date="${esc(date)}"`)}<button type="submit" class="button primary">保存修改</button></div>
 </form>`,'edit-task');
}
function taskDetails(id,date=activeDate()){const task=state.tasks.find(t=>t.id===id);if(!task||task.deletedAt)return;openModal('这一件小事',`<div class="entry-detail"><span class="eyebrow">${labelDate(date,true)}</span><h3>${esc(task.title)}</h3>${task.note?`<p>${esc(task.note)}</p>`:''}<p class="field-help">${scheduleName(task)} · ${task.startDate}</p>${button('完成这件事','check-in','primary full-width',`data-id="${esc(id)}" data-date="${date}"`)}${button('编辑事项','edit-task','secondary full-width',`data-id="${esc(id)}" data-return="task-detail" data-date="${date}"`)}${button('归档','archive-task','text full-width',`data-id="${esc(id)}" data-archived="true"`)}${button('删除','confirm-delete-task','text danger full-width',`data-id="${esc(id)}" data-return="task-detail" data-date="${date}"`)}</div>`,'task-detail');}
const deletionSnapshot=(s,id)=>JSON.stringify({task:s.tasks.find(t=>t.id===id),entries:s.entries.filter(e=>e.taskId===id)});
function confirmDeleteTask(el){
 const id=el.dataset.id,task=state.tasks.find(t=>t.id===id);if(!task||task.deletedAt){toast('这件事已删除或不存在。');return;}
 const count=state.entries.filter(e=>e.taskId===id).length;
 deleteCandidate={id,snapshot:deletionSnapshot(state,id),origin:el.dataset.return||'manage',date:el.dataset.date,entryId:el.dataset.entryId};
 openModal('删除这个事项？',`<div class="delete-task-summary"><h3>${esc(task.title)}</h3><p>${scheduleName(task)} · ${task.startDate}</p></div><p>${count?`已有的 <strong>${count} 条记录和 ${count} 步</strong>仍会保留。`:'不影响已有步数。'}</p><p class="field-help">删除后无法从清单恢复，仅想暂停可选择归档。</p><div class="modal-actions">${button('取消','cancel-delete-task','secondary','autofocus')}${button('确认删除','delete-task','danger')}</div>`,'delete-task');
}
function cancelDeleteTask(){const target=deleteCandidate;deleteCandidate=null;if(!target){closeModal();return;}if(target.origin==='entry'&&state.entries.some(e=>e.id===target.entryId))entryDetails(target.entryId);else if(target.origin==='task-detail'&&state.tasks.some(t=>t.id===target.id&&!t.deletedAt))taskDetails(target.id,target.date);else if(target.origin==='manage')manageTasks();else closeModal();}
async function applyTaskDeletion(el){
 const candidate=deleteCandidate,epoch=dialogEpoch;if(!candidate||mutationBusy)return;el.disabled=true;
 try{await commit(next=>{if(epoch!==dialogEpoch||!modal.open||dialogKind!=='delete-task')throw Error('删除已取消。');if(deletionSnapshot(next,candidate.id)!==candidate.snapshot)throw Error('这件事已在其他页面改变，请取消后重试。');deleteTask(next,candidate.id);});if(epoch===dialogEpoch){deleteCandidate=null;if(candidate.origin==='manage')manageTasks();else closeModal();}toast('事项已删除，足迹已保留。');}
 catch(e){if(epoch===dialogEpoch&&modal.open){el.disabled=false;modalError(e);}}
}

function annivRowHTML(item={title:'',date:''}){
 return `<div class="sg-anniv-row">
  <input type="text" name="annivTitle" maxlength="24" value="${esc(item.title||'')}" placeholder="如：结婚纪念日" aria-label="纪念日名称">
  <input type="text" name="annivDate" maxlength="12" value="${esc(item.date||'')}" placeholder="2022-05-20" aria-label="纪念日日期">
  <button type="button" class="sg-anniv-del" data-action="remove-anniv-row" aria-label="删除纪念日">✕</button>
 </div>`;
}

function personalize(){
 settingsSnapshot=structuredClone(state.settings);draftAvatar=structuredClone(state.settings.avatar||DEFAULT_AVATAR);draftShirt=state.settings.shirt;
 const list=companionBox.anniversaries.length?companionBox.anniversaries:[{title:'',date:''}];
 openModal('专属星伴',`<form id="settings-form">
  <div class="settings-preview" data-action="preview-burst">${companion({...state.settings,avatar:draftAvatar,shirt:draftShirt},'hug',{medallion:true})}</div>
  <div class="photo-actions"><label class="button secondary upload-label">选择本机照片<input id="companion-file" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"></label>${button('默认形象','avatar-default','text')}</div>
  <div id="photo-editor"></div>
  <label>你的称呼<input name="recipient" maxlength="30" value="${esc(state.settings.recipient)}" placeholder="想被怎样称呼"></label>
  <label>星伴名字<input name="companion" maxlength="30" value="${esc(state.settings.companion)}" placeholder="阿星"></label>
  <label>寄语<textarea name="dedication" maxlength="160" rows="2" placeholder="慢慢走，每一步都算数。">${esc(state.settings.dedication)}</textarea></label>
  <label class="color-label">主题色<input name="shirt" type="color" value="${esc(state.settings.shirt)}"></label>
  <div class="sg-swatches">${SWATCHES.map(hex=>`<button type="button" class="sg-swatch" data-action="pick-swatch" data-hex="${hex}" style="background:${hex}" aria-pressed="${state.settings.shirt.toLowerCase()===hex}" aria-label="主题色 ${hex}"></button>`).join('')}</div>
  <label>生日 <span>月-日</span><input name="birthday" value="${esc(state.settings.birthday)}" placeholder="例如 06-18 或 0618" maxlength="10"></label>
  <div class="sg-anniv-box">
   <div class="sg-pref-head"><span class="sg-anniv-label">纪念日 <span>可设多个，当天随机 3D 庆典</span></span><button type="button" class="sg-pref-preview-btn" data-action="add-anniv-row">+ 添加</button></div>
   <div class="sg-anniv-list" data-anniv-list>${list.map(annivRowHTML).join('')}</div>
  </div>
  <button type="submit" class="button primary full-width">保存</button>
 </form>`,'personalize');
}
function stopPhoto(){photoGeneration++;photoController?.abort();photoController=null;photoCleanup?.();photoCleanup=null;}
function updatePhotoPreview(){
 const preview=modal.querySelector('.settings-preview');
 if(preview)preview.innerHTML=companion({...state.settings,avatar:draftAvatar,shirt:draftShirt},'hug',{medallion:true});
 modal.querySelectorAll('.sg-swatch').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hex===draftShirt.toLowerCase())));
}
async function selectPhoto(file){if(!file)return;stopPhoto();const generation=photoGeneration,controller=photoController=new AbortController(),form=modal.querySelector('#settings-form'),submit=form?.querySelector('[type="submit"]');if(!form)return;submit.disabled=true;modal.querySelector('.modal-error').textContent='';try{const source=await openCompanionPhoto(file,{signal:controller.signal});if(generation!==photoGeneration||!modal.open||dialogKind!=='personalize'){source.dispose();return;}photoCleanup=mountPhotoCrop($('#photo-editor'),source,{onUse:data=>{draftAvatar={type:'photo',dataUrl:data};stopPhoto();updatePhotoPreview();submit.disabled=false;focusControl($('#companion-file'));},onCancel:()=>{stopPhoto();submit.disabled=false;focusControl($('#companion-file'));},onError:modalError});}catch(e){if(generation===photoGeneration&&!controller.signal.aborted){submit.disabled=false;modalError(e);}}}

function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function exportBackup(){
 const date=localDate();
 const blob=new Blob([JSON.stringify(safetyData(),null,2)],{type:'application/json'});
 const res=await shareOrDownloadFile({
  blob,
  filename:safeAsciiFilename('star-garden-backup',date,'json'),
  mimeType:'application/json',
  alternateFilename:safeAsciiFilename('star-garden-backup',date,'json.txt'),
  alternateMimeType:'text/plain',
  fallbackDownload:downloadBlob
 });
 if(res.method==='share')toast('备份已交给系统分享，可发微信或存入“文件” ✨');
 else if(res.method==='download')toast('备份文件已导出。');
}
function safetyData(){
 const keys=[STORAGE_KEY,BACKUP_KEY,LEGACY_KEY,LEGACY_BACKUP,'starwish-garden:last-deleted:v1',MIGRATION_KEY,COMPANION_KEY,COMPANION_BACKUP_KEY,PREFS_KEY],raw={};
 for(const key of keys){const value=localStorage.getItem(key);if(value!==null)raw[key]=value;}
 if(raw[STORAGE_KEY]){try{raw[STORAGE_KEY]=JSON.stringify(validateState(JSON.parse(raw[STORAGE_KEY])));}catch{}}
 if(raw[STORAGE_KEY]===undefined&&raw[LEGACY_KEY]===undefined)raw[STORAGE_KEY]=JSON.stringify(state);
 const result={app:'starwish-garden-safety',formatVersion:1,exportedAt:new Date().toISOString(),raw};
 if(new TextEncoder().encode(JSON.stringify(result,null,2)).length>MAX_BACKUP_BYTES)throw Error('备份超过 32 MiB 上限，未导出不完整文件。');
 return result;
}
function backup(){openModal('数据与备份',`<p>包含旅途、照片与历史记录；文件未加密，换设备前请先导出备份。</p><div class="backup-actions">${button('导出备份','export','primary full-width')}<label class="file-import">${icon('upload')}<span>导入备份</span><input type="file" id="import-file" accept="application/json,.json,.txt,text/plain" aria-label="导入备份"></label></div>`,'backup');}
function previewImport(candidate,expected,source='JSON 备份'){importCandidate=candidate;importExpected=expected;const s=stats(candidate);openModal('确认恢复？',`<p>来自${esc(source)}：<strong>${candidate.tasks.length} 个事项、${s.total} 步、${s.days} 天</strong>。</p><p class="field-help">确认后当前旅途会自动留存一份副本，旧版记录不会覆盖。</p><div class="modal-actions">${button('取消','backup','secondary')}${button('确认恢复','confirm-import','primary')}</div>`,'import');}
async function readBackup(file){if(!file)return;const epoch=dialogEpoch;try{if(file.size>MAX_BACKUP_BYTES)throw Error('备份文件超过 32 MiB。');const expected=localStorage.getItem(STORAGE_KEY),text=await file.text();let candidate,compRaw=null,source='JSON 备份';const parsed=JSON.parse(text);if(parsed.app==='starwish-garden-safety'){source='综合备份';if(parsed.formatVersion!==1||!parsed.raw||typeof parsed.raw!=='object')throw Error('备份格式不正确。');const growth=parsed.raw[STORAGE_KEY],old=parsed.raw[LEGACY_KEY];candidate=growth?validateState(JSON.parse(growth)):old?migrateV1(JSON.parse(old)):null;if(typeof parsed.raw[COMPANION_KEY]==='string')compRaw=JSON.stringify(validateCompanionState(JSON.parse(parsed.raw[COMPANION_KEY])));if(!candidate)throw Error('这份备份没有可导入的记录。');}else candidate=parseBackup(text);if(epoch!==dialogEpoch||!modal.open||dialogKind!=='backup')return;importCompanionRaw=compRaw;previewImport(candidate,expected,source);}catch(e){modalError(e);}}
async function restore(){
 if(!importCandidate||mutationBusy)return;
 const candidate=validateState(importCandidate),compRaw=importCompanionRaw,expected=importExpected,epoch=dialogEpoch;mutationBusy=true;
 try{
  const restored=await safeLock(()=>{
   if(epoch!==dialogEpoch||!modal.open||dialogKind!=='import')return false;
   const current=localStorage.getItem(STORAGE_KEY);if(current!==expected)throw Error('预览期间记录已在其他页面改变，请重新选择备份。');
   const oldBackup=localStorage.getItem(BACKUP_KEY),oldComp=localStorage.getItem(COMPANION_KEY),oldCompBackup=localStorage.getItem(COMPANION_BACKUP_KEY);
   try{
    if(current!==null)localStorage.setItem(BACKUP_KEY,current);
    if(compRaw!==null&&oldComp!==null)localStorage.setItem(COMPANION_BACKUP_KEY,oldComp);
    candidate.updatedAt=new Date().toISOString();validateState(candidate);localStorage.setItem(STORAGE_KEY,JSON.stringify(candidate));
    if(compRaw!==null){companionBox=validateCompanionState(JSON.parse(compRaw));localStorage.setItem(COMPANION_KEY,compRaw);}
   }
   catch(e){
    try{if(oldBackup===null)localStorage.removeItem(BACKUP_KEY);else localStorage.setItem(BACKUP_KEY,oldBackup);}catch{}
    try{if(oldCompBackup===null)localStorage.removeItem(COMPANION_BACKUP_KEY);else localStorage.setItem(COMPANION_BACKUP_KEY,oldCompBackup);}catch{}
    throw e;
   }
   state=candidate;storageError='';return true;
  });
  if(!restored)return;importCompanionRaw=null;if(epoch===dialogEpoch)closeModal();render();toast('旅途已恢复。');
 }finally{mutationBusy=false;}
}

let migrationSource=null;
function firstMigrationPrompt(){if(!needsMigration())return;try{localStorage.setItem('starwish-garden:growth:migration-prompt:v1','seen');}catch{}migration();}
function migration(){
 migrationSource=null;
 try{
  const raw=localStorage.getItem(LEGACY_KEY),legacy=validateLegacy(JSON.parse(raw));
  if(localStorage.getItem(STORAGE_KEY)!==null){openModal('旧版记录已保留',`<p>已有新版旅途，两份数据均保留，可一并导出备份。</p>${button('返回数据与备份','backup','primary full-width')}`,'migrate');return;}
  migrationSource=raw;const total=legacy.wishes.reduce((n,w)=>n+w.entries.length,0);
  openModal('迁入旧版足迹',`<div class="migration-summary"><span>${icon('leaf')}</span><strong>${total} 次努力 → ${total} 步</strong></div><p>发现 ${legacy.wishes.length} 个旧版愿望，确认后迁入且保留原文。</p><div class="modal-actions">${button('暂不','close','secondary')}${button('确认迁移','confirm-migration','primary')}</div>`,'migrate');
 }catch{openModal('旧版记录无法读取',`<p>原始内容已保留，请先导出备份。</p>${button('知道了','close','primary full-width')}`,'migrate');}
}
async function migrate(){
 if(mutationBusy)throw Error('正在保存，请稍等。');if(migrationSource===null)throw Error('请重新打开迁移。');
 const expected=migrationSource,epoch=dialogEpoch;mutationBusy=true;
 try{
  const migrated=await safeLock(()=>{
   if(epoch!==dialogEpoch||!modal.open||dialogKind!=='migrate')return false;
   const raw=localStorage.getItem(LEGACY_KEY);if(raw!==expected)throw Error('旧版记录已改变，请先导出备份。');
   if(localStorage.getItem(STORAGE_KEY)!==null)throw Error('已有新版旅途，未覆盖任何记录。');
   const candidate=migrateV1(JSON.parse(raw)),serialized=JSON.stringify(candidate);
   if(localStorage.getItem(MIGRATION_KEY)===null)localStorage.setItem(MIGRATION_KEY,raw);
   localStorage.setItem(STORAGE_KEY,serialized);state=candidate;storageError='';return true;
  });
  if(!migrated)return;migrationSource=null;if(epoch===dialogEpoch)closeModal();render();toast('旧版记录已迁入。');
 }finally{mutationBusy=false;}
}

function updates(){navigate('settings');focusControl($('[data-update-actions] button'));}
function setUpdateMarkup(node,html){if(node&&node.innerHTML!==html)node.innerHTML=html;}
function renderUpdateStatus(){
 if(!updateStatus.available)updateDeferred=false;
 const available=updateStatus.available,busy=updateStatus.applying;
 setUpdateMarkup($('[data-update-entry]'),available?button('有更新','updates','update-entry','data-focus-key="update-entry" aria-label="有新版本"'):'');
 const dot=$('[data-update-dot]');if(dot)dot.hidden=!available;
 setUpdateMarkup($('[data-update-notice]'),available&&!updateDeferred?`<section class="update-banner" aria-label="版本更新"><span class="update-banner-icon" aria-hidden="true">${icon('spark')}</span><div class="update-banner-copy"><strong>${busy?'正在更新…':'有新版本'}</strong><p>记录会保留。</p>${updateStatus.error?`<p class="update-banner-error">${esc(updateStatus.error)}</p>`:''}</div><div class="update-banner-actions">${button(busy?'更新中…':'立即更新','apply-update','primary',busy?'disabled':'data-focus-key="update-now"')}${button('稍后','defer-update','text',busy?'disabled':'data-focus-key="update-later"')}</div></section>`:!navigator.onLine?'<p class="offline-note">离线模式</p>':'');
 const node=app.querySelector('[data-update-status]');if(!node)return;
 node.textContent=updateStatus.error||(!updateStatus.supported?'当前浏览器暂不支持检查更新。':busy?'正在切换新版…':updateStatus.checking?'正在检查更新…':available?'新版本已就绪。':updateStatus.checked?`已是最新版 ${APP_VERSION}`:'');
 const check=app.querySelector('[data-update-actions] [data-action="check-update"]'),apply=app.querySelector('[data-update-actions] [data-action="apply-update"]');
 if(check)check.setAttribute('aria-disabled',String(Boolean(updateStatus.checking||busy)));
 if(apply){apply.hidden=!available;apply.disabled=Boolean(busy);apply.textContent=busy?'更新中…':'更新到最新版';}
}
function applyUpdate(){if(!safeToUpdate()){toast('请先保存或关闭当前编辑。');return;}updater.apply();}
function safeToUpdate(){return !mutationBusy&&!modal.open;}
function deferUpdate(){updateDeferred=true;renderUpdateStatus();focusControl($('[data-update-entry] button'));}

const actions={
 close:()=>closeModal(),nav:el=>navigate(el.dataset.view),
 'tap-companion':burstCompanionBadge,
 'toggle-resonance':()=>{resonating=!resonating;playGentleChime(resonating?2:4);render();},
 'preview-burst':()=>{const m=modal.querySelector('.sg-medallion');if(m){m.classList.remove('is-burst');void m.offsetWidth;m.classList.add('is-burst');playGentleChime(5);}},
 'pick-swatch':el=>{draftShirt=el.dataset.hex;const input=modal.querySelector('input[name="shirt"]');if(input)input.value=draftShirt;updatePhotoPreview();},
 'month-prev':()=>setMonth(shiftMonth(visibleMonth,-1)),'month-next':()=>setMonth(shiftMonth(visibleMonth,1)),'week-prev':()=>setWeek(-1),'week-next':()=>setWeek(1),'calendar-toggle':()=>setCalendarExpanded(!calendarExpanded),'choose-date':el=>setDate(el.dataset.date),
 'new-task':newTask,'quick-task':async el=>{try{await commit(next=>addTask(next,{title:el.dataset.title,schedule:'once',startDate:localDate(),date:localDate()}));toast('已放进今天。');}catch(e){toast(errorText(e));}},
 'check-in':el=>completeTask(el.dataset.id,el.dataset.date),'task-detail':el=>taskDetails(el.dataset.id,el.dataset.date),entry:el=>entryDetails(el.dataset.id),replay:el=>showInteraction(el.dataset.id,true),'confirm-undo':el=>confirmUndo(el.dataset.id),undo:async el=>{try{await commit(next=>undoEntry(next,el.dataset.id));closeModal();toast('已撤销这一步。');}catch(e){modalError(e);}},
 personalize,preferences:openPreferences,
 'pick-mood':el=>{
  const m=MOOD_OPTIONS.find(x=>x.id===el.dataset.mood);if(!m)return;
  triggerHaptic();
  const today=localDate(),same=companionBox.moodDate===today&&companionBox.moodId===m.id;
  saveCompanion({...companionBox,moodDate:same?'':today,moodId:same?'':m.id});
  render();
  if(!same){typeBubble(m.reply);playMoodVFX(m.id);}
  else playGentleChime(2);
 },
 'open-capsules':()=>openCapsules(),
 'read-capsule':el=>{triggerHaptic();playGentleChime(4);openCapsules(el.dataset.id);},
 'delete-capsule':el=>{try{saveCompanion(deleteCustomCapsule(companionBox,el.dataset.id));render();openCapsules();toast('已删除这封来信。');}catch(e){modalError(e);}},
 'delete-whisper':el=>{try{saveCompanion(deleteCustomWhisper(companionBox,Number(el.dataset.index)));modal.querySelector('.modal-body').innerHTML=starlightPostMarkup();toast('已删除这句悄悄话。');}catch(e){modalError(e);}},
 'entry-sticker':el=>{const ta=modal.querySelector('#entry-note-form textarea');if(!ta)return;const s=el.dataset.sticker||'';if(s&&ta.value.length+s.length+1<=300){ta.value=ta.value?`${ta.value} ${s}`:s;ta.focus();}},
 'edit-task':el=>editTaskModal(el.dataset.id,el.dataset.return||'task-detail',el.dataset.date||activeDate()),
 'special-celebration':el=>showSpecialCelebration(el.dataset.title||''),
 'add-anniv-row':()=>{
  const list=modal.querySelector('[data-anniv-list]');if(!list)return;
  if(list.children.length>=20){toast('最多可添加 20 个纪念日。');return;}
  list.insertAdjacentHTML('beforeend',annivRowHTML());
  list.lastElementChild?.querySelector('input')?.focus();
 },
 'remove-anniv-row':el=>{
  const row=el.closest('.sg-anniv-row'),list=row?.parentElement;if(!row||!list)return;
  if(list.children.length>1)row.remove();
  else row.querySelectorAll('input').forEach(i=>i.value='');
 },
 'wish-house':openWishHouse,
 'open-voucher':el=>openWishVoucher(el.dataset.id),
 'spark-voucher':el=>{triggerHaptic();triggerVoucherBurst(el.dataset.theme);},
 'copy-voucher-img':el=>copyVoucherImage(el.dataset.id,el),
 'toggle-voucher':el=>{try{const {state:next,voucher}=toggleWishFulfilled(companionBox,el.dataset.id);saveCompanion(next);playGentleChime(5);openWishVoucher(voucher.id);render();}catch(e){modalError(e);}},
 'starlight-post':()=>openStarlightPost('receive'),
 'post-tab':el=>{postTab=el.dataset.tab==='compose'?'compose':'receive';lastGeneratedCode='';lastGeneratedSummary='';postBonus=0;postIcon='💌';modal.querySelector('.modal-body').innerHTML=starlightPostMarkup();},
 'reset-post-compose':()=>{lastGeneratedCode='';lastGeneratedSummary='';postBonus=0;postIcon='💌';modal.querySelector('.modal-body').innerHTML=starlightPostMarkup();},
 'copy-post-code':async()=>{if(!lastGeneratedCode)return;try{await navigator.clipboard?.writeText(lastGeneratedCode);toast('已复制微信密令！');}catch{const ta=modal.querySelector('.sg-code-output');ta?.focus();ta?.select();toast('请长按或全选复制上方密令。');}},
 'pick-post-icon':el=>{postIcon=el.dataset.icon||'💌';modal.querySelectorAll('[data-action="pick-post-icon"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.icon===postIcon)));},
 'pick-post-bonus':el=>{postBonus=Number(el.dataset.bonus)||0;modal.querySelectorAll('[data-action="pick-post-bonus"]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.bonus)===postBonus)));},
 'pref-interaction':el=>{const v=el.dataset.value;if(v==='auto'||SCENE_IDS.includes(v)){triggerHaptic();savePrefs({interaction:v});syncPreferencesUI();}},
 'preview-pref-interaction':()=>{triggerHaptic();openInteractionPreview(prefs.interaction==='auto'?null:prefs.interaction);},
 'pref-theme':el=>{const v=el.dataset.value;if(Object.hasOwn(THEME_LABELS,v)){triggerHaptic();savePrefs({theme:v});syncPreferencesUI();}},
 'pref-wish-theme':el=>{const v=el.dataset.value;if(v==='auto'||WISH_THEME_IDS.includes(v)){triggerHaptic();savePrefs({wishTheme:v});syncPreferencesUI();}},
 'preview-pref-wish':()=>{triggerHaptic();openWishPreview(prefs.wishTheme==='auto'?null:prefs.wishTheme);},
 'pref-sound':()=>{triggerHaptic();savePrefs({sound:!prefs.sound});syncPreferencesUI();if(prefs.sound)playSoundShowcase();},
 'test-sound':()=>{triggerHaptic();playSoundShowcase();},
 'avatar-default':()=>{stopPhoto();draftAvatar=structuredClone(DEFAULT_AVATAR);updatePhotoPreview();const submit=modal.querySelector('[type="submit"]');if(submit)submit.disabled=false;},
 'manage-tasks':manageTasks,'confirm-delete-task':confirmDeleteTask,'cancel-delete-task':cancelDeleteTask,'delete-task':applyTaskDeletion,'archive-task':async el=>{const epoch=dialogEpoch;try{await commit(next=>archiveTask(next,el.dataset.id,el.dataset.archived==='true'));if(epoch===dialogEpoch&&modal.open)manageTasks();}catch(e){modalError(e);}},
 backup,export:async()=>{try{await exportBackup();}catch(e){modalError(e);}},'confirm-import':async()=>{try{await restore();}catch(e){modalError(e);}},
 'confirm-migration':async()=>{try{await migrate();}catch(e){modalError(e);}},updates,'check-update':()=>{if(!updateStatus.checking&&!updateStatus.applying)void updater.check();},'apply-update':applyUpdate,'defer-update':deferUpdate,skip:()=>$('#main').focus()
};

document.addEventListener('click',event=>{const target=event.target.closest('[data-action]');if(!target||target.disabled)return;const action=actions[target.dataset.action];if(action){event.preventDefault();if(app.contains(target))lastPageTrigger=rememberFocus(target);void action(target);}});
document.addEventListener('submit',async event=>{
 const form=event.target;
 if(!['task-form','edit-task-form','entry-note-form','settings-form','wish-form','gift-receive-form','gift-compose-form'].includes(form.id))return;
 event.preventDefault();
 const submit=form.querySelector('[type="submit"]');
 if(submit?.disabled)return;
 if(submit)submit.disabled=true;
 const data=new FormData(form),epoch=dialogEpoch;
 try{
  if(form.id==='task-form'){
   await commit(next=>addTask(next,{title:data.get('title'),note:data.get('note'),schedule:data.get('schedule'),startDate:data.get('startDate'),date:data.get('startDate')}));
   if(epoch===dialogEpoch)closeModal();toast('已放进清单。');
  }else if(form.id==='edit-task-form'){
   const taskId=form.dataset.taskId,origin=form.dataset.return||'task-detail',d=form.dataset.date||activeDate();
   await commit(next=>updateTask(next,taskId,{title:data.get('title'),note:data.get('note'),schedule:data.get('schedule'),startDate:data.get('startDate'),date:data.get('startDate')}));
   if(epoch===dialogEpoch){if(origin==='manage')manageTasks();else closeModal();}
   toast('事项已更新。');
  }else if(form.id==='entry-note-form'){
   const entryId=form.dataset.entryId;
   await commit(next=>updateEntryNote(next,entryId,data.get('entryNote')||''));
   if(epoch===dialogEpoch)entryDetails(entryId);
   toast('心情小记已保存。');
  }else if(form.id==='wish-form'){
   const total=stats(state,localDate()).total;
   let chosenTheme=prefs.wishTheme==='auto'?null:prefs.wishTheme,nextWishBag=null;
   if(!chosenTheme){
    const draw=drawFromShuffleBag(prefs.wishBag,WISH_THEME_IDS,companionBox.wishes[0]?.theme||null,cryptoRandom);
    chosenTheme=draw.picked;nextWishBag=draw.bag;
   }
   const {state:nextComp,voucher}=redeemWishCard(companionBox,{text:data.get('wishText'),theme:chosenTheme},total,new Date().toISOString(),cryptoRandom);
   saveCompanion(nextComp);if(nextWishBag!==null)savePrefs({wishBag:nextWishBag});triggerHaptic();render();
   if(epoch===dialogEpoch)openWishVoucher(voucher.id);
   toast(`✨ 抽中限定卡「${WISH_THEMES[voucher.theme]?.label||'星光心愿卡'}」，快去分享吧！`);
  }else if(form.id==='gift-receive-form'){
   const {state:nextComp,gift,addedBonus,alreadyClaimed,isNewCapsule}=applyStarlightGift(companionBox,data.get('giftCode'),new Date().toISOString());
   saveCompanion(nextComp);triggerHaptic();playGentleChime(5);render();
   const parts=[];
   if(gift.capsule)parts.push(isNewCapsule?`新增锦囊「${gift.capsule.title}」`:`打开锦囊「${gift.capsule.title}」`);
   if(gift.whispers.length)parts.push(`装入 ${gift.whispers.length} 句悄悄话`);
   if(addedBonus>0)parts.push(`获得 +${addedBonus} 星光`);
   else if(gift.bonusLumens>0&&alreadyClaimed)parts.push('红包已领过');
   openCapsules(gift.capsule.id);
   toast(`💌 ${parts.join(' · ')}`);
  }else if(form.id==='gift-compose-form'){
   const title=(data.get('capsuleTitle')||'').trim(),body=(data.get('capsuleBody')||'').trim(),whispers=(data.get('whispers')||'').trim();
   const code=encodeStarlightGift({capsuleTitle:title,capsuleBody:body,capsuleIcon:postIcon,whispers,bonusLumens:postBonus});
   const msg=`给你寄了一封星光来信 ✨ 复制整条消息打开星愿花园「星伴 → 星光信箱」拆开吧：\n${code}`;
   const sum=[];
   sum.push(`${postIcon} 锦囊「${title||(postBonus&&!body?'星光红包来信':'专属来信')}」`);
   if(whispers)sum.push(`${whispers.split('\n').filter(x=>x.trim()).length} 句悄悄话`);
   if(postBonus)sum.push(`+${postBonus} ✦ 星光`);
   lastGeneratedCode=msg;lastGeneratedSummary=sum.join(' · ');
   try{await navigator.clipboard?.writeText(msg);toast('已复制星光密令，直接去微信粘贴发送吧！');}catch{toast('已生成星光密令，请点击下方复制。');}
   modal.querySelector('.modal-body').innerHTML=starlightPostMarkup();
  }else{
   const pad2=n=>String(n).padStart(2,'0');
   const parseMD=raw=>{
    const s=raw.trim();if(!s)return '';
    if(/^\d{4}$/.test(s))return `${s.slice(0,2)}-${s.slice(2)}`;
    const m=/^(\d{1,2})\s*[-/.月]\s*(\d{1,2})日?$/.exec(s);
    return m?`${pad2(m[1])}-${pad2(m[2])}`:s;
   };
   const parseAnniv=raw=>{
    const s=raw.trim();if(!s)return '';
    if(/^\d{8}$/.test(s))return `${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6)}`;
    const ymd=/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})日?$/.exec(s);
    if(ymd)return `${ymd[1]}-${pad2(ymd[2])}-${pad2(ymd[3])}`;
    return parseMD(s);
   };
   const birthday=parseMD(data.get('birthday')||'');
   if(birthday&&(!/^\d{2}-\d{2}$/.test(birthday)||localDate(new Date('2024-'+birthday+'T12:00:00'))!=='2024-'+birthday))throw Error('生日请填写有效月-日，例如 06-18 或 0618。');
   const titles=data.getAll('annivTitle'),dates=data.getAll('annivDate'),anniversaries=[];
   for(let i=0;i<Math.max(titles.length,dates.length);i++){
    const t=(titles[i]||'').trim(),d=parseAnniv(dates[i]||'');
    if(!t&&!d)continue;
    if(!d||(!(/^\d{4}-\d{2}-\d{2}$/.test(d)&&isDate(d))&&!(/^\d{2}-\d{2}$/.test(d)&&isDate('2024-'+d)))){
     throw Error(`第 ${i+1} 个纪念日日期无效，请填写如 2022-05-20、20220520 或 05-20。`);
    }
    anniversaries.push({id:`anniv-${i+1}-${d.replaceAll('-','')}`,title:t||'纪念日',date:d});
   }
   const savedAvatar=structuredClone(draftAvatar);
   await commit(next=>{if(JSON.stringify(next.settings)!==JSON.stringify(settingsSnapshot))throw Error('设置已在其他页面改变，请重新打开。');Object.assign(next.settings,{companionConfigured:true,recipient:data.get('recipient').trim(),companion:data.get('companion').trim()||'星伴',dedication:data.get('dedication').trim(),birthday,shirt:data.get('shirt'),avatar:savedAvatar});});
   saveCompanion({...companionBox,anniversary:anniversaries[0]?.date||'',anniversaries});
   render();
   if(epoch===dialogEpoch)closeModal();toast('已保存。');
  }
 }catch(e){if(submit)submit.disabled=false;modalError(e);}
});
document.addEventListener('change',event=>{if(event.target.id==='import-file')void readBackup(event.target.files[0]);if(event.target.id==='companion-file')void selectPhoto(event.target.files[0]);});
document.addEventListener('input',event=>{
 if(event.target.name==='shirt'){draftShirt=event.target.value;updatePhotoPreview();}
 else if(event.target.name==='birthday'&&/^\d{4}$/.test(event.target.value.trim())){event.target.value=`${event.target.value.trim().slice(0,2)}-${event.target.value.trim().slice(2)}`;}
 else if(event.target.name==='annivDate'){
  const v=event.target.value.trim();
  if(/^\d{8}$/.test(v))event.target.value=`${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6)}`;
 }
});
document.addEventListener('pointerdown',()=>{inputMethod='pointer';},{capture:true});
document.addEventListener('keydown',event=>{if(!['Shift','Control','Alt','Meta'].includes(event.key)){inputMethod='keyboard';document.querySelectorAll('[data-pointer-focus]').forEach(el=>delete el.dataset.pointerFocus);}});

let calendarGesture=null,suppressCalendarClickUntil=0;
document.addEventListener('pointerdown',event=>{
 if(!event.isPrimary){if(calendarGesture)calendarGesture.cancelled=true;return;}
 const target=event.target.closest?.('.calendar-toggle,.calendar-day');
 suppressCalendarClickUntil=0;
 if(!target||modal.open||event.button!==0)return;
 calendarGesture={id:event.pointerId,target,x:event.clientX,y:event.clientY,dx:0,dy:0,moved:false,handle:target.matches('.calendar-toggle')};
 if(calendarGesture.handle)target.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove',event=>{
 const g=calendarGesture;if(!g||g.id!==event.pointerId)return;
 g.dx=event.clientX-g.x;g.dy=event.clientY-g.y;g.moved ||= Math.hypot(g.dx,g.dy)>8;
});
function finishCalendarGesture(event,cancelled=false){
 const g=calendarGesture;if(!g||g.id!==event.pointerId)return;
 calendarGesture=null;
 if(g.moved||cancelled||g.cancelled)suppressCalendarClickUntil=performance.now()+700;
 if(cancelled||g.cancelled||!g.handle||!g.target.isConnected||Math.abs(g.dy)<36||Math.abs(g.dy)<Math.abs(g.dx)*1.2)return;
 setCalendarExpanded(g.dy>0);
}
document.addEventListener('pointerup',event=>finishCalendarGesture(event));
document.addEventListener('pointercancel',event=>finishCalendarGesture(event,true));
document.addEventListener('click',event=>{
 if(event.detail!==0&&performance.now()<suppressCalendarClickUntil&&event.target.closest?.('.journey-calendar')){event.preventDefault();event.stopImmediatePropagation();}
},{capture:true});
document.addEventListener('keydown',event=>{
 const el=event.target.closest?.('.calendar-day');if(!el||modal.open||event.altKey||event.ctrlKey||event.metaKey)return;
 const current=el.dataset.date,weekday=(new Date(current+'T12:00:00Z').getUTCDay()+6)%7;
 const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-weekday,End:6-weekday}[event.key];
 let date;
 if(delta!==undefined)date=shiftDate(current,delta);
 else if(['PageUp','PageDown'].includes(event.key)){
  const month=shiftMonth(current.slice(0,7),event.key==='PageUp'?-1:1);
  if(month){const dates=monthDates(month).filter(Boolean);date=dates[Math.min(Number(current.slice(8)),dates.length)-1];}
 }else return;
 event.preventDefault();if(!date||date<CALENDAR_MIN||date>localDate())return;
 if(!app.querySelector(`[data-focus-key="calendar-${date}"]`)){weekAnchor=date;visibleMonth=date.slice(0,7);render();}
 const target=app.querySelector(`[data-focus-key="calendar-${date}"]`);focusControl(target);target?.scrollIntoView({block:'nearest'});
});
document.addEventListener('focusout',event=>{if(event.target.dataset)delete event.target.dataset.pointerFocus;});
modal.addEventListener('cancel',event=>{event.preventDefault();closeModal();});
window.addEventListener('popstate',()=>{if(suppressPop){suppressPop=false;if(history.state?.growthDialog&&!modal.open)history.replaceState(null,'',location.href);return;}if(modal.open)closeModal(true);if(history.state?.growthDialog)history.replaceState(null,'',location.href);parseRoute();render();});
window.addEventListener('storage',event=>{if([STORAGE_KEY,LEGACY_KEY,COMPANION_KEY].includes(event.key)){load();render();if(modal.open&&dialogKind==='interaction'){const id=modal.querySelector('[data-growth-entry]')?.dataset.growthEntry;if(id&&!state.entries.some(e=>e.id===id))closeModal();}toast('已同步其他页面的记录。');}});
function refreshDay(){const today=localDate();if(today!==dayWhenOpened){dayWhenOpened=today;render();}}
function resumeHome(){applyTimeTheme();const changed=syncHomeCompanion();if(!document.hidden){if(changed)renderHomeGreeting();refreshDay();}}
document.addEventListener('visibilitychange',resumeHome);window.addEventListener('pagehide',()=>syncHomeCompanion(false));window.addEventListener('pageshow',resumeHome);window.addEventListener('online',render);window.addEventListener('offline',render);
setInterval(()=>{if(!document.hidden){applyTimeTheme();refreshDay();}},60000);
parseRoute();render();updater=createUpdater({onChange:status=>{updateStatus=status;renderUpdateStatus();},canReload:safeToUpdate});void updater.start();firstMigrationPrompt();
