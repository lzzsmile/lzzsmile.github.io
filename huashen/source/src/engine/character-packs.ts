import { unzipSync } from 'fflate';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export const PACK_LIMITS = { zipBytes: 25 * 1024 * 1024, unpackedBytes: 40 * 1024 * 1024, totalModelBytes: 64 * 1024 * 1024, triangles: 60_000, textureSide: 2048, texturePixels: 8_388_608, customCount: 12 } as const;
type Vec3 = [number, number, number];
export interface PackFaceSlot { position: Vec3; rotation?: Vec3; width: number; height: number }
export interface CharacterPackConfig {
  version: 1;
  id: string;
  name: string;
  subtitle?: string;
  headNode: string;
  faceSlots: { leftEye: PackFaceSlot; rightEye: PackFaceSlot; mouth: PackFaceSlot };
  hideMeshes: string[];
  animations?: Partial<Record<'idle' | 'wave' | 'bounce' | 'nod', string>>;
}
export interface CharacterPack { id: string; config: CharacterPackConfig; model: ArrayBuffer; cover?: Blob; importedAt: number }
interface GlbInfo { json: any; bin: Uint8Array; triangles: number }
const BUILT_INS = new Set(['hamster', 'cat', 'robot', 'sprout']);
const ALLOWED_ENTRIES = new Set(['character.json', 'model.glb', 'cover.png']);
const DB_NAME = 'morph-character-packs-v1';
const STORE_NAME = 'packs';

