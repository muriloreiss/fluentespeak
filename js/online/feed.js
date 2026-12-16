// Social: novidades dos amigos (feed) com reações, dupla de estudo (sequência e meta da semana juntos)
// e desafio com qualquer minijogo (eu jogo agora, o amigo joga depois as mesmas frases).
import { app, today, addXP, save } from '../state.js';
import { myUid } from '../cloud.js';
import { rtGet, rtSet, rtPatch, rtDel, rtPush, SV, serverNow, syncClock } from '../rt.js';
import { C } from '../content.js';
import { ACH, STREAK_MIN_XP } from '../core/gamify.js';
import { weekStart, weekId, challenges } from '../core/social.js';
import { online, notify, gameName, myName, myLv, sendMsg } from './net.js';
import { DIVS } from './rank.js';
import { newSeed } from './logic.js';

const me = () => myUid();

// ---------- novidades (feed) ----------
export const REACTS = [['clap', '👏'], ['fire', '🔥'], ['strong', '💪'], ['heart', '❤️'], ['wow', '😮']];
export const REACT = Object.fromEntries(REACTS);
const lessonTitle = id => { for (const m of C.modList || []) { const l = m.lessons.find(x => x.id === id); if (l) return l.title; } return ''; };
const divLabel = a => { const [d, sub] = String(a).split('-'); const x = DIVS.find(v => v.id === d); return x ? `${x.name}${sub ? ' ' + sub.toUpperCase() : ''}` : ''; };
// Frase de cada novidade (sem o nome da pessoa).
export function feedText(x) {
  const n = x.n || 0;
  switch (x.k) {
    case 'lesson': { const t = lessonTitle(x.a); return t ? `terminou a lição “${t}”` : 'terminou uma lição'; }
    case 'level': return `chegou ao nível ${n} de XP`;
    case 'streak': return `está com ${n} dias seguidos de estudo`;
    case 'goal': return 'cumpriu todas as metas do dia';
    case 'win': return `ganhou uma partida de ${gameName(x.a)}`;
    case 'div': return `subiu para ${divLabel(x.a) || 'uma divisão nova'}`;
    case 'ach': { const a = ACH.find(v => v.id === x.a); return a ? `ganhou a conquista “${a.t}”` : 'ganhou uma conquista'; }
    case 'exam': return `fez a prova de nível: ${String(x.a || '').toUpperCase()}`;
    case 'chal': return `venceu um desafio de ${gameName(x.a)}`;
    default: return '';
  }
}
export const FEED_IC = { lesson: 'book', level: 'star', streak: 'flame', goal: 'target', win: 'trophy', div: 'shield', ach: 'award', exam: 'grad', chal: 'swords' };
const MILESTONES = [3, 7, 14, 30, 50, 100, 150, 200, 365, 500, 1000];
export const isMilestone = n => MILESTONES.includes(n);

let lastPost = {};
export async function postFeed(k, a = '', n = 0) {
  if (!online()) return;
  const key = `${k}:${a}:${n}`;
  if (lastPost[key] && Date.now() - lastPost[key] < 60000) return;
  lastPost[key] = Date.now();
  const x = { k, t: SV };
  if (a) x.a = String(a).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
  if (n) x.n = Math.max(0, Math.min(100000, Math.round(n)));
  try { await rtPush(`feed/${me()}`, x); } catch { /* sem internet: tudo bem */ }
}
// Uma vez por dia apaga as novidades com mais de 30 dias (o feed não cresce para sempre).
export async function pruneFeed() {
  if (!online()) return;
  const k = 'fluente2027.feedPrune', d = today();
  try { if (+localStorage.getItem(k) === d) return; localStorage.setItem(k, String(d)); } catch { /* ok */ }
  try {
    const old = await rtGet(`feed/${me()}`, { orderBy: 't', endAt: serverNow() - 30 * 86400000 });
    const ks = Object.keys(old || {});
    if (ks.length) await rtPatch(`feed/${me()}`, Object.fromEntries(ks.map(x => [x, null])));
    const oldDays = Object.keys(app.s.xp.days).map(Number).filter(x => x < d - 40);
    if (oldDays.length) await rtPatch(`days/${me()}`, Object.fromEntries(oldDays.map(x => [String(x), null]))).catch(() => {});
  } catch { /* depois tenta de novo */ }
}
// Novidades dos amigos e as minhas, mais novas primeiro.
export async function loadFeed(friendList, per = 6) {
  const people = [{ uid: me(), name: 'Você', first: 'Você', mine: true }, ...friendList];
  const all = [];
  await Promise.all(people.map(async p => {
    try {
      const j = await rtGet(`feed/${p.uid}`, { orderBy: 't', limitToLast: per });
      for (const [id, x] of Object.entries(j || {})) if (x && feedText(x)) all.push({ id, owner: p.uid, who: p, ...x });
    } catch { /* sem acesso a este */ }
  }));
  return all.sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 40);
}
export async function react(item, kind) {
  const path = `feed/${item.owner}/${item.id}/r/${me()}`;
  const mine = (item.r || {})[me()];
  if (mine === kind) { await rtDel(path); delete item.r[me()]; return null; }
  await rtSet(path, kind);
  item.r = { ...(item.r || {}), [me()]: kind };
  if (item.owner !== me()) notify(item.owner, { k: 'react', a: kind }).catch(() => {});
  return kind;
}

