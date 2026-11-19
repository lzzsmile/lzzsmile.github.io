import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';

const scope = 'https://example.github.io/huashen/';
const html = '<!doctype html><title>Cached app</title>';
const markdown = '# Character packs\nKeep model.glb inside the package.\n';
const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 1, 2, 3]);
let directory;
let source;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'huashen-offline-test-'));
  await mkdir(join(directory, 'dist/examples'), { recursive: true });
  await Promise.all([
    writeFile(join(directory, 'dist/index.html'), html),
    writeFile(join(directory, 'dist/examples/CHARACTER_PACKS.md'), markdown),
    writeFile(join(directory, 'dist/examples/coral-bot.zip'), zip),
  ]);
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/build-offline.mjs', import.meta.url))], { cwd: directory });
  source = await readFile(join(directory, 'dist/sw.js'), 'utf8');
});

after(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });

function harness() {
  const listeners = new Map();
  const network = [];
  const cached = new Map([
    [new URL('index.html', scope).href, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })],
    [new URL('examples/CHARACTER_PACKS.md', scope).href, new Response(markdown, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })],
    [new URL('examples/coral-bot.zip', scope).href, new Response(zip, { headers: { 'Content-Type': 'application/zip' } })],
  ]);
  runInNewContext(source, {
    URL, Response,
    self: {
      registration: { scope },
      location: new URL('sw.js', scope),
      addEventListener: (name, callback) => listeners.set(name, callback),
    },
    caches: {
      open: async () => ({
        match: async (request, options = {}) => {
          const url = new URL(typeof request === 'string' ? request : request.url);
          if (options.ignoreSearch) url.search = '';
          return cached.get(url.href)?.clone();
        },
      }),
    },
    fetch: async request => {
      network.push(request.url);
      return new Response('Network document: ' + new URL(request.url).pathname, { headers: { 'Content-Type': 'text/plain' } });
    },
  });
  const request = (path, mode = 'navigate') => {
    let response;
    listeners.get('fetch')({
      request: { url: new URL(path, scope).href, method: 'GET', mode },
      respondWith: result => { response = result; },
    });
    assert.ok(response, 'same-scope resource should be handled');
    return response;
  };
  return { request, cached, network };
}

test('offline app-root and index navigations use the matching cached HTML build', async () => {
  const app = harness();
  for (const path of ['', 'index.html', '?source=home', 'index.html?source=home']) {
    const response = await app.request(path);
    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8');
    assert.equal(await response.text(), html);
  }
  assert.equal(app.network.length, 0);
});

test('offline Markdown navigation returns its document and never falls back to app HTML', async () => {
  const app = harness();
  const response = await app.request('examples/CHARACTER_PACKS.md?source=help');
  assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  assert.equal(await response.text(), markdown);
  assert.equal(app.network.length, 0);
  app.cached.delete(new URL('examples/CHARACTER_PACKS.md', scope).href);
  const networkResponse = await app.request('examples/CHARACTER_PACKS.md');
  assert.equal(networkResponse.headers.get('Content-Type'), 'text/plain');
  assert.equal(await networkResponse.text(), 'Network document: /huashen/examples/CHARACTER_PACKS.md');
  assert.equal(app.network.length, 1);
});

test('offline ZIP downloads retain binary bytes and Content-Type for navigation and fetch', async () => {
  const app = harness();
  for (const mode of ['navigate', 'cors']) {
    const response = await app.request('examples/coral-bot.zip?download=1', mode);
    assert.equal(response.headers.get('Content-Type'), 'application/zip');
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), zip);
  }
  assert.equal(app.network.length, 0);
});
