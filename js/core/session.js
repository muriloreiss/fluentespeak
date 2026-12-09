// Monta filas de exercícios: lição, revisão e sessão do dia.
import { shuffle, sample, pick } from './util.js';
import { cardR } from './fsrs.js';

export const LV = {
  1: ['listen_pick', 'read_pick', 'gap', 'listen_pick'],
  2: ['build', 'listen_build', 'pt_pick', 'speak', 'gap'],
  3: ['type', 'dictation', 'speak_pt', 'speak', 'build']
};
export const SKILL_OF = {
  intro: [], grammar: [], listen_pick: ['listen', 'vocab'], read_pick: ['read', 'vocab'], pt_pick: ['read', 'grammar'],
  gap: ['grammar', 'vocab'], build: ['grammar', 'write'], listen_build: ['listen', 'grammar'], type: ['write', 'grammar'],
  dictation: ['listen', 'write'], speak: ['speak'], speak_pt: ['speak', 'grammar'], match: ['vocab']
};

export function canDo(t, it, o) {
  if (!it) return false;
  if ((t === 'speak' || t === 'speak_pt') && !o.speak) return false;
  if ((t === 'listen_pick' || t === 'listen_build' || t === 'dictation') && o.audio === false) return false;
  if (t === 'gap' && !it.gap) return false;
  if ((t === 'build' || t === 'listen_build') && (it.nw < 2 || it.nw > 14)) return false;
  if (t === 'dictation' && it.nw > 16) return false;
  return true;
}
export function pickType(lvl, it, o, rand = Math.random, avoid = null) {
  const all = LV[lvl] || LV[1];
  let pool = all.filter(t => canDo(t, it, o) && t !== avoid);
  if (!pool.length) pool = all.filter(t => canDo(t, it, o));
  if (!pool.length) pool = ['read_pick'];
  return pick(pool, rand);
}

// Fila de uma lição (ou parte dela). ids = itens novos a apresentar.
export function lessonQueue({ lesson, ids, items, o, rand = Math.random, withGrammar = true }) {
  const q = [];
  let last = null;
  const ex = (id, lvl) => { const t = pickType(lvl, items[id], o, rand, last); last = t; return { t, id, lvl }; };
  if (withGrammar && lesson && lesson.g) q.push({ t: 'grammar', lesson: lesson.id });
  const seen = [];
  ids.forEach((id, k) => {
    q.push({ t: 'intro', id });
    seen.push(id);
    if (k % 2 === 1 || k === ids.length - 1) {
      const recent = seen.slice(-2), older = seen.slice(0, -2);
      for (const r of recent) q.push(ex(r, 1));
      for (const r of sample(older, Math.min(2, older.length), rand)) q.push(ex(r, 2));
    }
  });
  const seenF = new Set();
  const matchIds = ids.filter(id => {
    const it = items[id];
    if (!it || !it.mf) return false;
    const k = it.f.toLowerCase();
    if (seenF.has(k)) return false;
    seenF.add(k);
    return true;
  });
  if (matchIds.length >= 4) q.push({ t: 'match', ids: sample(matchIds, Math.min(5, matchIds.length), rand) });
  shuffle(ids, rand).forEach((id, k) => q.push(ex(id, k % 2 ? 2 : 3)));
  return q;
}

export function reviewSpec(card, it, o, rand = Math.random, avoid = null) {
  const s = card ? card[1] : 1;
  const lvl = s < 3 ? (rand() < 0.5 ? 1 : 2) : s < 15 ? (rand() < 0.5 ? 2 : 3) : 3;
  return { t: pickType(lvl, it, o, rand, avoid), id: it.id, lvl, rev: 1 };
}

export function dueList(cards, today, exists = () => true) {
  const out = [];
  for (const id in cards) {
    const c = cards[id];
    if (c[0] <= today && c[5] !== today && exists(id)) out.push(id);
  }
  out.sort((a, b) => cards[a][0] - cards[b][0] || cards[a][1] - cards[b][1]);
  return out;
}
// Cartões ainda não vencidos, dos mais fracos para os mais fortes (revisão antecipada).
export function weakList(cards, today, exclude = new Set(), exists = () => true) {
  const out = [];
  for (const id in cards) {
    const c = cards[id];
    if (c[5] === today || exclude.has(id) || !exists(id)) continue;
    out.push([id, cardR(c, today)]);
  }
  out.sort((a, b) => a[1] - b[1]);
  return out.map(x => x[0]);
}

// Plano da sessão do dia: ≥ 55% do tempo em revisão quando há cartões.
export function planSession({ cards, today, goalMin = 10, exists = () => true, newAvailable = 0 }) {
  const total = Math.max(5, goalMin) * 60;
  const nCards = Object.keys(cards).filter(exists).length;
  const revTarget = Math.max(6, Math.round(total * 0.6 / 12));
  const due = dueList(cards, today, exists);
  let reviews = due.slice(0, revTarget);
  const minRev = Math.min(nCards, Math.round(revTarget * 0.8));
  if (reviews.length < minRev) {
    reviews = reviews.concat(weakList(cards, today, new Set(reviews), exists).slice(0, minRev - reviews.length));
  }
  const backlog = due.length > revTarget * 2;
  let newCount = 0;
  if (!backlog && newAvailable > 0) {
    newCount = nCards === 0 ? Math.round(total / 45) : Math.round(total * 0.4 / 40);
    newCount = Math.max(3, Math.min(10, newCount, newAvailable));
  }
  return { reviews, due: due.length, backlog, newCount };
}
