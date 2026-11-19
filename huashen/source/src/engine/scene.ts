import * as THREE from 'three';
import type { FaceFrame, FaceTuning, GestureId, SceneSettings } from '../types';
import { createCharacter, createImportedCharacter, disposeObject, isBuiltinCharacter, slotZ, type CharacterRig, type FaceSlot } from './characters';
import { parseCharacterModel, disposeLoadedModel, type CharacterPack } from './character-packs';

type PatchName = 'left' | 'right' | 'mouth';
interface FacePatch {
  name: PatchName;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  mask: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  material: THREE.MeshBasicMaterial;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

const BACKGROUNDS = {
  studio: { background: '#f0e9dd', floor: '#e7ddce', fog: '#f0e9dd' },
  mint: { background: '#c8dcd1', floor: '#b9d0c3', fog: '#c8dcd1' },
  night: { background: '#283d49', floor: '#314b58', fog: '#283d49' },
};

function clamp(value: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, value)); }

function defaultTuning(tuning: FaceTuning): FaceTuning {
  return {
    eyeScale: Number.isFinite(tuning?.eyeScale) ? tuning.eyeScale : 1,
    mouthScale: Number.isFinite(tuning?.mouthScale) ? tuning.mouthScale : 1,
    eyeSpread: Number.isFinite(tuning?.eyeSpread) ? tuning.eyeSpread : 1,
    mouthY: Number.isFinite(tuning?.mouthY) ? tuning.mouthY : 0,
    feather: Number.isFinite(tuning?.feather) ? tuning.feather : .30,
  };
}

