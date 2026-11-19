import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
async function filesAt(dir, prefix = '') {
  const result = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix + item.name;
    if (item.isDirectory()) result.push(...await filesAt(join(dir, item.name), rel + '/'));
    else if (!rel.endsWith('.map') && rel !== 'sw.js' && !rel.startsWith('.')) result.push(rel);
  }
  return result.sort();
}
const assets = await filesAt('dist');
const hash = createHash('sha256');
for (const file of assets) hash.update(await readFile(join('dist', file)));
const version = hash.digest('hex').slice(0, 12);
const code = [
  "const BUILD = '" + version + "';",
  'const FILES = ' + JSON.stringify(assets) + ';',
  "const PREFIX = 'huashen-' + encodeURIComponent(self.registration.scope) + '-';",
  'const CACHE = PREFIX + BUILD;',
  "self.addEventListener('install', event => event.waitUntil((async () => { const cache = await caches.open(CACHE); await cache.addAll(FILES.map(path => new URL(path, self.registration.scope).href)); if (!self.registration.active) await self.skipWaiting(); })()));",
  "self.addEventListener('message', event => { if (event.data?.type === 'SKIP_WAITING') self.skipWaiting(); });",
  "self.addEventListener('activate', event => event.waitUntil((async () => { for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key); await self.clients.claim(); })()));",
  // Only app entry documents use cached HTML; document links and downloads keep their own content.
  "self.addEventListener('fetch', event => { const url = new URL(event.request.url); if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return; event.respondWith((async () => { const cache = await caches.open(CACHE); const index = new URL('index.html', self.registration.scope); if (event.request.mode === 'navigate' && (url.pathname === new URL(self.registration.scope).pathname || url.pathname === index.pathname)) { const page = await cache.match(index.href); if (page) return page; try { const response = await fetch(event.request); if (response.ok) return response; } catch {} return Response.error(); } const cached = await cache.match(event.request, { ignoreSearch: true }); return cached || fetch(event.request); })()); });",
].join('\n');
await writeFile('dist/sw.js', code);
await writeFile('dist/.nojekyll', '');
console.log('Offline cache: ' + assets.length + ' local files, build ' + version);
