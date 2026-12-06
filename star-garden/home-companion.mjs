export function gardenTitle(settings){
 const recipient=settings.recipient.trim();
 return recipient?`${recipient}的星愿花园`:'星愿花园';
}

// A greeting belongs to a home visit, never to a render or a saved check-in.
export const HOME_RETURN_DELAY=30_000;
export const HOME_ENCOURAGEMENTS=Object.freeze([
 {id:'small-step',text:'一小步也很好，今天我们慢慢来。'},
 {id:'own-pace',text:'不用赶路，照着自己的节奏往前走。'},
 {id:'begin',text:'先做一件小事，美好会慢慢靠近。'},
 {id:'ordinary',text:'平凡的一天，也能长出小小的光。'},
 {id:'rest',text:'累了就歇一歇，我陪你慢慢走。'},
 {id:'try',text:'不必一下做得很好，愿意试试就很棒。'},
 {id:'today',text:'今天有今天的可能，我们一起看看。'},
 {id:'care',text:'留一点时间，做让自己舒服的小事。'},
 {id:'gentle',text:'对自己温柔一点，成长自有它的时间。'},
 {id:'again',text:'什么时候开始，都有新的可能。'},
 {id:'notice',text:'那些小小的努力，都在悄悄发光。'},
 {id:'company',text:'路可以慢慢走，今天也有我陪着你。'},
].map(Object.freeze));
export function pickHomeEncouragement(previousId,random=Math.random){
 const choices=HOME_ENCOURAGEMENTS.filter(item=>item.id!==previousId);
 const value=random(),index=Number.isFinite(value)?Math.max(0,Math.min(choices.length-1,Math.floor(value*choices.length))):0;
 return choices[index];
}
export function createHomeCompanionSession({random=Math.random}={}){
 let previousView=null,wasConfigured=false,wasVisible=true,hiddenAt=null,pending=false,lastId=null,current=null,visit=0;
 return {
  get current(){return current;},
  // New document/entering Today picks once. Same-tab navigation Back also enters.
  // Foreground after >=30 s is a new visit; quick interruptions and dialog Back are not.
  // pageshow + visibilitychange may both fire: transitions are consumed only once.
  sync({view,configured,visible=true,modalOpen=false,now=Date.now()}){
   if(!visible&&wasVisible)hiddenAt=now;
   if(visible&&!wasVisible){if(hiddenAt!==null&&now-hiddenAt>=HOME_RETURN_DELAY)pending=true;hiddenAt=null;}
   if(view==='today'&&previousView!=='today'||configured&&!wasConfigured)pending=true;
   previousView=view;wasConfigured=configured;wasVisible=visible;
   if(!configured){const changed=current!==null;current=null;return changed;}
   if(view!=='today'||!visible||modalOpen||(!pending&&current))return false;
   const message=pickHomeEncouragement(lastId,random);lastId=message.id;
   current=Object.freeze({...message,visit:++visit});pending=false;return true;
  },
 };
}

export const COMPANION_KEY='starwish-garden:companion:v1';
export const COMPANION_BACKUP_KEY='starwish-garden:companion:before-restore:v1';
export const WISH_COST=100;

export const BASE_MILESTONES=Object.freeze([
 {steps:3,reward:40,icon:'🌱',title:'星芽初绽'},
 {steps:7,reward:60,icon:'✨',title:'七日微光'},
 {steps:15,reward:80,icon:'🌸',title:'半月繁花'},
 {steps:25,reward:100,icon:'🦋',title:'流萤满院'},
 {steps:40,reward:120,icon:'🌌',title:'星河入梦'},
 {steps:60,reward:150,icon:'🌙',title:'月华相伴'},
 {steps:85,reward:160,icon:'💫',title:'璀璨星途'},
 {steps:100,reward:200,icon:'👑',title:'百步同心'}
].map(Object.freeze));

