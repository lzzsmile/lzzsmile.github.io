import { cp, mkdir, writeFile, access } from 'node:fs/promises';
await mkdir('../vision', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', '../vision', { recursive: true });
await mkdir('../models', { recursive: true });
const file = '../models/face_landmarker.task';
try { await access(file); } catch {
  const response = await fetch('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task');
  if (!response.ok) throw new Error(`模型下载失败: ${response.status}`);
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
}
console.log('运行时与人脸模型已准备好，成品不依赖第三方 CDN。');
