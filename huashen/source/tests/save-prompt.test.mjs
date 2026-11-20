import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { extensionForMime } from '../src/engine/storage.ts';

// Execute the app's handlers, rather than reimplementing the save flow in the test.
const source = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const file = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const app = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'App');
const functions = app.body.statements.filter(ts.isFunctionDeclaration);
const effects = app.body.statements.filter(node => ts.isExpressionStatement(node)
  && ts.isCallExpression(node.expression) && node.expression.expression.getText(file) === 'useEffect')
  .map(node => node.expression.arguments[0]);
const compile = text => ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const clip = (id = 'one', status = 'ready') => ({ id, status, title: '测试片段', createdAt: 0, mimeType: 'video/mp4', size: 5 });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness() {
  const listeners = new Map(), urls = [], downloads = [], notifications = [], queues = [];
  const context = vm.createContext({
    Blob, File, Date, Error, DOMException, Promise, extensionForMime,
    URL: { createObjectURL: file => { const url = `blob:clip-${urls.length}`; urls.push({ url, file }); return url; }, revokeObjectURL() {} },
    document: {
      hidden: false,
      addEventListener(name, callback) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(callback); },
      removeEventListener(name, callback) { listeners.get(name)?.delete(callback); },
      createElement() { return { click() { downloads.push(this); }, remove() {} }; },
      body: { appendChild() {} },
    },
    window: { addEventListener() {}, removeEventListener() {} },
    navigator: { canShare: () => true, share: async () => {} },
    setTimeout() {},
    setInterval() {},
    clearInterval() {},
    getClipBlob: async () => new Blob(['movie'], { type: 'video/mp4' }),
    notify: message => notifications.push(message),
    messageOf: error => error instanceof Error ? error.message : String(error),
    refreshClips: async () => {}, releaseWake() {},
    clipGeneration: { current: 0 }, preparedClip: { current: null }, shareInFlight: { current: false },
    sessionClips: { current: [] }, recorderRef: { current: null }, captureRef: { current: null },
    liveRef: { current: false }, inputRef: { current: null }, cameraOpening: { current: null },
    cameraStopRef: { current: async () => {} },
    selectedClip: null, recordingClips: [], locked: false,
    clipURL: '', clipBusy: false, clipError: '', clipExportMessage: '', clipSharing: false,
    ClipRecorder: class { constructor(callbacks) { this.callbacks = callbacks; this.busy = false; } },
  });
  for (const name of ['selectedClip', 'recordingClips', 'clipURL', 'clipBusy', 'clipError', 'clipExportMessage', 'clipSharing', 'modal', 'recording', 'saving', 'paused', 'progress', 'error']) {
    context['set' + name[0].toUpperCase() + name.slice(1)] = value => {
      context[name] = typeof value === 'function' ? value(context[name]) : value;
      if (name === 'recordingClips') queues.push(context[name]);
    };
  }
  for (const name of ['closeClip', 'openClip', 'exportClip']) {
    const node = functions.find(node => node.name.text === name);
    assert.ok(node, `App must provide ${name}`);
    vm.runInContext(compile(node.getText(file)), context);
  }
  return {
    context, urls, downloads, notifications, queues,
    effect(marker) {
      const matches = effects.filter(node => node.getText(file).includes(marker));
      assert.equal(matches.length, 1, `expected one App effect containing ${marker}`);
      return vm.runInContext(compile(`(${matches[0].getText(file)})();`), context);
    },
    visibility(hidden) { context.document.hidden = hidden; for (const fn of [...(listeners.get('visibilitychange') ?? [])]) fn(); },
  };
}

test('save reminder collects completed segments and appears only when the session becomes idle', () => {
  const h = harness();
  h.effect('new ClipRecorder');
  const callbacks = h.context.recorderRef.current.callbacks;
  const first = clip('first'), second = clip('second');
  callbacks.onClipSaved(first);
  callbacks.onProgress({ state: 'saving' });
  callbacks.onProgress({ state: 'recording' });
  callbacks.onClipSaved(second);
  assert.equal(h.queues.length, 0, 'automatic segmentation must not interrupt recording');
  callbacks.onProgress({ state: 'idle' });
  assert.deepEqual(Array.from(h.context.recordingClips, item => item.id), ['first', 'second']);
  assert.equal(h.context.sessionClips.current.length, 0);
  callbacks.onProgress({ state: 'idle' });
  assert.equal(h.queues.length, 1, 'the completed session is consumed only once');
});