export const WISH_THEMES=Object.freeze({
 'midnight-gold':{id:'midnight-gold',icon:'🪐',label:'流金星夜',heading:'星 夜 许 愿 契',subtitle:'旋转星盘 · 烫金黑卡',crest:'✦ CELESTIAL ASTROLABE VOUCHER ✦',bg:['#070b18','#141f42','#231942'],border:'#f5d08a',accent:'#ffe6ab',seal:'星夜契约',emblem:'✦',sparks:['✦','✨','🌟','🪐','💛','💫']},
 'aurora-jade':{id:'aurora-jade',icon:'🌌',label:'极光翡翠',heading:'极 光 誓 约 卡',subtitle:'流动极光 · 冰晶棱镜',crest:'❖ NORDIC AURORA PRISM PASS ❖',bg:['#06181e','#0f3c41','#192c50'],border:'#7ef2d9',accent:'#c8fff3',seal:'极光之约',emblem:'❖',sparks:['❖','❄️','✨','💎','✦','💫']},
 'rose-dawn':{id:'rose-dawn',icon:'🌹',label:'玫瑰晨曦',heading:'星 愿 花 笺',subtitle:'浪漫花笺 · 丝绸火漆',crest:'❀ CHÂTEAU ROSE LOVE LETTER ❀',bg:['#24101f','#52213f','#824058'],border:'#ffc6d7',accent:'#ffe5ee',seal:'晨曦心愿',emblem:'♥',sparks:['🌸','🌹','💖','✨','🤍','✿']},
 'sakura-moon':{id:'sakura-moon',icon:'🌙',label:'樱落月见',heading:'月 见 花 札',subtitle:'满月绯樱 · 和风朱印',crest:'❀ HANAFUDA MOONLIGHT PASS ❀',bg:['#161229','#321c44','#592441'],border:'#ffb4c8',accent:'#ffe4cc',seal:'月下樱约',emblem:'願',sparks:['🌸','🌙','✨','🏮','💮','💛']},
 'ocean-whale':{id:'ocean-whale',icon:'🐋',label:'深海星鲸',heading:'星 海 密 约',subtitle:'荧光深海 · 跃鲸星浪',crest:'≈ ABYSSAL STARLIGHT WHALE ≈',bg:['#041326','#082d4d','#0e4966'],border:'#7ce8ff',accent:'#d2f7ff',seal:'沧海星誓',emblem:'🐚',sparks:['🫧','🐋','✨','🌊','💎','✦']},
 'cyber-prism':{id:'cyber-prism',icon:'💎',label:'赛博全息',heading:'幻 镜 通 行 证',subtitle:'霓虹全息 · 棱镜票根',crest:'◈ HOLOGRAPHIC PRISM TICKET ◈',bg:['#0b091c','#1e1240','#0e2b47'],border:'#a4f9ff',accent:'#ff9df2',seal:'全息密令',emblem:'◈',sparks:['💎','⚡','✦','🌈','✨','💫']},
 'amber-lantern':{id:'amber-lantern',icon:'🏮',label:'孔明灯海',heading:'灯 火 人 间 券',subtitle:'暖金天灯 · 祥云回纹',crest:'✦ FESTIVAL OF LANTERNS ✦',bg:['#1e0e0c','#4c1f16','#7c3a1e'],border:'#ffd07b',accent:'#ffebc2',seal:'万家灯火',emblem:'燈',sparks:['🏮','✨','🔥','💛','🌟','✦']},
 'crystal-snow':{id:'crystal-snow',icon:'❄️',label:'霜雪琉璃',heading:'冬 夜 雪 晶 卡',subtitle:'六瓣冰晶 · 银蓝霜花',crest:'❄ WINTER CRYSTAL MANDALA ❄',bg:['#0a162b','#1a345c','#2b5280'],border:'#cce8ff',accent:'#eef8ff',seal:'初雪之约',emblem:'❄',sparks:['❄️','✨','💎','🤍','✦','🌨️']},
 'sunlit-garden':{id:'sunlit-garden',icon:'🌻',label:'秘境花房',heading:'琉 璃 花 房 券',subtitle:'晨光花窗 · 金蝶秘境',crest:'✿ BOTANICAL CONSERVATORY ✿',bg:['#0a1f1a','#194436','#2e5c3e'],border:'#e8dc8d',accent:'#fff6cc',seal:'花房秘约',emblem:'✿',sparks:['🦋','✨','🌿','🌻','💛','🌸']},
 'galaxy-nebula':{id:'galaxy-nebula',icon:'🌠',label:'银河星云',heading:'宇 宙 漫 游 票',subtitle:'紫魅星云 · 双子流星',crest:'☄ COSMIC NEBULA BOARDING ☄',bg:['#0d0821','#2b1452','#4e1c6b'],border:'#e2b8ff',accent:'#ffe2b8',seal:'星际漫游',emblem:'☄',sparks:['🌠','🪐','✨','💜','🌟','💫']}
});
export const WISH_THEME_IDS=Object.freeze(Object.keys(WISH_THEMES));

