// Service worker do Fluente 2027 (gerado por tools/build.mjs — não edite sw.js direto).
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CORE = 'fluente-core-' + VERSION;
const RUNTIME = 'fluente-runtime-v1';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CORE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('fluente-core-') && k !== CORE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes('/__api/')) return;
  e.respondWith((async () => {
    const core = await caches.open(CORE);
    let hit = await core.match(req, { ignoreSearch: true });
    if (!hit && req.mode === 'navigate') hit = await core.match('./') || await core.match('index.html');
    if (hit) return hit;
    const rt = await caches.open(RUNTIME);
    const old = await rt.match(req, { ignoreSearch: true });
    if (old) return old;
    try {
      const res = await fetch(req);
      if (res.ok && /\/(audio|vendor)\//.test(url.pathname)) rt.put(req, res.clone());
      return res;
    } catch {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
