import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {HOME_ENCOURAGEMENTS,HOME_RETURN_DELAY,pickHomeEncouragement,createHomeCompanionSession,gardenTitle,WISH_COST,WISH_THEMES,WISH_THEME_IDS,chooseWishTheme,drawFromShuffleBag,emptyCompanionState,starlightSummary,newlyReachedMilestone,redeemWishCard,toggleWishFulfilled,deleteCustomCapsule,deleteCustomWhisper,encodeStarlightGift,applyStarlightGift,specialDayInfo,gardenFloraSVG,dataUrlToBlob,shareOrDownloadFile,safeAsciiFilename,copyImageBlobToClipboard} from '../star-garden/home-companion.mjs';
const home={view:'today',configured:true,now:0};
test('twelve distinct, immutable greetings only contain display text',()=>{assert.equal(HOME_ENCOURAGEMENTS.length,12);assert.equal(new Set(HOME_ENCOURAGEMENTS.map(x=>x.id)).size,12);for(const x of HOME_ENCOURAGEMENTS){assert.ok(x.text.length>=12&&x.text.length<30);assert.equal(Object.hasOwn(x,'reply'),false);assert.ok(Object.isFrozen(x));}assert.ok(Object.isFrozen(HOME_ENCOURAGEMENTS));});
test('random choice reaches every greeting and avoids the immediately previous one',()=>{for(let i=0;i<12;i++)assert.equal(pickHomeEncouragement(null,()=>i/12).id,HOME_ENCOURAGEMENTS[i].id);for(const last of HOME_ENCOURAGEMENTS)for(const r of [0,.5,.999999,1,-1,NaN])assert.notEqual(pickHomeEncouragement(last.id,()=>r).id,last.id);});
test('one choice per initial home visit, repeated renders never randomize',()=>{let calls=0;const s=createHomeCompanionSession({random:()=>{calls++;return 0;}});assert.equal(s.sync(home),true);const first=s.current;for(let i=0;i<20;i++)assert.equal(s.sync({...home,now:i}),false);assert.equal(s.current,first);assert.equal(calls,1);s.sync(home);assert.equal(Object.hasOwn(s.current,'received'),false);assert.equal(calls,1);});
test('returning from another tab or browser Back means a new home visit',()=>{const s=createHomeCompanionSession({random:()=>0});s.sync(home);const first=s.current;s.sync({...home,view:'journey'});assert.equal(s.sync(home),true);assert.notEqual(s.current.id,first.id);assert.equal(s.current.visit,2);assert.equal(Object.hasOwn(s.current,'received'),false);});
test('dialog open, close and its history Back do not count as entering home',()=>{const s=createHomeCompanionSession();s.sync(home);const first=s.current;s.sync({...home,modalOpen:true});s.sync(home);assert.equal(s.current,first);});
test('quick background return keeps greeting; >=30 seconds refreshes once for duplicate foreground events',()=>{const s=createHomeCompanionSession();s.sync(home);const first=s.current;s.sync({...home,visible:false,now:100});s.sync({...home,now:HOME_RETURN_DELAY});assert.equal(s.current,first);s.sync({...home,visible:false,now:40_000});assert.equal(s.sync({...home,now:70_000}),true);const second=s.current;assert.notEqual(second.id,first.id);assert.equal(s.sync({...home,now:70_001}),false);assert.equal(s.current,second);});
test('long background refresh waits for an open editor or full check-in scene to close',()=>{const s=createHomeCompanionSession();s.sync(home);const first=s.current;s.sync({...home,visible:false,modalOpen:true});s.sync({...home,modalOpen:true,now:31_000});assert.equal(s.current.id,first.id);assert.equal(Object.hasOwn(s.current,'received'),false);assert.equal(s.sync({...home,now:32_000}),true);assert.equal(Object.hasOwn(s.current,'received'),false);});
test('unconfigured and background/off-home pages draw nothing; settings changes do not reroll',()=>{let calls=0;const s=createHomeCompanionSession({random:()=>{calls++;return 0;}});s.sync({...home,configured:false});assert.equal(s.current,null);s.sync({...home,view:'settings'});assert.equal(calls,0);s.sync({...home,visible:false});assert.equal(calls,0);s.sync(home);assert.equal(calls,1);s.sync(home);assert.equal(calls,1);s.sync({...home,configured:false});assert.equal(s.current,null);s.sync(home);assert.equal(calls,2);});
test('pending long resume off home draws once on entering; duplicate hidden signals keep original timestamp',()=>{const s=createHomeCompanionSession();s.sync(home);s.sync({...home,view:'settings',visible:false,now:100});s.sync({...home,view:'settings',visible:false,now:10_000});s.sync({...home,view:'settings',now:31_000});assert.equal(s.current.visit,1);s.sync({...home,now:31_001});assert.equal(s.current.visit,2);});