export function cryptoRandom(){
 try{
  if(globalThis.crypto?.getRandomValues){
   const buf=new Uint32Array(1);
   globalThis.crypto.getRandomValues(buf);
   return buf[0]/4294967296;
  }
 }catch{}
 return Math.random();
}

export function drawFromShuffleBag(currentBag,allIds,lastId=null,rng=cryptoRandom){
 const valid=new Set(allIds);
 let bag=[...new Set(Array.isArray(currentBag)?currentBag.filter(id=>valid.has(id)):[])];
 if(!bag.length){
  bag=[...allIds];
  for(let i=bag.length-1;i>0;i--){
   const r=rng();
   const j=Number.isFinite(r)&&r>=0&&r<1?Math.floor(r*(i+1)):0;
   [bag[i],bag[j]]=[bag[j],bag[i]];
  }
  if(bag.length>1&&lastId&&bag[0]===lastId){
   const r=rng();
   const swapIdx=1+(Number.isFinite(r)&&r>=0&&r<1?Math.floor(r*(bag.length-1)):0);
   [bag[0],bag[swapIdx]]=[bag[swapIdx],bag[0]];
  }
 }
 const [picked,...rest]=bag;
 return {picked,bag:rest};
}

export function chooseWishTheme(previous=null,rng=cryptoRandom){
 const pool=WISH_THEME_IDS.filter(id=>id!==previous);
 const v=rng();
 const idx=Number.isFinite(v)?Math.max(0,Math.min(pool.length-1,Math.floor(v*pool.length))):0;
 return pool[idx];
}

export const DEFAULT_CAPSULES=Object.freeze([
 {id:'builtin-tired',icon:'🫧',title:'今天有点累',body:'辛苦啦老婆，今天什么都不想做就统统放下。瘫在沙发上或者早点钻进被窝，剩下的事交给我，我永远是你的后盾。'},
 {id:'builtin-wronged',icon:'🌧️',title:'受委屈烦心了',body:'谁惹我家宝贝不开心了？先深呼吸一下，不管发生什么我永远无条件站你这边。等我抱抱你，带你去吃好吃的出气。'},
 {id:'builtin-sleep',icon:'🌙',title:'翻来覆去睡不着',body:'闭上眼睛，把脑子里乱七八糟的事都关掉。想象我在旁边轻轻拍着你的背，安安心心睡吧，晚安老婆，梦里见。'},
 {id:'builtin-praise',icon:'🌸',title:'想听夸夸了',body:'认真重申一遍：你超棒、超温柔也超可爱，能和你在一起是我最幸运的事。不管今天有没有打卡，你在我心里都是满分。'},
 {id:'builtin-miss',icon:'💛',title:'突然有点想你',body:'巧了，我刚刚也在想你！快去微信给我发个小表情暗号，我看到马上回你～'},
 {id:'builtin-lazy',icon:'🛋️',title:'今天只想躺平',body:'正式批准老婆今天躺平休假一天！花园里的花我帮你看着，心安理得去追剧吃零食充充电吧～'}
].map(Object.freeze));

export const DEFAULT_WHISPERS=Object.freeze([
 '摸摸头～今天有没有好好喝水呀？',
 '累了就歇一会儿，不用勉强自己，我一直陪着你。',
 '今天也是最喜欢你的一天。',
 '不管今天完成了几件小事，你都值得一个大大的拥抱。',
 '想吃什么好吃的？攒够星光随时发心愿卡召唤我！',
 '嘿嘿，被你戳到啦，给你比个小心心。',
 '慢慢来就好，你的开心比什么打卡都重要。',
 '深呼吸一下，肩膀放松～我在你身边呢。'
]);

