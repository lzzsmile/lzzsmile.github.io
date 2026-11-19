import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { CharacterId } from '../types';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterPackConfig, PackFaceSlot } from './character-packs';

export interface FaceSurface { center: [number, number, number]; radii?: [number, number, number] }
export interface FaceSlot { center: [number, number]; size: [number, number]; surface: FaceSurface; orientation?: [number, number, number] }
export interface CharacterRig {
  root: THREE.Group;
  head: THREE.Object3D;
  arms: THREE.Group[];
  defaultEyes: THREE.Group[];
  defaultMouth: THREE.Group;
  slots: { left: FaceSlot; right: FaceSlot; mouth: FaceSlot };
  restHeadY: number;
  imported?: boolean;
  restHeadPosition?: THREE.Vector3;
  restHeadQuaternion?: THREE.Quaternion;
  mixer?: THREE.AnimationMixer;
  clips?: Partial<Record<'idle' | 'wave' | 'bounce' | 'nod', THREE.AnimationClip>>;
}

export function isBuiltinCharacter(id: string) { return ['hamster', 'cat', 'robot', 'sprout'].includes(id); }

function material(color: string | number, roughness = .65, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function sphere(parent: THREE.Object3D, mat: THREE.Material, pos: number[], scale: number[], detail = 24) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, detail, Math.max(12, Math.floor(detail * .75))), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  parent.add(mesh);
  return mesh;
}

function box(parent: THREE.Object3D, mat: THREE.Material, pos: number[], size: number[], radius = .08) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  parent.add(mesh);
  return mesh;
}

function tube(parent: THREE.Object3D, points: THREE.Vector3[], radius: number, mat: THREE.Material, segments = 20) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 6, false), mat);
  parent.add(mesh);
  return mesh;
}

function shapeMesh(parent: THREE.Object3D, coords: number[][], mat: THREE.Material, z: number, depth = .025) {
  const shape = new THREE.Shape();
  coords.forEach((p, i) => i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1]));
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, steps: 1 }), mat);
  mesh.position.z = z;
  parent.add(mesh);
  return mesh;
}

export function slotZ(slot: FaceSlot, x: number, y: number) {
  const { center: c, radii: r } = slot.surface;
  if (!r) return c[2] + .018;
  return c[2] + r[2] * Math.sqrt(Math.max(.025, 1 - ((x - c[0]) / r[0]) ** 2 - ((y - c[1]) / r[1]) ** 2)) + .018;
}

function cartoonEye(head: THREE.Group, slot: FaceSlot, mat: THREE.Material, white: THREE.Material) {
  const eye = new THREE.Group();
  const [x, y] = slot.center;
  eye.position.set(x, y, slotZ(slot, x, y) + .024);
  sphere(eye, mat, [0, 0, 0], [.105, .15, .045], 20);
  sphere(eye, white, [-.028, .049, .039], [.027, .037, .012], 12);
  sphere(eye, white, [.031, -.048, .039], [.012, .016, .008], 10);
  head.add(eye);
  return eye;
}

function mouth(head: THREE.Group, slot: FaceSlot, mat: THREE.Material, white: THREE.Material, teeth: boolean) {
  const group = new THREE.Group();
  const [x, y] = slot.center;
  group.position.set(x, y, slotZ(slot, x, y) + .015);
  tube(group, [new THREE.Vector3(-.13, .03, 0), new THREE.Vector3(0, -.03, .014), new THREE.Vector3(.13, .03, 0)], .017, mat, 12);
  if (teeth) box(group, white, [0, -.035, .018], [.105, .085, .025], .012);
  head.add(group);
  return group;
}

function arm(root: THREE.Group, x: number, coat: THREE.Material, skin: THREE.Material, robot = false) {
  const joint = new THREE.Group();
  joint.position.set(x, 1.32, .02);
  joint.rotation.z = x < 0 ? -.18 : .18;
  if (robot) {
    sphere(joint, skin, [0, -.08, 0], [.18, .18, .18], 16);
    box(joint, coat, [0, -.32, 0], [.24, .45, .28], .09);
  } else {
    sphere(joint, coat, [0, -.24, 0], [.23, .43, .24]);
  }
  sphere(joint, skin, [0, -.57, .035], [.205, .21, .19], 20);
  root.add(joint);
  return joint;
}

