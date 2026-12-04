import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathMarkup,pathStage,remainingToday} from '../star-garden/star-path.mjs';
import {celebrationStep,goalFor,sceneMarkup,mountInteraction} from '../star-garden/three-interactions.mjs';
import {emptyState,addTask,localDate,STORAGE_KEY} from '../star-garden/growth-model.mjs';

test('star path reflects every saved step, including a chapter boundary and undo',()=>{
 for(const [n,chapter,lit] of [[0,0,0],[1,0,1],[12,0,12],[13,1,1],[24,1,12],[25,2,1]]){
   assert.deepEqual(pathStage(n),{steps:n,chapter,lit});
   assert.match(pathMarkup(n),new RegExp('累计 '+n+' 步'));
 }
 assert.equal((pathMarkup(13,{advanced:true}).match(/star-path-new-light/g)||[]).length,1);
 assert.equal((pathMarkup(12).match(/fill="#edf6ae"/g)||[]).length,12);
 assert.equal(pathStage(NaN).steps,0);
});
test('only unfinished active tasks are counted, without changing source list order',()=>{
 const tasks=Object.freeze([{id:'a'},{id:'b'},{id:'c'}].map(Object.freeze));
 assert.deepEqual(remainingToday(tasks,[{taskId:'b'},{taskId:'past'}]),[tasks[0],tasks[2]]);
});
test('six scenes use distinct controls, respect ordering and start ready for interaction',()=>{
 const cases={sunrise:['lamp'],highfive:['palm'],plant:['water','water','water'],wind:['launch'],postcard:['letter','keep'],rhythm:['beat-0','beat-1','beat-2']};
 for(const [kind,gestures] of Object.entries(cases)){
  const result=gestures.reduce((n,g)=>celebrationStep(kind,n,g),0);
  assert.equal(result,goalFor(kind),kind);
  assert.match(sceneMarkup(kind),new RegExp('data-gesture="'+gestures[0]));
  assert.match(sceneMarkup(kind),/data-scene-end data-action="close"/);
 }
 assert.equal(celebrationStep('postcard',0,'keep'),0);
 assert.equal(celebrationStep('rhythm',0,'beat-2'),0);
 assert.equal(celebrationStep('sunrise',0,'palm'),0);
 assert.match(sceneMarkup('wind'),/type="range".*data-wind/);
});

class Element extends EventTarget {
 constructor(owner){super();this.ownerDocument=owner;this.dataset={};this.attrs=new Map();this.open=false;this.disabled=false;this.innerHTML='';this.textContent='';this.children={};}
 querySelector(sel){return this.children[sel]||null;}
 querySelectorAll(){return [];}
 add(sel,el=new Element(this.ownerDocument)){this.children[sel]=el;return el;}
 setAttribute(k,v){this.attrs.set(k,v);}
 toggleAttribute(k,v){if(v)this.attrs.set(k,'');else this.attrs.delete(k);}
 hasAttribute(k){return this.attrs.has(k);}
 focus(){this.ownerDocument.activeElement=this;}
 scrollIntoView(){}
 showModal(){this.open=true;}
 close(){this.open=false;}
 matches(){return false;}
 contains(el){return el===this||Object.values(this.children).includes(el);}
 closest(){return this;}
}
function press(target,dom,action,data={},app){
 const el=new Element(dom);el.dataset={action,...data};el.matches=()=>true;if(app)app.add("origin",el);
 const event=new Event('click',{cancelable:true});Object.defineProperty(event,'target',{value:el});target.dispatchEvent(event);
 return el;
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));

test('reduced motion allows same scene action and writes the celebration only once',()=>{
 const prev=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true});
 const doc={activeElement:null},root=new Element(doc);
 root.matches=()=>true;root.dataset={threeKind:'sunrise'};
 for(const sel of ['.three-viewport','.three-loading','progress','[data-load-label]','[data-feedback]','[data-view-hint]','[data-scene-end]'])root.add(sel);
 const lamp=new Element(doc);lamp.dataset.gesture='lamp';let count=0;
 root.querySelectorAll=sel=>sel==='[data-gesture],[data-wind]'?[lamp]:[];
 const dispose=mountInteraction(root,{onComplete:()=>count++});
 try{
   assert.match(root.children['[data-load-label]'].textContent,/已减少动态效果/);
   const e=new Event('click');Object.defineProperty(e,'target',{value:lamp});root.dispatchEvent(e);const repeat=new Event('click');Object.defineProperty(repeat,'target',{value:lamp});root.dispatchEvent(repeat);
   assert.equal(count,1);assert.equal(lamp.disabled,true);assert.equal(root.children['[data-scene-end]'].textContent,'继续走');
 }finally{dispose();if(prev)globalThis.matchMedia=prev;else delete globalThis.matchMedia;}
});