export const MOOD_OPTIONS=Object.freeze([
 {id:'happy',icon:'☀️',label:'开心',pose:'dance',reply:'看到你开心我也跟着开心起来啦！今天连星星都在发光～'},
 {id:'tired',icon:'🫧',label:'有点累',pose:'hug',reply:'辛苦啦宝贝，今天一件小事都不做也没关系，去歇会儿吧，我陪着你。'},
 {id:'hug',icon:'🫂',label:'求抱抱',pose:'hug',reply:'张开双手给你一个大大的拥抱！有什么不开心都可以丢给我。'},
 {id:'sleep',icon:'🌙',label:'准备睡啦',pose:'normal',reply:'今天辛苦啦，放下手机盖好被子，晚安好梦，明天见～'}
].map(Object.freeze));

export function emptyCompanionState(){
 return {version:1,anniversary:'',anniversaries:[],bonusLumens:0,customWhispers:[],customCapsules:[],openedCapsules:[],wishes:[],claimedGiftIds:[],moodDate:'',moodId:''};
}

const safeStr=(v,max)=>typeof v==='string'&&v.length<=max?v.trim():'';
const isShortDate=v=>typeof v==='string'&&(/^\d{4}-\d{2}-\d{2}$/.test(v)||/^\d{2}-\d{2}$/.test(v));

export function validateCompanionState(raw){
 const base=emptyCompanionState();
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return base;
 if(raw.anniversary&&isShortDate(raw.anniversary))base.anniversary=raw.anniversary;
 if(Array.isArray(raw.anniversaries)){
  base.anniversaries=raw.anniversaries.filter(a=>a&&typeof a==='object'&&isShortDate(a.date)).slice(0,20).map((a,i)=>({
   id:safeStr(a.id,60)||`anniv-${i+1}`,
   title:safeStr(a.title,24)||'纪念日',
   date:a.date
  }));
 }else if(base.anniversary){
  base.anniversaries=[{id:'anniv-legacy',title:'纪念日',date:base.anniversary}];
 }
 if(base.anniversaries.length&&!base.anniversary)base.anniversary=base.anniversaries[0].date;
 if(Number.isSafeInteger(raw.bonusLumens)&&raw.bonusLumens>=0&&raw.bonusLumens<=1_000_000)base.bonusLumens=raw.bonusLumens;
 if(Array.isArray(raw.customWhispers)){
  base.customWhispers=raw.customWhispers.map(x=>safeStr(x,120)).filter(Boolean).slice(0,60);
 }
 if(Array.isArray(raw.customCapsules)){
  base.customCapsules=raw.customCapsules.filter(c=>c&&typeof c==='object'&&safeStr(c.title,40)&&safeStr(c.body,600)).slice(0,50).map((c,i)=>({
   id:safeStr(c.id,60)||`custom-${i}`,
   icon:safeStr(c.icon,8)||'💌',
   title:safeStr(c.title,40),
   body:safeStr(c.body,600),
   createdAt:safeStr(c.createdAt,40)||''
  }));
 }
 if(Array.isArray(raw.openedCapsules)){
  base.openedCapsules=[...new Set(raw.openedCapsules.map(x=>safeStr(x,60)).filter(Boolean))].slice(0,200);
 }
 if(Array.isArray(raw.wishes)){
  base.wishes=raw.wishes.filter(w=>w&&typeof w==='object'&&safeStr(w.text,120)).slice(0,200).map((w,i)=>({
   id:safeStr(w.id,60)||`wish-${i}`,
   serial:safeStr(w.serial,40)||`SG-${String(i+1).padStart(2,'0')}`,
   text:safeStr(w.text,120),
   theme:Object.hasOwn(WISH_THEMES,w.theme)?w.theme:'midnight-gold',
   cost:Number.isSafeInteger(w.cost)&&w.cost>=0?w.cost:WISH_COST,
   createdAt:safeStr(w.createdAt,40)||new Date(0).toISOString(),
   fulfilled:Boolean(w.fulfilled)
  }));
 }
 if(Array.isArray(raw.claimedGiftIds)){
  base.claimedGiftIds=[...new Set(raw.claimedGiftIds.map(x=>safeStr(x,60)).filter(Boolean))].slice(0,300);
 }
 if(typeof raw.moodDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.moodDate))base.moodDate=raw.moodDate;
 if(MOOD_OPTIONS.some(m=>m.id===raw.moodId))base.moodId=raw.moodId;
 return base;
}

