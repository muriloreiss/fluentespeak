// Utilitários puros (sem DOM) — usados no app e nos testes do Node.
export const DAY_MS = 86400000;

// Número do dia local, com virada às 4h (estudar à 1h da manhã conta para o dia anterior).
export function dayNum(ts = Date.now()) {
  const d = new Date(ts - 4 * 3600000);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}
export const dayDate = n => new Date(n * DAY_MS);
export function fmtDay(n, o = { day: 'numeric', month: 'short', year: 'numeric' }) {
  try { return dayDate(n).toLocaleDateString('pt-BR', { ...o, timeZone: 'UTC' }); }
  catch { return dayDate(n).toISOString().slice(0, 10); }
}
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Gerador pseudoaleatório com semente (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// FNV-1a 32 bits em hexadecimal.
export function hash(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
export const seedOf = str => parseInt(hash(str), 16);
export function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
export const sample = (arr, n, rand = Math.random) => shuffle(arr, rand).slice(0, Math.max(0, n));
export const pick = (arr, rand = Math.random) => arr[Math.floor(rand() * arr.length)];
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
// Markdown mínimo e seguro: **negrito** e *itálico*.
export function md(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const sum = a => a.reduce((x, y) => x + y, 0);
export const nf = n => Math.round(n).toLocaleString('pt-BR');
export function fmtDuration(sec) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
export const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
