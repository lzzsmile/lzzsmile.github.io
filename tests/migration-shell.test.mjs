import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('root is a nonredirect placeholder without app scripts or manifest',()=>{
 const html=read('index.html');
 assert.match(html,/<main>\s*<h1>Welcome!<\/h1>\s*<\/main>/);
 assert.doesNotMatch(html,/<script\b|http-equiv=["']refresh|rel=["']manifest/i);
});
test('Days Matter, Star Garden and Huashen install scopes and storage namespaces stay distinct',()=>{
 const base='https://lzzsmile.github.io/';
 for(const folder of ['days-matter/','star-garden/','huashen/']){
  const url=new URL(folder,base),manifest=JSON.parse(read(folder+'manifest.webmanifest'));
  for(const field of ['id','scope','start_url'])assert.equal(new URL(manifest[field],url).pathname,'/'+folder);
  for(const icon of manifest.icons)assert.ok(new URL(icon.src,url).pathname.startsWith('/'+folder));
 }
 assert.match(read('days-matter/app.js'),/niannian\.days\.v1:/);
 assert.match(read('star-garden/model.mjs'),/starwish-garden:data:v1/);
 assert.match(read('huashen/source/src/App.tsx'),/morph-preferences-v1/);
 assert.match(read('huashen/source/src/engine/storage.ts'),/morph-studio-clips/);
 assert.match(read('huashen/source/src/engine/character-packs.ts'),/morph-character-packs-v1/);
});