test('garden title uses your name, never the companion name, and defaults when empty',()=>{
 assert.equal(gardenTitle({recipient:'小林',companion:'小晴'}),'小林的星愿花园');
 for(const recipient of ['', '   ', '\t\n'])assert.equal(gardenTitle({recipient,companion:'小晴'}),'星愿花园');
 assert.equal(gardenTitle({recipient:'  小林  '}),'小林的星愿花园');
});
test('garden title preserves special characters and does not mutate saved settings',()=>{
 const settings=Object.freeze({recipient:'  <林>&"\'  ',companion:'小晴'});
 assert.equal(gardenTitle(settings),'<林>&"\'的星愿花园');
 assert.equal(settings.recipient,'  <林>&"\'  ');
});
test('active home card has no receipt action, response state or interaction styles',async()=>{
 const app=await readFile(new URL('../star-garden/growth-app.mjs',import.meta.url),'utf8');
 const css=await readFile(new URL('../star-garden/growth.css',import.meta.url),'utf8');
 for(const token of ['receive-encouragement','home-feedback','home-receive','has-received','is-receiving']){assert.equal(app.includes(token),false,token);assert.equal(css.includes(token),false,token);}
 assert.equal(typeof createHomeCompanionSession().receive,'undefined');
 assert.ok(app.includes('aria-label="返回星径"'));
 assert.match(app,/brand-title/);assert.match(app,/esc\(title\)/);
});

test('milestones award starlight points and wish cards redeem without reducing steps',()=>{
 assert.equal(starlightSummary(0).available,0);
 assert.equal(starlightSummary(3).available,40);
 assert.equal(starlightSummary(7).available,100);
 assert.equal(starlightSummary(7).canRedeem,true);
 assert.equal(newlyReachedMilestone(6,7)?.title,'七日微光');
 assert.equal(newlyReachedMilestone(7,8),null);
 assert.equal(starlightSummary(125).reached.at(-1).steps,125);
 assert.throws(()=>redeemWishCard(emptyCompanionState(),{text:'吃草莓蛋糕'},3,'2026-12-05T10:00:00Z'),/还需要 60 点星光/);
 const {state:after,voucher}=redeemWishCard(emptyCompanionState(),{text:'周末去吃草莓舒芙蕾',theme:'rose-dawn'},7,'2026-12-05T10:00:00Z');
 assert.equal(voucher.cost,WISH_COST);
 assert.equal(voucher.serial,'SG-20261205-01');
 assert.equal(voucher.theme,'rose-dawn');
 assert.equal(starlightSummary(7,after).available,0);
 const toggled=toggleWishFulfilled(after,voucher.id);
 assert.equal(toggled.voucher.fulfilled,true);
 assert.equal(WISH_THEME_IDS.length,10);
 for(const prev of WISH_THEME_IDS){
  for(const r of [0,.33,.999])assert.notEqual(chooseWishTheme(prev,()=>r),prev);
 }
 // Random non-repeating theme selection when theme is omitted/auto
 const s2={...after,bonusLumens:200};
 const r1=redeemWishCard(s2,{text:'随机愿望一'},7,'2026-12-05T10:01:00Z',()=>0);
 assert.ok(Object.hasOwn(WISH_THEMES,r1.voucher.theme));
 assert.notEqual(r1.voucher.theme,voucher.theme);
 const r2=redeemWishCard(r1.state,{text:'随机愿望二'},7,'2026-12-05T10:02:00Z',()=>0);
 assert.notEqual(r2.voucher.theme,r1.voucher.theme);
});

