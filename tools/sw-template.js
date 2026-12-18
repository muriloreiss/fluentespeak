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
