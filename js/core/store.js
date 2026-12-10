// Estado do aluno: valores padrão, validação, salvamento seguro, backup e restauração.
import { isValidCard } from './fsrs.js';

export const VERSION = 1;
export const APP_ID = 'fluente2027';

export function defaultState(now = Date.now()) {
  return {
    v: VERSION, created: now, updated: now,
    profile: { name: '', goal: 10, interests: [], onboarded: false, placed: null, placedAt: null },
    settings: { theme: 'system', sound: true, volume: 0.7, rate: 1, accent: 'us', autoplay: true, stt: 'auto', hints: true },
    progress: { lessons: {}, bosses: {}, levels: {} },
    cards: {},
    xp: { total: 0, days: {} },
    streak: { count: 0, best: 0, lastDay: null, freezes: 0 },
    daily: { day: null, xp: 0, session: 0, speak: 0, combo: 0, reviews: 0, games: 0, listen: 0, new: 0, extra: 0, claimed: [], all: false },
    missions: { day: null, list: [] },
    stats: {
      lessons: 0, perfect: 0, bosses: 0, speakOk: 0, speakSum: 0, speakN: 0, pron95: 0, talks: 0, reads: 0, writes: 0, games: 0,
      diary: 0, yt: 0, shadow: 0, reviews: 0, answers: 0, correct: 0, bestCombo: 0, secs: {}, skills: {}, gameBest: {},
      night: false, early: false, comeback: false, lastSeen: null
    },
    achievements: {},
    active: null,
    yt: [],
    writings: [],
    done: { reads: {}, talks: {}, listens: {}, writes: {}, pron: {} },
    ui: { dismissed: {}, lastBackup: null, micOffUntil: 0 },
    errors: []
  };
}

const clone = x => JSON.parse(JSON.stringify(x));
function merge(def, val) {
  if (Array.isArray(def)) return Array.isArray(val) ? val : clone(def);
  if (def === null) return val === undefined ? null : val;
  if (typeof def === 'object') {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return clone(def);
    if (Object.keys(def).length === 0) return { ...val };
    const o = {};
    for (const k of Object.keys(def)) o[k] = k in val ? merge(def[k], val[k]) : clone(def[k]);
    return o;
  }
  return typeof val === typeof def && (typeof val !== 'number' || Number.isFinite(val)) ? val : def;
}

// Aceita qualquer objeto e devolve um estado válido (campos ausentes/errados voltam ao padrão).
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('estado inválido');
  const s = merge(defaultState(raw.created || Date.now()), raw);
  s.v = VERSION;
  const cards = {};
  for (const [id, c] of Object.entries(s.cards)) if (typeof id === 'string' && isValidCard(c)) cards[id] = c;
  s.cards = cards;
  for (const k of ['lessons', 'bosses', 'levels']) {
    for (const [id, v] of Object.entries(s.progress[k])) if (!v || typeof v !== 'object') delete s.progress[k][id];
  }
  const days = {};
  for (const [d, x] of Object.entries(s.xp.days)) if (Number.isFinite(x) && x >= 0) days[d] = x;
  s.xp.days = days;
  if (!Number.isFinite(s.xp.total) || s.xp.total < 0) s.xp.total = 0;
  const secs = {};
  for (const [d, x] of Object.entries(s.stats.secs || {})) if (Number.isFinite(x) && x >= 0) secs[d] = x;
  s.stats.secs = secs;
  if (s.streak.lastDay !== null && !Number.isFinite(s.streak.lastDay)) s.streak.lastDay = null;
  s.streak.freezes = Math.max(0, Math.min(2, Math.floor(s.streak.freezes || 0)));
  if (s.active && (typeof s.active !== 'object' || !Array.isArray(s.active.q) || !Number.isFinite(s.active.i))) s.active = null;
  if (!['system', 'dark', 'light'].includes(s.settings.theme)) s.settings.theme = 'system';
  if (![5, 10, 15, 20, 30, 45, 60].includes(s.profile.goal)) s.profile.goal = 10;
  s.yt = s.yt.filter(p => p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.lines));
  s.writings = s.writings.filter(w => w && typeof w === 'object').slice(-60);
  s.errors = s.errors.slice(-20);
  return s;
}

export function createStore(storage, key = APP_ID) {
  const K = key + '.state', B = key + '.bak', P = key + '.prerestore';
  const tryParse = k => { try { const t = storage.getItem(k); return t ? sanitize(JSON.parse(t)) : null; } catch { return null; } };
  return {
    load() {
      const main = tryParse(K);
      if (main) return { state: main, from: 'main' };
      const bak = tryParse(B);
      if (bak) return { state: bak, from: 'backup' };
      return { state: defaultState(), from: null };
    },
    save(state) {
      state.updated = Date.now();
      const txt = JSON.stringify(state);
      storage.setItem(K, txt);
      return txt.length;
    },
    snapshot() { const t = storage.getItem(K); if (t) storage.setItem(B, t); },
    keepPreRestore() { const t = storage.getItem(K); if (t) storage.setItem(P, t); },
    preRestore() { return tryParse(P); },
    clear() { [K, B, P].forEach(k => storage.removeItem(k)); }
  };
}

export function makeBackup(state) {
  return JSON.stringify({ app: APP_ID, format: 1, exported: new Date().toISOString(), state });
}
export function readBackup(text) {
  let obj;
  try { obj = JSON.parse(String(text).replace(/^﻿/, '')); }
  catch { return { ok: false, error: 'O arquivo não é um backup válido (está corrompido ou incompleto).' }; }
  if (!obj || obj.app !== APP_ID || !obj.state || typeof obj.state !== 'object') {
    return { ok: false, error: 'Este arquivo não é um backup do Fluente Speak.' };
  }
  try { return { ok: true, state: sanitize(obj.state), exported: obj.exported || null }; }
  catch { return { ok: false, error: 'O backup está danificado e não pôde ser lido.' }; }
}

// Código de texto para copiar/colar entre aparelhos (gzip + base64 quando disponível).
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(str) { const s = atob(str); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
async function pipe(bytes, Stream) {
  const rs = new Blob([bytes]).stream().pipeThrough(new Stream('gzip'));
  return new Uint8Array(await new Response(rs).arrayBuffer());
}
export async function toCode(state) {
  const bytes = new TextEncoder().encode(makeBackup(state));
  if (typeof CompressionStream !== 'undefined') return 'FL1:' + b64(await pipe(bytes, CompressionStream));
  return 'FL0:' + b64(bytes);
}
export async function fromCode(code) {
  const c = String(code || '').replace(/\s+/g, '');
  try {
    if (c.startsWith('FL1:')) {
      if (typeof DecompressionStream === 'undefined') return { ok: false, error: 'Este navegador não consegue abrir códigos compactados. Use o arquivo de backup.' };
      return readBackup(new TextDecoder().decode(await pipe(unb64(c.slice(4)), DecompressionStream)));
    }
    if (c.startsWith('FL0:')) return readBackup(new TextDecoder().decode(unb64(c.slice(4))));
  } catch { return { ok: false, error: 'Código incompleto ou corrompido. Copie o código inteiro de novo.' }; }
  return { ok: false, error: 'Este código não é um código de transferência válido do Fluente Speak.' };
}