/** Renders only the character scene; no HTML UI or original face enters recordings. */
export class CharacterScene {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 9 / 16, .1, 30);
  private floor: THREE.Mesh;
  private shadow: THREE.Mesh;
  private shadowTexture: THREE.CanvasTexture;
  private rig: CharacterRig;
  private patches: FacePatch[] = [];
  private settings: SceneSettings;
  private source: HTMLVideoElement | null = null;
  private face: FaceFrame | null = null;
  private lastFaceSeen = -Infinity;
  private lastSample = -Infinity;
  private lastRender = 0;
  private animation: { type: GestureId; start: number } | null = null;
  private disposed = false;
  private headRotation = new THREE.Vector3();
  private lastVideoTime = -1;
  private preparedCustom: { id: string; rig: CharacterRig } | null = null;
  private customLoadSequence = 0;
  private idleAction: THREE.AnimationAction | null = null;
  private gestureAction: THREE.AnimationAction | null = null;
  private gestureTime = 0;
  private poseQuaternion = new THREE.Quaternion();

  constructor(canvas: HTMLCanvasElement, settings: SceneSettings) {
    this.canvas = canvas;
    this.settings = { ...settings, character: isBuiltinCharacter(settings.character) ? settings.character : 'hamster', tuning: defaultTuning(settings.tuning) };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    this.camera.position.set(0, 1.74, 7.45);
    this.camera.lookAt(0, 1.74, 0);
    this.scene.add(new THREE.HemisphereLight('#fff7eb', '#738682', 2.35));
    const key = new THREE.DirectionalLight('#fff3dc', 3.1);
    key.position.set(-3, 5, 6); this.scene.add(key);
    const fill = new THREE.DirectionalLight('#d8edf3', 1.25);
    fill.position.set(4, 2, 3); this.scene.add(fill);
    const rim = new THREE.DirectionalLight('#fff3dc', 2.1);
    rim.position.set(1, 4, -4); this.scene.add(rim);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#e7ddce', roughness: 1 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -.035;
    this.scene.add(this.floor);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d')!;
    const gradient = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(29,39,35,.36)');
    gradient.addColorStop(.45, 'rgba(29,39,35,.20)');
    gradient.addColorStop(1, 'rgba(29,39,35,0)');
    sctx.fillStyle = gradient; sctx.fillRect(0, 0, 128, 128);
    this.shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshBasicMaterial({ map: this.shadowTexture, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.set(0, -.026, .08);
    this.scene.add(this.shadow);
    this.rig = createCharacter(this.settings.character);
    this.scene.add(this.rig.root);
    this.makePatches();
    this.setSettings(this.settings);
    this.resize(canvas.width || 720, canvas.height || 1280);
  }

  setSettings(partial: Partial<SceneSettings>) {
    if (this.disposed) return;
    const changedCharacter = partial.character && partial.character !== this.settings.character;
    const nextSettings = { ...this.settings, ...partial, tuning: partial.tuning ? defaultTuning({ ...this.settings.tuning, ...partial.tuning }) : this.settings.tuning };
    if (changedCharacter) {
      let next: CharacterRig;
      if (isBuiltinCharacter(nextSettings.character)) next = createCharacter(nextSettings.character);
      else if (this.preparedCustom?.id === nextSettings.character) { next = this.preparedCustom.rig; this.preparedCustom = null; }
      else throw new Error('请先载入此自定义角色');
      this.disposePatches();
      this.scene.remove(this.rig.root);
      this.disposeRig(this.rig);
      this.rig = next;
      this.scene.add(this.rig.root);
      this.headRotation.set(0, 0, 0);
      this.settings = nextSettings;
      this.animation = null;
      this.gestureAction = null;
      this.idleAction = this.rig.mixer && this.rig.clips?.idle ? this.rig.mixer.clipAction(this.rig.clips.idle) : null;
      this.idleAction?.play();
      this.makePatches();
    }
    this.settings = nextSettings;
    if (partial.tuning || changedCharacter) this.updatePatches();
    const colors = BACKGROUNDS[this.settings.scene] ?? BACKGROUNDS.studio;
    this.scene.background = new THREE.Color(colors.background);
    this.scene.fog = new THREE.Fog(colors.fog, 12, 24);
    (this.floor.material as THREE.MeshStandardMaterial).color.set(colors.floor);
    this.camera.zoom = clamp(this.settings.zoom || 1, .75, 1.35);
    this.camera.updateProjectionMatrix();
  }

  /** Prepare one imported model. Await this before selecting its custom: ID. */
  async registerCustomCharacter(pack: CharacterPack) {
    if (this.disposed) throw new Error('拍摄场景已关闭');
    if (this.settings.character === pack.id || this.preparedCustom?.id === pack.id) return;
    const sequence = ++this.customLoadSequence;
    const gltf = await parseCharacterModel(pack);
    let rig: CharacterRig;
    try { rig = createImportedCharacter(gltf, pack.config); }
    catch (error) { disposeLoadedModel(gltf.scene); throw error; }
    if (this.disposed || sequence !== this.customLoadSequence) { this.disposeRig(rig); throw new Error('角色切换已取消'); }
    if (this.preparedCustom) this.disposeRig(this.preparedCustom.rig);
    this.preparedCustom = { id: pack.id, rig };
  }

  unregisterCustomCharacter(id: string) {
    this.customLoadSequence++;
    if (this.settings.character === id) this.setSettings({ character: 'hamster' });
    if (this.preparedCustom?.id === id) { this.disposeRig(this.preparedCustom.rig); this.preparedCustom = null; }
  }

  setSource(video: HTMLVideoElement | null) {
    this.source = video;
    this.lastVideoTime = -1;
    if (!video) { this.face = null; this.lastFaceSeen = -Infinity; }
  }

  updateFace(frame: FaceFrame | null) {
    if (frame && frame.points?.length >= 468) {
      this.face = frame;
      this.lastFaceSeen = performance.now();
    }
    // Brief dropout hysteresis avoids a flash when tracking misses one frame.
    else if (performance.now() - this.lastFaceSeen > 320) this.face = null;
  }

  gesture(id: GestureId) {
    const clip = this.rig.clips?.[id];
    if (clip && this.rig.mixer) {
      this.gestureAction?.fadeOut(.12);
      this.idleAction?.fadeOut(.12);
      this.gestureAction = this.rig.mixer.clipAction(clip).reset().setLoop(THREE.LoopOnce, 1);
      this.gestureAction.clampWhenFinished = true;
      this.gestureAction.fadeIn(.12).play();
      this.gestureTime = 0;
    } else this.animation = { type: id, start: performance.now() };
  }

  resize(width: number, height: number) {
    if (this.disposed) return;
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(now: number) {
    if (this.disposed) return;
    const dt = Math.min(.1, this.lastRender ? (now - this.lastRender) / 1000 : 1 / 30);
    this.lastRender = now;
    const t = now / 1000;
    const live = !!(this.face && this.source && this.source.readyState >= 2 && this.source.videoWidth > 0 && now - this.lastFaceSeen < 650);
    if (live && now - this.lastSample > 30 && this.source!.currentTime !== this.lastVideoTime) {
      this.lastSample = now;
      this.lastVideoTime = this.source!.currentTime;
      this.sampleFace();
    }
    this.patches.forEach(p => { p.mesh.visible = live; });
    this.rig.defaultEyes.forEach(e => { e.visible = !live; });
    this.rig.defaultMouth.visible = !live;
    const blinkPhase = t % 5.7;
    const blink = blinkPhase > 5.4 ? Math.max(.10, Math.abs((blinkPhase - 5.55) / .15)) : 1;
    this.rig.defaultEyes.forEach(e => { e.scale.y = blink; });

    const targetX = live && this.settings.followHead ? clamp(this.face!.pitch, -.32, .32) : Math.sin(t * .7) * .025;
    const targetY = live && this.settings.followHead ? clamp(-this.face!.yaw, -.42, .42) : Math.sin(t * .45) * .08;
    const targetZ = live && this.settings.followHead ? clamp(-this.face!.roll, -.25, .25) : Math.sin(t * .9) * .035;
    this.headRotation.lerp(new THREE.Vector3(targetX, targetY, targetZ), 1 - Math.exp(-dt * 11));
    if (this.rig.imported) {
      this.rig.head.position.copy(this.rig.restHeadPosition!);
      this.rig.head.quaternion.copy(this.rig.restHeadQuaternion!);
      this.rig.mixer?.update(dt);
      if (this.gestureAction) {
        this.gestureTime += dt;
        if (this.gestureTime >= this.gestureAction.getClip().duration) {
          this.gestureAction.fadeOut(.15); this.gestureAction = null; this.idleAction?.reset().fadeIn(.15).play();
        }
      }
      this.poseQuaternion.setFromEuler(new THREE.Euler(this.headRotation.x, this.headRotation.y, this.headRotation.z));
      this.rig.head.quaternion.multiply(this.poseQuaternion);
    } else {
      this.rig.head.rotation.set(this.headRotation.x, this.headRotation.y, this.headRotation.z);
      this.rig.head.position.y = this.rig.restHeadY + Math.sin(t * 1.8) * .013;
    }
    this.rig.root.position.y = Math.sin(t * 1.8) * .009;
    this.rig.root.rotation.z = Math.sin(t * .75) * .013;
    this.rig.arms.forEach((a, i) => { a.rotation.z = (i === 0 ? -.18 : .18) + Math.sin(t * 1.5 + i) * .035; });
    if (this.animation) {
      const elapsed = (now - this.animation.start) / 1000;
      const envelope = Math.sin(Math.min(1, elapsed / 1.8) * Math.PI);
      if (elapsed > 1.8) this.animation = null;
      else if (this.animation.type === 'wave') {
        if (this.rig.arms[1]) this.rig.arms[1].rotation.z = .18 + envelope * (2.35 + .14 * Math.sin(elapsed * 18));
        else this.rig.root.rotation.z += Math.sin(elapsed * 9) * .07 * envelope;
        this.rig.head.rotation.z -= envelope * .09;
      } else if (this.animation.type === 'bounce') {
        this.rig.root.position.y += Math.abs(Math.sin(elapsed * Math.PI * 2.2)) * .20 * envelope;
        this.rig.arms.forEach((a, i) => { a.rotation.z += (i ? 1 : -1) * envelope * .55; });
      } else this.rig.head.rotation.x += Math.sin(elapsed * 11) * .16 * envelope;
    }
    this.renderer.render(this.scene, this.camera);
  }

  private makePatches() {
    this.patches = (['left', 'right', 'mouth'] as PatchName[]).map(name => {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = name === 'mouth' ? 192 : 256;
      const ctx = canvas.getContext('2d', { alpha: true })!;
      const mask = document.createElement('canvas'); mask.width = canvas.width; mask.height = canvas.height;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: true, depthWrite: false, toneMapped: false, alphaTest: .005 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 10, 8), material);
      mesh.renderOrder = 2;
      mesh.visible = false;
      this.rig.head.add(mesh);
      return { name, canvas, ctx, mask, texture, material, mesh };
    });
    this.updatePatches();
  }

  private adjustedSlot(name: PatchName): FaceSlot {
    const base = this.rig.slots[name];
    const tune = this.settings.tuning;
    const scale = clamp(name === 'mouth' ? tune.mouthScale : tune.eyeScale, .65, 1.4);
    return {
      ...base,
      center: [name === 'mouth' ? base.center[0] : base.center[0] * clamp(tune.eyeSpread, .75, 1.25), base.center[1] + (name === 'mouth' ? clamp(tune.mouthY, -.2, .2) : 0)],
      size: [base.size[0] * scale, base.size[1] * scale],
    };
  }

  private updatePatches() {
    this.patches.forEach(patch => {
      const slot = this.adjustedSlot(patch.name);
      const pos = patch.mesh.geometry.attributes.position;
      const uv = patch.mesh.geometry.attributes.uv;
      const orientation = slot.orientation ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...slot.orientation)) : null;
      const vector = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const x = slot.center[0] + (uv.getX(i) - .5) * slot.size[0];
        const y = slot.center[1] + (uv.getY(i) - .5) * slot.size[1];
        if (orientation) {
          vector.set(x - slot.center[0], y - slot.center[1], .03).applyQuaternion(orientation);
          pos.setXYZ(i, slot.center[0] + vector.x, slot.center[1] + vector.y, slot.surface.center[2] + vector.z);
        } else pos.setXYZ(i, x, y, slotZ(slot, x, y) + .012);
      }
      pos.needsUpdate = true;
      patch.mesh.geometry.computeBoundingSphere();
      const ctx = patch.mask.getContext('2d')!;
      const w = patch.mask.width, h = patch.mask.height;
      ctx.clearRect(0, 0, w, h);
      ctx.save(); ctx.scale(1, h / w);
      const feather = clamp(this.settings.tuning.feather, .10, .60);
      const gradient = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w * .495);
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(1 - feather, '#fff');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, w); ctx.restore();
    });
  }

  private sampleFace() {
    const video = this.source;
    const frame = this.face;
    if (!video || !frame) return;
    const points = frame.points;
    const vw = video.videoWidth, vh = video.videoHeight;
    for (const p of this.patches) {
      // Output is mirrored like a selfie: source image-right eye maps to output-left.
      const corners = p.name === 'left' ? [362, 263] : p.name === 'right' ? [33, 133] : [61, 291];
      const a = points[corners[0]], b = points[corners[1]];
      if (!a || !b) continue;
      const left = a.x < b.x ? a : b, right = a.x < b.x ? b : a;
      let cx = (left.x + right.x) * .5 * vw;
      let cy = (left.y + right.y) * .5 * vh;
      const dx = (right.x - left.x) * vw, dy = (right.y - left.y) * vh;
      const span = Math.max(8, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);
      let sw = span * 1.65, sh = span * 1.35;
      if (p.name === 'mouth') {
        const top = points[0], bottom = points[17];
        if (top && bottom) { cx = (left.x + right.x) * .5 * vw; cy = (top.y + bottom.y) * .5 * vh; }
        sw = span * 1.40;
        sh = Math.max(span * .82, top && bottom ? Math.abs(bottom.y - top.y) * vh * 1.55 : 0);
      }
      const { ctx, canvas } = p;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(-canvas.width / sw, canvas.height / sh);
      ctx.rotate(-angle);
      try { ctx.drawImage(video, -cx, -cy, vw, vh); }
      catch { ctx.restore(); continue; }
      ctx.restore();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(p.mask, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      p.texture.needsUpdate = true;
    }
  }

  private disposePatches() {
    this.patches.forEach(p => { this.rig.head.remove(p.mesh); p.mesh.geometry.dispose(); p.material.dispose(); p.texture.dispose(); });
    this.patches = [];
  }

  private disposeRig(rig: CharacterRig) {
    rig.mixer?.stopAllAction();
    if (rig.mixer) rig.mixer.uncacheRoot(rig.mixer.getRoot());
    if (rig.imported) disposeLoadedModel(rig.root);
    else disposeObject(rig.root);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.customLoadSequence++;
    this.disposePatches();
    this.scene.remove(this.rig.root);
    this.disposeRig(this.rig);
    if (this.preparedCustom) { this.disposeRig(this.preparedCustom.rig); this.preparedCustom = null; }
    disposeObject(this.scene);
    this.shadowTexture.dispose();
    this.renderer.dispose();
    this.source = null;
    this.face = null;
  }
}