test('failed and empty sessions do not show a successful recording save prompt', () => {
  const h = harness();
  h.effect('new ClipRecorder');
  const callbacks = h.context.recorderRef.current.callbacks;
  callbacks.onProgress({ state: 'idle' });
  callbacks.onClipSaved(clip('broken', 'interrupted'));
  callbacks.onProgress({ state: 'idle' });
  assert.equal(h.queues.length, 0);
  callbacks.onError(new Error('录制中断'));
  assert.match(h.context.error, /录制中断/);
});

test('a recording completed in the background prompts once on return, not again after sharing', () => {
  const h = harness(), opened = [];
  h.context.recordingClips = [clip()];
  h.context.document.hidden = true;
  h.context.openClip = value => { opened.push(value); h.context.selectedClip = value; };
  const cleanup = h.effect('const showPrompt');
  assert.equal(opened.length, 0);
  h.visibility(false);
  assert.equal(opened.length, 1);
  assert.equal(h.context.modal, null);
  // React reruns this effect after openClip selects the displayed clip.
  cleanup();
  assert.equal(h.effect('const showPrompt'), undefined);
  h.visibility(true); h.visibility(false);
  assert.equal(opened.length, 1, 'returning from system share must not reload the selected video');
});

test('the save prompt waits for recording and camera shutdown to unlock the UI', () => {
  const h = harness(), opened = [];
  h.context.recordingClips = [clip()]; h.context.locked = true;
  h.context.openClip = value => opened.push(value);
  assert.equal(h.effect('const showPrompt'), undefined);
  h.visibility(false);
  assert.equal(opened.length, 0);
  h.context.locked = false;
  const cleanup = h.effect('const showPrompt');
  assert.equal(opened.length, 1);
  cleanup();
});

