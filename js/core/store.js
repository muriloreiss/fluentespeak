// Estado do aluno: valores padrão, validação, salvamento seguro, backup e restauração.
import { isValidCard } from './fsrs.js';
import { liveFriends } from './social.js';

export const VERSION = 1;
export const APP_ID = 'fluente2027';

export function defaultState(now = Date.now()) {
  return {
    // epoch: sobe só quando a pessoa apaga o progresso de propósito (assim a nuvem não traz de volta o que foi apagado).
    v: VERSION, created: now, updated: now, epoch: 0,
    profile: { name: '', photo: '', photoAt: 0, goal: 10, interests: [], onboarded: false, placed: null, placedAt: null },
    settings: { theme: 'system', sound: true, volume: 0.7, rate: 1, accent: 'us', autoplay: true, stt: 'auto', hints: true, remind: '19:00', notify: false, textSize: 1, calm: false, contrast: false, spaced: false, noAudio: false },
    progress: { lessons: {}, bosses: {}, levels: {} },
    cards: {},
    xp: { total: 0, days: {} },
    streak: { count: 0, best: 0, lastDay: null, freezes: 0 },
    daily: { day: null, xp: 0, session: 0, speak: 0, combo: 0, reviews: 0, games: 0, listen: 0, new: 0, extra: 0, secs: 0, perfect: 0, social: 0, claimed: [], all: false },
    missions: { day: null, list: [] },
    // Histórico de metas: { [dia]: { list: [{id, n}], done: [ids], all } }
    goals: {},
    // Ranking de amigos e metas da semana: código público, amigos, participação no ranking, metas resgatadas.
    // fat/rm: quando cada amigo foi adicionado/removido; sent: pedidos enviados; told: amigos já avisados;
    // findable: aparece na busca por nome; duels: resultado de cada desafio (1 vitória, 2 derrota, 3 empate);
    // alerts: avisos de amigos no celular; league: participa das ligas semanais.
    social: { code: '', friends: [], on: false, claimed: {}, fat: {}, rm: {}, sent: {}, told: {}, findable: true, duels: {}, alerts: true, league: false },
    // Provas de nível: [{ day, level, pct, parts }]
    exams: [],
    stats: {
      lessons: 0, perfect: 0, bosses: 0, speakOk: 0, speakSum: 0, speakN: 0, pron95: 0, talks: 0, reads: 0, writes: 0, games: 0,
      diary: 0, yt: 0, shadow: 0, reviews: 0, answers: 0, correct: 0, bestCombo: 0, secs: {}, skills: {}, gameBest: {},
      // Jogos: estrelas por fase ("jogo:fase" -> 0 a 3) e desafio do dia feito (dia -> estrelas).
      gameStars: {}, gameDays: {},
      // Partidas online já recompensadas (id → 'w' | 'l' | 'd').
      mpDone: {},
      night: false, early: false, comeback: false, lastSeen: null
    },
    achievements: {},
    active: null,
    yt: [],
    // Palavras salvas ao tocar numa palavra: [{ id: 'sv:…', en, pt, t }]
    saved: [],
    // Meus erros: { [frase]: { n: vezes que errou, d: quando errou por último, ok: acertos seguidos depois, fx: quando ficou resolvido } }
    miss: {},
    // O que foi feito em cada dia: { [dia]: { lessons, reviews, games, mp, new, words, speak, listen, session } }
    hist: {},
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
  s.epoch = Math.max(0, Math.floor(s.epoch));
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
  const gs = {};
  for (const [k, v] of Object.entries(s.stats.gameStars || {})) if (/^[a-z]+:\d{1,2}$/.test(k) && Number.isFinite(v) && v > 0) gs[k] = Math.min(3, Math.floor(v));
  s.stats.gameStars = gs;
  const gd = {};
  for (const [k, v] of Object.entries(s.stats.gameDays || {}).sort((a, b) => +a[0] - +b[0]).slice(-60)) if (/^\d+$/.test(k) && Number.isFinite(v) && v > 0) gd[k] = Math.min(3, Math.floor(v));
  s.stats.gameDays = gd;
  if (s.streak.lastDay !== null && !Number.isFinite(s.streak.lastDay)) s.streak.lastDay = null;
  s.streak.freezes = Math.max(0, Math.min(2, Math.floor(s.streak.freezes || 0)));
  if (s.active && (typeof s.active !== 'object' || !Array.isArray(s.active.q) || !Number.isFinite(s.active.i))) s.active = null;
  if (!['system', 'dark', 'light'].includes(s.settings.theme)) s.settings.theme = 'system';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.settings.remind)) s.settings.remind = '19:00';
  if (![1, 1.15, 1.3].includes(s.settings.textSize)) s.settings.textSize = 1;
  if (![5, 10, 15, 20, 30, 45, 60].includes(s.profile.goal)) s.profile.goal = 10;
  s.yt = s.yt.filter(p => p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.lines));
  s.writings = s.writings.filter(w => w && typeof w === 'object').slice(-60);
  s.errors = s.errors.slice(-20);
  if (typeof s.profile.photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(s.profile.photo) || s.profile.photo.length > 400000) s.profile.photo = '';
  const goals = {};
  for (const [d, g] of Object.entries(s.goals || {}).sort((a, b) => +a[0] - +b[0]).slice(-400)) {
    if (!/^\d+$/.test(d) || !g || typeof g !== 'object' || !Array.isArray(g.list)) continue;
    goals[d] = { list: g.list.filter(m => m && typeof m.id === 'string' && Number.isFinite(m.n)).slice(0, 5).map(m => ({ id: m.id, n: m.n, p: Number.isFinite(m.p) ? Math.max(0, Math.min(m.n, m.p)) : 0 })), done: Array.isArray(g.done) ? g.done.filter(x => typeof x === 'string') : [], all: !!g.all };
  }
  s.goals = goals;
  s.social.code = /^[A-Z2-9]{6}$/.test(s.social.code) ? s.social.code : '';
  const okUid = x => typeof x === 'string' && /^[\w-]{1,128}$/.test(x);
  for (const k of ['fat', 'rm', 'sent', 'told', 'duels']) {
    const m = {};
    for (const [u, t] of Object.entries(s.social[k] || {}).slice(-300)) if (okUid(u) && Number.isFinite(t) && t > 0) m[u] = t;
    s.social[k] = m;
  }
  s.social.friends = liveFriends({ ...s.social, friends: s.social.friends.filter(okUid) }).slice(0, 100);
  for (const u of s.social.friends) delete s.social.sent[u];
  // Pedido cancelado ou recusado (rm mais novo que o envio) não volta quando os aparelhos se juntam.
  for (const [u, t] of Object.entries(s.social.sent)) if ((s.social.rm[u] || 0) >= t) delete s.social.sent[u];
  for (const [w, v] of Object.entries(s.social.claimed)) if (!Array.isArray(v)) delete s.social.claimed[w];
  s.exams = s.exams.filter(x => x && Number.isFinite(x.day) && typeof x.level === 'string').slice(-40);
  const mp = {};
  for (const [k, v] of Object.entries(s.stats.mpDone || {}).slice(-80)) if (typeof k === 'string' && k.length <= 40 && ['w', 'l', 'd'].includes(v)) mp[k] = v;
  s.stats.mpDone = mp;
  const sv = new Map();
  for (const w of s.saved) if (w && typeof w.id === 'string' && /^sv:[a-z0-9]{1,24}$/.test(w.id) && typeof w.en === 'string' && w.en.trim() && w.en.length <= 200 && typeof w.pt === 'string' && w.pt.length <= 200) sv.set(w.id, { id: w.id, en: w.en.trim(), pt: w.pt.trim(), t: Number.isFinite(w.t) ? w.t : 0 });
  s.saved = [...sv.values()].slice(-1000);
  const miss = {};
  for (const [id, m] of Object.entries(s.miss || {}).filter(([, m]) => m && typeof m === 'object' && Number.isFinite(m.d)).sort((a, b) => a[1].d - b[1].d).slice(-400)) {
    if (typeof id !== 'string' || id.length > 120) continue;
    miss[id] = { n: Math.max(1, Math.floor(num(m.n)) || 1), d: m.d, ok: Math.max(0, Math.floor(num(m.ok))), fx: Math.max(0, num(m.fx)) };
  }
  s.miss = miss;
  const hist = {};
  for (const [d, h] of Object.entries(s.hist || {}).sort((a, b) => +a[0] - +b[0]).slice(-400)) {
    if (!/^\d+$/.test(d) || !h || typeof h !== 'object' || Array.isArray(h)) continue;
    const o = {};
    for (const [k, v] of Object.entries(h)) if (/^[a-z]{1,12}$/.test(k) && Number.isFinite(v) && v > 0) o[k] = Math.min(1e6, v);
    hist[d] = o;
  }
  s.hist = hist;
  return s;
}

