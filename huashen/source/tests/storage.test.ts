import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import {
  CLIP_DATABASE_NAME, appendChunk, closeClipDatabase, createClip, deleteClip,
  finalizeClip, getClipBlob, listClips, recoverInterruptedClips,
} from '../src/engine/storage';

const info = { character: 'robot', voice: 'deep', width: 720, height: 1280 };

beforeEach(async () => {
  await closeClipDatabase();
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: new IDBFactory() });
  Object.defineProperty(globalThis, 'IDBKeyRange', { configurable: true, value: IDBKeyRange });
});
afterEach(async () => { await closeClipDatabase(); });

test('chunks are assembled in order and the finished clip records its true stored size', async () => {
  const clip = await createClip(info, 'video/mp4');
  await appendChunk(clip.id, 0, new Blob(['header']));
  await appendChunk(clip.id, 1, new Blob(['video']));
  await appendChunk(clip.id, 2, new Blob(['tail']));
  const ready = await finalizeClip(clip.id, { durationMs: 12_345, status: 'ready' });
  assert.equal(ready.chunkCount, 3);
  assert.equal(ready.size, 15);
  assert.equal(ready.status, 'ready');
  assert.equal((await getClipBlob(clip.id)).type, 'video/mp4');
  assert.equal(await (await getClipBlob(clip.id)).text(), 'headervideotail');
});

test('an out-of-order or duplicate append is rejected without corrupting stored bytes', async () => {
  const clip = await createClip(info, 'video/webm');
  await assert.rejects(appendChunk(clip.id, 1, new Blob(['wrong'])), /顺序不一致/);
  assert.equal((await listClips())[0].size, 0);
  await appendChunk(clip.id, 0, new Blob(['correct']));
  await assert.rejects(appendChunk(clip.id, 0, new Blob(['duplicate'])), /顺序不一致/);
  await finalizeClip(clip.id, { durationMs: 1_000, status: 'ready' });
  assert.equal(await (await getClipBlob(clip.id)).text(), 'correct');
});

test('startup marks unfinished bytes as interrupted, never as a ready video', async () => {
  const clip = await createClip(info, 'video/mp4');
  await appendChunk(clip.id, 0, new Blob(['unfinalized data']));
  assert.equal(await recoverInterruptedClips(), 0, 'the current tab must not recover its own active recording');
  await closeClipDatabase(); // Simulate a page ending before MediaRecorder.onstop.
  assert.equal(await recoverInterruptedClips(), 1);
  const recovered = (await listClips())[0];
  assert.equal(recovered.status, 'interrupted');
  assert.match(recovered.error ?? '', /无法保证/);
  assert.equal(recovered.chunkCount, 1);
});

test('delete removes clip metadata and all chunk bytes, leaving other clips untouched', async () => {
  const a = await createClip(info, 'video/mp4');
  const b = await createClip(info, 'video/mp4');
  await appendChunk(a.id, 0, new Blob(['first']));
  await appendChunk(a.id, 1, new Blob(['second']));
  await appendChunk(b.id, 0, new Blob(['keep']));
  await assert.rejects(deleteClip(a.id), /先停止录制/);
  await finalizeClip(a.id, { durationMs: 1_000, status: 'ready' });
  await finalizeClip(b.id, { durationMs: 1_000, status: 'ready' });
  await deleteClip(a.id);
  assert.equal((await listClips()).length, 1);
  assert.equal(await (await getClipBlob(b.id)).text(), 'keep');
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(CLIP_DATABASE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const count = await new Promise<number>((resolve, reject) => {
    const request = db.transaction('chunks').objectStore('chunks').count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  assert.equal(count, 1, 'deleted chunk bytes cannot remain as orphaned storage');
});
