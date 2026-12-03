// Isolated loopback server + fake data. Run with Playwright installed.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {extname} from 'node:path';
import {emptyState,addTask,checkIn,STORAGE_KEY,localDate} from '../star-garden/growth-model.mjs';
import {SCENES,SCENE_IDS} from '../star-garden/celebrations/catalog.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const repo=new URL('../',import.meta.url),types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
 try{
  const {pathname}=new URL(req.url,'http://localhost');
  if(!/^\/star-garden\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]*$/.test(pathname))return res.writeHead(404).end();
  const file=new URL('.'+(pathname.endsWith('/')?pathname+'index.html':pathname),repo);
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':types[extname(file.pathname)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/star-garden/';
const selectors={root:'.celebration',mode:'.celebration[data-mode="3d"]',flat:'.celebration[data-mode="flat"]',marker:'.celebration-target',close:'[data-scene-end]',panel:'#today-panel',toggle:'[data-focus-key="toggle-today"]'};
const btn=key=>'[data-celebration="'+key+'"]';
const setup=(count=12)=>{
 const s=emptyState(),date=localDate();
 const a=addTask(s,{title:'旧记录',schedule:'daily',startDate:date});const old=checkIn(s,a.id,date);old.interaction=s.lastInteraction='plant';
 for(let i=0;i<count;i++)addTask(s,{title:'虚构事项 '+(i+1),schedule:'once',startDate:date,date});
 return {s,date,old};
};
let browser,ctx;
try{
 browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking']});
 const errors=[];
 async function makePage(fixture,opts={}){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true,locale:'zh-CN',serviceWorkers:'block',...opts});
  await context.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());
  await context.addInitScript(({key,s})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(s));},{key:STORAGE_KEY,s:fixture.s});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  await page.goto(base);return {page,context};
 }
 const fixture=setup();
 const live=await makePage(fixture);({context:ctx}=live);
 const {page}=live,cdp=await ctx.newCDPSession(page);
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);
 const ready=sel=>page.locator(sel).waitFor({state:'visible'});
 const close=async()=>{await page.locator(selectors.close).click();await page.waitForFunction(()=>!document.querySelector('#modal').open&&!history.state?.growthDialog);assert.equal(await page.locator('.celebration canvas').count(),0);};
 const center=async sel=>{const b=await page.locator(sel).boundingBox();assert(b,sel);return [b.x+b.width/2,b.y+b.height/2];};
 const touch=async(type,pts=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 const stroke=async(points,mode='touch')=>{
  if(mode==='touch'){
   await touch('touchStart',[points[0]]);
   for(const [i,[x,y]] of points.slice(1).entries()){
    const [sx,sy]=points[i];
    for(let j=1;j<=6;j++)await touch('touchMove',[[sx+(x-sx)*j/6,sy+(y-sy)*j/6]]);
   }
   await touch('touchEnd');
  }else{
   await page.mouse.move(...points[0]);await page.mouse.down();for(const xy of points.slice(1))await page.mouse.move(...xy,{steps:6});await page.mouse.up();
  }
 };
 async function select(id){
  const previous=(await read()).lastInteraction;
  const pool=SCENE_IDS.filter(k=>k!==previous);
  assert(pool.includes(id));
  await page.evaluate(n=>{Math.random=()=>n;},(pool.indexOf(id)+.5)/pool.length);
  await page.locator('#today-panel [data-action="check-in"]').first().tap();
  await ready('[data-celebration-scene="'+id+'"]');
  const entry=(await read()).entries.at(-1);assert.equal(entry.interaction,id);assert.equal(entry.completedAt,null);
  assert.match(await page.locator('.celebration-record').innerText(),/\+1 步/);
  return entry;
 }
 const shots=process.env.GARDEN_SCREENSHOTS;
 if(shots)await mkdir(shots,{recursive:true});
 await page.locator(selectors.toggle).tap();
 for(const [i,id] of SCENE_IDS.entries()){
  const entry=await select(id);
  await ready(selectors.mode);
  const width=390,dims=await page.locator('.celebration-canvas canvas').boundingBox();
  assert(dims.width>300&&dims.height>210&&dims.x>=0&&dims.x+dims.width<=width+1,id+': '+JSON.stringify(dims));
  const exit=await page.locator(selectors.close).boundingBox(), dialog=await page.locator('#modal').boundingBox();
  const dismiss=await page.locator('#modal .modal-top button').boundingBox();
  assert(dismiss.y>=dialog.y && dismiss.width>=44 && dismiss.height>=44,id+': accessible top close');
  assert.equal(await page.locator('[data-celebration-title]').evaluate(el=>getComputedStyle(el).color),'rgb(255, 244, 225)');
  assert(exit.y+exit.height<=dialog.y+dialog.height+1,id+': visible exit');
  const marker=selectors.marker+'[data-anchor="0"]';
  const [x,y]=i===8?[0,0]:await center(marker);
  if(i===0){
   await page.locator(btn('camera')).tap();await ready('.celebration-camera');
   await page.locator(btn('left')).tap();await page.locator(btn('in')).tap();
   const xx=dims.x+dims.width*.54,yy=dims.y+dims.height*.48;
   const frame=()=>page.locator('.celebration-canvas canvas').screenshot();
   const still=await frame();
   await stroke([[xx,yy],[xx+75,yy+32]],'mouse');await page.mouse.wheel(0,-100);
   assert.notDeepEqual(await frame(),still,'drag/wheel change the rendered view');
   const rotated=await frame();
   await touch('touchStart',[[xx-20,yy],[xx+20,yy]]);
   await touch('touchMove',[[xx-62,yy],[xx+62,yy]]);
   await touch('touchEnd');assert.notDeepEqual(await frame(),rotated,'pinch changes the rendered view');
   await page.locator(btn('reset')).tap();await page.locator(btn('camera')).tap();
   await page.locator(marker).tap();
  }
  if(i===1){
   await page.locator(marker).tap();
   assert.equal((await read()).entries.at(-1).completedAt,null,'short hold must not complete');
   await touch('touchStart',[[x,y]]);await page.waitForTimeout(740);await touch('touchEnd');
  }
  if(i===2){
   await stroke([[x,y],[Math.max(10,x-55),y+35]]);
   assert.equal((await read()).entries.at(-1).completedAt,null,'missed bridge slot must not complete');
   const slot=await center('.celebration-slot');await stroke([[x,y],slot]);
  }
  if(i===3)await stroke([[x,y],[Math.min(x+155,380),y]]);
  if(i===4)await page.locator('.celebration-choice '+btn('fan')).tap();
  if(i===5){
   assert(await page.locator(btn('star-2')).isDisabled());for(let j=0;j<3;j++)await page.locator(btn('star-'+j)).tap();
  }
  if(i===6){
   const loc=await page.locator('[data-dial-center]').evaluate(n=>{const b=n.getBoundingClientRect();return [b.x,b.y];});
   const theta=Math.atan2(y-loc[1],x-loc[0]),r=Math.hypot(x-loc[0],y-loc[1]);
   const points=Array.from({length:7},(_,n)=>[loc[0]+Math.cos(theta-n*.16)*r,loc[1]+Math.sin(theta-n*.16)*r]);await stroke(points,'mouse');
  }
  if(i===7)await stroke([[x,y],[x+6,y+55]]);
  if(i===8){
   const range=page.locator('[data-focus-range]');await range.focus();await page.keyboard.press('End');
  }
  if(i===9)await stroke([[x,y],[x+47,y-26],[x+104,y+12],[x+163,y-19]]);
  await page.getByText(SCENES[id].end,{exact:true}).first().waitFor();
  await page.waitForFunction(({key,id})=>Boolean(JSON.parse(localStorage.getItem(key)).entries.find(e=>e.id===id)?.completedAt),{key:STORAGE_KEY,id:entry.id});
  if(shots){await page.waitForTimeout(700);await page.screenshot({path:shots+'/'+id+'.png'});}
  await close();assert.equal((await read()).entries.length,i+2);assert(await page.locator(selectors.panel).isVisible());console.log('3D actual input:',id);
 }
 const skipped=await select(SCENE_IDS[0]);
 // Close while booting or ready, then confirm the check-in is still durable.
 await ready(selectors.mode);
 assert(await page.locator('.celebration-canvas canvas').evaluate(c=>{const lose=c.getContext('webgl2')?.getExtension('WEBGL_lose_context');if(!lose)return false;lose.loseContext();return true;}));
 await ready(selectors.flat);assert.equal(await page.locator('.celebration canvas').count(),0);
 await close();assert.equal((await read()).entries.find(e=>e.id===skipped.id).completedAt,null);
 const next=page.locator('#today-panel [data-action="check-in"]').first();assert.equal(await next.evaluate(element=>document.activeElement===element),true);
 assert.equal(await next.evaluate(element=>element.hasAttribute('data-pointer-focus')),true);
 const oldButton=page.locator('[data-action="entry"][data-id="'+fixture.old.id+'"]').first();await oldButton.tap();await page.locator('#modal [data-action="replay"]').tap();
 await ready('[data-three-kind="plant"]');await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#modal').open);
 await ctx.close();
 // In the 2D low-motion edition, the controls are present and preserve results.
 const low=await makePage(setup(1),{reducedMotion:'reduce',viewport:{width:320,height:680}});
 await low.page.locator(selectors.toggle).tap();await low.page.locator('#today-panel [data-action="check-in"]').first().tap();
 await low.page.locator(selectors.flat).waitFor();assert.equal(await low.page.locator('.celebration canvas').count(),0);
 assert.match(await low.page.locator('[data-mode-label]').innerText(),/减少动态效果/);
 // Every mechanic has an equivalent native control, even without dragging.
 const kind=await low.page.locator(selectors.flat).getAttribute('data-celebration-scene'),mechanic=SCENES[kind].mechanic;
 const fallbackControl=SCENES[kind].alternative?btn('alternative'):mechanic==='choice'?'.celebration-choice '+btn('spiral'):'.celebration-actions '+btn('main');
 for(let i=0;i<(mechanic==='sequence'?3:1);i++)await low.page.locator(fallbackControl).tap();
 await low.page.getByText(SCENES[kind].end,{exact:true}).first().waitFor();
 await low.page.locator(selectors.close).tap();
 assert(await low.page.locator(selectors.panel).isVisible());
 await low.context.close();
 const blocked=await makePage(setup(2));
 await blocked.context.route('**/celebrations/world.mjs',route=>route.abort());
 await blocked.page.locator(selectors.toggle).tap();
 await blocked.page.evaluate(()=>{Math.random=()=>.01;});
 await blocked.page.locator('#today-panel [data-action="check-in"]').first().tap();
 await blocked.page.locator(selectors.flat).waitFor();
 assert.match(await blocked.page.locator('[data-mode-label]').innerText(),/平面模式/);
 await blocked.page.locator('.celebration-actions '+btn('main')).tap();
 await blocked.page.getByText(SCENES['dawn-window'].end,{exact:true}).first().waitFor();
 await blocked.page.locator('#modal .modal-top button').tap();
 assert.equal(await blocked.page.locator(selectors.root).count(),0);
 await blocked.context.close();
 const offline=await makePage(setup(1),{serviceWorkers:'allow'});
 await offline.page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 const cached=await offline.page.evaluate(async()=>{let r=await caches.match(new URL('./celebrations/world.mjs',location.href));return r?.ok;});assert.equal(cached,true);
 await offline.context.setOffline(true);await offline.page.reload();
 await offline.page.locator(selectors.toggle).tap();
 await offline.page.evaluate(()=>{Math.random=()=>.99;});
 await offline.page.locator('#today-panel [data-action="check-in"]').first().tap();
 await offline.page.locator(selectors.mode).waitFor();
 assert.equal(await offline.page.locator(selectors.root).getAttribute('data-celebration-scene'),'aurora-trace');
 await offline.page.locator(btn('alternative')).tap();
 await offline.page.getByText(SCENES['aurora-trace'].end,{exact:true}).first().waitFor();
 await offline.page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).entries.at(-1).completedAt!==null,STORAGE_KEY);
 await offline.page.locator(selectors.close).tap();
 await offline.context.close();
 assert.deepEqual(errors,[]);console.log('PASS: 10 live scenes, native controls, orbit/zoom, durable skip, legacy replay, reduced motion, failed load, context loss, offline.');
}finally{await browser?.close();await new Promise(r=>{server.close(r);server.closeAllConnections();});}
