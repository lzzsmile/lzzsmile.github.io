import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb';
import { ClipRecorder } from '../src/engine/recorder';
import { closeClipDatabase, getClipBlob, listClips, recoverInterruptedClips } from '../src/engine/storage';
import type { ClipRecord, RecordingProgress } from '../src/types';

let clock = 0;
const actualPerformance = globalThis.performance;
const actualNavigator = globalThis.navigator;
const originalAdd = IDBObjectStore.prototype.add;
const info = { character: 'robot', voice: 'deep', width: 720, height: 1280 };
const options = { segmentMinutes: 0 as const, videoBitsPerSecond: 3_000_000 };

class FakeTrack {
  readyState = 'live';
  stopped = false;
  constructor(public kind: 'video' | 'audio') {}
  stop() { this.stopped = true; this.readyState = 'ended'; }
}
class FakeStream {
  constructor(public tracks: FakeTrack[]) {}
  getVideoTracks() { return this.tracks.filter(track => track.kind === 'video'); }
  getAudioTracks() { return this.tracks.filter(track => track.kind === 'audio'); }
}
class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static isTypeSupported(type: string) { return type.includes('mp4'); }
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: { error: Error }) => void) | null = null;
  constructor(public stream: FakeStream, settings: { mimeType?: string }) {
    this.mimeType = settings.mimeType ?? 'video/mp4';
    FakeMediaRecorder.instances.push(this);
  }
  start() { this.state = 'recording'; }
  pause() { this.state = 'paused'; }
  resume() { this.state = 'recording'; }
  emit(text: string) { this.ondataavailable?.({ data: new Blob([text], { type: this.mimeType }) }); }
  stop() {
    assert.notEqual(this.state, 'inactive', 'stop must not be called twice');
    this.state = 'inactive';
    queueMicrotask(() => { this.emit('tail'); this.onstop?.(); });
  }
}

beforeEach(async () => {
  await closeClipDatabase();
  clock = 0;
  FakeMediaRecorder.instances = [];
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => clock } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: new IDBFactory() });
  Object.defineProperty(globalThis, 'IDBKeyRange', { configurable: true, value: IDBKeyRange });
  Object.defineProperty(globalThis, 'MediaRecorder', { configurable: true, value: FakeMediaRecorder });
  Object.defineProperty(globalThis, 'MediaStream', { configurable: true, value: FakeStream });
});
afterEach(async () => {
  IDBObjectStore.prototype.add = originalAdd;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: actualPerformance });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: actualNavigator });
  await closeClipDatabase();
});

function streams() {
  const video = new FakeTrack('video');
  const audio = new FakeTrack('audio');
  return {
    video, audio,
    videoStream: new FakeStream([video]) as unknown as MediaStream,
    audioStream: new FakeStream([audio]) as unknown as MediaStream,
  };
}
async function until(condition: () => boolean, timeout = 2_000) {
  const end = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > end) throw new Error('Condition was not reached');
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

test('processed audio + canvas video are recorded; final chunk is flushed before ready', async () => {
  const input = streams();
  const saved: ClipRecord[] = [];
  const errors: Error[] = [];
  const recorder = new ClipRecorder({ onClipSaved: clip => saved.push(clip), onError: error => errors.push(error) });
  await recorder.start(input.videoStream, input.audioStream, info, options);
  const native = FakeMediaRecorder.instances[0];
  assert.equal(native.mimeType, 'video/mp4;codecs=avc1,mp4a.40.2');
  assert.equal(native.stream.getAudioTracks()[0], input.audio);
  assert.equal(native.stream.getVideoTracks()[0], input.video);
  const emittedType = 'video/mp4;codecs=avc1.42e01f,mp4a.40.2';
  native.ondataavailable?.({ data: new Blob(['header'], { type: emittedType }) });
  native.emit('body');
  clock = 5_000;
  await Promise.all([recorder.stop(), recorder.stop()]);
  assert.equal(recorder.state, 'idle');
  assert.equal(saved.length, 1);
  assert.equal(saved[0].status, 'ready');
  assert.equal(saved[0].durationMs, 5_000);
  assert.equal(saved[0].chunkCount, 3);
  const exported = await getClipBlob(saved[0].id);
  assert.equal(exported.type, emittedType);
  assert.equal(await exported.text(), 'headerbodytail');
  assert.equal(errors.length, 0);
  assert.equal(input.audio.stopped, false);
  assert.equal(input.video.stopped, false);
});

test('a rejected AVC configuration retries generic MP4 before falling back to WebM', async t => {
  t.mock.method(FakeMediaRecorder, 'isTypeSupported', () => true);
  let rejectAllMP4 = false;
  t.mock.method(FakeMediaRecorder.prototype, 'start', function (this: FakeMediaRecorder) {
    if (this.mimeType.startsWith('video/mp4;') || (rejectAllMP4 && this.mimeType === 'video/mp4')) {
      throw new DOMException('Unsupported encoder', 'NotSupportedError');
    }
    this.state = 'recording';
  });
  const input = streams();
  const saved: ClipRecord[] = [];
  const recorder = new ClipRecorder({ onClipSaved: clip => saved.push(clip) });
  for (const expected of ['video/mp4', 'video/webm;codecs=vp8,opus']) {
    await recorder.start(input.videoStream, input.audioStream, info, options);
    await recorder.stop();
    const clip = saved.at(-1)!;
    assert.equal(clip.status, 'ready');
    assert.equal(clip.mimeType, expected);
    assert.equal((await getClipBlob(clip.id)).type, expected);
    rejectAllMP4 = true;
  }
  assert.equal((await listClips()).length, 2);
});