export function milestonesUpTo(maxSteps){
 const list=[...BASE_MILESTONES];
 let step=125;
 const limit=Math.max(125,maxSteps+30);
 while(step<=limit){
  list.push({steps:step,reward:120,icon:'🌠',title:`第 ${step} 步星轨`});
  step+=25;
 }
 return list;
}

export function starlightSummary(totalSteps=0,companionState=emptyCompanionState()){
 const steps=Number.isSafeInteger(totalSteps)&&totalSteps>0?totalSteps:0;
 const list=milestonesUpTo(steps);
 let fromMilestones=0;
 const reached=[];
 let next=null;
 for(const m of list){
  if(steps>=m.steps){fromMilestones+=m.reward;reached.push(m);}
  else if(!next)next=m;
 }
 const bonus=Number.isSafeInteger(companionState?.bonusLumens)&&companionState.bonusLumens>0?companionState.bonusLumens:0;
 const earned=fromMilestones+bonus;
 const spent=(companionState?.wishes||[]).reduce((sum,w)=>sum+(Number.isSafeInteger(w.cost)?w.cost:WISH_COST),0);
 const available=Math.max(0,earned-spent);
 return {steps,fromMilestones,bonus,earned,spent,available,canRedeem:available>=WISH_COST,reached,next};
}

export function newlyReachedMilestone(prevSteps,nextSteps){
 if(!(nextSteps>prevSteps))return null;
 const list=milestonesUpTo(nextSteps);
 const crossed=list.filter(m=>m.steps>prevSteps&&m.steps<=nextSteps);
 return crossed.length?crossed[crossed.length-1]:null;
}

export function redeemWishCard(companionState,input,totalSteps=0,now=new Date().toISOString(),rng=Math.random){
 const next=validateCompanionState(companionState);
 const text=safeStr(input?.text,100);
 if(!text)throw Error('请先写下你想实现的愿望。');
 const summary=starlightSummary(totalSteps,next);
 if(summary.available<WISH_COST)throw Error(`还需要 ${WISH_COST-summary.available} 点星光才能兑换心愿卡。`);
 const lastTheme=next.wishes[0]?.theme||null;
 const theme=input?.theme&&Object.hasOwn(WISH_THEMES,input.theme)?input.theme:chooseWishTheme(lastTheme,rng);
 const day=String(now).slice(0,10).replaceAll('-','')||'20260101';
 const index=String(next.wishes.length+1).padStart(2,'0');
 const voucher={
  id:`wish-${Date.now().toString(36)}-${index}`,
  serial:`SG-${day}-${index}`,
  text,
  theme,
  cost:WISH_COST,
  createdAt:now,
  fulfilled:false
 };
 next.wishes.unshift(voucher);
 return {state:next,voucher};
}

export function toggleWishFulfilled(companionState,wishId){
 const next=validateCompanionState(companionState);
 const target=next.wishes.find(w=>w.id===wishId);
 if(!target)throw Error('找不到这张心愿卡。');
 target.fulfilled=!target.fulfilled;
 return {state:next,voucher:target};
}

export function deleteCustomCapsule(companionState,capsuleId){
 const next=validateCompanionState(companionState);
 const before=next.customCapsules.length;
 next.customCapsules=next.customCapsules.filter(c=>c.id!==capsuleId);
 if(next.customCapsules.length===before)throw Error('找不到这封专属来信。');
 next.openedCapsules=next.openedCapsules.filter(id=>id!==capsuleId);
 return next;
}

