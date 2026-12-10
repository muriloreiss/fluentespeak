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

// Avisos do app: o service worker confere, de tempos em tempos, se a pessoa já estudou hoje.
export async function enableNotify() {
  try {
    if (typeof Notification === 'undefined') return false;
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    if ('periodicSync' in reg) {
      try { await reg.periodicSync.register('lembrete', { minInterval: 6 * 3600 * 1000 }); } catch { /* o navegador decide quando */ }
    }
    return true;
  } catch { return false; }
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
}