test('starlight gift code encodes UTF-8 WeChat messages and claims bonus idempotently',()=>{
 const code=encodeStarlightGift({
  id:'gift-test-1',
  capsuleTitle:'周五惊喜',
  capsuleBody:'下班带你去吃火锅！',
  capsuleIcon:'🌹',
  whispers:['老婆今天超美','记得喝温水呀'],
  bonusLumens:100,
  anniversary:'2022-05-20'
 });
 const wechatMsg=`宝贝快拆开这封星光来信 ✨\n${code}\n爱你哟！`;
 const first=applyStarlightGift(emptyCompanionState(),wechatMsg,'2026-12-05T12:00:00Z');
 assert.equal(first.addedBonus,100);
 assert.equal(first.state.bonusLumens,100);
 assert.equal(first.state.customCapsules[0].title,'周五惊喜');
 assert.deepEqual(first.state.customWhispers,['记得喝温水呀','老婆今天超美']);
 assert.equal(first.state.anniversary,'2022-05-20');
 // Pasting the same gift code a second time must not double-credit bonus starlight
 const second=applyStarlightGift(first.state,wechatMsg,'2026-12-05T12:05:00Z');
 assert.equal(second.alreadyClaimed,true);
 assert.equal(second.addedBonus,0);
 assert.equal(second.state.bonusLumens,100);
 assert.equal(second.isNewCapsule,false);
 // Even a bonus-only or title-only gift always adds a visible capsule
 const bonusOnly=encodeStarlightGift({id:'gift-bonus-only',bonusLumens:50});
 const third=applyStarlightGift(second.state,bonusOnly,'2026-12-05T12:10:00Z');
 assert.equal(third.isNewCapsule,true);
 assert.equal(third.state.customCapsules.length,2);
 assert.match(third.state.customCapsules[0].title,/红包/);
 const afterDelCap=deleteCustomCapsule(third.state,third.state.customCapsules[0].id);
 assert.equal(afterDelCap.customCapsules.length,1);
 const afterDelWhisper=deleteCustomWhisper(afterDelCap,0);
 assert.equal(afterDelWhisper.customWhispers.length,1);
});

test('special day detection and living garden flora stages work cleanly',()=>{
 const info=specialDayInfo({birthday:'06-18',anniversaries:[
  {id:'a1',title:'相识纪念日',date:'2021-12-05'},
  {id:'a2',title:'结婚纪念日',date:'2023-12-05'},
  {id:'a3',title:'领证纪念日',date:'2022-05-20'}
 ]},'2026-12-05');
 assert.equal(info.isAnniversary,true);
 assert.equal(info.isBirthday,false);
 assert.equal(info.events.length,2);
 assert.match(info.events[0].label,/相识纪念日快乐 · 第 5 周年/);
 assert.match(info.events[1].label,/结婚纪念日快乐 · 第 3 周年/);
 assert.ok(info.togetherDays>1800);
 assert.match(info.banner,/结婚纪念日快乐/);
 assert.equal(gardenFloraSVG(0),'');
 assert.match(gardenFloraSVG(2),/sg-flora-sprouts/);
 assert.match(gardenFloraSVG(10),/sg-flora-bloom/);
 assert.match(gardenFloraSVG(25),/sg-flora-flies/);
 assert.match(gardenFloraSVG(55),/sg-meteor/);
});

test('shuffle bag visits all 10 items once per round with no cross-round repeat',()=>{
 let bag=[],last=null;
 const round1=[];
 for(let i=0;i<10;i++){
  const res=drawFromShuffleBag(bag,WISH_THEME_IDS,last);
  round1.push(res.picked);bag=res.bag;last=res.picked;
 }
 assert.equal(new Set(round1).size,10);
 assert.equal(bag.length,0);
 const nextRoundFirst=drawFromShuffleBag(bag,WISH_THEME_IDS,last);
 assert.notEqual(nextRoundFirst.picked,last);
});

