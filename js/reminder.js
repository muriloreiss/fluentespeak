// Lembrete diário: alarme no calendário do aparelho (funciona em qualquer celular, inclusive iPhone)
// e, onde o navegador permite, aviso automático do app quando a pessoa ainda não estudou no dia.
import { app } from './state.js';
import { streakNow } from './core/gamify.js';
import { dayNum } from './core/util.js';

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
    `SUMMARY:${TITLE}`, `DESCRIPTION:Mantenha sua sequência: faça a sessão do dia.\\n${APP_URL()}`, `URL:${APP_URL()}`,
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
  const q = new URLSearchParams({ action: 'TEMPLATE', text: TITLE, details: `Mantenha sua sequência: faça a sessão do dia.\n${APP_URL()}`, recur: 'RRULE:FREQ=DAILY', dates: `${stamp(st)}/${stamp(en)}` });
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
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'teste' };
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
    const shown = await showTestNotice(`Pronto! Vamos te avisar às ${app.s.settings.remind} nos dias em que você ainda não tiver estudado.`).catch(() => false);
    const reg = 'serviceWorker' in navigator ? await withTimeout(navigator.serviceWorker.getRegistration(), 3000) : null;
    let periodic = false;
    if (reg && 'periodicSync' in reg) {
      try { await reg.periodicSync.register('lembrete', { minInterval: 3 * 3600 * 1000 }); periodic = true; } catch { /* o navegador decide */ }
    }
    return { ok: true, shown, periodic };
  } catch { return { ok: false, why: 'error' }; }
}
export const NOTIFY_HELP = {
  'ios-install': 'No iPhone, os avisos só funcionam com o app instalado: no Safari toque em Compartilhar > Adicionar à Tela de Início, abra pelo ícone e ligue de novo aqui.',
  unsupported: 'Este navegador não permite avisos de apps. Use o lembrete pelo calendário, logo acima.',
  denied: 'Os avisos estão bloqueados para este site. Libere em: cadeado ao lado do endereço > Notificações (computador/Android) ou Ajustes do iPhone > Notificações > Fluente Speak. Depois ligue de novo.',
  dismissed: 'Você fechou o pedido sem permitir. Ligue de novo e toque em Permitir.',
  error: 'Não foi possível ligar os avisos agora. Tente de novo.'
};

// Resumo que o service worker lê (ele não acessa o progresso diretamente).
export async function writeReminderMeta() {
  try {
    const s = app.s;
    if (!s || typeof caches === 'undefined') return;
    const [h, m] = s.settings.remind.split(':').map(Number);
    const c = await caches.open('fluente-meta');
    await c.put('meta', new Response(JSON.stringify({ on: !!s.settings.notify, h, m, lastDay: s.streak.lastDay, streak: streakNow(s.streak, dayNum()) }), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* sem cache: tudo bem */ }
}