export function deleteCustomWhisper(companionState,index){
 const next=validateCompanionState(companionState);
 if(!Number.isInteger(index)||index<0||index>=next.customWhispers.length)throw Error('找不到这句悄悄话。');
 next.customWhispers.splice(index,1);
 return next;
}

function toBase64Url(str){
 const bytes=new TextEncoder().encode(str);
 let bin='';for(const b of bytes)bin+=String.fromCharCode(b);
 return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function fromBase64Url(token){
 const b64=token.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((token.length+3)%4);
 const bin=atob(b64),bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return new TextDecoder().decode(bytes);
}

export function encodeStarlightGift({capsuleTitle='',capsuleBody='',capsuleIcon='💌',whispers=[],bonusLumens=0,anniversary='',id}={}){
 const cleanTitle=safeStr(capsuleTitle,40),cleanBody=safeStr(capsuleBody,600);
 const cleanWhispers=(Array.isArray(whispers)?whispers:String(whispers||'').split('\n')).map(x=>safeStr(x,120)).filter(Boolean).slice(0,20);
 const bonus=Number.isSafeInteger(bonusLumens)&&bonusLumens>0?Math.min(1000,bonusLumens):0;
 const anniv=isShortDate(anniversary)?anniversary:'';
 if(!cleanTitle&&!cleanBody&&!cleanWhispers.length&&!bonus&&!anniv)throw Error('请至少填写一段悄悄话、锦囊标题、日常台词或附赠星光。');
 const autoBody=cleanBody||(cleanWhispers.length?cleanWhispers.join('\n'):bonus?`送你 +${bonus} 星光积分，去星光心愿屋许一个想实现的愿望吧～`:cleanTitle);
 const autoTitle=cleanTitle||(bonus&&!cleanBody?'星光红包来信':'专属来信');
 const payload={
  v:1,
  id:safeStr(id,40)||Date.now().toString(36)+Math.random().toString(36).slice(2,6),
  ...(autoBody?{c:{t:autoTitle,b:autoBody,i:safeStr(capsuleIcon,8)||'💌'}}:{}),
  ...(cleanWhispers.length?{w:cleanWhispers}:{}),
  ...(bonus?{l:bonus}:{}),
  ...(anniv?{a:anniv}:{})
 };
 return 'SG1:'+toBase64Url(JSON.stringify(payload));
}

export function decodeStarlightGift(rawText){
 const match=/SG1:([A-Za-z0-9_-]{8,8000})/.exec(String(rawText||''));
 if(!match)throw Error('没有识别到有效的星光密令（以 SG1: 开头）。');
 let p;
 try{p=JSON.parse(fromBase64Url(match[1]));}catch{throw Error('星光密令格式不完整，请重新复制整段内容。');}
 if(!p||typeof p!=='object'||p.v!==1||!safeStr(p.id,60))throw Error('这份星光密令无法识别。');
 const capsule=p.c&&typeof p.c==='object'&&safeStr(p.c.b,600)?{
  id:'gift-'+safeStr(p.id,40),
  icon:safeStr(p.c.i,8)||'💌',
  title:safeStr(p.c.t,40)||'专属来信',
  body:safeStr(p.c.b,600)
 }:null;
 const whispers=Array.isArray(p.w)?p.w.map(x=>safeStr(x,120)).filter(Boolean).slice(0,20):[];
 const bonusLumens=Number.isSafeInteger(p.l)&&p.l>0?Math.min(1000,p.l):0;
 const anniversary=isShortDate(p.a)?p.a:'';
 if(!capsule&&!whispers.length&&!bonusLumens&&!anniversary)throw Error('这份星光密令内容为空。');
 return {id:safeStr(p.id,60),capsule,whispers,bonusLumens,anniversary};
}

export function applyStarlightGift(companionState,rawText,now=new Date().toISOString()){
 const gift=decodeStarlightGift(rawText);
 const next=validateCompanionState(companionState);
 const alreadyClaimed=next.claimedGiftIds.includes(gift.id);
 let addedBonus=0;
 if(!alreadyClaimed){
  next.claimedGiftIds.push(gift.id);
  if(gift.bonusLumens>0){next.bonusLumens+=gift.bonusLumens;addedBonus=gift.bonusLumens;}
 }
 const capsuleToSave=gift.capsule||{
  id:'gift-'+gift.id,
  icon:gift.bonusLumens?'🎁':'💌',
  title:gift.bonusLumens?`星光红包 +${gift.bonusLumens}✦`:'专属星光来信',
  body:gift.whispers.length?gift.whispers.join('\n'):(gift.bonusLumens?`送你 +${gift.bonusLumens} 星光积分，去心愿屋许个愿吧～`:'收到了一份来自星伴的心意。')
 };
 const isNewCapsule=!next.customCapsules.some(c=>c.id===capsuleToSave.id);
 if(isNewCapsule){
  next.customCapsules.unshift({...capsuleToSave,createdAt:now});
 }
 for(const w of gift.whispers){
  if(!next.customWhispers.includes(w))next.customWhispers.unshift(w);
 }
 next.customWhispers=next.customWhispers.slice(0,60);
 if(gift.anniversary){
  next.anniversary=gift.anniversary;
  if(!next.anniversaries.some(a=>a.date===gift.anniversary)){
   next.anniversaries.push({id:'anniv-gift-'+gift.id,title:'纪念日',date:gift.anniversary});
  }
 }
 return {state:next,gift:{...gift,capsule:capsuleToSave},addedBonus,alreadyClaimed,isNewCapsule};
}

export function specialDayInfo({birthday='',anniversary='',anniversaries=[]}={},today=''){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today))return {togetherDays:0,isBirthday:false,isAnniversary:false,banner:'',events:[]};
 const md=today.slice(5);
 const list=Array.isArray(anniversaries)&&anniversaries.length?anniversaries:(anniversary?[{id:'anniv-legacy',title:'纪念日',date:anniversary}]:[]);
 const isBirthday=Boolean(birthday&&birthday.slice(-5)===md);
 let togetherDays=0;
 const matched=[];
 const todayMs=Date.parse(today+'T12:00:00Z');
 const todayYear=Number(today.slice(0,4));
 for(const item of list){
  if(!item?.date||!isShortDate(item.date))continue;
  let days=0,years=0;
  if(/^\d{4}-\d{2}-\d{2}$/.test(item.date)&&item.date<=today){
   days=Math.floor((todayMs-Date.parse(item.date+'T12:00:00Z'))/86_400_000)+1;
   if(days>togetherDays)togetherDays=days;
   years=Math.max(0,todayYear-Number(item.date.slice(0,4)));
  }
  if(item.date.slice(-5)===md){
   matched.push({id:item.id||item.date,title:item.title||'纪念日',date:item.date,days,years});
  }
 }
 const isAnniversary=matched.length>0;
 const events=[];
 if(isBirthday)events.push({key:'birthday',title:'生日快乐',label:'🎂 生日快乐，愿你岁岁常欢愉'});
 for(const a of matched){
  const suffix=a.years>0?` · 第 ${a.years} 周年`:a.days>1?` · 第 ${a.days} 天`:'';
  events.push({key:a.id,title:`${a.title}快乐`,label:`💍 ${a.title}快乐${suffix}`});
 }
 const banner=events.map(e=>e.label).join('  ');
 return {togetherDays,isBirthday,isAnniversary,banner,events};
}

