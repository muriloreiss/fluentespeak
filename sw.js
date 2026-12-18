// Service worker do Fluente 2027 (gerado por tools/build.mjs — não edite sw.js direto).
const VERSION = 'f1484a87';
const ASSETS = ["./","index.html","manifest.webmanifest","privacidade.html","termos.html","css/app.css","css/v2-ui.css","css/v2.css","js/alerts.js","js/app.js","js/cloud.js","js/config.js","js/content.js","js/core/admin.js","js/core/exambank.js","js/core/fsrs.js","js/core/gamify.js","js/core/league.js","js/core/lyrics.js","js/core/names.js","js/core/readability.js","js/core/scoring.js","js/core/session.js","js/core/social.js","js/core/stats.js","js/core/store.js","js/core/text.js","js/core/twins.js","js/core/util.js","js/core/writecheck.js","js/duels.js","js/games/build.js","js/games/dictation.js","js/games/ear.js","js/games/engine.js","js/games/errors.js","js/games/flash.js","js/games/gap.js","js/games/list.js","js/games/pairs.js","js/games/rain.js","js/games/speak.js","js/games/spell.js","js/games/survival.js","js/games/tiles.js","js/media/ai.js","js/media/cloudai.js","js/media/idb.js","js/media/pitch.js","js/media/sfx.js","js/media/tts.js","js/media/voice.js","js/media/whisper.js","js/news.js","js/online/autoalerts.js","js/online/feed.js","js/online/logic.js","js/online/net.js","js/online/people.js","js/online/phrases.js","js/online/rank.js","js/reminder.js","js/rt.js","js/state.js","js/ui/botlv.js","js/ui/details.js","js/ui/dom.js","js/ui/fafa.js","js/ui/icons.js","js/ui/nav.js","js/ui/panels.js","js/ui/progress.js","js/ui/qr.js","js/ui/widgets.js","js/views/admin.js","js/views/ai.js","js/views/cert.js","js/views/chal.js","js/views/chat.js","js/views/duel.js","js/views/exam.js","js/views/exercises.js","js/views/friends.js","js/views/game.js","js/views/games.js","js/views/handsfree.js","js/views/home.js","js/views/legal.js","js/views/listen.js","js/views/login.js","js/views/match.js","js/views/me.js","js/views/onboarding.js","js/views/path.js","js/views/placement.js","js/views/play.js","js/views/practice.js","js/views/progress.js","js/views/pron.js","js/views/read.js","js/views/run.js","js/views/search.js","js/views/settings.js","js/views/social.js","js/views/talk.js","js/views/themes.js","js/views/words.js","js/views/write.js","js/views/youtube.js","data/audio.json","data/course.json","data/dialogs.json","data/diary.json","data/dict.json","data/errors.json","data/freq.json","data/listening.json","data/m/a1m01.json","data/m/a1m02.json","data/m/a1m03.json","data/m/a1m04.json","data/m/a1m05.json","data/m/a1m06.json","data/m/a1m07.json","data/m/a1m08.json","data/m/a2m01.json","data/m/a2m02.json","data/m/a2m03.json","data/m/a2m04.json","data/m/a2m05.json","data/m/a2m06.json","data/m/a2m07.json","data/m/a2m08.json","data/m/b1m01.json","data/m/b1m02.json","data/m/b1m03.json","data/m/b1m04.json","data/m/b1m05.json","data/m/b1m06.json","data/m/b1m07.json","data/m/b1m08.json","data/m/b2m01.json","data/m/b2m02.json","data/m/b2m03.json","data/m/b2m04.json","data/m/b2m05.json","data/m/b2m06.json","data/m/b2m07.json","data/m/b2m08.json","data/m/c1m01.json","data/m/c1m02.json","data/m/c1m03.json","data/m/c1m04.json","data/m/c1m05.json","data/m/c1m06.json","data/m/c1m07.json","data/m/c1m08.json","data/m/c2m01.json","data/m/c2m02.json","data/m/c2m03.json","data/m/c2m04.json","data/m/c2m05.json","data/m/c2m06.json","data/m/c2m07.json","data/m/c2m08.json","data/packs.json","data/placement.json","data/pron.json","data/readings.json","data/writing.json","icons/apple-touch-icon.png","icons/fafa-180.png","icons/fafa-192.png","icons/fafa-512.png","icons/fafa-mask-512.png","icons/fafa.ico","icons/fafa.svg","icons/fluente.ico","icons/icon-192.png","icons/icon-512.png","icons/icon.svg","icons/maskable-512.png"];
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

// Lembrete diário: se a pessoa ainda não estudou hoje e já passou do horário, mostra um aviso.
const dayNum = (ts = Date.now()) => { const d = new Date(ts - 4 * 3600000); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
async function remind() {
  const c = await caches.open('fluente-meta');
  const r = await c.match('meta');
  if (!r) return;
  const m = await r.json();
  const now = new Date(), today = dayNum();
  if (!m.on || m.lastDay === today || m.notified === today) return;
  if (now.getHours() * 60 + now.getMinutes() < m.h * 60 + m.m) return;
  await self.registration.showNotification('Fluente Speak', {
    body: m.streak > 1 ? `Sua sequência de ${m.streak} dias termina hoje. Faça o estudo do dia!` : 'Hora de estudar inglês! O estudo do dia leva só alguns minutos.',
    icon: 'icons/fafa-192.png', badge: 'icons/fafa-192.png', tag: 'lembrete', renotify: false
  });
  m.notified = today;
  await c.put('meta', new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/json' } }));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'lembrete') e.waitUntil(remind()); });
// Aviso enviado pelo robô no horário escolhido (funciona com o app fechado, inclusive no iPhone).
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Fluente Speak', {
      body: d.body || 'Hora de estudar inglês! O estudo do dia leva só alguns minutos.',
      icon: 'icons/fafa-192.png', badge: 'icons/fafa-192.png', tag: d.tag || 'lembrete', data: { url: d.url || './' }
    });
    if (d.tag && d.tag !== 'lembrete') return; // aviso de amigo: não conta como lembrete do dia
    try {
      const c = await caches.open('fluente-meta'), r = await c.match('meta');
      if (r) { const m = await r.json(); m.notified = dayNum(); await c.put('meta', new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/json' } })); }
    } catch { /* ok */ }
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // Abre o app na tela do aviso (ex.: Amigos); se já estiver aberto, leva a janela até lá.
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws[0];
    if (!w) return self.clients.openWindow(url);
    const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
    return w.focus().then(f => (hash && f && 'navigate' in f ? f.navigate(f.url.split('#')[0] + hash).catch(() => f) : f));
  }));
});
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
      // Sem internet: qualquer cópia guardada (de outra versão) é melhor que a tela não abrir.
      const any = await caches.match(req, { ignoreSearch: true }).catch(() => null);
      if (any) return any;
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
