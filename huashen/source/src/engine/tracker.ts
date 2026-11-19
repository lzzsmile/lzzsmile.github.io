import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { FaceFrame, FacePoint } from '../types';

export class FaceTracker {
  private landmarker: FaceLandmarker | null = null;
  private lastVideoTime = -1;
  private lastDetect = 0;
  private previous: FaceFrame | null = null;
  inferenceMs = 0;
  private disposed = false;

  async load(onProgress: (message: string) => void) {
    this.disposed = false;
    onProgress('正在准备人脸跟踪…');
    const root = new URL(import.meta.env.BASE_URL, window.location.href);
    const fileset = await FilesetResolver.forVisionTasks(new URL('vision', root).href);
    const options = {
      baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', root).href, delegate: 'GPU' as const },
      runningMode: 'VIDEO' as const, numFaces: 1,
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: false,
      minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5
    };
    let model: FaceLandmarker;
    try { model = await FaceLandmarker.createFromOptions(fileset, options); }
    catch { onProgress('正在切换兼容跟踪模式…'); model = await FaceLandmarker.createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }); }
    if (this.disposed) { model.close(); return; }
    this.landmarker = model;
    this.lastVideoTime = -1;
    this.lastDetect = 0;
    onProgress('请看向镜头');
  }

  detect(video: HTMLVideoElement, now: number): FaceFrame | null | undefined {
    if (!this.landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime || now - this.lastDetect < 66) return undefined;
    this.lastDetect = now;
    this.lastVideoTime = video.currentTime;
    const start = performance.now();
    const result = this.landmarker.detectForVideo(video, now);
    this.inferenceMs = performance.now() - start;
    const points = result.faceLandmarks[0] as FacePoint[] | undefined;
    if (!points) { this.previous = null; return null; }
    const blend = Object.fromEntries((result.faceBlendshapes[0]?.categories ?? []).map(c => [c.categoryName, c.score]));
    const left = points[33], right = points[263], nose = points[1], top = points[10], chin = points[152];
    const midX = (left.x + right.x) / 2;
    const spanX = Math.max(Math.abs(right.x - left.x), 0.02);
    const aspect = video.videoHeight / Math.max(1, video.videoWidth);
    const roll = Math.atan2((right.y - left.y) * aspect, right.x - left.x);
    const yaw = Math.max(-0.52, Math.min(0.52, ((nose.x - midX) / spanX) * 1.6));
    const faceHeight = Math.max(chin.y - top.y, 0.02);
    const pitch = Math.max(-0.35, Math.min(0.35, ((nose.y - top.y) / faceHeight - 0.55) * 1.4));
    const prev = this.previous;
    const mix = (a: number, b: number) => a * 0.55 + b * 0.45;
    const frame: FaceFrame = {
      points, timestamp: now,
      yaw: prev ? mix(prev.yaw, yaw) : yaw,
      pitch: prev ? mix(prev.pitch, pitch) : pitch,
      roll: prev ? mix(prev.roll, roll) : roll,
      mouthOpen: blend.jawOpen ?? 0,
      eyeLeftOpen: 1 - (blend.eyeBlinkLeft ?? 0),
      eyeRightOpen: 1 - (blend.eyeBlinkRight ?? 0)
    };
    this.previous = frame;
    return frame;
  }

  dispose() { this.disposed = true; this.landmarker?.close(); this.landmarker = null; this.previous = null; }
}