export function gardenFloraSVG(totalSteps=0){
 const s=Number.isSafeInteger(totalSteps)&&totalSteps>0?totalSteps:0;
 let out='';
 if(s>=1){
  out+=`<g class="sg-flora-sprouts" stroke="#8fe6d2" stroke-width="1.8" fill="none" stroke-linecap="round">
   <path d="M58 118 Q56 106 61 101 M58 111 Q51 107 52 103"/>
   <path d="M336 112 Q338 100 333 95 M336 105 Q343 101 342 97"/>
  </g>`;
 }
 if(s>=7){
  const blooms=[[82,115,'#ffd08a'],[118,124,'#ffb7d5'],[294,120,'#9bf0dc'],[356,108,'#ffd08a']];
  out+=blooms.map(([x,y,c],i)=>s>=7+i*3?`<g class="sg-flora-bloom" transform="translate(${x} ${y})"><path d="M0 14 Q-2 4 0 0" stroke="#6aa596" stroke-width="1.6" fill="none"/><circle r="6" fill="${c}" opacity=".26"/><circle r="2.8" fill="${c}"/><circle r="1.2" fill="#fff"/></g>`:'').join('');
 }
 if(s>=21){
  out+=`<g class="sg-flora-flies" fill="#ffe799">
   <circle class="sg-fly sg-fly-1" cx="246" cy="78" r="2.2"/>
   <circle class="sg-fly sg-fly-2" cx="272" cy="64" r="1.8"/>
   <circle class="sg-fly sg-fly-3" cx="142" cy="82" r="2"/>
  </g>`;
 }
 if(s>=50){
  out+=`<line class="sg-meteor" x1="310" y1="18" x2="255" y2="42" stroke="#fff6d1" stroke-width="1.5" stroke-linecap="round" opacity=".75"/>`;
 }
 return out;
}