test('dataUrlToBlob and shareOrDownloadFile support iOS Web Share with safe fallbacks',async()=>{
 const pngBlob=dataUrlToBlob('data:image/png;base64,iVBORw0KGgo=');
 assert.equal(pngBlob.type,'image/png');
 assert.equal(pngBlob.size,8);
 const plainBlob=dataUrlToBlob('data:text/plain,hello%20star');
 assert.equal(await plainBlob.text(),'hello star');

 // 1. Native share succeeds for PNG without triggering download fallback
 let downloaded=0,sharedFiles=[];
 const navPng={
  canShare:({files})=>files[0].type==='image/png',
  share:async({files})=>{sharedFiles=files;}
 };
 const r1=await shareOrDownloadFile({blob:pngBlob,filename:'card.png',mimeType:'image/png',nav:navPng,fallbackDownload:()=>{downloaded++;}});
 assert.equal(r1.method,'share');
 assert.equal(sharedFiles[0].name,'card.png');
 assert.equal(downloaded,0);

 // 2. User dismissing share sheet (AbortError) is silent cancellation, no fallback download
 const navAbort={
  canShare:()=>true,
  share:async()=>{const err=new Error('cancelled');err.name='AbortError';throw err;}
 };
 const r2=await shareOrDownloadFile({blob:pngBlob,filename:'card.png',mimeType:'image/png',nav:navAbort,fallbackDownload:()=>{downloaded++;}});
 assert.equal(r2.method,'cancelled');
 assert.equal(downloaded,0);

 // 3. iOS Safari rejecting application/json falls over to text/plain .json.txt candidate
 const jsonBlob=new Blob(['{"ok":true}'],{type:'application/json'});
 let sharedBackup=null;
 const navIosBackup={
  canShare:({files})=>files[0].type==='text/plain',
  share:async({files})=>{sharedBackup=files[0];}
 };
 const r3=await shareOrDownloadFile({
  blob:jsonBlob,
  filename:'backup.json',
  mimeType:'application/json',
  alternateFilename:'backup.json.txt',
  alternateMimeType:'text/plain',
  nav:navIosBackup,
  fallbackDownload:()=>{downloaded++;}
 });
 assert.equal(r3.method,'share');
 assert.equal(r3.filename,'backup.json.txt');
 assert.equal(sharedBackup.type,'text/plain');
 assert.equal(downloaded,0);

 // 4. Non-AbortError share error falls back cleanly to direct download with original filename
 let dlName='';
 const navErr={
  canShare:()=>true,
  share:async()=>{throw new Error('NotAllowedError');}
 };
 const r4=await shareOrDownloadFile({blob:jsonBlob,filename:'backup.json',mimeType:'application/json',nav:navErr,fallbackDownload:(_b,n)=>{downloaded++;dlName=n;}});
 assert.equal(r4.method,'download');
 assert.equal(dlName,'backup.json');
 assert.equal(downloaded,1);

 // 5. Desktop / unsupported browser directly uses download fallback
 const r5=await shareOrDownloadFile({blob:pngBlob,filename:'card.png',mimeType:'image/png',nav:{},fallbackDownload:(_b,n)=>{downloaded++;dlName=n;}});
 assert.equal(r5.method,'download');
 assert.equal(dlName,'card.png');
 assert.equal(downloaded,2);

 // 6. Pure ASCII filenames avoid iOS WeChat Share Extension Chinese-path errors
 assert.equal(safeAsciiFilename('star-wish','SG-20261205-01','jpg'),'star-wish-SG-20261205-01.jpg');
 assert.equal(safeAsciiFilename('星光心愿卡','中文/2026','png'),'file-2026.png');
 assert.equal(safeAsciiFilename('star-garden-backup','2026-12-05','json.txt'),'star-garden-backup-2026-12-05.json.txt');

 // 7. Clipboard image copy wraps Blob or async Blob promise for Safari/iOS PWA compatibility
 let writtenItems=[];
 class FakeClipboardItem{constructor(map){this.map=map;}}
 const copiedOk=await copyImageBlobToClipboard({
  blob:pngBlob,
  nav:{clipboard:{write:async items=>{writtenItems=items;}}},
  ClipboardItemCtor:FakeClipboardItem
 });
 assert.equal(copiedOk,true);
 assert.ok(writtenItems[0].map['image/png'] instanceof Promise);
 assert.equal(await writtenItems[0].map['image/png'],pngBlob);
 const copiedAsync=await copyImageBlobToClipboard({
  blobPromise:Promise.resolve(pngBlob),
  mimeType:'image/png',
  nav:{clipboard:{write:async items=>{writtenItems=items;}}},
  ClipboardItemCtor:FakeClipboardItem
 });
 assert.equal(copiedAsync,true);
 assert.equal(await writtenItems[0].map['image/png'],pngBlob);
 assert.equal(await copyImageBlobToClipboard({blob:pngBlob,nav:{}}),false);
 const appSource=await readFile(new URL('../star-garden/growth-app.mjs',import.meta.url),'utf8');
 assert.equal(appSource.includes('save-voucher-png'),false);
 assert.equal(appSource.includes('凭此卡微信兑现'),false);
 assert.equal(appSource.includes('复制图片发微信'),false);
 assert.ok(appSource.includes('copy-voucher-img'));
 assert.ok(appSource.includes('复制图片去分享'));
 assert.ok(appSource.includes('凭此卡兑换'));
});
