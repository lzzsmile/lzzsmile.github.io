import { mkdir, writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { zipSync, strToU8 } from 'fflate';
import { createCharacter } from '../src/engine/characters.ts';
import { decodeCharacterPack } from '../src/engine/character-packs.ts';

// GLTFExporter uses FileReader to finalize its binary Blob in browsers.
(globalThis as any).FileReader = class {
  result: ArrayBuffer | string | null = null;
  onloadend?: () => void;
  readAsArrayBuffer(blob: Blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); }
  readAsDataURL(blob: Blob) { blob.arrayBuffer().then(result => { this.result = `data:${blob.type};base64,${Buffer.from(result).toString('base64')}`; this.onloadend?.(); }); }
};

const rig = createCharacter('robot');
rig.root.name = 'CoralBot';
rig.head.name = 'Head';
rig.arms[0].name = 'ArmLeft';
rig.arms[1].name = 'ArmRight';
rig.defaultEyes.forEach(eye => rig.head.remove(eye));
rig.head.remove(rig.defaultMouth);
const changed = new Set<THREE.Material>();
rig.root.traverse(o => {
  if (!(o as THREE.Mesh).isMesh) return;
  const mats = (o as THREE.Mesh).material;
  for (const m of Array.isArray(mats) ? mats : [mats]) {
    if (changed.has(m)) continue;
    changed.add(m);
    const color = (m as THREE.MeshStandardMaterial).color;
    if (color?.getHexString() === '87aca6') color.set('#cf8e82');
    else if (color?.getHexString() === 'c5d8c9') color.set('#ead8bf');
  }
});
const quaternions = (angles: number[]) => angles.flatMap(z => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, z)).toArray());
const idle = new THREE.AnimationClip('Idle', 2, [new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 1, 2], quaternions([0, .035, 0]))]);
const wave = new THREE.AnimationClip('Wave', 1.8, [new THREE.QuaternionKeyframeTrack('ArmRight.quaternion', [0, .35, .65, .95, 1.25, 1.55, 1.8], quaternions([.18, 2.5, 2.7, 2.4, 2.7, 2.5, .18]))]);
const model = await new GLTFExporter().parseAsync(rig.root, { binary: true, animations: [idle, wave] }) as ArrayBuffer;
const config = {
  version: 1,
  id: 'coral-bot',
  name: '绯绯',
  subtitle: '导入的珊瑚机器人',
  headNode: 'Head',
  faceSlots: {
    leftEye: { position: [-.37, .18, .711], rotation: [0, 0, 0], width: .58, height: .60 },
    rightEye: { position: [.37, .18, .711], rotation: [0, 0, 0], width: .58, height: .60 },
    mouth: { position: [0, -.31, .711], rotation: [0, 0, 0], width: .72, height: .39 },
  },
  hideMeshes: [],
  animations: { idle: 'Idle', wave: 'Wave' },
};
const archive = zipSync({ 'character.json': strToU8(JSON.stringify(config, null, 2)), 'model.glb': new Uint8Array(model) }, { level: 6 });
const result = decodeCharacterPack(archive);
await mkdir('../examples', { recursive: true });
await writeFile('../examples/coral-bot.zip', archive);
await writeFile('../examples/character.example.json', JSON.stringify(config, null, 2));
console.log(JSON.stringify({ id: result.id, bytes: archive.length, modelBytes: model.byteLength }));
