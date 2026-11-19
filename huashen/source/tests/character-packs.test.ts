import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { zipSync, unzipSync, strToU8 } from 'fflate';
import 'fake-indexeddb/auto';
import * as THREE from 'three';
import { createCharacter, createImportedCharacter, disposeObject } from '../src/engine/characters';
import { CharacterScene } from '../src/engine/scene';
import { decodeCharacterPack, validateCharacterConfig, validateCharacterModel, importCharacterPack, loadCharacterPacks, deleteCharacterPack, parseCharacterModel, disposeLoadedModel, PACK_LIMITS } from '../src/engine/character-packs';

const bytes = new Uint8Array(await readFile(new URL('../../examples/coral-bot.zip', import.meta.url)));
const entries = unzipSync(bytes);
const sample = decodeCharacterPack(bytes);

function withConfig(change: (config: any) => void) {
  const c = JSON.parse(new TextDecoder().decode(entries['character.json']));
  change(c);
  return zipSync({ ...entries, 'character.json': strToU8(JSON.stringify(c)) });
}

function changeGlb(change: (json: any) => void, extraBin = new Uint8Array(0)) {
  const original = new DataView(sample.model);
  const jsonLength = original.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(sample.model, 20, jsonLength)));
  const originalBin = new Uint8Array(sample.model, 20 + jsonLength + 8);
  const bin = new Uint8Array(originalBin.length + extraBin.length);
  bin.set(originalBin); bin.set(extraBin, originalBin.length);
  if (extraBin.length) json.buffers[0].byteLength = bin.length;
  change(json);
  const encoded = new TextEncoder().encode(JSON.stringify(json));
  const length = Math.ceil(encoded.length / 4) * 4;
  const result = new ArrayBuffer(12 + 8 + length + 8 + bin.length);
  const v = new DataView(result);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, result.byteLength, true);
  v.setUint32(12, length, true); v.setUint32(16, 0x4e4f534a, true);
  const js = new Uint8Array(result, 20, length); js.fill(32); js.set(encoded);
  v.setUint32(20 + length, bin.length, true); v.setUint32(24 + length, 0x004e4942, true);
  new Uint8Array(result, 28 + length).set(bin);
  return result;
}

test('generated role pack parses with three slots and real animation bindings', async () => {
  assert.equal(sample.id, 'custom:coral-bot');
  const info = validateCharacterModel(sample.model, sample.config);
  assert.ok(info.triangles > 100 && info.triangles <= PACK_LIMITS.triangles);
  const gltf = await parseCharacterModel(sample);
  const rig = createImportedCharacter(gltf, sample.config);
  assert.equal(rig.head.name, 'Head');
  assert.ok(rig.clips?.idle && rig.clips.wave);
  const bounds = new THREE.Box3().setFromObject(rig.root).getSize(new THREE.Vector3());
  assert.ok(bounds.y <= 3.4 && bounds.x <= 2.4);
  disposeLoadedModel(rig.root);
});

test('role import persists bytes in IndexedDB and survives an independent read', async () => {
  await deleteCharacterPack(sample.id);
  const imported = await importCharacterPack(new File([bytes], 'coral-bot.zip'));
  const saved = (await loadCharacterPacks()).find(p => p.id === imported.id);
  assert.ok(saved);
  assert.equal(saved.model.byteLength, sample.model.byteLength);
  assert.deepEqual(new Uint8Array(saved.model), new Uint8Array(sample.model));
  await assert.rejects(importCharacterPack(new File([bytes], 'duplicate.zip')), /已存在/);
  await deleteCharacterPack(imported.id);
  assert.equal((await loadCharacterPacks()).some(p => p.id === imported.id), false);
});