// ---------- juntar o progresso de dois aparelhos ----------
// Cada aparelho salva o próprio estado na conta. Em vez de a cópia mais recente apagar o que foi
// feito no outro aparelho, as duas são combinadas: nada do que a pessoa estudou se perde.
const num = x => (Number.isFinite(x) ? x : 0);
function maxMap(a = {}, b = {}) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = Math.max(num(o[k]), num(v));
  return o;
}
const pickCard = (x, y) => (!x ? y : !y ? x : y[5] > x[5] || (y[5] === x[5] && y[3] > x[3]) ? y : x);
const earlier = (x, y) => (x && y ? (typeof x === 'number' && typeof y === 'number' ? Math.min(x, y) : x) : x || y);
// Estado sem nada estudado (aparelho novo ou recém-apagado).
export function isBlank(raw) {
  const s = sanitize(raw);
  return !s.profile.onboarded && !s.xp.total && !Object.keys(s.cards).length && !Object.keys(s.progress.lessons).length;
}
// Quanto um estado tem de estudo (para saber se juntar trouxe algo novo).
export function studyAmount(raw) {
  const s = sanitize(raw);
  return s.xp.total + Object.keys(s.cards).length + Object.keys(s.progress.lessons).length + Object.keys(s.achievements).length + s.stats.answers + s.exams.length;
}
export function mergeStates(localRaw, remoteRaw) {
  const a = sanitize(localRaw), b = sanitize(remoteRaw);
  // Depois de "Apagar todo o progresso", vale só a cópia apagada (a mais nova em epoch).
  if (num(a.epoch) !== num(b.epoch)) return clone(num(a.epoch) > num(b.epoch) ? a : b);
  const newer = b.updated > a.updated ? b : a, older = newer === a ? b : a;
  const s = clone(newer);
  s.created = Math.min(num(a.created) || Date.now(), num(b.created) || Date.now());
  s.updated = Math.max(a.updated, b.updated);
  s.profile.onboarded = a.profile.onboarded || b.profile.onboarded;
  // Nível do teste: vale o mais alto dos dois aparelhos (o conteúdo liberado nunca volta a trancar).
  const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  if (older.profile.placed && LV.indexOf(older.profile.placed) > LV.indexOf(s.profile.placed || '')) { s.profile.placed = older.profile.placed; s.profile.placedAt = older.profile.placedAt; }
  if (!s.profile.name && older.profile.name) s.profile.name = older.profile.name;
  // Foto: vale a última troca (ou remoção), em qualquer aparelho.
  if (num(older.profile.photoAt) > num(s.profile.photoAt)) { s.profile.photo = older.profile.photo; s.profile.photoAt = older.profile.photoAt; }
  // Lições, avaliações e níveis concluídos
  for (const id of Object.keys(older.progress.lessons)) {
    const x = s.progress.lessons[id], y = older.progress.lessons[id];
    s.progress.lessons[id] = !x ? clone(y) : { ...x, n: Math.max(num(x.n), num(y.n)), done: earlier(x.done, y.done) || 0 };
  }
  for (const k of ['bosses', 'levels']) for (const [id, v] of Object.entries(older.progress[k])) if (!s.progress[k][id]) s.progress[k][id] = clone(v);
  // Frases estudadas: fica a versão revisada por último
  for (const [id, c] of Object.entries(older.cards)) s.cards[id] = pickCard(s.cards[id], c);
  // XP, sequência e metas
  s.xp.days = maxMap(a.xp.days, b.xp.days);
  s.xp.total = Math.max(a.xp.total, b.xp.total, Object.values(s.xp.days).reduce((x, y) => x + num(y), 0));
  const sa = a.streak, sb = b.streak;
  const st = (num(sb.lastDay) > num(sa.lastDay) || (sb.lastDay === sa.lastDay && sb.count > sa.count)) ? sb : sa;
  s.streak = { ...clone(st), best: Math.max(num(sa.best), num(sb.best), num(st.count)) };
  if (a.daily.day === b.daily.day) {
    for (const k of Object.keys(s.daily)) if (typeof s.daily[k] === 'number' && k !== 'day') s.daily[k] = Math.max(num(a.daily[k]), num(b.daily[k]));
    s.daily.claimed = [...new Set([...a.daily.claimed, ...b.daily.claimed])];
    s.daily.all = a.daily.all || b.daily.all;
  } else s.daily = clone(num(a.daily.day) > num(b.daily.day) ? a.daily : b.daily);
  s.missions = clone(num(a.missions.day) > num(b.missions.day) ? a.missions : num(b.missions.day) > num(a.missions.day) ? b.missions : newer.missions);
  for (const [d, g] of Object.entries(older.goals)) {
    const x = s.goals[d];
    if (!x) { s.goals[d] = clone(g); continue; }
    const list = (x.list.length ? x.list : g.list).map(m => { const o = g.list.find(y => y.id === m.id) || {}; return { ...m, p: Math.max(num(m.p), num(o.p)) }; });
    s.goals[d] = { list, done: [...new Set([...x.done, ...g.done])], all: x.all || g.all };
  }
  // Estatísticas
  for (const [k, v] of Object.entries(older.stats)) {
    if (typeof v === 'number') s.stats[k] = Math.max(num(s.stats[k]), v);
    else if (typeof v === 'boolean') s.stats[k] = s.stats[k] || v;
  }
  s.stats.secs = maxMap(a.stats.secs, b.stats.secs);
  s.stats.gameBest = maxMap(a.stats.gameBest, b.stats.gameBest);
  s.stats.gameStars = maxMap(a.stats.gameStars, b.stats.gameStars);
  s.stats.gameDays = maxMap(a.stats.gameDays, b.stats.gameDays);
  for (const [k, v] of Object.entries(older.stats.skills || {})) { const x = s.stats.skills[k]; if (!x || num(v.n) > num(x.n)) s.stats.skills[k] = clone(v); }
  s.stats.lastSeen = Math.max(num(a.stats.lastSeen), num(b.stats.lastSeen)) || null;
  for (const [id, d] of Object.entries(older.achievements)) s.achievements[id] = earlier(s.achievements[id], d);
  for (const k of Object.keys(s.done)) for (const [id, v] of Object.entries(older.done[k] || {})) if (!(id in s.done[k])) s.done[k][id] = clone(v);
  // Amigos, metas da semana e provas
  if (!s.social.code && older.social.code) s.social.code = older.social.code;
  for (const k of ['fat', 'rm', 'sent', 'told', 'duels']) s.social[k] = maxMap(a.social[k], b.social[k]);
  s.social.friends = [...new Set([...s.social.friends, ...older.social.friends])];
  for (const [w, v] of Object.entries(older.social.claimed)) s.social.claimed[w] = [...new Set([...(s.social.claimed[w] || []), ...v])];
  const ex = new Set(s.exams.map(x => x.day + ':' + x.at));
  for (const x of older.exams) if (!ex.has(x.day + ':' + x.at)) s.exams.push(clone(x));
  s.exams.sort((x, y) => x.day - y.day || (x.at || 0) - (y.at || 0));
  // Partidas online, palavras salvas, erros e o que foi feito em cada dia
  s.stats.mpDone = { ...older.stats.mpDone, ...s.stats.mpDone };
  const svIds = new Set(s.saved.map(w => w.id));
  for (const w of older.saved) if (!svIds.has(w.id)) s.saved.push(clone(w));
  s.saved.sort((x, y) => num(x.t) - num(y.t));
  for (const [id, m] of Object.entries(older.miss)) {
    const x = s.miss[id];
    if (!x) { s.miss[id] = clone(m); continue; }
    const last = num(m.d) > num(x.d) || (m.d === x.d && num(m.ok) > num(x.ok)) ? m : x;
    s.miss[id] = { n: Math.max(num(x.n), num(m.n)), d: last.d, ok: last.ok, fx: Math.max(num(x.fx), num(m.fx)) };
  }
  for (const [d, h] of Object.entries(older.hist)) s.hist[d] = maxMap(s.hist[d], h);
  // Vídeos e textos escritos
  const ids = new Set(s.yt.map(p => p.id));
  for (const p of older.yt) if (!ids.has(p.id)) s.yt.push(clone(p));
  const seen = new Set(s.writings.map(w => JSON.stringify(w)));
  for (const w of older.writings) if (!seen.has(JSON.stringify(w))) s.writings.push(clone(w));
  return sanitize(s);
}

export function createStore(storage, key = APP_ID) {
  const K = key + '.state', B = key + '.bak', P = key + '.prerestore', O = key + '.owner';
  const A = uid => key + '.acct.' + uid;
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
    dropPreRestore() { storage.removeItem(P); },
    // De qual conta é o progresso guardado neste aparelho ('' = de ninguém ainda).
    owner() { try { return storage.getItem(O) || ''; } catch { return ''; } },
    setOwner(uid) { if (uid) storage.setItem(O, uid); else storage.removeItem(O); },
    // Cópia do progresso de uma conta que saiu deste aparelho (volta quando ela entrar de novo).
    archive(uid, state) { if (uid) storage.setItem(A(uid), JSON.stringify(state)); },
    readArchive(uid) { return uid ? tryParse(A(uid)) : null; },
    dropArchive(uid) { if (uid) storage.removeItem(A(uid)); },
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