test('both the finished recording and the library render a playable preview and a file fallback', async () => {
  const h = harness();
  const dialog = app.body.statements.find(ts.isReturnStatement).expression.children.find(node =>
    ts.isJsxExpression(node) && node.expression?.left?.getText(file) === 'selectedClip').expression;
  const js = ts.transpileModule(dialog.getText(file), {
    fileName: 'preview.tsx', compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  Object.assign(h.context, { React, Icon: () => null, formatBytes: String, formatTime: String });
  const selected = { ...clip(), thumbnail: 'data:image/jpeg;base64,AA==' };
  await h.context.openClip(selected);
  for (const recordingClips of [[selected], []]) {
    h.context.recordingClips = recordingClips;
    const html = renderToStaticMarkup(vm.runInContext(js, h.context));
    const video = html.match(/<video\b[^>]*>/)?.[0];
    assert.ok(video, 'the selected clip must have a player in either entry point');
    assert.ok(video.includes(`src="${h.context.clipURL}"`));
    assert.ok(video.includes(`poster="${selected.thumbnail}"`));
    assert.match(video, /\bcontrols\b/);
    assert.match(video, /\bplaysInline\b/i);
    assert.doesNotMatch(video, /\b(?:autoplay|muted)\b/i);
    assert.match(html, /存储视频/);
    assert.match(html, /存储到文件/);
  }
});

test('opening another clip or closing the prompt invalidates an older pending file read', async () => {
  const h = harness(), reads = new Map();
  h.context.getClipBlob = id => { const work = deferred(); reads.set(id, work); return work.promise; };
  const first = h.context.openClip(clip('first'));
  const second = h.context.openClip(clip('second'));
  reads.get('second').resolve(new Blob(['second'], { type: 'video/mp4' }));
  await second;
  reads.get('first').resolve(new Blob(['first'], { type: 'video/mp4' }));
  await first;
  assert.equal(h.context.preparedClip.current.id, 'second');
  assert.equal(h.urls.length, 1, 'stale data must not allocate or replace the current preview');
  const third = h.context.openClip(clip('third'));
  h.context.closeClip();
  reads.get('third').resolve(new Blob(['third'], { type: 'video/mp4' }));
  await third;
  assert.equal(h.context.preparedClip.current, null);
  assert.equal(h.context.selectedClip, null);
  assert.equal(h.urls.length, 1);
});

test('file-read failure stays in the prompt and a retry prepares the same saved clip', async () => {
  const h = harness();
  h.context.getClipBlob = async () => { throw new Error('读取失败'); };
  await h.context.openClip(clip());
  assert.match(h.context.clipError, /读取失败/);
  assert.equal(h.context.clipBusy, false);
  assert.equal(h.context.clipURL, '');
  assert.equal(h.context.preparedClip.current, null);
  assert.equal(h.context.selectedClip.id, 'one');
  h.context.getClipBlob = async () => new Blob(['movie'], { type: 'video/mp4' });
  await h.context.openClip(h.context.selectedClip);
  assert.equal(h.context.clipError, '');
  assert.equal(h.context.preparedClip.current.id, 'one');
});

test('sharing is called synchronously from the click and cancellation preserves the prepared video', async () => {
  const h = harness(), sharing = deferred(), calls = [];
  await h.context.openClip(clip());
  const prepared = h.context.preparedClip.current;
  h.context.navigator.share = data => { calls.push(data); return sharing.promise; };
  const result = h.context.exportClip(h.context.selectedClip, true);
  assert.equal(calls.length, 1, 'share must run before the click handler returns');
  assert.equal(calls[0].files[0], prepared.file);
  sharing.reject(new DOMException('Cancelled', 'AbortError'));
  await result;
  assert.equal(h.context.preparedClip.current, prepared);
  assert.equal(h.context.selectedClip.id, 'one');
  assert.equal(h.downloads.length, 0);
  assert.equal(h.context.clipSharing, false);
});

test('a pending share cannot be duplicated or dismissed and success does not claim an album save', async () => {
  const h = harness(), sharing = deferred();
  let calls = 0;
  await h.context.openClip(clip());
  h.context.recordingClips = [h.context.selectedClip];
  h.context.navigator.share = () => { calls++; return sharing.promise; };
  const result = h.context.exportClip(h.context.selectedClip, true);
  h.context.exportClip(h.context.selectedClip, true);
  h.context.closeClip();
  assert.equal(calls, 1);
  assert.equal(h.context.selectedClip.id, 'one');
  assert.equal(h.context.clipSharing, true);
  sharing.resolve(); await result;
  assert.equal(h.context.clipSharing, false);
  assert.match(h.context.clipExportMessage, /确认/);
  assert.doesNotMatch(h.context.clipExportMessage, /已保存到相册|已存入相册/);
  h.context.closeClip();
  assert.equal(h.context.selectedClip, null);
  assert.equal(h.context.recordingClips.length, 0);
});

test('a rejected or synchronously failed share is visible and can be retried', async () => {
  const h = harness();
  await h.context.openClip(clip());
  h.context.navigator.share = () => { throw new Error('权限不足'); };
  h.context.exportClip(h.context.selectedClip, true);
  assert.match(h.context.clipError, /权限不足/);
  assert.equal(h.context.clipSharing, false);
  assert.equal(h.context.shareInFlight.current, false);
  h.context.navigator.share = async () => { throw new Error('系统分享失败'); };
  await h.context.exportClip(h.context.selectedClip, true);
  assert.match(h.context.clipError, /系统分享失败/);
  assert.equal(h.context.clipSharing, false);
  assert.equal(h.context.preparedClip.current.id, 'one');
  assert.equal(h.downloads.length, 0);
});

test('an unsupported system share does not silently download or claim an album save', async () => {
  const h = harness();
  await h.context.openClip(clip());
  h.context.navigator.canShare = () => false;
  h.context.navigator.share = () => { throw new Error('must not call unsupported share'); };
  h.context.exportClip(h.context.selectedClip, true);
  assert.equal(h.downloads.length, 0);
  assert.match(h.context.clipExportMessage + h.context.clipError, /文件|分享/);
  assert.doesNotMatch(h.context.clipExportMessage, /已保存到相册|已存入相册/);
  h.context.exportClip(h.context.selectedClip, false);
  assert.equal(h.downloads.length, 1, 'the explicit file-download action remains available');
});