test('entry point: show companion stage, today tasks, durable check-in, dismiss and focus next task',async()=>{
 const doc=new EventTarget(),win=new EventTarget(),map=new Map();doc.hidden=false;doc.activeElement=null;
 const app=new Element(doc),modal=new Element(doc),toast=new Element(doc),main=new Element(doc);
 const deck=app.add('#today-panel'),heading=new Element(doc), toggle=new Element(doc),room=app.add('#main',main),next=app.add('[data-today] [data-action="check-in"]');
 const sceneBody=modal.add('.modal-body');modal.add('.modal-top button');sceneBody.add('[data-three-kind]');
 const active=sceneBody.children['[data-three-kind]'];active.dataset.threeKind='sunrise';
 for(const sel of ['.three-viewport','.three-loading','progress','[data-load-label]','[data-feedback]','[data-view-hint]','[data-scene-end]'])active.add(sel);
 const t=toast;t.classList={add(){},remove(){}};doc.body={classList:{add(){},remove(){}}};
 doc.querySelector=sel=>({'#app':app,'#modal':modal,'#main':room,'#toast':toast,'#today-panel':deck,'#today-heading':heading,'[data-focus-key="toggle-today"]':toggle}[sel]||app.querySelector(sel));
 doc.querySelectorAll=()=>[];app.querySelectorAll=()=>[];
 const state=emptyState(),date=localDate(),a=addTask(state,{title:'读书 10 分钟',schedule:'once',startDate:date}),b=addTask(state,{title:'散步',schedule:'once',startDate:date});
 map.set(STORAGE_KEY,JSON.stringify(state));map.set('unrelated-app','keep');
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const loc={href:'https://local.test/star-garden/#today',hash:'#today'};
 const hist={state:null,pushState(s){this.state=s;},replaceState(s){this.state=s;},back(){this.state=null;win.dispatchEvent(new Event('popstate'));}};
 win.scrollTo=()=>{};
 const timers=[];const setTimeoutFake=(cb,ms)=>{timers.push(cb);return timers.length};
 const stubs={document:doc,window:win,navigator:{locks:{request:async(_,cb)=>cb()},onLine:true},localStorage:store,history:hist,location:loc,matchMedia:()=>({matches:true}),setInterval:()=>0,setTimeout:setTimeoutFake,clearTimeout:()=>{}};
 const saved=Object.fromEntries(Object.keys(stubs).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(stubs))Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
 try{
  await import('../star-garden/growth-app.mjs?star-path-fixture');
  assert.match(app.innerHTML,/sg-stage/);assert.match(app.innerHTML,/data-action="tap-companion"/);
  assert.match(app.innerHTML,new RegExp('task-'+a.id));assert.match(app.innerHTML,new RegExp('task-'+b.id));
  assert.doesNotMatch(app.innerHTML,/class="tabbar"/);
  press(doc,doc,'toggle-resonance');assert.match(app.innerHTML,/is-resonating/);
  press(doc,doc,'toggle-resonance');assert.doesNotMatch(app.innerHTML,/is-resonating/);
  const opener=press(doc,doc,'check-in',{id:a.id,date,focusKey:'task-'+a.id},app);opener.isConnected=false;
  await wait();assert.equal(JSON.parse(store.getItem(STORAGE_KEY)).entries.length,1);
  assert.equal(modal.open,true);assert.match(modal.innerHTML,/记录已保存/);
  press(doc,doc,'close');
  assert.equal(modal.open,false);
  assert.match(app.innerHTML,new RegExp('task-'+b.id));assert.equal(doc.activeElement,next);
  assert.equal(store.getItem('unrelated-app'),'keep');
 }finally{for(const [k,v] of Object.entries(saved)){if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k];}}
});
test('standalone identity remains stable and iPhone layout has safe areas without disabling zoom',async()=>{
 const get=p=>readFile(new URL('../star-garden/'+p,import.meta.url),'utf8');
 const m=JSON.parse(await get('manifest.webmanifest'));
 assert.deepEqual([m.display,m.id,m.start_url,m.scope],['standalone','./','./','./']);
 assert.match(await get('index.html'),/viewport-fit=cover/);
 assert.doesNotMatch(await get('index.html'),/user-scalable=no|maximum-scale/);
 assert.match(await get('star-path.css'),/env\(safe-area-inset-bottom\)/);
});
