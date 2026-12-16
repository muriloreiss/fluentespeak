// Lembrete diário: alarme no calendário do aparelho (funciona em qualquer celular, inclusive iPhone)
// e, onde o navegador permite, aviso automático do app quando a pessoa ainda não estudou no dia.
import { app } from './state.js';
import { streakNow } from './core/gamify.js';
import { dayNum } from './core/util.js';
import { myUid, fsPatch, fsGet } from './cloud.js';
import { dueList } from './core/session.js';
import { nextStep } from './content.js';

const APP_URL = () => location.origin + location.pathname;
const TITLE = 'Estudar inglês no Fluente Speak';
const pad = n => String(n).padStart(2, '0');
function nextStart(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() < Date.now() + 60000) d.setDate(d.getDate() + 1);
  return d;
}
const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

// Evento diário com alarme, em horário local do aparelho.
export function icsText(hhmm, now = new Date()) {
  const st = nextStart(hhmm), en = new Date(st.getTime() + 15 * 60000);
  const utc = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fluente Speak//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:lembrete-diario-${utc}@fluentespeak`, `DTSTAMP:${utc}`, `DTSTART:${stamp(st)}`, `DTEND:${stamp(en)}`, 'RRULE:FREQ=DAILY',
    `SUMMARY:${TITLE}`, `DESCRIPTION:Mantenha sua sequência: faça o estudo do dia.\\n${APP_URL()}`, `URL:${APP_URL()}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Hora de estudar inglês!', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export function calendarFile(hhmm) {
  const blob = new Blob([icsText(hhmm)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'lembrete-fluente-speak.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function googleCalUrl(hhmm) {
  const st = nextStart(hhmm), en = new Date(st.getTime() + 15 * 60000);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: TITLE, details: `Mantenha sua sequência: faça o estudo do dia.\n${APP_URL()}`, recur: 'RRULE:FREQ=DAILY', dates: `${stamp(st)}/${stamp(en)}` });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}

// Avisos do app: pede a permissão, mostra um aviso de teste na hora e agenda a conferência diária.
// Devolve { ok, why } para a tela explicar exatamente o que falta.
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const withTimeout = (p, ms) => Promise.race([p, new Promise(res => setTimeout(() => res(null), ms))]);
export function notifySupport() {
  if (isIOS() && !installed()) return 'ios-install';
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}
export async function showTestNotice(body) {
  const opts = { body, icon: 'icons/fafa-192.png', badge: 'icons/fafa-192.png', tag: 'teste' };
  const reg = 'serviceWorker' in navigator ? await withTimeout(navigator.serviceWorker.getRegistration(), 3000) : null;
  if (reg && reg.showNotification) { await reg.showNotification('Fluente Speak', opts); return true; }
  try { new Notification('Fluente Speak', opts); return true; } catch { return false; }
}
export async function enableNotify() {
  const sup = notifySupport();
  if (sup !== 'ok') return { ok: false, why: sup };
  try {
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p !== 'granted') return { ok: false, why: p === 'denied' ? 'denied' : 'dismissed' };
    // Sem notificação de confirmação: a tela já mostra o aviso. Notificação só para o que importa.
    const shown = false;
    const reg = 'serviceWorker' in navigator ? await withTimeout(navigator.serviceWorker.getRegistration(), 3000) : null;
    if (reg && 'periodicSync' in reg) {
      try { await reg.periodicSync.register('lembrete', { minInterval: 3 * 3600 * 1000 }); } catch { /* o navegador decide */ }
    }
    app.s.settings.notify = true;
    const push = await pushSubscribe(reg);
    return { ok: true, shown, push };
  } catch { return { ok: false, why: 'error' }; }
}
// Avisos de amigos (pedido, desafio, ranking): pede a permissão se precisar e inscreve o aparelho.
export async function enableFriendAlerts() {
  const sup = notifySupport();
  if (sup !== 'ok') return { ok: false, why: sup };
  try {
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p !== 'granted') return { ok: false, why: p === 'denied' ? 'denied' : 'dismissed' };
    app.s.social.alerts = true;
    const push = await pushSubscribe();
    return { ok: push === 'ok', why: push === 'ok' ? '' : 'error' };
  } catch { return { ok: false, why: 'error' }; }
}
export const NOTIFY_HELP = {
  'ios-install': 'No iPhone, os avisos só funcionam com o app instalado: no Safari toque em Compartilhar > Adicionar à Tela de Início, abra pelo ícone e ligue de novo aqui.',
  unsupported: 'Este navegador não permite avisos de apps. Use o lembrete pelo calendário, logo acima.',
  denied: 'Os avisos estão bloqueados para este site. Libere em: cadeado ao lado do endereço > Notificações (computador/Android) ou Ajustes do iPhone > Notificações > Fluente Speak. Depois ligue de novo.',
  dismissed: 'Você fechou o pedido sem permitir. Ligue de novo e toque em Permitir.',
  error: 'Não foi possível ligar os avisos agora. Tente de novo.'
};

// ---------- Aviso no horário com o app fechado (Web Push) ----------
// O aparelho se inscreve e guarda a inscrição na conta (push/{uid}); um robô gratuito no GitHub
// confere a cada 15 minutos quem chegou no horário sem ter estudado e manda o aviso.
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const FNV = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
let lastSync = '';
async function currentSub(reg, create) {
  reg = reg || ('serviceWorker' in navigator ? await withTimeout(navigator.serviceWorker.getRegistration(), 3000) : null);
  if (!reg || !reg.pushManager) return null;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && create) {
    const cfg = await fsGet('config/vapidpub');
    if (!cfg || !cfg.key) throw new Error('sem chave');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(cfg.key) });
  }
  return sub;
}
// 'ok' | 'nologin' | 'unsupported' | 'error'
export async function pushSubscribe(reg) {
  try {
    if (!myUid()) return 'nologin';
    const sub = await currentSub(reg, true);
    if (!sub) return 'unsupported';
    await syncPush(sub, true);
    return 'ok';
  } catch { return 'error'; }
}
// Ao voltar para o app, confere de novo (cobre falta de internet ou a chave ainda não criada).
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncPush(); });
export async function syncPush(sub, force = false) {
  try {
    const uid = myUid(), s = app.s;
    if (!uid || !s) return;
    // A mesma inscrição serve para o lembrete diário (rem) e para os avisos de amigos (fr).
    const rem = !!s.settings.notify, fr = !!s.social.on && s.social.alerts !== false;
    const on = (rem || fr) && typeof Notification !== 'undefined' && Notification.permission === 'granted';
    // Quem ligou os avisos antes desta versão é inscrito sozinho na próxima vez que abrir o app.
    sub = sub || await currentSub(null, on);
    if (!sub) return;
    const j = sub.toJSON(), key = 's_' + FNV(j.endpoint);
    const [h, m] = s.settings.remind.split(':').map(Number);
    const data = { h, m, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo', lastDay: s.streak.lastDay || 0, streak: streakNow(s.streak, dayNum()), rem, fr, ...studyHints(s) };
    if (on) data[key] = JSON.stringify({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
    const sig = JSON.stringify([uid, data, on]);
    if (!force && sig === lastSync) return;
    await fsPatch('push/' + uid, data, on ? [] : [key]);
    lastSync = sig;
  } catch { /* tenta de novo na próxima mudança */ }
}

// O que o robô usa para escrever um aviso útil: frases para revisar e a próxima lição.
function studyHints(s) {
  let due = 0, nx = '';
  try { due = dueList(s.cards, dayNum()).length; } catch { /* ok */ }
  try { const st = nextStep(s); nx = st ? (st.type === 'boss' ? 'Avaliação: ' + st.mod.title : st.lesson.title) : ''; } catch { /* ok */ }
  return { due, nx: String(nx).slice(0, 60), nc: Object.keys(s.cards || {}).length };
}

// Resumo que o service worker lê (ele não acessa o progresso diretamente).
export async function writeReminderMeta() {
  try {
    const s = app.s;
    if (!s || typeof caches === 'undefined') return;
    const [h, m] = s.settings.remind.split(':').map(Number);
    const c = await caches.open('fluente-meta');
    await c.put('meta', new Response(JSON.stringify({ on: !!s.settings.notify, h, m, lastDay: s.streak.lastDay, streak: streakNow(s.streak, dayNum()) }), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* sem cache: tudo bem */ }
  syncPush();
}