// ---------- dupla de estudo ----------
let lastDay = { d: 0, xp: -1, at: 0 };
// Guarda no servidor o XP de hoje (no máximo 1 vez por minuto).
export function pushDayXP(force = false) {
  if (!online()) return;
  const d = today(), xp = app.s.xp.days[d] || 0;
  if (!force && lastDay.d === d && lastDay.xp === xp) return;
  if (!force && Date.now() - lastDay.at < 60000) return;
  lastDay = { d, xp, at: Date.now() };
  rtSet(`days/${me()}/${d}`, xp).catch(() => {});
}
const dayCache = new Map();
export async function friendDays(uid, fresh = false) {
  const c = dayCache.get(uid);
  if (!fresh && c && Date.now() - c.at < 60000) return c.days;
  let days = {};
  try { days = (await rtGet(`days/${uid}`, { orderBy: '$key', limitToLast: 40 })) || {}; } catch { days = {}; }
  dayCache.set(uid, { at: Date.now(), days });
  return days;
}
// Dias seguidos em que os dois estudaram (o de hoje conta assim que os dois estudarem).
export function duoStreak(mine, theirs, d) {
  const both = x => (mine[x] || 0) >= STREAK_MIN_XP && (theirs[x] || 0) >= STREAK_MIN_XP;
  let k = both(d) ? d : d - 1, n = 0;
  while (both(k)) { n++; k--; }
  return n;
}
// Meta da semana em dupla: a soma do XP dos dois na semana.
export function duoGoal(mine, theirs, d) {
  const a = weekStart(d);
  let sum = 0;
  for (let x = a; x <= d; x++) sum += (mine[x] || 0) + (theirs[x] || 0);
  const mineGoal = (challenges(app.s, d).find(c => c.id === 'xp') || { n: 250 }).n;
  return { sum, goal: mineGoal * 2, wk: weekId(d) };
}
export async function duoInfo(uid, fresh = false) {
  const d = today(), theirs = await friendDays(uid, fresh), mine = app.s.xp.days;
  const g = duoGoal(mine, theirs, d);
  return { streak: duoStreak(mine, theirs, d), ...g, claimed: (app.s.social.claimed[g.wk] || []).includes('duo:' + uid) };
}
export function claimDuo(uid, wk) {
  const s = app.s;
  const list = s.social.claimed[wk] || (s.social.claimed[wk] = []);
  if (list.includes('duo:' + uid)) return false;
  list.push('duo:' + uid);
  addXP(50);
  save(true);
  return true;
}

// ---------- desafio com qualquer jogo ----------
export async function createChal(friend, g, seed, lv, score) {
  await syncClock();
  const id = 'h' + serverNow().toString(36) + Math.random().toString(36).slice(2, 6);
  await rtSet(`chal/${id}`, { a: me(), b: friend, g, seed, lv, sa: Math.max(0, Math.round(score)), t: SV, na: myName() });
  await sendMsg(friend, 'chal', id);
  return id;
}
export const getChal = id => rtGet(`chal/${id}`);
export async function answerChal(c, id, score) {
  await rtPatch(`chal/${id}`, { sb: Math.max(0, Math.round(score)), tb: SV });
  await sendMsg(c.a, 'chalr', id);
}
export const chalSeed = () => ({ seed: newSeed(), lv: myLv() });