function fail(message: string): never { throw new Error(message); }
function object(value: unknown, label: string): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label}必须是对象`);
  return value as Record<string, any>;
}
function text(value: unknown, label: string, max = 64): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f]/.test(value)) fail(`${label}需要填写 1–${max} 个有效字符`);
  return value;
}
function number(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(`${label}必须是 ${min} 到 ${max} 之间的有限数字`);
  return value;
}
function integer(value: unknown, label: string, min: number, max: number) {
  const n = number(value, label, min, max);
  if (!Number.isInteger(n)) fail(`${label}必须是整数`);
  return n;
}
function tuple(value: unknown, label: string, min: number, max: number): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) fail(`${label}必须包含三个数字`);
  return value.map((v, i) => number(v, `${label}[${i}]`, min, max)) as Vec3;
}
function nodeName(value: unknown, label: string) {
  const name = text(value, label, 80);
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) fail(`${label}请使用英文字母开头的节点名，只包含字母、数字、下划线和连字符`);
  return name;
}

export function validateCharacterConfig(raw: unknown): CharacterPackConfig {
  const c = object(raw, 'character.json');
  for (const key of Object.keys(c)) if (!['version', 'id', 'name', 'subtitle', 'headNode', 'faceSlots', 'hideMeshes', 'animations'].includes(key)) fail(`character.json 包含不支持的字段：${key}`);
  if (c.version !== 1) fail('角色包版本不支持，请使用 version: 1');
  const id = text(c.id, '角色 ID', 48);
  if (!/^[a-z][a-z0-9_-]{1,47}$/.test(id) || BUILT_INS.has(id)) fail('角色 ID 需为 2–48 位小写字母、数字、连字符或下划线，且不能使用内置角色 ID');
  const slots = object(c.faceSlots, 'faceSlots');
  for (const key of Object.keys(slots)) if (!['leftEye', 'rightEye', 'mouth'].includes(key)) fail(`未知五官槽位：${key}`);
  const readSlot = (key: string): PackFaceSlot => {
    const s = object(slots[key], `faceSlots.${key}`);
    for (const field of Object.keys(s)) if (!['position', 'rotation', 'width', 'height'].includes(field)) fail(`${key} 包含不支持的字段：${field}`);
    return {
      position: tuple(s.position, `${key}.position`, -1000, 1000),
      rotation: s.rotation === undefined ? undefined : tuple(s.rotation, `${key}.rotation`, -Math.PI * 4, Math.PI * 4),
      width: number(s.width, `${key}.width`, .0001, 1000),
      height: number(s.height, `${key}.height`, .0001, 1000),
    };
  };
  if (!Array.isArray(c.hideMeshes) || c.hideMeshes.length > 32) fail('hideMeshes 必须是最多 32 个节点名称的数组，可填写 []');
  const hideMeshes = c.hideMeshes.map((v: unknown) => nodeName(v, 'hideMeshes 节点'));
  if (new Set(hideMeshes).size !== hideMeshes.length) fail('hideMeshes 不能包含重复名称');
  let animations: CharacterPackConfig['animations'];
  if (c.animations !== undefined) {
    const source = object(c.animations, 'animations');
    animations = {};
    for (const [key, value] of Object.entries(source)) {
      if (!['idle', 'wave', 'bounce', 'nod'].includes(key)) fail(`未知动作名称：${key}`);
      animations[key as keyof NonNullable<CharacterPackConfig['animations']>] = text(value, `animations.${key}`, 100);
    }
  }
  return {
    version: 1, id, name: text(c.name, '角色名称', 24),
    subtitle: c.subtitle === undefined ? undefined : text(c.subtitle, '角色说明', 40),
    headNode: nodeName(c.headNode, 'headNode'),
    faceSlots: { leftEye: readSlot('leftEye'), rightEye: readSlot('rightEye'), mouth: readSlot('mouth') },
    hideMeshes, animations,
  };
}

/** Read the ZIP central directory before inflating any entry. */
function checkZip(bytes: Uint8Array) {
  if (bytes.byteLength > PACK_LIMITS.zipBytes) fail('角色包不能超过 25 MB');
  if (bytes.byteLength < 22) fail('角色包不是有效的 ZIP 文件');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === bytes.length) { end = i; break; }
  }
  if (end < 0) fail('ZIP 目录损坏或不完整');
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) fail('不支持分卷 ZIP');
  const count = view.getUint16(end + 10, true);
  if (count < 2 || count > 3 || count !== view.getUint16(end + 8, true)) fail('ZIP 根目录只能有 character.json、model.glb 和可选 cover.png');
  const directorySize = view.getUint32(end + 12, true);
  let offset = view.getUint32(end + 16, true);
  if (offset + directorySize !== end) fail('ZIP 目录不合法，不支持 ZIP64');
  const names = new Set<string>();
  let unpacked = 0;
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) fail('ZIP 文件目录损坏');
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    if (flags & 1) fail('不支持加密角色包');
    if (method !== 0 && method !== 8) fail('角色包压缩方式不支持，请使用普通 ZIP');
    const size = view.getUint32(offset + 24, true);
    const compressed = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    if (offset + 46 + nameLength + extraLength + commentLength > end || localOffset + 30 > bytes.length) fail('ZIP 文件边界损坏');
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (!ALLOWED_ENTRIES.has(name) || names.has(name)) fail('ZIP 必须直接包含 character.json、model.glb、可选 cover.png，不能包含文件夹或其他文件');
    names.add(name);
    unpacked += size;
    if (!size || unpacked > PACK_LIMITS.unpackedBytes) fail('角色包解压后不能超过 40 MB，且文件不能为空');
    if (name === 'character.json' && size > 64 * 1024) fail('character.json 不能超过 64 KB');
    if (name === 'cover.png' && size > 2 * 1024 * 1024) fail('封面图片不能超过 2 MB');
    if (view.getUint32(localOffset, true) !== 0x04034b50) fail('ZIP 本地文件头损坏');
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    if (dataStart + compressed > view.getUint32(end + 16, true)) fail('ZIP 文件数据超出边界');
    const localName = new TextDecoder().decode(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength));
    if (localName !== name) fail('ZIP 文件名校验失败');
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (offset !== end || !names.has('character.json') || !names.has('model.glb')) fail('角色包缺少 character.json 或 model.glb');
}

function pngSize(bytes: Uint8Array): [number, number] {
  if (bytes.length < 24 || ![137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) fail('PNG 图片格式不正确');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(12, false) !== 0x49484452) fail('PNG 缺少 IHDR 头');
  return [v.getUint32(16, false), v.getUint32(20, false)];
}

function jpegSize(bytes: Uint8Array): [number, number] {
  if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216) fail('JPEG 图片格式不正确');
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 255) fail('JPEG 图片头损坏');
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 217 || marker === 218) break;
    if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) fail('JPEG 图片边界损坏');
    if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) return [bytes[offset + 5] * 256 + bytes[offset + 6], bytes[offset + 3] * 256 + bytes[offset + 4]];
    offset += length;
  }
  fail('无法识别 JPEG 图片尺寸');
}

function checkImageSize(bytes: Uint8Array, mime: string) {
  const [width, height] = mime === 'image/png' ? pngSize(bytes) : mime === 'image/jpeg' ? jpegSize(bytes) : fail('角色贴图只支持嵌入式 PNG 或 JPEG');
  if (!width || !height || width > PACK_LIMITS.textureSide || height > PACK_LIMITS.textureSide) fail('角色贴图及封面宽高不能超过 2048 像素');
  return width * height;
}

function index(value: unknown, length: number, label: string) { return integer(value, label, 0, length - 1); }

/** Strict v1 asset profile: embedded buffers/images, triangles, no runtime code. */
export function validateCharacterModel(model: ArrayBuffer, config: CharacterPackConfig): GlbInfo {
  if (model.byteLength < 28 || model.byteLength > PACK_LIMITS.unpackedBytes) fail('model.glb 大小无效');
  const view = new DataView(model);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== model.byteLength) fail('模型必须是完整的 glTF 2.0 二进制 GLB');
  let json: any;
  let bin = new Uint8Array(0);
  for (let offset = 12; offset < model.byteLength;) {
    if (offset + 8 > model.byteLength) fail('GLB 数据块不完整');
    const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true);
    if (length % 4 || offset + 8 + length > model.byteLength) fail('GLB 数据块越界');
    const chunk = new Uint8Array(model, offset + 8, length);
    if (type === 0x4e4f534a) {
      if (json || offset !== 12 || length > 2 * 1024 * 1024) fail('GLB JSON 数据块无效或过大');
      try { json = JSON.parse(new TextDecoder().decode(chunk)); } catch { fail('GLB JSON 无法解析'); }
    } else if (type === 0x004e4942) {
      if (bin.length) fail('GLB 包含重复的二进制数据块');
      bin = chunk;
    } else fail('角色包 v1 不支持此 GLB 数据块');
    offset += 8 + length;
  }
  if (!json || json.asset?.version !== '2.0' || !bin.length) fail('GLB 缺少有效的模型数据');
  const allowedExtensions = new Set(['KHR_materials_unlit', 'KHR_texture_transform', 'KHR_materials_emissive_strength']);
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    if (json[key] !== undefined && (!Array.isArray(json[key]) || json[key].some((e: unknown) => typeof e !== 'string' || !allowedExtensions.has(e)))) fail('角色包 v1 只支持标准未压缩 GLB 材质，请在导出时关闭 Draco、Meshopt、KTX2 和额外材质扩展');
  }
  function inspect(value: any, depth = 0) {
    if (depth > 32) fail('GLB JSON 层级过深');
    if (typeof value === 'number' && !Number.isFinite(value)) fail('GLB 包含无效数字');
    if (Array.isArray(value)) value.forEach(v => inspect(v, depth + 1));
    else if (value && typeof value === 'object') for (const [key, val] of Object.entries(value)) {
      if (['uri', 'url'].includes(key.toLowerCase())) fail('GLB 不能引用外部文件或 URL；请将模型和贴图全部嵌入 model.glb');
      if (key === 'extensions' && val && typeof val === 'object' && Object.keys(val).some(e => !allowedExtensions.has(e))) fail('模型包含角色包 v1 尚不支持的 glTF 扩展');
      inspect(val, depth + 1);
    }
  }
  inspect(json);
  if (!Array.isArray(json.buffers) || json.buffers.length !== 1 || !Number.isInteger(json.buffers[0].byteLength) || json.buffers[0].byteLength > bin.length || json.buffers[0].byteLength < bin.length - 3) fail('GLB 必须只包含一个内嵌二进制缓冲区');
  const nodes = json.nodes;
  const meshes = json.meshes ?? [];
  const accessors = json.accessors ?? [];
  const views = json.bufferViews ?? [];
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > 256 || !Array.isArray(meshes) || meshes.length > 64 || !Array.isArray(accessors) || accessors.length > 1024 || !Array.isArray(views) || views.length > 1024) fail('模型节点或数据结构数量超过轻量角色限制');
  for (const bv of views) {
    if (bv.buffer !== 0) fail('GLB 缓冲区引用错误');
    integer(bv.byteOffset ?? 0, 'bufferView 偏移', 0, bin.length);
    integer(bv.byteLength, 'bufferView 长度', 1, bin.length);
    if ((bv.byteOffset ?? 0) + bv.byteLength > bin.length) fail('GLB 缓冲区越界');
    if (bv.byteStride !== undefined) integer(bv.byteStride, 'bufferView 步长', 4, 252);
  }
  const componentSizes: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
  const components: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
  for (const a of accessors) {
    if (a.sparse) fail('角色包 v1 不支持 sparse accessor，请导出完整顶点缓冲区');
    const bv = views[index(a.bufferView, views.length, 'accessor 缓冲区')];
    const size = componentSizes[a.componentType], count = components[a.type];
    if (!size || !count) fail('GLB 顶点数据类型不支持');
    const offset = integer(a.byteOffset ?? 0, 'accessor 偏移', 0, bv.byteLength);
    const n = integer(a.count, 'accessor 数量', 1, 1_000_000);
    const stride = bv.byteStride ?? size * count;
    if (stride < size * count || offset + (n - 1) * stride + size * count > bv.byteLength) fail('GLB 顶点数据越界');
    if (a.componentType === 5126) {
      const floats = new DataView(bin.buffer, bin.byteOffset + (bv.byteOffset ?? 0), bv.byteLength);
      for (let i = 0; i < n; i++) for (let k = 0; k < count; k++) if (!Number.isFinite(floats.getFloat32(offset + i * stride + k * 4, true))) fail('GLB 顶点或动画包含非有限数字');
    }
  }
  const meshTriangles = meshes.map((mesh: any) => {
    if (!Array.isArray(mesh.primitives) || !mesh.primitives.length || mesh.primitives.length > 32) fail('GLB 网格分组过多或无效');
    return mesh.primitives.reduce((sum: number, p: any) => {
      if ((p.mode ?? 4) !== 4) fail('角色包 v1 仅支持三角形网格');
      const pos = accessors[index(p.attributes?.POSITION, accessors.length, 'POSITION')];
      if (pos.type !== 'VEC3' || pos.componentType !== 5126) fail('角色位置顶点必须为浮点 VEC3');
      let count = pos.count;
      if (p.indices !== undefined) {
        const a = accessors[index(p.indices, accessors.length, '网格索引')];
        if (a.type !== 'SCALAR' || ![5121, 5123, 5125].includes(a.componentType) || a.normalized) fail('三角形索引必须是未归一化的无符号整数 SCALAR');
        const bv = views[a.bufferView];
        const size = componentSizes[a.componentType];
        const stride = bv.byteStride ?? size;
        const values = new DataView(bin.buffer, bin.byteOffset + (bv.byteOffset ?? 0), bv.byteLength);
        for (let i = 0; i < a.count; i++) {
          const offset = (a.byteOffset ?? 0) + i * stride;
          const value = size === 1 ? values.getUint8(offset) : size === 2 ? values.getUint16(offset, true) : values.getUint32(offset, true);
          if (value >= pos.count) fail('三角形索引指向不存在的顶点');
        }
        count = a.count;
      }
      if (count % 3) fail('三角形索引数量无效');
      return sum + count / 3;
    }, 0);
  });
  let triangles = 0;
  const parents = new Array(nodes.length).fill(0);
  for (const n of nodes) {
    if (n.mesh !== undefined) triangles += meshTriangles[index(n.mesh, meshes.length, '网格节点')];
    if (n.children !== undefined && (!Array.isArray(n.children) || n.children.length > 256)) fail('模型子节点无效');
    for (const child of n.children ?? []) if (++parents[index(child, nodes.length, '子节点')] > 1) fail('模型节点不能有多个父节点');
    for (const key of ['translation', 'rotation', 'scale', 'matrix']) if (n[key] !== undefined) {
      const expected = key === 'matrix' ? 16 : key === 'rotation' ? 4 : 3;
      if (!Array.isArray(n[key]) || n[key].length !== expected || n[key].some((v: unknown) => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e6)) fail(`模型 ${key} 数值无效`);
    }
  }
  if (!triangles || triangles > PACK_LIMITS.triangles) fail('角色模型需包含 1–60,000 个三角形');
  const visited = new Set<number>(), visiting = new Set<number>();
  function visit(i: number, depth: number) {
    if (depth > 64 || visiting.has(i)) fail('模型节点存在循环或层级过深');
    if (visited.has(i)) return;
    visiting.add(i); (nodes[i].children ?? []).forEach((c: number) => visit(c, depth + 1)); visiting.delete(i); visited.add(i);
  }
  nodes.forEach((_: unknown, i: number) => visit(i, 0));
  const skins = json.skins ?? [];
  if (!Array.isArray(skins) || skins.length > 8) fail('角色骨架数量超过限制');
  for (const skin of skins) {
    if (!Array.isArray(skin.joints) || !skin.joints.length || skin.joints.length > 128) fail('单个骨架最多支持 128 个关节');
    skin.joints.forEach((joint: unknown) => index(joint, nodes.length, '骨骼关节'));
  }
  function uniqueNode(name: string) {
    const matches = nodes.filter((n: any) => n.name === name);
    if (matches.length !== 1) fail(`模型中需存在且只存在一个名为 ${name} 的节点`);
    return matches[0];
  }
  const headNode = uniqueNode(config.headNode);
  const headAncestors = new Set([nodes.indexOf(headNode)]);
  let headParent = nodes.findIndex((n: any) => n.children?.includes(nodes.indexOf(headNode)));
  while (headParent >= 0) {
    headAncestors.add(headParent);
    const current = headParent;
    headParent = nodes.findIndex((n: any) => n.children?.includes(current));
  }
  for (const name of config.hideMeshes) {
    const hidden = uniqueNode(name);
    if (headAncestors.has(nodes.indexOf(hidden)) || hidden.mesh === undefined) fail(`隐藏对象 ${name} 必须是独立五官网格，不能隐藏头部或它的祖先节点`);
  }
  const animations = json.animations ?? [];
  if (!Array.isArray(animations) || animations.length > 32) fail('角色动画数量超过限制');
  for (const name of Object.values(config.animations ?? {})) if (animations.filter((a: any) => a.name === name).length !== 1) fail(`模型中找不到唯一的动画：${name}`);
  const images = json.images ?? [];
  if (!Array.isArray(images) || images.length > 8) fail('角色最多包含 8 张贴图');
  let pixels = 0;
  for (const image of images) {
    const bv = views[index(image.bufferView, views.length, '贴图缓冲区')];
    pixels += checkImageSize(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength), image.mimeType);
  }
  if (pixels > PACK_LIMITS.texturePixels) fail('贴图总像素超过 800 万，请减少贴图数量或分辨率');
  return { json, bin, triangles };
}

export function decodeCharacterPack(bytes: Uint8Array): CharacterPack {
  checkZip(bytes);
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: entry => ALLOWED_ENTRIES.has(entry.name) && entry.originalSize <= PACK_LIMITS.unpackedBytes });
  } catch { fail('角色包解压失败，请重新生成普通 ZIP 文件'); }
  if (!entries['character.json'] || !entries['model.glb'] || Object.values(entries).reduce((sum, b) => sum + b.byteLength, 0) > PACK_LIMITS.unpackedBytes) fail('角色包内容缺失或超过大小限制');
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(entries['character.json'])); } catch { fail('character.json 不是有效的 JSON'); }
  const config = validateCharacterConfig(raw);
  const model = entries['model.glb'].slice().buffer as ArrayBuffer;
  validateCharacterModel(model, config);
  let cover: Blob | undefined;
  if (entries['cover.png']) {
    checkImageSize(entries['cover.png'], 'image/png');
    cover = new Blob([entries['cover.png'].slice().buffer as ArrayBuffer], { type: 'image/png' });
  }
  return { id: `custom:${config.id}`, config, model, cover, importedAt: Date.now() };
}

export async function parseCharacterModel(pack: CharacterPack): Promise<GLTF> {
  validateCharacterConfig(pack.config);
  if (pack.id !== `custom:${pack.config.id}`) fail('角色 ID 与配置不一致，请删除后重新导入');
  validateCharacterModel(pack.model, pack.config);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(url => {
    if (url.startsWith('blob:')) return url;
    fail('角色模型尝试读取外部资源，已取消加载');
  });
  try { return await new GLTFLoader(manager).parseAsync(pack.model.slice(0), ''); }
  catch (error) { fail(`模型加载失败：${error instanceof Error ? error.message : '请检查 GLB 导出设置'}`); }
}

/** Release GLB-owned textures as well as meshes; no resources are shared between parses. */
export function disposeLoadedModel(root: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => materials.add(m));
  });
  for (const m of materials) for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
  for (const t of textures) {
    const image = t.source?.data;
    t.dispose();
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
  }
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'id' }); };
    request.onerror = () => reject(new Error('无法打开角色库，请确认浏览器允许本地存储'));
    request.onsuccess = () => resolve(request.result);
    request.onblocked = () => reject(new Error('角色库正在另一页面使用，请关闭其他页面后重试'));
  });
}

export async function loadCharacterPacks(): Promise<CharacterPack[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as CharacterPack[]).sort((a, b) => a.importedAt - b.importedAt));
      req.onerror = () => reject(new Error('读取角色库失败'));
    });
  } finally { db.close(); }
}

export async function importCharacterPack(file: File): Promise<CharacterPack> {
  if (file.size > PACK_LIMITS.zipBytes) fail('角色包不能超过 25 MB');
  const pack = decodeCharacterPack(new Uint8Array(await file.arrayBuffer()));
  const existing = await loadCharacterPacks();
  if (existing.some(p => p.id === pack.id)) fail('角色 ID 已存在，请先删除原角色或修改 character.json 中的 id');
  if (existing.length >= PACK_LIMITS.customCount) fail('最多保存 12 个自定义角色，请先删除不需要的角色');
  if (existing.reduce((total, p) => total + p.model.byteLength, pack.model.byteLength) > PACK_LIMITS.totalModelBytes) fail('自定义角色模型总量不能超过 64 MiB，请先删除不需要的角色');
  // Parsing now catches decoder/node errors before committing the imported pack.
  const gltf = await parseCharacterModel(pack);
  try {
    const head = gltf.scene.getObjectByName(pack.config.headNode);
    if (!head) fail('模型默认场景中找不到配置的头部节点');
    for (const name of pack.config.hideMeshes) if (!gltf.scene.getObjectByName(name)) fail(`模型默认场景中找不到 ${name}`);
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    if (bounds.isEmpty() || [...bounds.min.toArray(), ...bounds.max.toArray()].some(n => !Number.isFinite(n)) || bounds.max.y - bounds.min.y < .0001) fail('模型没有可用的角色尺寸');
  } finally { disposeLoadedModel(gltf.scene); }
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).add(pack);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error(tx.error?.name === 'QuotaExceededError' ? '本地空间不足，角色未保存' : '保存角色失败，可能存在重复 ID'));
      tx.onabort = () => reject(new Error('角色保存已中断'));
    });
  } finally { db.close(); }
  return pack;
}

export async function deleteCharacterPack(id: string): Promise<void> {
  if (!id.startsWith('custom:')) fail('不能删除内置角色');
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error('删除角色失败'));
      tx.onabort = () => reject(new Error('删除角色已中断'));
    });
  } finally { db.close(); }
}
