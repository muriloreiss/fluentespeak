// Estado vivo do app: carregar, salvar, XP, ofensiva, missões, conquistas e estatísticas.
import { createStore, defaultState, sanitize, mergeStates, isBlank } from './core/store.js';
import { dayNum } from './core/util.js';
import * as G from './core/gamify.js';
import { addSkill } from './core/stats.js';
import { schedule } from './core/fsrs.js';
import { SKILL_OF, dueList } from './core/session.js';

export const app = { s: null, store: null, today: dayNum(), from: null, saveFailed: false, memoryOnly: false };
const listeners = {};
export function on(ev, fn) { (listeners[ev] ||= []).push(fn); return () => { listeners[ev] = listeners[ev].filter(f => f !== fn); }; }
export function emit(ev, data) { for (const fn of listeners[ev] || []) { try { fn(data); } catch (e) { console.error(e); } } }

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
export function initState() {
  let storage;
  try { storage = window.localStorage; storage.setItem('__t', '1'); storage.removeItem('__t'); }
  catch { storage = memoryStorage(); app.memoryOnly = true; }
  app.store = createStore(storage);
  const { state, from } = app.store.load();
  app.s = state;
  app.from = from;
  if (from === 'main') app.store.snapshot();
  rollDay();
  return app.s;
}
export function replaceState(next) {
  app.s = sanitize(next);
  rollDay();
  save(true);
}
// Traz um backup para o aparelho juntando com o que já existe: nada do que foi estudado se perde.
export function adoptState(next) {
  const b = sanitize(next);
  b.epoch = app.s.epoch;
  replaceState(isBlank(app.s) ? b : { ...mergeStates(app.s, b), active: app.s.active });
}

let timer = null;
export function save(now = false) {
  clearTimeout(timer);
  if (app.frozen) return;
  const run = () => {
    try { app.store.save(app.s); app.saveFailed = false; emit('saved'); }
    catch (e) { app.saveFailed = true; emit('savefail', e); }
  };
  if (now) run(); else timer = setTimeout(run, 250);
}

export function today() {
  const d = dayNum();
  if (d !== app.today) { app.today = d; rollDay(); emit('newday', d); }
  return app.today;
}
function rollDay() {
  const s = app.s, d = app.today;
  if (s.daily.day !== d) { logGoals(); s.daily = { ...defaultState().daily, day: d }; }
  // Metas que não existem mais (mudaram numa atualização) são trocadas na hora; o que já foi feito hoje continua contando.
  if (s.missions.day !== d || !s.missions.list.length || s.missions.list.some(m => !G.missionDef(m.id))) s.missions = { day: d, list: freshMissions(d) };
  logGoals();
}
// Metas novas do dia, sob medida para esta pessoa (veja dailyMissions).
export function freshMissions(d = app.today) {
  const s = app.s;
  let due = 0;
  try { due = dueList(s.cards || {}, d).length; } catch { due = 0; }
  const y = s.goals && s.goals[d - 1];
  let salt = 0;
  for (const ch of String(s.created || '') + (s.profile && s.profile.name || '')) salt = (salt * 31 + ch.charCodeAt(0)) % 100003;
  return G.dailyMissions(d, s.profile.goal, {
    salt, due,
    mic: !((s.ui && s.ui.micOffUntil || 0) > Date.now() + 86400000),
    audio: !(s.settings && s.settings.noAudio),
    friends: (s.social && s.social.friends || []).length,
    prev: y && y.list ? y.list.map(m => m.id) : []
  });
}
// Guarda no histórico as metas do dia (com o progresso de cada uma).
export function logGoals() {
  const s = app.s, d = s.missions.day;
  if (d == null || !s.missions.list.length) return;
  const same = s.daily.day === d;
  s.goals[d] = {
    list: s.missions.list.map(m => ({ id: m.id, n: m.n, p: same ? G.missionProgress(m, s.daily) : 0 })),
    done: same ? s.daily.claimed.slice() : [],
    all: same && !!s.daily.all
  };
}

// Marca atividade (conquistas de horário e de retorno).
export function activity() {
  const s = app.s, d = today();
  const h = new Date().getHours();
  if (h >= 23 || h < 4) s.stats.night = true;
  if (h >= 4 && h < 7) s.stats.early = true;
  if (s.stats.lastSeen != null && d - s.stats.lastSeen >= 7) s.stats.comeback = true;
  s.stats.lastSeen = d;
}

