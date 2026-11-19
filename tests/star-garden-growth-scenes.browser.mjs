// Only isolated synthetic local storage and a random loopback HTTP server.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {extname} from 'node:path';
import {emptyState,addTask,checkIn,STORAGE_KEY,localDate} from '../star-garden/growth-model.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const repo=new URL('../',import.meta.url),shots=process.env.GARDEN_SCREENSHOTS||'/tmp/star-garden-growth-scenes';
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;if(!path.startsWith('/star-garden/'))return res.writeHead(404).end();const file=new URL('.'+(path.endsWith('/')?path+'index.html':path),repo);res.writeHead(200,{'Content-Type':({'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[extname(file.pathname)]||'application/octet-stream'}).end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/star-garden/`;
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block',locale:'zh-CN'}),page=await context.newPage(),errors=[];let count=0;
await context.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
const kinds=['sunrise','highfive','plant','wind','postcard','rhythm'];
const fixture=emptyState();fixture.settings.recipient='小晴 <晴天>';fixture.settings.companion='同行的人';fixture.settings.dedication='今天认真做的小事，都会成为你的光。\n明天也一起慢慢向前。';
for(const kind of kinds){const task=addTask(fixture,{title:`测试 ${kind}`,schedule:'daily'});const entry=checkIn(fixture,task.id,localDate());entry.interaction=kind;}
const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);
const close=async()=>{await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#modal').open);await page.waitForTimeout(80);};

const open=async kind=>{const id=fixture.entries.find(e=>e.interaction===kind).id;await page.locator(`[data-action="entry"][data-id="${id}"]`).first().click();await page.locator('#modal [data-action="replay"]').click();await page.locator(`[data-three-kind="${kind}"]`).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-celebrate]').disabled);assert.equal(await page.locator('.three-viewport canvas').count(),1,'WebGL scene must initialize, not fallback');return id;};
try{
 await mkdir(shots,{recursive:true});await page.goto(base);
 await page.evaluate(({s,k})=>{localStorage.clear();localStorage.setItem(k,JSON.stringify(s));},{s:fixture,k:STORAGE_KEY});
 await page.goto(base+'#journey?date='+localDate());await page.reload();
 for(const width of [320,390,1024]){
  await page.setViewportSize({width,height:844});
  for(const kind of kinds){
   const id=await open(kind);const b=await page.locator('.three-viewport canvas').boundingBox();
   assert(b.width>0&&b.height>0);assert(b.x>=0&&b.x+b.width<=width+1);
   await page.mouse.move(b.x+b.width*.4,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.6,b.y+b.height*.6,{steps:8});await page.mouse.up();await page.mouse.wheel(0,-100);
   await page.locator('[data-reset]').click();await close();assert.equal((await read()).entries.length,6);
   await open(kind);await page.locator('[data-celebrate]').focus();await page.keyboard.press('Enter');
   await page.waitForFunction(({k,id})=>Boolean(JSON.parse(localStorage.getItem(k)).entries.find(e=>e.id===id).completedAt),{k:STORAGE_KEY,id});
   assert.equal(await page.locator('[data-celebrate]').isDisabled(),true);
   if(width===390)await page.screenshot({path:shots+'/'+kind+'-3d.png'});
   await close();assert.equal(await page.locator('.three-viewport canvas').count(),0);count++;
  }
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:count,errors,screenshots:shots}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