export function dataUrlToBlob(dataUrl){
 if(typeof dataUrl!=='string'||!dataUrl.startsWith('data:'))throw Error('Invalid data URL');
 const comma=dataUrl.indexOf(',');
 if(comma<0)throw Error('Invalid data URL');
 const meta=dataUrl.slice(5,comma);
 const mime=meta.split(';')[0]||'application/octet-stream';
 const raw=dataUrl.slice(comma+1);
 const bin=meta.includes(';base64')?atob(raw):decodeURIComponent(raw);
 const bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return new Blob([bytes],{type:mime});
}

export async function shareOrDownloadFile({
 blob,
 filename,
 mimeType='',
 alternateFilename='',
 alternateMimeType='',
 nav=globalThis.navigator,
 FileCtor=globalThis.File,
 fallbackDownload
}={}){
 if(!blob||!filename)throw Error('Missing file payload');
 const primaryType=mimeType||blob.type||'application/octet-stream';
 const candidates=[{filename,type:primaryType}];
 if(alternateFilename&&alternateMimeType&&alternateMimeType!==primaryType){
  candidates.push({filename:alternateFilename,type:alternateMimeType});
 }
 if(typeof FileCtor==='function'&&typeof nav?.share==='function'&&typeof nav?.canShare==='function'){
  for(const cand of candidates){
   let file;
   try{file=new FileCtor([blob],cand.filename,{type:cand.type});}catch{continue;}
   const payload={files:[file]};
   let supported=false;
   try{supported=Boolean(nav.canShare(payload));}catch{supported=false;}
   if(!supported)continue;
   try{
    await nav.share(payload);
    return {method:'share',filename:cand.filename,mimeType:cand.type};
   }catch(err){
    if(err?.name==='AbortError')return {method:'cancelled',filename:cand.filename,mimeType:cand.type};
   }
  }
 }
 if(typeof fallbackDownload==='function')fallbackDownload(blob,filename);
 return {method:'download',filename,mimeType:primaryType};
}

export function safeAsciiFilename(prefix,token,ext){
 const cleanPrefix=String(prefix||'file').replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'file';
 const cleanToken=String(token||'').replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'');
 const cleanExt=String(ext||'').replace(/[^A-Za-z0-9.]+/g,'').replace(/^\.+|\.+$/g,'');
 const stem=cleanToken?`${cleanPrefix}-${cleanToken}`:cleanPrefix;
 return cleanExt?`${stem}.${cleanExt}`:stem;
}

export async function copyImageBlobToClipboard({
 blob=null,
 blobPromise=null,
 mimeType='image/png',
 nav=globalThis.navigator,
 ClipboardItemCtor=globalThis.ClipboardItem
}={}){
 if((!blob&&!blobPromise)||typeof nav?.clipboard?.write!=='function'||typeof ClipboardItemCtor!=='function')return false;
 const mime=blob?.type||mimeType||'image/png';
 const promise=blobPromise?Promise.resolve(blobPromise):Promise.resolve(blob);
 try{
  await nav.clipboard.write([new ClipboardItemCtor({[mime]:promise})]);
  return true;
 }catch{
  return false;
 }
}