test('rejects unsupported config version, NaN, unknown fields, missing nodes', () => {
  assert.throws(() => decodeCharacterPack(withConfig(c => { c.version = 2; })), /版本/);
  assert.throws(() => validateCharacterConfig({ ...sample.config, faceSlots: { ...sample.config.faceSlots, mouth: { ...sample.config.faceSlots.mouth, width: NaN } } }), /有限数字/);
  assert.throws(() => decodeCharacterPack(withConfig(c => { c.script = 'alert(1)'; })), /不支持的字段/);
  assert.throws(() => decodeCharacterPack(withConfig(c => { c.headNode = 'NoSuchNode'; })), /节点/);
});

test('rejects additional files, nested paths and oversize ZIP before decompression', () => {
  assert.throws(() => decodeCharacterPack(zipSync({ ...entries, 'script.js': strToU8('alert(1)') })), /其他文件|文件夹/);
  assert.throws(() => decodeCharacterPack(zipSync({ 'folder/character.json': entries['character.json'], 'model.glb': entries['model.glb'] })), /文件夹/);
  assert.throws(() => decodeCharacterPack(new Uint8Array(PACK_LIMITS.zipBytes + 1)), /25 MB/);
  const declaredBomb = bytes.slice();
  const view = new DataView(declaredBomb.buffer);
  const eocd = declaredBomb.length - 22;
  const directory = view.getUint32(eocd + 16, true);
  view.setUint32(directory + 24, PACK_LIMITS.unpackedBytes + 1, true);
  assert.throws(() => decodeCharacterPack(declaredBomb), /40 MB/);
});

test('rejects external glTF assets, undeclared extensions, cycles and instance triangle excess', () => {
  assert.throws(() => validateCharacterModel(changeGlb(j => { j.buffers[0].uri = 'https://example.com/model.bin'; }), sample.config), /外部文件/);
  assert.throws(() => validateCharacterModel(changeGlb(j => { j.meshes[0].extensions = { EXT_mesh_gpu_instancing: {} }; }), sample.config), /扩展/);
  assert.throws(() => validateCharacterModel(changeGlb(j => { j.nodes[0].children = [0]; }), sample.config), /循环|多个父/);
  assert.throws(() => validateCharacterModel(changeGlb(j => { const node = j.nodes.find((n: any) => n.mesh !== undefined); for (let i = 0; i < 100; i++) j.nodes.push({ mesh: node.mesh }); }), sample.config), /60,000/);
});

test('rejects bad triangle indices and hiding a head ancestor', () => {
  assert.throws(() => validateCharacterModel(changeGlb(j => {
    const primitive = j.meshes[0].primitives[0];
    primitive.indices = primitive.attributes.POSITION;
  }), sample.config), /索引必须/);
  assert.throws(() => validateCharacterModel(changeGlb(j => {
    const primitive = j.meshes.flatMap((m: any) => m.primitives).find((p: any) => p.indices !== undefined);
    j.accessors[primitive.attributes.POSITION].count = 1;
  }), sample.config), /不存在的顶点/);
  const info = validateCharacterModel(sample.model, sample.config);
  const headIndex = info.json.nodes.findIndex((n: any) => n.name === sample.config.headNode);
  const parentIndex = info.json.nodes.findIndex((n: any) => n.children?.includes(headIndex));
  assert.ok(parentIndex >= 0);
  const bad = changeGlb(j => { j.nodes[parentIndex].name = 'HeadParent'; j.nodes[parentIndex].mesh = 0; });
  assert.throws(() => validateCharacterModel(bad, { ...sample.config, hideMeshes: ['HeadParent'] }), /祖先/);
});

test('checks embedded texture dimensions and aggregate decoded pixel budget', () => {
  const originalBinLength = validateCharacterModel(sample.model, sample.config).bin.length;
  const imageModel = (width: number, height: number, count = 1) => {
    const header = new Uint8Array(24);
    header.set([137, 80, 78, 71, 13, 10, 26, 10]);
    const v = new DataView(header.buffer); v.setUint32(12, 0x49484452); v.setUint32(16, width); v.setUint32(20, height);
    return changeGlb(j => {
      const index = j.bufferViews.length;
      j.bufferViews.push({ buffer: 0, byteOffset: originalBinLength, byteLength: header.length });
      j.images = Array.from({ length: count }, () => ({ bufferView: index, mimeType: 'image/png' }));
    }, header);
  };
  assert.throws(() => validateCharacterModel(imageModel(2049, 512), sample.config), /2048/);
  assert.throws(() => validateCharacterModel(imageModel(2048, 2048, 3), sample.config), /总像素/);
});

