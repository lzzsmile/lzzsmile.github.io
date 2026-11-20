import type { ClipRecord, RecordingInfo, RecordingProgress } from '../types';
import { acquireRecordingLease, appendChunk, createClip, discardUnstartedClip, finalizeClip } from './storage';

export interface RecorderOptions {
  segmentMinutes: 0 | 3 | 5 | 10;
  videoBitsPerSecond: number;
}

export interface RecorderCallbacks {
  onProgress?: (progress: RecordingProgress) => void;
  onClipSaved?: (clip: ClipRecord) => void;
  onError?: (error: Error) => void;
}

type Phase = 'idle' | 'starting' | 'recording' | 'paused' | 'saving';
interface Segment {
  clip: ClipRecord;
  recorder: MediaRecorder;
  startAt: number;
  pausedAt: number | null;
  pausedMs: number;
  durationMs: number | null;
  nextChunk: number;
  pendingBytes: number;
  receivedBytes: number;
  encodedMimeType?: string;
  writes: Promise<void>;
  storageError?: Error;
  captureError?: Error;
  stopRequested: boolean;
  finishing: boolean;
  rotate: boolean;
  stopTimer?: ReturnType<typeof setTimeout>;
  done: Promise<void>;
  resolveDone: () => void;
}

export const RECORDING_PROFILES = {
  '720p': { width: 720, height: 1280, videoBitsPerSecond: 2_800_000 },
  '1080p': { width: 1080, height: 1920, videoBitsPerSecond: 5_500_000 },
} as const;

const MIME_CANDIDATES = [
  // Let the encoder choose an AVC level that fits the actual canvas dimensions.
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];
const MAX_PENDING_BYTES = 64 * 1024 * 1024;

function asError(error: unknown): Error { return error instanceof Error ? error : new Error(String(error)); }
function now(): number { return performance.now(); }

/** MP4 preferred for iPhone sharing, but the browser remains the authority. */
export function supportedRecordingMimeTypes(): string[] {
  if (typeof MediaRecorder === 'undefined') return [];
  return MIME_CANDIDATES.filter(type => {
    try { return MediaRecorder.isTypeSupported(type); } catch { return false; }
  });
}

export class ClipRecorder {
  private phase: Phase = 'idle';
  private callbacks: RecorderCallbacks;
  private current: Segment | null = null;
  private stream: MediaStream | null = null;
  private info: RecordingInfo | null = null;
  private options: RecorderOptions = { segmentMinutes: 3, videoBitsPerSecond: 3_000_000 };
  private ending = false;
  private segmentNumber = 0;
  private completedMs = 0;
  private completedBytes = 0;
  private startTask: Promise<void> | null = null;
  private sessionTask: Promise<void> | null = null;
  private stopTask: Promise<void> | null = null;
  private ticker: ReturnType<typeof setInterval> | undefined;
  private errorReported = false;
  private releaseLease: (() => void) | null = null;

  constructor(callbacks: RecorderCallbacks = {}) { this.callbacks = callbacks; }

  get isRecording(): boolean { return this.phase === 'recording' || this.phase === 'paused'; }
  get busy(): boolean { return this.phase !== 'idle'; }
  get state(): Phase { return this.phase; }

  start(videoStream: MediaStream, audioStream: MediaStream, info: RecordingInfo, options: RecorderOptions): Promise<void> {
    if (this.busy) return Promise.reject(new Error('上一段录像还没有结束。'));
    if (typeof MediaRecorder === 'undefined') return Promise.reject(new Error('当前浏览器不支持录像，请使用较新版本的 Safari。'));
    const videoTracks = videoStream.getVideoTracks().filter(track => track.readyState === 'live');
    const audioTracks = audioStream.getAudioTracks().filter(track => track.readyState === 'live');
    if (!videoTracks.length || !audioTracks.length) return Promise.reject(new Error('摄像头画面或变声音轨不可用，请重新开启相机。'));
    this.stream = new MediaStream([videoTracks[0], audioTracks[0]]);
    this.info = { ...info };
    this.options = { ...options };
    this.ending = false;
    this.errorReported = false;
    this.completedMs = 0;
    this.completedBytes = 0;
    this.segmentNumber = 0;
    this.sessionTask = null;
    this.stopTask = null;
    this.phase = 'starting';
    this.startTask = (async () => {
      try {
        this.releaseLease = await acquireRecordingLease();
        if (!this.releaseLease) throw new Error('另一个页面正在录制，请先结束那里的录像。');
        const first = await this.beginSegment();
        if (!first) { this.reset(); return; }
        this.ticker = setInterval(() => this.tick(), 250);
        this.sessionTask = this.runSession(first);
        this.emitProgress();
      } catch (error) {
        this.reset();
        this.reportError(asError(error));
        throw error;
      }
    })();
    return this.startTask;
  }