function normalSlots(headR: [number, number, number], mouthSurface?: FaceSurface): CharacterRig['slots'] {
  const head: FaceSurface = { center: [0, 0, 0], radii: headR };
  return {
    left: { center: [-.43, .075], size: [.68, .65], surface: head },
    right: { center: [.43, .075], size: [.68, .65], surface: head },
    mouth: { center: [0, -.46], size: [.72, .48], surface: mouthSurface ?? head },
  };
}

/** Self-contained procedural characters. Each rig owns its geometry/materials. */
export function createCharacter(id: CharacterId): CharacterRig {
  if (!isBuiltinCharacter(id)) throw new Error('请先载入自定义角色包');
  const root = new THREE.Group();
  const head = new THREE.Group();
  root.add(head);
  const ink = material('#293632');
  const white = material('#fffdf6', .6);
  const pink = material('#d78b84', .7);
  const arms: THREE.Group[] = [];
  let slots: CharacterRig['slots'];

  if (id === 'hamster') {
    const fur = material('#cf9e61', .82);
    const light = material('#f4dcb3', .9);
    const suit = material('#303f41', .65);
    const lapel = material('#465354', .58);
    const gold = material('#d6af6b', .38, .45);
    head.position.y = 2.03;
    sphere(head, fur, [0, 0, 0], [1.06, .91, .77], 32);
    sphere(head, light, [0, -.38, .61], [.83, .49, .32], 28);
    [-1, 1].forEach(s => {
      sphere(head, fur, [s * .78, .76, -.09], [.36, .40, .22]);
      sphere(head, pink, [s * .79, .78, .087], [.235, .26, .055], 20);
      sphere(head, light, [s * .78, -.30, .39], [.30, .31, .22], 20);
    });
    const nose = sphere(head, pink, [0, -.22, .953], [.13, .085, .055], 18);
    nose.rotation.z = Math.PI;
    for (let i = 0; i < 3; i++) {
      const tuft = sphere(head, fur, [(i - 1) * .13, .88, .02], [.09, .20, .09], 12);
      tuft.rotation.z = -.25 + i * .23;
    }
    box(root, suit, [0, .90, -.01], [1.16, 1.26, .78], .24);
    shapeMesh(root, [[-.31, 1.49], [.31, 1.49], [0, .72]], white, .394);
    shapeMesh(root, [[-.12, 1.40], [.12, 1.40], [.08, 1.24], [0, 1.18], [-.08, 1.24]], ink, .435);
    shapeMesh(root, [[-.055, 1.22], [.055, 1.22], [.09, .88], [0, .79], [-.09, .88]], ink, .438);
    shapeMesh(root, [[-.54, 1.45], [-.30, 1.53], [-.12, .87], [-.43, 1.14], [-.31, 1.24]], lapel, .425);
    shapeMesh(root, [[.54, 1.45], [.30, 1.53], [.12, .87], [.43, 1.14], [.31, 1.24]], lapel, .425);
    sphere(root, gold, [-.33, 1.24, .455], [.035, .035, .013], 12);
    [.74, .50].forEach(y => sphere(root, ink, [.12, y, .42], [.038, .038, .018], 12));
    [-1, 1].forEach(s => {
      box(root, suit, [s * .32, .29, -.01], [.41, .57, .55], .12);
      sphere(root, light, [s * .33, .06, .16], [.28, .13, .34], 20);
      arms.push(arm(root, s * .68, suit, fur));
    });
    slots = normalSlots([1.06, .91, .77], { center: [0, -.38, .61], radii: [.83, .49, .32] });
  } else if (id === 'cat') {
    const fur = material('#e8d3b5', .86);
    const cream = material('#fff0d6', .88);
    const sweater = material('#c88170', .9);
    const cuff = material('#b86c5d', .9);
    head.position.y = 2.05;
    sphere(head, fur, [0, 0, 0], [1.02, .87, .74], 32);
    sphere(head, cream, [0, -.35, .55], [.72, .43, .30], 28);
    [-1, 1].forEach(s => {
      const ear = new THREE.Group();
      ear.position.set(s * .68, .58, -.04);
      ear.rotation.z = -s * .18;
      shapeMesh(ear, [[-.34, 0], [-.24, .62], [-.08, .72], [.34, .03]], fur, -.1, .24);
      shapeMesh(ear, [[-.22, .08], [-.16, .53], [-.09, .57], [.21, .10]], pink, .165, .015);
      head.add(ear);
      for (let k = 0; k < 3; k++) {
        tube(head, [new THREE.Vector3(s * .66, -.29 - k * .095, .66), new THREE.Vector3(s * .96, -.29 - k * .105 + (1 - k) * .045, .55), new THREE.Vector3(s * 1.13, -.29 - k * .105 + (1 - k) * .085, .42)], .010, material('#9c8d7b'), 8);
      }
    });
    shapeMesh(head, [[-.11, -.20], [.11, -.20], [0, -.30]], pink, .87, .025);
    sphere(root, sweater, [0, .91, 0], [.67, .78, .45], 28);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.34, .055, 8, 32), cuff);
    collar.position.set(0, 1.51, .06); collar.rotation.x = Math.PI / 2; root.add(collar);
    for (let i = -3; i <= 3; i++) box(root, cuff, [i * .12, .42, .382], [.025, .15, .035], .01);
    [-1, 1].forEach(s => {
      sphere(root, fur, [s * .31, .21, 0], [.24, .31, .24]);
      sphere(root, cream, [s * .31, .055, .15], [.28, .12, .32]);
      arms.push(arm(root, s * .67, sweater, cream));
    });
    tube(root, [new THREE.Vector3(.39, .39, -.20), new THREE.Vector3(.85, .44, -.36), new THREE.Vector3(1.04, .81, -.38), new THREE.Vector3(.95, 1.10, -.36)], .13, fur, 24);
    sphere(root, cream, [.95, 1.10, -.36], [.14, .16, .14], 16);
    slots = normalSlots([1.02, .87, .74], { center: [0, -.35, .55], radii: [.72, .43, .30] });
    slots.left.center = [-.41, .075]; slots.right.center = [.41, .075];
    slots.mouth.center = [0, -.44]; slots.mouth.size = [.64, .43];
  } else if (id === 'robot') {
    const shell = material('#87aca6', .4, .16);
    const edge = material('#c5d8c9', .45, .2);
    const panel = material('#273d3b', .64, .06);
    const orange = material('#eea16e', .5, .05);
    const led = new THREE.MeshStandardMaterial({ color: '#f5c885', emissive: '#c98c3d', emissiveIntensity: .28, roughness: .4 });
    head.position.y = 2.12;
    box(head, shell, [0, 0, -.02], [1.92, 1.61, 1.15], .35);
    box(head, edge, [0, -.02, .57], [1.69, 1.32, .13], .30);
    box(head, panel, [0, -.02, .66], [1.53, 1.18, .08], .25);
    [-1, 1].forEach(s => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .18, 20), edge);
      ear.rotation.z = Math.PI / 2; ear.position.set(s * 1.015, .05, -.10); head.add(ear);
      sphere(head, orange, [s * 1.11, .05, -.10], [.07, .15, .15], 16);
    });
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(.035, .04, .30, 10), edge);
    aerial.position.set(.36, .94, -.12); head.add(aerial);
    sphere(head, orange, [.36, 1.11, -.12], [.115, .115, .115], 16);
    box(root, shell, [0, .94, 0], [1.18, 1.10, .78], .22);
    box(root, edge, [0, .99, .42], [.82, .69, .085], .12);
    box(root, panel, [-.07, 1.08, .48], [.51, .25, .045], .055);
    for (let k = 0; k < 4; k++) box(root, led, [-.25 + k * .105, 1.07, .51], [.046, .10 + (k % 2) * .05, .015], .01);
    sphere(root, orange, [.25, .80, .50], [.08, .08, .04], 16);
    for (let i = 0; i < 3; i++) box(root, panel, [-.27 + i * .105, .80, .487], [.045, .08, .018], .008);
    [-1, 1].forEach(s => {
      sphere(root, panel, [s * .29, .35, 0], [.16, .22, .17], 16);
      box(root, shell, [s * .30, .18, .05], [.39, .38, .49], .10);
      box(root, edge, [s * .30, .055, .17], [.44, .12, .60], .08);
      arms.push(arm(root, s * .71, shell, edge, true));
    });
    const surface: FaceSurface = { center: [0, 0, .711] };
    slots = {
      left: { center: [-.37, .18], size: [.58, .60], surface },
      right: { center: [.37, .18], size: [.58, .60], surface },
      mouth: { center: [0, -.31], size: [.72, .39], surface },
    };
  } else {
    const leaf = material('#85a77b', .82);
    const stem = material('#526e49', .82);
    const light = material('#c9da9c', .9);
    const pot = material('#c08e70', .9);
    head.position.y = 1.94;
    sphere(head, leaf, [0, 0, 0], [1.0, .94, .76], 32);
    sphere(head, light, [0, -.32, .53], [.79, .54, .30], 28);
    tube(head, [new THREE.Vector3(0, .82, -.05), new THREE.Vector3(.04, 1.14, -.07), new THREE.Vector3(.02, 1.25, -.08)], .055, stem, 12);
    [-1, 1].forEach(s => {
      const blade = sphere(head, leaf, [s * .23, 1.11, -.05], [.38, .14, .17], 20);
      blade.rotation.z = s * .36;
      tube(head, [new THREE.Vector3(s * .03, 1.1, .10), new THREE.Vector3(s * .25, 1.13, .10), new THREE.Vector3(s * .48, 1.21, .02)], .012, stem, 8);
      sphere(head, material('#b4c886', .9), [s * .71, -.23, .56], [.14, .08, .035], 14);
    });
    sphere(root, light, [0, .87, 0], [.62, .70, .43], 26);
    const container = new THREE.Mesh(new THREE.CylinderGeometry(.63, .45, .55, 28), pot);
    container.position.set(0, .48, .02); root.add(container);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.62, .065, 8, 32), pot);
    lip.position.set(0, .755, .02); lip.rotation.x = Math.PI / 2; root.add(lip);
    box(root, light, [0, .47, .58], [.21, .19, .025], .035);
    tube(root, [new THREE.Vector3(0, .41, .606), new THREE.Vector3(0, .52, .606), new THREE.Vector3(.04, .55, .606)], .012, stem, 8);
    [-1, 1].forEach(s => {
      sphere(root, stem, [s * .28, .16, .03], [.18, .20, .18]);
      sphere(root, leaf, [s * .28, .06, .15], [.27, .11, .29]);
      arms.push(arm(root, s * .62, light, leaf));
    });
    slots = normalSlots([1, .94, .76], { center: [0, -.32, .53], radii: [.79, .54, .30] });
    slots.left.center = [-.40, .10]; slots.right.center = [.40, .10];
    slots.mouth.center = [0, -.40]; slots.mouth.size = [.64, .43];
  }

  const featureMaterial = id === 'robot' ? new THREE.MeshBasicMaterial({ color: '#f5cd88' }) : ink;
  const defaultEyes = [cartoonEye(head, slots.left, featureMaterial, white), cartoonEye(head, slots.right, featureMaterial, white)];
  const defaultMouth = mouth(head, slots.mouth, featureMaterial, white, id === 'hamster');
  return { root, head, arms, slots, defaultEyes, defaultMouth, restHeadY: head.position.y };
}

