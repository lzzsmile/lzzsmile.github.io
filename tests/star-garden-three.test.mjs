import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createTerrain,createTrees,createCompanion,createLandmark,createFireflies} from '../star-garden/scene3d/components.mjs';
import {sceneMarkup} from '../star-garden/three-interactions.mjs';
test('procedural objects have finite vertex coordinates',()=>{for(const obj of [createTerrain(),createTrees(),createCompanion(),createFireflies(),...['sunrise','highfive','plant','wind','postcard','rhythm'].map(createLandmark)])obj.traverse(o=>{if(o.geometry)assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));});});
test('3D markup escapes user input and provides loading progress',()=>{const html=sceneMarkup('sunrise',{companion:'<img>'},{title:'<script>'});assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;img&gt;'));assert.ok(html.includes('<progress'));});
test('scene has no image or model downloads',async()=>{for(const f of ['components.mjs','world.mjs']){const source=await readFile(new URL('../star-garden/scene3d/'+f,import.meta.url),'utf8');assert.doesNotMatch(source,/TextureLoader|GLTFLoader|https?:\/\//);}});
