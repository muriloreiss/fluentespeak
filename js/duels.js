// Desafio entre amigos: 5 perguntas de tradução. Quem desafia joga primeiro e grava o desafio em
// duels/<de>_<para>_<hora>; o amigo joga as mesmas perguntas depois e o resultado aparece para os dois.
import { app, save } from './state.js';
import { C, loadModule } from './content.js';
import { shuffle, sample } from './core/util.js';
import { myUid, fsSet, fsGet, fsPatch, fsDelete, fsQuery } from './cloud.js';
import { sendAlert } from './alerts.js';

export const BANDS = [
  { id: 'A', name: 'Básico', levels: ['A1', 'A2'] },
  { id: 'B', name: 'Intermediário', levels: ['B1', 'B2'] },
  { id: 'C', name: 'Avançado', levels: ['C1', 'C2'] }
];
export const bandOf = L => (BANDS.find(b => b.levels.includes(L)) || BANDS[0]).id;
export const N_Q = 5, Q_MS = 15000;
// O servidor já aceita desafios? (null = ainda não sei; false = regras do Firestore ainda não publicadas)
export const duelState = { ok: null };
export const forbidden = e => !!e && (e.status === 403 || e.code === 'FORBIDDEN');
export async function duelsAllowed() {
  try { await fsQuery('duels', 'a', 'EQUAL', myUid(), 1); duelState.ok = true; }
  catch (e) { if (forbidden(e)) duelState.ok = false; else throw e; }
  return duelState.ok;
}
// Pontos de uma resposta: 100 pelo acerto + até 50 pela rapidez.
export const points = (ok, ms) => (ok ? 100 + Math.round(50 * Math.max(0, 1 - ms / Q_MS)) : 0);
const WEEK = 7 * 86400000;

// Monta as perguntas a partir de frases de 3 módulos do nível escolhido (metade inglês → português,
// metade português → inglês), com alternativas erradas de tamanho parecido.
export async function makeQuestions(bandId) {
  const band = BANDS.find(b => b.id === bandId) || BANDS[0];
  const mods = sample(C.modList.filter(m => band.levels.includes(m.level)), 3);
  await Promise.all(mods.map(m => loadModule(m.id)));
  const seen = new Set(), items = [];
  for (const m of mods) for (const l of m.lessons) for (const it of (C.lessons[l.id] && C.lessons[l.id].items) || []) {
    const k = String(it.en || '').toLowerCase();
    if (!it.en || !it.pt || it.nw < 2 || it.nw > 10 || seen.has(k)) continue;
    seen.add(k); items.push(it);
  }
  if (items.length < 8) throw new Error('poucas frases');
  return sample(items, N_Q).map((it, i) => {
    const show = i % 2 ? 'pt' : 'en', ans = show === 'en' ? 'pt' : 'en';
    const others = shuffle(items.filter(x => x !== it && x[ans].toLowerCase() !== it[ans].toLowerCase()))
      .sort((a, b) => Math.abs(a[ans].length - it[ans].length) - Math.abs(b[ans].length - it[ans].length));
    const opts = shuffle([it[ans], ...sample(others.slice(0, 9), 3).map(x => x[ans])]);
    return { t: show, s: it[show], o: opts, a: opts.indexOf(it[ans]) };
  });
}

export async function createDuel(to, band, q, score, correct) {
  const me = myUid(), id = `${me}_${to}_${Date.now().toString(36)}`;
  await fsSet(`duels/${id}`, { a: me, b: to, q: JSON.stringify(q), lv: band, sa: score, ca: correct, at: Date.now(), sb: -1, cb: -1, bt: 0 });
  sendAlert(to, 'duel', String(score));
  return id;
}
export async function getDuel(id) {
  const d = await fsGet(`duels/${id}`);
  if (!d) return null;
  try { d.q = JSON.parse(d.q); } catch { d.q = []; }
  d.id = id;
  return d;
}
export async function answerDuel(d, score, correct) {
  await fsPatch(`duels/${d.id}`, { sb: score, cb: correct, bt: Date.now() });
  d.sb = score; d.cb = correct;
  sendAlert(d.a, 'duelr', String(score));
}
export const dropDuel = id => fsDelete(`duels/${id}`).catch(() => {});
// 1 = vitória, 2 = derrota, 3 = empate (do ponto de vista de quem está usando o app).
export function outcome(d, me = myUid()) {
  const mine = d.a === me ? d.sa : d.sb, theirs = d.a === me ? d.sb : d.sa;
  return mine > theirs ? 1 : mine < theirs ? 2 : 3;
}
export function recordDuel(d) {
  const s = app.s;
  if (s.social.duels[d.id]) return false;
  s.social.duels[d.id] = outcome(d);
  save(true);
  return true;
}
export function duelStats(s) {
  const v = Object.values(s.social.duels || {});
  return { w: v.filter(x => x === 1).length, l: v.filter(x => x === 2).length, d: v.filter(x => x === 3).length };
}

// Desafios para jogar (recebidos), resultados para ver (enviados e já respondidos) e enviados esperando.
export async function loadDuels() {
  const me = myUid();
  if (!me) return { toPlay: [], results: [], waiting: [] };
  let mine, theirs;
  try { [mine, theirs] = await Promise.all([fsQuery('duels', 'a', 'EQUAL', me, 30), fsQuery('duels', 'b', 'EQUAL', me, 30)]); duelState.ok = true; }
  catch (e) { if (forbidden(e)) { duelState.ok = false; return { toPlay: [], results: [], waiting: [] }; } throw e; }
  const now = Date.now(), toPlay = [], results = [], waiting = [];
  for (const { id, data: d } of theirs) { d.id = id; if (!(d.sb >= 0) && now - d.at < WEEK) toPlay.push(d); }
  for (const { id, data: d } of mine) {
    d.id = id;
    if (d.sb >= 0) results.push(d);
    else if (now - d.at > WEEK) dropDuel(id);
    else waiting.push(d);
  }
  const by = (a, b) => (b.bt || b.at) - (a.bt || a.at);
  return { toPlay: toPlay.sort(by), results: results.sort(by), waiting: waiting.sort(by) };
}
