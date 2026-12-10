// Service worker do Fluente 2027 (gerado por tools/build.mjs — não edite sw.js direto).
const VERSION = '33d6d741';
const ASSETS = ["./","index.html","manifest.webmanifest","css/app.css","js/app.js","js/cloud.js","js/config.js","js/content.js","js/core/fsrs.js","js/core/gamify.js","js/core/lyrics.js","js/core/scoring.js","js/core/session.js","js/core/stats.js","js/core/store.js","js/core/text.js","js/core/util.js","js/core/writecheck.js","js/media/ai.js","js/media/idb.js","js/media/pitch.js","js/media/sfx.js","js/media/tts.js","js/media/voice.js","js/media/whisper.js","js/state.js","js/ui/dom.js","js/ui/icons.js","js/ui/panels.js","js/ui/widgets.js","js/views/ai.js","js/views/exercises.js","js/views/games.js","js/views/handsfree.js","js/views/home.js","js/views/listen.js","js/views/login.js","js/views/onboarding.js","js/views/path.js","js/views/placement.js","js/views/practice.js","js/views/progress.js","js/views/pron.js","js/views/read.js","js/views/run.js","js/views/settings.js","js/views/talk.js","js/views/themes.js","js/views/write.js","js/views/youtube.js","data/audio.json","data/course.json","data/dialogs.json","data/diary.json","data/dict.json","data/errors.json","data/freq.json","data/listening.json","data/m/a1m01.json","data/m/a1m02.json","data/m/a1m03.json","data/m/a1m04.json","data/m/a1m05.json","data/m/a1m06.json","data/m/a1m07.json","data/m/a1m08.json","data/m/a2m01.json","data/m/a2m02.json","data/m/a2m03.json","data/m/a2m04.json","data/m/a2m05.json","data/m/a2m06.json","data/m/a2m07.json","data/m/a2m08.json","data/m/b1m01.json","data/m/b1m02.json","data/m/b1m03.json","data/m/b1m04.json","data/m/b1m05.json","data/m/b1m06.json","data/m/b1m07.json","data/m/b1m08.json","data/m/b2m01.json","data/m/b2m02.json","data/m/b2m03.json","data/m/b2m04.json","data/m/b2m05.json","data/m/b2m06.json","data/m/b2m07.json","data/m/b2m08.json","data/m/c1m01.json","data/m/c1m02.json","data/m/c1m03.json","data/m/c1m04.json","data/m/c1m05.json","data/m/c1m06.json","data/m/c1m07.json","data/m/c1m08.json","data/m/c2m01.json","data/m/c2m02.json","data/m/c2m03.json","data/m/c2m04.json","data/m/c2m05.json","data/m/c2m06.json","data/m/c2m07.json","data/m/c2m08.json","data/packs.json","data/placement.json","data/pron.json","data/readings.json","data/writing.json","icons/apple-touch-icon.png","icons/fluente.ico","icons/icon-192.png","icons/icon-512.png","icons/icon.svg","icons/maskable-512.png"];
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