test('when all encoders reject startup the empty drafts are discarded', async t => {
  t.mock.method(FakeMediaRecorder.prototype, 'start', () => {
    throw new DOMException('Unsupported encoder', 'NotSupportedError');
  });
  const input = streams();
  const recorder = new ClipRecorder();
  await assert.rejects(recorder.start(input.videoStream, input.audioStream, info, options), /无法启动录像编码器/);
  assert.equal(recorder.state, 'idle');
  assert.deepEqual(await listClips(), []);
});

test('stop during asynchronous startup leaves no phantom recording or live recorder', async () => {
  const input = streams();
  const recorder = new ClipRecorder();
  const starting = recorder.start(input.videoStream, input.audioStream, info, options);
  await Promise.all([starting, recorder.stop()]);
  assert.equal(recorder.busy, false);
  assert.equal((await listClips()).length, 0);
  assert.ok(FakeMediaRecorder.instances.every(item => item.state === 'inactive'));
});

test('pause/resume duration excludes the paused time', async () => {
  const input = streams();
  const recorder = new ClipRecorder();
  await recorder.start(input.videoStream, input.audioStream, info, options);
  clock = 2_000;
  recorder.pause();
  clock = 12_000;
  recorder.resume();
  clock = 15_000;
  await recorder.stop();
  assert.equal((await listClips())[0].durationMs, 5_000);
});

test('automatic segments are separate complete clips and a subsequent stop does not restart', async () => {
  const input = streams();
  const saved: ClipRecord[] = [];
  const progress: RecordingProgress[] = [];
  const recorder = new ClipRecorder({ onClipSaved: clip => saved.push(clip), onProgress: item => progress.push(item) });
  await recorder.start(input.videoStream, input.audioStream, info, { ...options, segmentMinutes: 3 });
  FakeMediaRecorder.instances[0].emit('one');
  clock = 180_100;
  await until(() => FakeMediaRecorder.instances.length === 2 && recorder.state === 'recording');
  FakeMediaRecorder.instances[1].emit('two');
  clock = 182_100;
  await recorder.stop();
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.map(clip => clip.status), ['ready', 'ready']);
  assert.equal(await (await getClipBlob(saved[0].id)).text(), 'onetail');
  assert.equal(await (await getClipBlob(saved[1].id)).text(), 'twotail');
  assert.equal(FakeMediaRecorder.instances.length, 2);
  assert.equal(progress.at(-1)?.elapsedMs, 182_100);
  assert.equal(recorder.busy, false);
});

test('quota failure stops recording and marks the retained clip as error', async () => {
  const input = streams();
  const errors: Error[] = [];
  IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
    if (this.name === 'chunks') throw new DOMException('full', 'QuotaExceededError');
    return originalAdd.apply(this, args);
  };
  const recorder = new ClipRecorder({ onError: error => errors.push(error) });
  await recorder.start(input.videoStream, input.audioStream, info, options);
  FakeMediaRecorder.instances[0].emit('data');
  await until(() => !recorder.busy);
  const clips = await listClips();
  assert.equal(clips.length, 1);
  assert.equal(clips[0].status, 'error');
  assert.equal(clips[0].chunkCount, 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /空间不足/);
  assert.ok(FakeMediaRecorder.instances.every(item => item.state === 'inactive'));
});

test('stop requested by the segment-saved callback prevents an automatic restart', async () => {
  const input = streams();
  let stopping: Promise<void> | undefined;
  const recorder = new ClipRecorder({ onClipSaved: () => { stopping = recorder.stop(); } });
  await recorder.start(input.videoStream, input.audioStream, info, { ...options, segmentMinutes: 3 });
  FakeMediaRecorder.instances[0].emit('keep');
  clock = 180_100;
  await until(() => !recorder.busy);
  await stopping;
  assert.equal(FakeMediaRecorder.instances.length, 1);
  assert.equal((await listClips())[0].status, 'ready');
});

test('another tab cannot start a recorder or recover a clip while a recording lease is held', async () => {
  let held = false;
  const locks = {
    request(_name: string, _options: unknown, callback: (lock: object | null) => Promise<void>) {
      if (held) return callback(null);
      held = true;
      return callback({ name: 'recording' }).finally(() => { held = false; });
    },
  };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks } });
  const input = streams();
  const first = new ClipRecorder();
  const second = new ClipRecorder();
  await first.start(input.videoStream, input.audioStream, info, options);
  assert.equal(await recoverInterruptedClips(), 0);
  await assert.rejects(second.start(input.videoStream, input.audioStream, info, options), /另一个页面正在录制/);
  assert.equal((await listClips())[0].status, 'recording');
  await first.stop();
  await second.start(input.videoStream, input.audioStream, info, options);
  await second.stop();
  assert.equal((await listClips()).length, 2);
});
