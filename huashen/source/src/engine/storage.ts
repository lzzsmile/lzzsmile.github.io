import type { ClipRecord, RecordingInfo } from '../types';

/** Video bytes stay in IndexedDB until the user explicitly previews/exports a clip. */
export const CLIP_DATABASE_NAME = 'morph-studio-clips';
const RECORDING_LOCK_NAME = 'morph-studio-recording';
const DATABASE_VERSION = 1;
const activeClipIds = new Set<string>();
let databasePromise: Promise<IDBDatabase> | undefined;

// Keep the field name: older releases pass row.blob directly to the Blob constructor.
interface ChunkRow { clipId: string; index: number; blob: Blob | ArrayBuffer; mimeType?: string }

export class ClipStorageError extends Error {
  readonly kind: 'quota' | 'unavailable' | 'missing' | 'corrupt';
  constructor(message: string, kind: ClipStorageError['kind'] = 'unavailable', options?: ErrorOptions) {
    super(message, options);
    this.name = 'ClipStorageError';
    this.kind = kind;
  }
}

/** When available, a browser-wide lease protects active bytes from another tab's recovery. */
export async function acquireRecordingLease(): Promise<(() => void) | null> {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return () => {};
  return new Promise((resolve, reject) => {
    void navigator.locks.request(RECORDING_LOCK_NAME, { ifAvailable: true }, async lock => {
      if (!lock) { resolve(null); return; }
      await new Promise<void>(release => { resolve(release); });
    }).catch(reject);
  });
}

function storageError(error: unknown): Error {
  if (error instanceof ClipStorageError) return error;
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return new ClipStorageError('设备可用存储空间不足，录制已经停止。请先导出或删除一些作品。', 'quota', { cause: error });
  }
  return new ClipStorageError('无法保存本地录像。请检查浏览器存储权限和剩余空间。', 'unavailable', { cause: error });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionResult(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    transaction.onerror = () => { /* onabort is the definitive transaction result. */ };
  });
}

function database(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new ClipStorageError('当前浏览器不支持本地作品存储。请使用 Safari 打开。'));
      return;
    }
    const request = indexedDB.open(CLIP_DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('clips')) db.createObjectStore('clips', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('chunks')) {
        const chunks = db.createObjectStore('chunks', { keyPath: ['clipId', 'index'] });
        chunks.createIndex('clipId', 'clipId', { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databasePromise = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(storageError(request.error));
    request.onblocked = () => reject(new ClipStorageError('另一个页面正在使用作品存储，请关闭旧页面后重试。'));
  }).catch(error => {
    databasePromise = undefined;
    throw storageError(error);
  });
  return databasePromise;
}

/** Primarily useful during teardown/tests; does not delete any user content. */
export async function closeClipDatabase(): Promise<void> {
  if (databasePromise) (await databasePromise).close();
  databasePromise = undefined;
  activeClipIds.clear();
}

export async function createClip(info: RecordingInfo, mimeType: string, segment = 1): Promise<ClipRecord> {
  const now = Date.now();
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID() : `${now.toString(36)}-${Math.random().toString(36).slice(2)}`;
  const clip: ClipRecord = {
    id, createdAt: now, updatedAt: now,
    title: `${new Date(now).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}${segment > 1 ? ` · 第 ${segment} 段` : ''}`,
    character: info.character, voice: info.voice, width: info.width, height: info.height,
    mimeType, durationMs: 0, size: 0, chunkCount: 0, status: 'recording', thumbnail: info.thumbnail,
  };
  try {
    const db = await database();
    const transaction = db.transaction('clips', 'readwrite');
    const done = transactionResult(transaction);
    transaction.objectStore('clips').add(clip);
    await done;
    activeClipIds.add(id);
    return clip;
  } catch (error) { throw storageError(error); }
}

/** Atomic append + metadata update. Indices must be contiguous and cannot overwrite bytes. */
export async function appendChunk(id: string, index: number, blob: Blob): Promise<void> {
  if (!blob.size) return;
  try {
    // Ephemeral WebKit stores can reject Blob values. Read this one chunk before opening the transaction.
    const bytes = await blob.arrayBuffer();
    const db = await database();
    const transaction = db.transaction(['clips', 'chunks'], 'readwrite');
    const done = transactionResult(transaction);
    let applicationError: Error | undefined;
    const clips = transaction.objectStore('clips');
    const request = clips.get(id) as IDBRequest<ClipRecord | undefined>;
    request.onsuccess = () => {
      try {
        const clip = request.result;
        if (!clip || clip.status !== 'recording') {
          applicationError = new ClipStorageError('这段录像已结束或不存在，无法继续保存。', 'missing');
          transaction.abort();
          return;
        }
        if (clip.chunkCount !== index) {
          applicationError = new ClipStorageError('录像数据顺序不一致，已经停止保存以保护已有片段。', 'corrupt');
          transaction.abort();
          return;
        }
        transaction.objectStore('chunks').add({ clipId: id, index, blob: bytes, mimeType: blob.type } satisfies ChunkRow);
        clips.put({ ...clip, chunkCount: index + 1, size: clip.size + bytes.byteLength, updatedAt: Date.now() });
      } catch (error) {
        applicationError = storageError(error);
        transaction.abort();
      }
    };
    try { await done; } catch (error) { throw applicationError ?? error; }
  } catch (error) { throw storageError(error); }
}