  /** Idempotent, also safe while the first segment is opening or auto-splitting. */
  stop(): Promise<void> {
    if (this.stopTask) return this.stopTask;
    if (!this.busy) return Promise.resolve();
    this.ending = true;
    this.stopTask = (async () => {
      try { await this.startTask; } catch { return; }
      if (this.current) this.requestStop(this.current, false);
      await this.sessionTask;
    })();
    return this.stopTask;
  }

  pause(): void {
    const segment = this.current;
    if (!segment || this.phase !== 'recording' || segment.stopRequested) return;
    try {
      segment.recorder.pause();
      segment.pausedAt = now();
      this.phase = 'paused';
      this.emitProgress();
    } catch (error) { this.failSegment(segment, asError(error)); }
  }

  resume(): void {
    const segment = this.current;
    if (!segment || this.phase !== 'paused' || segment.stopRequested) return;
    try {
      segment.recorder.resume();
      if (segment.pausedAt !== null) segment.pausedMs += now() - segment.pausedAt;
      segment.pausedAt = null;
      this.phase = 'recording';
      this.emitProgress();
    } catch (error) { this.failSegment(segment, asError(error)); }
  }

  private async beginSegment(): Promise<Segment | null> {
    if (this.ending || !this.info) return null;
    if (!this.stream) throw new Error('录像音视频流未准备好。');
    this.phase = 'starting';
    this.segmentNumber++;
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: this.options.videoBitsPerSecond,
      audioBitsPerSecond: 128_000,
    };
    let lastError: unknown;
    for (const mimeType of [...supportedRecordingMimeTypes(), undefined]) {
      let recorder: MediaRecorder;
      try { recorder = new MediaRecorder(this.stream, { ...options, mimeType }); }
      catch (error) { lastError = error; continue; }
      const clip = await createClip(this.info, recorder.mimeType, this.segmentNumber);
      if (this.ending) { await discardUnstartedClip(clip.id); return null; }
      try { recorder.start(1000); }
      catch (error) {
        await discardUnstartedClip(clip.id);
        if (this.ending) return null;
        lastError = error;
        if (error instanceof DOMException && error.name !== 'NotSupportedError') break;
        continue;
      }
      // MediaRecorder delivers events in queued tasks. Attach before yielding.
      return this.trackSegment(clip, recorder);
    }
    throw new Error('无法启动录像编码器，请降低画质或更新浏览器后重试。', { cause: lastError });
  }

  private trackSegment(clip: ClipRecord, recorder: MediaRecorder): Segment {
    let resolveDone!: () => void;
    const done = new Promise<void>(resolve => { resolveDone = resolve; });
    const segment: Segment = {
      clip, recorder, startAt: now(), pausedAt: null, pausedMs: 0, durationMs: null,
      nextChunk: 0, pendingBytes: 0, receivedBytes: 0, writes: Promise.resolve(),
      stopRequested: false, finishing: false, rotate: false, done, resolveDone,
    };
    recorder.ondataavailable = event => this.acceptChunk(segment, event.data);
    recorder.onstop = () => { void this.finishSegment(segment); };
    recorder.onerror = event => {
      const error = (event as Event & { error?: DOMException }).error;
      this.failSegment(segment, new Error('录像被系统中断。已保存的数据将显示在作品中。', { cause: error }));
    };
    this.current = segment;
    this.phase = 'recording';
    return segment;
  }

  private async runSession(first: Segment): Promise<void> {
    let segment: Segment | null = first;
    try {
      while (segment) {
        await segment.done;
        this.completedMs += segment.durationMs ?? 0;
        this.completedBytes += segment.receivedBytes;
        if (this.current === segment) this.current = null;
        if (this.ending || !segment.rotate || segment.storageError || segment.captureError) break;
        segment = await this.beginSegment();
        this.emitProgress();
      }
    } catch (error) { this.reportError(asError(error)); }
    finally { this.reset(); }
  }

  private elapsed(segment: Segment): number {
    if (segment.durationMs !== null) return segment.durationMs;
    const end = segment.pausedAt ?? now();
    return Math.max(0, end - segment.startAt - segment.pausedMs);
  }

  private tick(): void {
    const segment = this.current;
    if (segment && this.phase === 'recording' && this.options.segmentMinutes > 0
      && this.elapsed(segment) >= this.options.segmentMinutes * 60_000) {
      this.requestStop(segment, true);
    }
    this.emitProgress();
  }

  private emitProgress(): void {
    const segment = this.current;
    const segmentElapsedMs = segment ? this.elapsed(segment) : 0;
    const state: RecordingProgress['state'] = this.phase === 'starting' ? 'saving' : this.phase;
    try {
      this.callbacks.onProgress?.({
        elapsedMs: this.completedMs + segmentElapsedMs,
        segmentElapsedMs,
        bytes: this.completedBytes + (segment?.receivedBytes ?? 0),
        segment: this.segmentNumber,
        state,
      });
    } catch { /* UI callbacks cannot damage a recording. */ }
  }

  private acceptChunk(segment: Segment, blob: Blob): void {
    if (!blob.size || segment.finishing || segment.storageError) return;
    if (!segment.encodedMimeType && blob.type.startsWith('video/')) segment.encodedMimeType = blob.type;
    const index = segment.nextChunk++;
    segment.receivedBytes += blob.size;
    segment.pendingBytes += blob.size;
    segment.writes = segment.writes.then(async () => {
      if (!segment.storageError) await appendChunk(segment.clip.id, index, blob);
    }).catch(error => {
      segment.storageError = asError(error);
      this.failSegment(segment, segment.storageError);
    }).finally(() => { segment.pendingBytes -= blob.size; });
    if (segment.pendingBytes > MAX_PENDING_BYTES && segment.recorder.state !== 'inactive') {
      // Finish cleanly, preserving accepted bytes. Safari can emit one unusually large
      // final Blob; rejecting that Blob would destroy an otherwise complete movie.
      this.ending = true;
      this.reportError(new Error('本地保存队列较大，已自动结束本次录制以保护作品。请降低画质或释放存储空间后继续。'));
      this.requestStop(segment, false);
    }
  }

  private failSegment(segment: Segment, error: Error): void {
    segment.captureError ??= error;
    this.ending = true;
    this.reportError(error);
    this.requestStop(segment, false);
  }

  private requestStop(segment: Segment, rotate: boolean): void {
    if (segment.stopRequested || segment.finishing) return;
    segment.stopRequested = true;
    segment.rotate = rotate;
    segment.durationMs = this.elapsed(segment);
    this.phase = 'saving';
    this.emitProgress();
    // If WebKit fails to emit stop, retain the bytes as interrupted, never as ready.
    segment.stopTimer = setTimeout(() => {
      if (segment.finishing) return;
      segment.captureError ??= new Error('浏览器未正常结束录像。这段数据可能不完整，请检查作品。');
      this.ending = true;
      this.reportError(segment.captureError);
      void this.finishSegment(segment);
    }, 5000);
    try {
      if (segment.recorder.state !== 'inactive') segment.recorder.stop();
      // Inactive may mean an automatic stop event is already queued.
    } catch (error) {
      segment.captureError = asError(error);
      void this.finishSegment(segment);
    }
  }

  private async finishSegment(segment: Segment): Promise<void> {
    if (segment.finishing) return;
    segment.finishing = true;
    clearTimeout(segment.stopTimer);
    segment.durationMs ??= this.elapsed(segment);
    this.phase = 'saving';
    this.emitProgress();
    try {
      await segment.writes;
      const error = segment.storageError ?? segment.captureError
        ?? (segment.receivedBytes === 0 ? new Error('浏览器没有生成录像数据。请重新开启相机后再试。') : undefined);
      const clip = await finalizeClip(segment.clip.id, {
        durationMs: segment.durationMs,
        mimeType: segment.encodedMimeType || segment.recorder.mimeType || segment.clip.mimeType,
        status: error ? (segment.storageError ? 'error' : 'interrupted') : 'ready',
        error: error?.message,
      });
      try { this.callbacks.onClipSaved?.(clip); } catch { /* Keep saved bytes even if UI fails. */ }
      if (error) {
        segment.captureError ??= error;
        this.ending = true;
        this.reportError(error);
      }
    } catch (error) {
      segment.storageError = asError(error);
      this.ending = true;
      this.reportError(segment.storageError);
    } finally {
      segment.recorder.ondataavailable = null;
      segment.recorder.onstop = null;
      segment.recorder.onerror = null;
      segment.resolveDone();
    }
  }

  private reportError(error: Error): void {
    if (this.errorReported) return;
    this.errorReported = true;
    try { this.callbacks.onError?.(error); } catch { /* UI is isolated. */ }
  }

  private reset(): void {
    clearInterval(this.ticker);
    this.ticker = undefined;
    this.current = null;
    this.phase = 'idle';
    this.ending = true;
    // Input tracks belong to the camera/audio engine and are intentionally kept live.
    this.stream = null;
    this.releaseLease?.();
    this.releaseLease = null;
    this.emitProgress();
  }
}