export function addXP(n) {
  n = Math.round(n);
  if (!(n > 0)) return;
  const s = app.s, d = today();
  const before = G.levelInfo(s.xp.total).level;
  s.xp.total += n;
  s.xp.days[d] = (s.xp.days[d] || 0) + n;
  s.daily.xp += n;
  emit('xp', n);
  const after = G.levelInfo(s.xp.total).level;
  if (after > before) emit('levelup', after);
  if (s.daily.xp >= G.STREAK_MIN_XP) {
    const r = G.creditDay(s.streak, d);
    if (r) emit('streak', r);
  }
  checkMissions();
}
export function bump(key, n = 1) { today(); app.s.daily[key] = (app.s.daily[key] || 0) + n; hist(key, n); checkMissions(); }
// Diário do que foi feito em cada dia (tocar num dia do calendário mostra isto).
export function hist(key, n = 1) {
  if (!/^[a-z]{1,12}$/.test(key) || !(n > 0)) return;
  const d = today(), h = app.s.hist[d] || (app.s.hist[d] = {});
  h[key] = (h[key] || 0) + n;
}
// Meus erros: errou → entra na lista; 2 acertos seguidos depois → resolvido.
export function noteMiss(id, ok) {
  if (!id || typeof id !== 'string') return;
  const s = app.s, m = s.miss[id], now = Date.now();
  if (!ok) { s.miss[id] = { n: (m ? m.n : 0) + 1, d: now, ok: 0, fx: m ? m.fx || 0 : 0 }; return; }
  if (m && !(m.fx >= m.d)) { m.ok = (m.ok || 0) + 1; if (m.ok >= 2) m.fx = now; }
}
export const missIds = s => Object.entries(s.miss || {}).filter(([, m]) => !(m.fx >= m.d)).sort((a, b) => b[1].d - a[1].d).map(([id]) => id);
export function maxDaily(key, v) { today(); if (v > (app.s.daily[key] || 0)) { app.s.daily[key] = v; checkMissions(); } }

function checkMissions() {
  const s = app.s;
  let reward = 0;
  for (const m of s.missions.list) {
    if (s.daily.claimed.includes(m.id)) continue;
    if (G.missionProgress(m, s.daily) >= m.n) { s.daily.claimed.push(m.id); reward += G.XP.mission; emit('mission', m); }
  }
  if (!s.daily.all && s.missions.list.length && s.missions.list.every(m => s.daily.claimed.includes(m.id))) {
    s.daily.all = true;
    if (s.streak.freezes < G.MAX_FREEZES) s.streak.freezes++;
    emit('allmissions');
  }
  logGoals();
  if (reward) addXP(reward);
}

// Registra uma resposta (estatísticas e habilidades).
export function answer({ ok, type, level = 'A1', skills = null }) {
  const s = app.s;
  activity();
  s.stats.answers++;
  if (ok) s.stats.correct++;
  for (const k of skills || SKILL_OF[type] || []) addSkill(s.stats, k, ok, level);
  if (ok && (type === 'listen_pick' || type === 'listen_build' || type === 'dictation')) bump('listen');
  if (ok && (type === 'speak' || type === 'speak_pt')) { s.stats.speakOk++; bump('speak'); }
}
export function speakScore(score, nWords) {
  const s = app.s;
  if (!(score >= 0)) return;
  s.stats.speakSum += score; s.stats.speakN++;
  if (score >= 95 && nWords >= 5) s.stats.pron95++;
}
export function addTime(sec) {
  if (!(sec > 0)) return;
  const d = today();
  app.s.stats.secs[d] = Math.min(86400, (app.s.stats.secs[d] || 0) + Math.round(sec));
  if (app.s.daily.day === d) { app.s.daily.secs = Math.min(86400, (app.s.daily.secs || 0) + Math.round(sec)); checkMissions(); }
}
// Atualiza o cartão de repetição espaçada. Retorna true se era um item novo.
export function grade(id, g) {
  const s = app.s, d = today();
  const isNew = !s.cards[id];
  s.cards[id] = schedule(s.cards[id], g, d);
  if (isNew) bump('new');
  return isNew;
}
export function achievements() {
  const got = G.checkAchievements(app.s, today());
  for (const a of got) emit('achievement', a);
  return got;
}