test('rejects an import that would exceed the 64 MiB library model budget', async () => {
  const seedId = 'custom:budget-test';
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('morph-character-packs-v1', 1);
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('packs', 'readwrite');
      tx.objectStore('packs').add({ ...sample, id: seedId, model: new ArrayBuffer(PACK_LIMITS.totalModelBytes), importedAt: Date.now() });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    await assert.rejects(importCharacterPack(new File([bytes], 'over-budget.zip')), /64 MiB/);
  } finally { db.close(); await deleteCharacterPack(seedId); }
});

test('repeated custom selection keeps live resources and reloading creates independent resources', async () => {
  // Lifecycle test with only the WebGL/DOM boundary replaced; actual GLB loading,
  // scene selection, animation setup and model disposal all use production code.
  const scene = Object.create(CharacterScene.prototype) as any;
  Object.assign(scene, {
    disposed: false, settings: { character: 'hamster', scene: 'studio', zoom: 1, followHead: true, tuning: { eyeScale: 1, mouthScale: 1, eyeSpread: 1, mouthY: 0, feather: .3 } },
    rig: createCharacter('hamster'), scene: new THREE.Scene(), floor: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial()),
    camera: new THREE.PerspectiveCamera(), headRotation: new THREE.Vector3(), preparedCustom: null, customLoadSequence: 0,
    makePatches() {}, disposePatches() {}, updatePatches() {},
  });
  scene.scene.add(scene.rig.root);
  const geometry = (rig: any) => {
    let found: THREE.BufferGeometry | undefined;
    rig.root.traverse((o: THREE.Object3D) => { if (!found && (o as THREE.Mesh).isMesh) found = (o as THREE.Mesh).geometry; });
    return found!;
  };
  await scene.registerCustomCharacter(sample); scene.setSettings({ character: sample.id });
  const original = scene.rig; const firstGeometry = geometry(original); let disposeCount = 0;
  firstGeometry.addEventListener('dispose', () => disposeCount++);
  await scene.registerCustomCharacter(sample); scene.setSettings({ character: sample.id });
  assert.equal(scene.rig, original); assert.equal(disposeCount, 0); assert.equal(scene.preparedCustom, null);
  scene.setSettings({ character: 'cat' }); assert.equal(disposeCount, 1);
  await scene.registerCustomCharacter(sample); scene.setSettings({ character: sample.id });
  assert.notEqual(scene.rig, original); assert.notEqual(geometry(scene.rig), firstGeometry);
  await scene.registerCustomCharacter(sample); scene.setSettings({ character: sample.id });
  assert.equal(disposeCount, 1);
  scene.disposeRig(scene.rig); disposeObject(scene.floor);
});

test('all built-in models fit the default portrait camera and keep a lightweight triangle budget', () => {
  const camera = new THREE.PerspectiveCamera(35, 9 / 16, .1, 30);
  camera.position.set(0, 1.74, 7.45); camera.lookAt(0, 1.74, 0); camera.updateMatrixWorld(true);
  for (const id of ['hamster', 'cat', 'robot', 'sprout'] as const) {
    const rig = createCharacter(id); rig.root.updateMatrixWorld(true);
    let triangles = 0;
    const projected = new THREE.Vector3();
    rig.root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.attributes.position;
      triangles += (mesh.geometry.index?.count ?? pos.count) / 3;
      for (let i = 0; i < pos.count; i++) {
        projected.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera);
        assert.ok(Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && projected.z >= -1 && projected.z <= 1, `${id} clipped: ${projected.toArray()}`);
      }
    });
    assert.ok(triangles <= 20_000);
    disposeObject(rig.root);
  }
});