export async function finalizeClip(id: string, update: {
  durationMs: number;
  status: ClipRecord['status'];
  mimeType?: string;
  error?: string;
}): Promise<ClipRecord> {
  try {
    const db = await database();
    const transaction = db.transaction('clips', 'readwrite');
    const done = transactionResult(transaction);
    const store = transaction.objectStore('clips');
    let result: ClipRecord | undefined;
    const request = store.get(id) as IDBRequest<ClipRecord | undefined>;
    request.onsuccess = () => {
      if (!request.result) { transaction.abort(); return; }
      result = {
        ...request.result, ...update,
        mimeType: update.mimeType || request.result.mimeType,
        durationMs: Math.max(0, Math.round(update.durationMs)), updatedAt: Date.now(),
      };
      store.put(result);
    };
    await done;
    if (!result) throw new ClipStorageError('找不到这段录像。', 'missing');
    activeClipIds.delete(id);
    return result;
  } catch (error) { activeClipIds.delete(id); throw storageError(error); }
}

export async function listClips(): Promise<ClipRecord[]> {
  try {
    const db = await database();
    const transaction = db.transaction('clips', 'readonly');
    const done = transactionResult(transaction);
    const [clips] = await Promise.all([
      requestResult(transaction.objectStore('clips').getAll() as IDBRequest<ClipRecord[]>), done,
    ]);
    return clips.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) { throw storageError(error); }
}

/** Reassembles only when requested. Interrupted clips may still be unplayable. */
export async function getClipBlob(id: string): Promise<Blob> {
  try {
    const db = await database();
    const transaction = db.transaction(['clips', 'chunks'], 'readonly');
    const done = transactionResult(transaction);
    const parts: Blob[] = [];
    let hasGap = false;
    // Equal index keys are visited in primary-key [clipId, index] order. Wrap each buffer
    // as it arrives so getAll() never materializes a second full movie of buffers in JS.
    const cursor = transaction.objectStore('chunks').index('clipId').openCursor(IDBKeyRange.only(id));
    cursor.onsuccess = () => {
      const entry = cursor.result;
      if (!entry) return;
      const row: ChunkRow = entry.value;
      if (row.index !== parts.length) hasGap = true;
      parts.push(row.blob instanceof Blob ? row.blob : new Blob([row.blob], { type: row.mimeType }));
      entry.continue();
    };
    const [clip] = await Promise.all([
      requestResult(transaction.objectStore('clips').get(id) as IDBRequest<ClipRecord | undefined>),
      done,
    ]);
    if (!clip) throw new ClipStorageError('找不到这段录像。', 'missing');
    if (!parts.length) throw new ClipStorageError('这段录像没有可导出的数据。', 'missing');
    if (hasGap || parts.length !== clip.chunkCount) {
      throw new ClipStorageError('这段录像的数据不完整，无法生成文件。', 'corrupt');
    }
    const recordedType = parts.find(part => part.type.startsWith('video/'))?.type;
    if (recordedType) return new Blob(parts, { type: recordedType });
    // Older records can carry the requested MIME, or none. Inspect only the container header.
    const data = new Blob(parts, { type: clip.mimeType || 'video/webm' });
    const header = new DataView(await data.slice(0, 8).arrayBuffer());
    if (header.byteLength >= 8 && header.getUint32(4) === 0x66747970 && !data.type.startsWith('video/mp4')) { // ftyp
      return data.slice(0, data.size, 'video/mp4');
    }
    if (header.byteLength >= 4 && header.getUint32(0) === 0x1a45dfa3 && data.type.startsWith('video/mp4')) { // EBML
      return data.slice(0, data.size, 'video/webm');
    }
    return data;
  } catch (error) { throw storageError(error); }
}

export async function deleteClip(id: string): Promise<void> {
  if (activeClipIds.has(id)) throw new ClipStorageError('请先停止录制，再删除这段作品。');
  try {
    const db = await database();
    const transaction = db.transaction(['clips', 'chunks'], 'readwrite');
    const done = transactionResult(transaction);
    transaction.objectStore('clips').delete(id);
    const request = transaction.objectStore('chunks').index('clipId').openKeyCursor(IDBKeyRange.only(id));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      transaction.objectStore('chunks').delete(cursor.primaryKey);
      cursor.continue();
    };
    await done;
  } catch (error) { throw storageError(error); }
}

/** Internal cleanup of an empty segment whose recorder could not start. */
export async function discardUnstartedClip(id: string): Promise<void> {
  activeClipIds.delete(id);
  await deleteClip(id);
}

/** Call once on app startup. Recovered bytes are not labelled as a finished MP4. */
export async function recoverInterruptedClips(): Promise<number> {
  const release = await acquireRecordingLease();
  if (!release) return 0;
  try {
    const db = await database();
    const transaction = db.transaction('clips', 'readwrite');
    const done = transactionResult(transaction);
    let count = 0;
    const request = transaction.objectStore('clips').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const clip = cursor.value as ClipRecord;
      if (clip.status === 'recording' && !activeClipIds.has(clip.id)) {
        cursor.update({
          ...clip, status: 'interrupted', updatedAt: Date.now(),
          error: '上次录制意外中断。已保留写入的数据，但文件可能不完整，无法保证播放或恢复。',
        } satisfies ClipRecord);
        count++;
      }
      cursor.continue();
    };
    await done;
    return count;
  } catch (error) { throw storageError(error); }
  finally { release(); }
}

export async function estimateStorage(): Promise<{ usage: number; quota: number }> {
  try {
    const estimate = await navigator.storage?.estimate();
    return { usage: estimate?.usage ?? 0, quota: estimate?.quota ?? 0 };
  } catch { return { usage: 0, quota: 0 }; }
}

export function extensionForMime(mimeType: string): 'mp4' | 'webm' {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}
