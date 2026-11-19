import test from 'node:test';
import assert from 'node:assert/strict';
import {ENDINGS,emptyState,addWish,checkIn,finishCelebration,undoEntry,stats,exportData,parseBackup,validateState,STORAGE_KEY,BACKUP_KEY} from '../star-garden/model.mjs';
const create=(s,kind='habit',target=3)=>addWish(s,{title:'读喜欢的书',note:'慢慢来',category:'self',kind,target});
const date=day=>new Date(`2026-11-${String(day).padStart(2,'0')}T12:00:00`);
test('garden v1 backup and storage namespaces remain compatible',()=>{const s=emptyState();const w=create(s);checkIn(s,w.id,'读了两页',date(1));assert.deepEqual(parseBackup(JSON.stringify(exportData(s))),s);assert.equal(STORAGE_KEY,'starwish-garden:data:v1');assert.equal(BACKUP_KEY,'starwish-garden:before-import:v1');});
test('garden empty state and statistics are non-destructive',()=>{const s=emptyState(),before=JSON.stringify(s);assert.deepEqual(stats(s),{total:0,flowers:0,today:0,active:0,days:0});validateState(s);assert.equal(JSON.stringify(s),before);});
test('garden habit counts nonconsecutive days and rejects duplicate check-in',()=>{const s=emptyState(),w=create(s);checkIn(s,w.id,'',date(1));assert.throws(()=>checkIn(s,w.id,'',date(1)),/今天已经/);checkIn(s,w.id,'',date(3));assert.equal(w.entries.length,2);assert.equal(s.pending.length,0);assert.equal(stats(s).days,2);});
test('garden completion survives interrupted celebration and retains ending choice',()=>{const s=emptyState(),w=create(s,'once');const {celebration}=checkIn(s,w.id,'开心',date(1));s.pending[0].ending='dance';const restored=parseBackup(JSON.stringify(exportData(s)));assert.equal(restored.pending[0].id,celebration.id);assert.equal(restored.pending[0].ending,'dance');assert.equal(restored.stamps.length,0);assert.throws(()=>checkIn(s,w.id,'',date(2)),/已经开花/);});
test('garden finishing celebration twice produces only one stamp',()=>{const s=emptyState(),w=create(s,'once');const {celebration}=checkIn(s,w.id,'',date(1));const stamp=finishCelebration(s,celebration.id,'hug');assert.equal(finishCelebration(s,celebration.id,'hug'),stamp);assert.equal(s.stamps.length,1);assert.equal(s.pending.length,0);validateState(s);});
for(const ending of Object.keys(ENDINGS)){
  test(`garden legacy ${ending} backup preserves pending choice and stamp completion is idempotent`,()=>{
    const state=emptyState();const wish=addWish(state,{title:'一个小愿望',category:'self',kind:'once'});
    const {celebration}=checkIn(state,wish.id);celebration.ending=ending;
    const restored=parseBackup(JSON.stringify(exportData(state)));assert.equal(restored.pending[0].ending,ending);
    const stamp=finishCelebration(restored,celebration.id,ending);
    assert.equal(finishCelebration(restored,celebration.id,ending),stamp);assert.equal(restored.stamps.length,1);assert.equal(restored.pending.length,0);
    assert.equal(parseBackup(JSON.stringify(exportData(restored))).stamps[0].ending,ending);
  });
}
test('garden undo removes related stamp, preserves other wishes and permits growth again',()=>{const s=emptyState(),other=create(s),w=create(s,'once');const {celebration}=checkIn(s,w.id,'',date(1));finishCelebration(s,celebration.id,'fireworks');undoEntry(s,w.id,w.entries[0].id);assert.equal(s.stamps.length,0);assert.equal(s.pending.length,0);assert.equal(w.entries.length,0);assert.equal(s.wishes.find(x=>x.id===other.id),other);assert(checkIn(s,w.id,'重新开始',date(2)).celebration);validateState(s);});
test('garden archive retains history and restore allows another day',()=>{const s=emptyState(),w=create(s);checkIn(s,w.id,'',date(1));w.archived=true;assert.throws(()=>checkIn(s,w.id,'',date(2)),/暂时不在/);assert.equal(w.entries.length,1);w.archived=false;checkIn(s,w.id,'',date(2));assert.equal(w.entries.length,2);validateState(s);});
test('garden rejects invalid backups without changing current state',()=>{const s=emptyState(),w=create(s),before=JSON.stringify(s);checkIn(s,w.id,'',date(1));const malformed=structuredClone(s);malformed.wishes[0].entries.push({...malformed.wishes[0].entries[0]});assert.throws(()=>validateState(malformed));assert.throws(()=>parseBackup('{}'));assert.throws(()=>parseBackup('not json'));assert.equal(w.entries.length,1);assert.equal(JSON.parse(before).wishes.length,1);});
test('garden personalization including long Chinese names and birthday round-trips',()=>{const s=emptyState();s.settings={recipient:'小愿',companion:'小星',dedication:'每一小步，都算数。',birthday:'02-29',shirt:'#96aabc'};assert.deepEqual(parseBackup(JSON.stringify(exportData(s))).settings,s.settings);s.settings.birthday='02-30';assert.throws(()=>validateState(s));});

import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function gardenWorker(){const handlers={},keys=[];const base='https://example.test/star-garden/';const self={location:{href:base+'sw.js',origin:'https://example.test'},addEventListener:(name,fn)=>handlers[name]=fn};vm.runInNewContext(readFileSync(new URL('../star-garden/sw.js',import.meta.url),'utf8'),{self,URL,Response,fetch:async()=>{throw Error('offline');},caches:{open:async()=>({match:async key=>{keys.push(key);return new Response('offline garden');}})}});return {keys,fetch(url,mode='navigate'){let response;handlers.fetch({request:{url:new URL(url,base).href,method:'GET',mode},respondWith:p=>response=p});return response;}};}
test('garden offline reload handles every tab fragment and entry query',async()=>{const worker=gardenWorker();for(const path of ['./#home','./#wishes','./#stamps','./#settings','./?from=home#home','./index.html#settings']){const result=worker.fetch(path);assert.ok(result,path);assert.equal(await (await result).text(),'offline garden');}assert(worker.keys.every(k=>k==='https://example.test/star-garden/'));});
test('garden worker does not intercept another app or arbitrary navigation',()=>{const worker=gardenWorker();for(const path of ['../days-matter/','../days-matter/#home','./unknown#home','https://other.test/star-garden/'])assert.equal(worker.fetch(path),undefined);});
