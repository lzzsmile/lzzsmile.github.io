import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENES,SCENE_IDS} from '../star-garden/celebrations/catalog.mjs';
import {celebrationMarkup} from '../star-garden/celebrations/interaction.mjs';
import {fallbackArt} from '../star-garden/celebrations/fallback.mjs';
import {buildGarden} from '../star-garden/celebrations/scenery.mjs';
import {angularDelta,focusValue} from '../star-garden/celebrations/gestures.mjs';
import {chooseInteraction,emptyState,localDate,addTask,checkIn,validateState,exportData,parseBackup,finishInteraction,stats} from '../star-garden/growth-model.mjs';
const old=['sunrise','highfive','plant','wind','postcard','rhythm'];
test('only the ten new mechanics are drawn, with equal-sized intervals and no immediate repeats',()=>{
 assert.equal(SCENE_IDS.length,10);assert.equal(new Set(Object.values(SCENES).map(a=>a.mechanic)).size,10);
 for(const last of [null,...SCENE_IDS,...old]){
  const eligible=SCENE_IDS.filter(id=>id!==last);
  assert.deepEqual(eligible.map((_,i)=>chooseInteraction(last,()=>(i+.5)/eligible.length)),eligible);
 }
 assert.throws(()=>chooseInteraction(null,()=>1));assert.throws(()=>chooseInteraction(null,()=>NaN));
});
test('legacy IDs survive backup round trips unchanged; celebration is never another step',()=>{
 const s=emptyState(),date=localDate();
 for(const id of old){
  const e=checkIn(s,addTask(s,{title:id}).id,date);e.interaction=id;s.lastInteraction=id;
 }
 const e=checkIn(s,addTask(s,{title:'散步'}).id,date,'',new Date(),()=>.5);
 assert.ok(SCENE_IDS.includes(e.interaction));assert.equal(e.completedAt,null);
 finishInteraction(s,e.id);const first=e.completedAt;
 finishInteraction(s,e.id,'2027-01-01T00:00:00.000Z');
 assert.equal(e.completedAt,first);assert.equal(stats(s,date).total,7);
 assert.deepEqual(parseBackup(JSON.stringify(exportData(s))).entries,s.entries);
 const invalid=structuredClone(s);invalid.entries[0].interaction='unknown';assert.throws(()=>validateState(invalid));
});
test('each scene builds procedural geometry and has a distinct immediate start and static finish',()=>{
 for(const [id,d] of Object.entries(SCENES)){
  const stage=buildGarden(d,'#f1b74b');
  for(const p of [0,.5,1]){
   const state={p,done:p===1,step:p===1?3:0,choice:'fan',point:null};
   stage.userData.update(state);
   stage.traverse(o=>assert(o.position.toArray().every(Number.isFinite),id));
  }
  const start={p:0,done:false,step:0},done={p:1,done:true,step:3,choice:'fan'};
  assert.notEqual(fallbackArt(d,start),fallbackArt(d,done),id);
  assert.match(celebrationMarkup(id,{id:'x',title:'<img src=x>'}),/记录已保存/);
  assert.doesNotMatch(celebrationMarkup(id,{title:'<img src=x>'}),/<img src=x>/);
  assert.match(celebrationMarkup(id,{title:'散步'},{replay:true}),/已记录 · 重温/);
 }
});
test('dial remains continuous across the atan2 wrap; focusing snaps near the target',()=>{
 assert(Math.abs(angularDelta(Math.PI-.02,-Math.PI+.02)-.04)<1e-8);
 assert(Math.abs(angularDelta(-Math.PI+.04,Math.PI-.03)+.07)<1e-8);
 assert.equal(focusValue(0),0);assert.equal(focusValue(24),1/3);assert.equal(focusValue(90),1);
});