export function createImportedCharacter(gltf: GLTF, config: CharacterPackConfig): CharacterRig {
  const model = gltf.scene;
  const head = model.getObjectByName(config.headNode);
  if (!head) throw new Error('模型默认场景中没有配置的头部节点');
  const headAncestors = new Set<THREE.Object3D>();
  for (let p: THREE.Object3D | null = head; p; p = p.parent) headAncestors.add(p);
  for (const name of config.hideMeshes) {
    const mesh = model.getObjectByName(name);
    let containsMesh = false;
    mesh?.traverse(o => { if ((o as THREE.Mesh).isMesh) containsMesh = true; });
    if (!mesh || !containsMesh || headAncestors.has(mesh)) throw new Error(`无法隐藏 ${name}：对象需是独立五官网格，且不能包含头部`);
    mesh.visible = false;
  }
  const root = new THREE.Group();
  const fit = new THREE.Group();
  fit.add(model); root.add(fit);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  if (bounds.isEmpty() || !Number.isFinite(size.length()) || size.y < .0001) throw new Error('模型没有有效的角色尺寸');
  const scale = Math.min(3.25 / size.y, 2.25 / Math.max(.01, size.x), 2.5 / Math.max(.01, size.z));
  fit.scale.setScalar(scale);
  fit.position.set(-center.x * scale, -bounds.min.y * scale + .01, -center.z * scale);
  const convertSlot = (slot: PackFaceSlot): FaceSlot => ({
    center: [slot.position[0], slot.position[1]],
    size: [slot.width, slot.height],
    surface: { center: [0, 0, slot.position[2]] },
    orientation: slot.rotation ?? [0, 0, 0],
  });
  const slots = { left: convertSlot(config.faceSlots.leftEye), right: convertSlot(config.faceSlots.rightEye), mouth: convertSlot(config.faceSlots.mouth) };
  const ink = material('#253633');
  const white = material('#fff6df');
  const makeFeatureGroup = (slot: FaceSlot) => {
    const g = new THREE.Group();
    g.position.set(slot.center[0], slot.center[1], slot.surface.center[2] + .025);
    g.rotation.set(...(slot.orientation ?? [0, 0, 0]));
    head.add(g);
    return g;
  };
  const defaultEyes = [slots.left, slots.right].map(slot => {
    const eye = makeFeatureGroup(slot);
    sphere(eye, white, [0, 0, 0], [slot.size[0] * .29, slot.size[1] * .31, slot.size[0] * .035], 18);
    sphere(eye, ink, [0, 0, slot.size[0] * .04], [slot.size[0] * .14, slot.size[1] * .21, slot.size[0] * .035], 16);
    sphere(eye, white, [-slot.size[0] * .045, slot.size[1] * .075, slot.size[0] * .075], [slot.size[0] * .04, slot.size[1] * .045, slot.size[0] * .01], 10);
    return eye;
  });
  const defaultMouth = makeFeatureGroup(slots.mouth);
  tube(defaultMouth, [new THREE.Vector3(-slots.mouth.size[0] * .22, .015, 0), new THREE.Vector3(0, -slots.mouth.size[1] * .09, .008), new THREE.Vector3(slots.mouth.size[0] * .22, .015, 0)], slots.mouth.size[0] * .023, ink, 12);
  const clips: CharacterRig['clips'] = {};
  for (const [meaning, name] of Object.entries(config.animations ?? {})) {
    const clip = gltf.animations.find(a => a.name === name);
    if (!clip) throw new Error(`找不到动作 ${name}`);
    clips[meaning as keyof NonNullable<CharacterRig['clips']>] = clip;
  }
  return { root, head, arms: [], defaultEyes, defaultMouth, slots, restHeadY: head.position.y, restHeadPosition: head.position.clone(), restHeadQuaternion: head.quaternion.clone(), imported: true, mixer: new THREE.AnimationMixer(model), clips };
}

export function disposeObject(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => materials.add(m));
  });
  geometries.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
}
