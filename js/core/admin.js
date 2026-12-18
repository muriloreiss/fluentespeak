// Painel do administrador: números das contas a partir do progresso salvo na nuvem.
// Puro (sem DOM nem rede), para rodar também nos testes do Node.
import { dayNum, sum } from './util.js';
import { levelInfo, streakNow } from './gamify.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const SKILL_IDS = [['speak', 'Fala'], ['listen', 'Escuta'], ['read', 'Leitura'], ['write', 'Escrita'], ['vocab', 'Vocabulário'], ['grammar', 'Gramática']];
const secsOf = s => (s && s.stats && s.stats.secs) || {};
const num = v => (Number.isFinite(+v) ? +v : 0);
const pct = (a, b) => (b > 0 ? Math.round(a * 100 / b) : null);

// Último dia em que a pessoa estudou (tempo ou XP); sem registro, o dia da última gravação.
export function lastDay(s, updatedMs) {
  const days = [...Object.keys(secsOf(s)), ...Object.keys((s && s.xp && s.xp.days) || {})].map(Number).filter(Number.isFinite);
  const best = days.length ? Math.max(...days) : null;
  return best != null ? best : updatedMs ? dayNum(updatedMs) : null;
}

// Situação da pessoa: nunca estudou, estudou hoje, ativa (até 2 dias), em risco (3 a 13 dias sem
// estudar) ou sumida (14 dias ou mais).
export const SEGS = { hoje: 'Estudou hoje', ativo: 'Ativo', risco: 'Em risco', sumido: 'Sumido', nunca: 'Nunca estudou' };
export function segment(r, d) {
  if (!r.activeTotal && !r.lessons) return 'nunca';
  if (r.last == null) return 'nunca';
  if (r.last >= d) return 'hoje';
  if (r.last > d - 3) return 'ativo';
  if (r.last > d - 14) return 'risco';
  return 'sumido';
}

// Lição concluída por último (id), pelo horário em que foi concluída.
function lastLesson(s) {
  let best = null, at = -1;
  for (const [id, v] of Object.entries((s.progress && s.progress.lessons) || {})) {
    const t = num(v && v.done);
    if (t > at) { at = t; best = id; }
  }
  return best;
}

// Uma linha por conta: { id, email, updated, created, data } -> resumo para a lista.
export function userRow(u, d) {
  const s = u.data || {};
  const p = s.profile || {}, secs = secsOf(s), st = s.stats || {};
  const created = s.created || u.created || null;
  const exams = Array.isArray(s.exams) ? s.exams : [];
  const xpDays = (s.xp && s.xp.days) || {};
  const skills = {};
  for (const [k] of SKILL_IDS) { const v = (st.skills || {})[k]; skills[k] = v && num(v.n) > 0 ? { n: num(v.n), pct: pct(num(v.ok), num(v.n)) } : null; }
  const days30 = [];
  for (let k = 29; k >= 0; k--) days30.push(Math.max(0, Math.round(num(secs[d - k])))); // segundos por dia
  const row = {
    id: u.id,
    email: u.email || '',
    name: (p.name || '').trim() || 'Sem nome',
    photo: typeof p.photo === 'string' && p.photo.startsWith('data:image/') ? p.photo : '',
    xp: (s.xp && s.xp.total) || 0,
    xp7: sum(Object.entries(xpDays).filter(([k]) => +k > d - 7 && +k <= d).map(([, v]) => num(v))),
    level: levelInfo((s.xp && s.xp.total) || 0).level,
    streak: s.streak ? streakNow(s.streak, d) : 0,
    best: (s.streak && s.streak.best) || 0,
    freezes: (s.streak && num(s.streak.freezes)) || 0,
    last: lastDay(s, u.updated),
    updated: u.updated || null,
    createdDay: created ? dayNum(created) : null,
    lessons: Object.values((s.progress && s.progress.lessons) || {}).filter(v => v && v.done).length,
    bosses: Object.keys((s.progress && s.progress.bosses) || {}).length,
    lastLesson: lastLesson(s),
    secs: sum(Object.values(secs).map(Number).filter(Number.isFinite)),
    secs7: sum(Object.entries(secs).filter(([k]) => +k > d - 7 && +k <= d).map(([, v]) => +v || 0)),
    days30,
    activeTotal: Object.values(secs).filter(v => +v > 0).length,
    placed: LEVELS.includes(p.placed) ? p.placed : null,
    exam: exams.length ? exams[exams.length - 1].level || null : null,
    exams: exams.slice(-5).map(e => ({ day: e.day, level: e.level, pct: e.pct })),
    goal: p.goal || 0,
    interests: Array.isArray(p.interests) ? p.interests.filter(x => typeof x === 'string').slice(0, 10) : [],
    onboarded: !!p.onboarded,
    social: !!(s.social && s.social.on),
    league: !!(s.social && s.social.league),
    friends: (s.social && Array.isArray(s.social.friends) && s.social.friends.length) || 0,
    notify: !!(s.settings && s.settings.notify),
    answers: num(st.answers),
    acc: pct(num(st.correct), num(st.answers)),
    speak: num(st.speakN) > 0 ? Math.round(num(st.speakSum) / num(st.speakN)) : null,
    cards: Object.keys(s.cards || {}).length,
    saved: Array.isArray(s.saved) ? s.saved.length : 0,
    missOpen: Object.values(s.miss || {}).filter(m => m && !m.fx).length,
    ach: Object.keys(s.achievements || {}).length,
    games: num(st.games),
    mp: Object.keys(st.mpDone || {}).length,
    talks: num(st.talks), reads: num(st.reads), writes: num(st.writes), reviews: num(st.reviews),
    skills,
    errs: (Array.isArray(s.errors) ? s.errors : []).filter(e => e && typeof e === 'object').slice(-20).map(e => ({ t: num(e.t), m: String(e.m || '').slice(0, 400) }))
  };
  row.seg = segment(row, d);
  return row;
}

// Totais do painel a partir das linhas.
export function summarize(rows, d) {
  const act = n => rows.filter(r => r.last != null && r.last > d - n && r.seg !== 'nunca').length;
  const a7 = act(7);
  const old = rows.filter(r => r.createdDay != null && r.createdDay <= d - 7);
  const levels = Object.fromEntries([...LEVELS, '—'].map(L => [L, 0]));
  for (const r of rows) levels[r.exam || r.placed || '—']++;
  const daily = [], signups = [];
  for (let k = 13; k >= 0; k--) {
    daily.push({ day: d - k, n: rows.filter(r => r.activeDays && r.activeDays.has(d - k)).length });
    signups.push({ day: d - k, n: rows.filter(r => r.createdDay === d - k).length });
  }
  // Retenção: das contas criadas há pelo menos N dias, quantas estudaram no dia N ou depois.
  const ret = n => {
    const base = rows.filter(r => r.createdDay != null && r.createdDay <= d - n);
    if (!base.length) return null;
    return pct(base.filter(r => r.activeDays && [...r.activeDays].some(x => x >= r.createdDay + n)).length, base.length);
  };
  const segs = Object.fromEntries(Object.keys(SEGS).map(k => [k, rows.filter(r => r.seg === k).length]));
  const withAcc = rows.filter(r => r.acc != null && r.answers >= 20);
  const skills = {};
  for (const [k] of SKILL_IDS) {
    const v = rows.map(r => r.skills && r.skills[k]).filter(x => x && x.n >= 10);
    skills[k] = v.length ? Math.round(sum(v.map(x => x.pct)) / v.length) : null;
  }
  const interests = {};
  for (const r of rows) for (const i of r.interests || []) interests[i] = (interests[i] || 0) + 1;
  const goals = {};
  for (const r of rows) if (r.goal) goals[r.goal] = (goals[r.goal] || 0) + 1;
  return {
    total: rows.length,
    today: act(1),
    week: a7,
    month: act(30),
    new7: rows.filter(r => r.createdDay != null && r.createdDay > d - 7).length,
    retention: old.length ? Math.round(old.filter(r => r.last != null && r.last > d - 7).length * 100 / old.length) : null,
    d1: ret(1), d7: ret(7), d30: ret(30),
    min7: Math.round(sum(rows.map(r => r.secs7)) / 60),
    avg7: a7 ? Math.round(sum(rows.map(r => r.secs7)) / 60 / a7) : 0,
    hours: Math.round(sum(rows.map(r => r.secs)) / 3600),
    social: rows.filter(r => r.social).length,
    notify: rows.filter(r => r.notify).length,
    acc: withAcc.length ? Math.round(sum(withAcc.map(r => r.acc)) / withAcc.length) : null,
    funnel: [
      ['Criaram conta', rows.length],
      ['Terminaram o cadastro', rows.filter(r => r.onboarded).length],
      ['Fizeram 1 lição', rows.filter(r => r.lessons >= 1).length],
      ['Estudaram 3 dias ou mais', rows.filter(r => r.activeTotal >= 3).length],
      ['Estudaram 7 dias ou mais', rows.filter(r => r.activeTotal >= 7).length],
      ['Passaram 1 módulo', rows.filter(r => r.bosses >= 1).length]
    ],
    segs,
    skills,
    interests: Object.entries(interests).sort((a, b) => b[1] - a[1]).slice(0, 8),
    goals: Object.entries(goals).sort((a, b) => +a[0] - +b[0]),
    top7: rows.filter(r => r.secs7 > 0).sort((a, b) => b.secs7 - a.secs7).slice(0, 5),
    risk: rows.filter(r => r.seg === 'risco').sort((a, b) => b.best - a.best || b.xp - a.xp).slice(0, 8),
    levels,
    daily,
    signups
  };
}

// Erros do app guardados no progresso de cada aluno, agrupados pela 1ª linha da mensagem.
// sinceMs: só os que aconteceram depois disso. Devolve [{ m, n, users, last, stack }].
export function errorSummary(rows, sinceMs = 0) {
  const g = new Map();
  for (const r of rows) for (const e of r.errs || []) {
    if (e.t < sinceMs) continue;
    const key = (e.m.split('\n')[0] || '(sem mensagem)').trim().slice(0, 160);
    const x = g.get(key) || { m: key, n: 0, users: new Set(), last: 0, stack: e.m };
    x.n++; x.users.add(r.id);
    if (e.t > x.last) { x.last = e.t; x.stack = e.m; }
    g.set(key, x);
  }
  return [...g.values()].map(x => ({ ...x, users: x.users.size })).sort((a, b) => b.last - a.last).slice(0, 60);
}

// Dias com estudo (para contar ativos por dia).
export function withDays(row, s) {
  row.activeDays = new Set(Object.entries(secsOf(s)).filter(([, v]) => +v > 0).map(([k]) => +k));
  return row;
}

// Planilha (CSV, separador ;) para abrir no Excel ou no Google Planilhas.
export function toCSV(rows, fmt = n => (n == null ? '' : String(n))) {
  const head = ['Nome', 'E-mail', 'Situação', 'Nível de XP', 'XP', 'XP (7 dias)', 'Sequência', 'Maior sequência', 'Lições', 'Módulos', 'Minutos (total)', 'Minutos (7 dias)', 'Dias com estudo', 'Acertos (%)', 'Pronúncia (%)', 'Frases na revisão', 'Erros pendentes', 'Nível (prova/nivelamento)', 'Meta (min)', 'Último estudo', 'Cadastro', 'Ranking', 'Amigos', 'Lembrete', 'Patente 1v1'];
  const q = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = rows.map(r => [r.name, r.email, SEGS[r.seg] || '', r.level, r.xp, r.xp7 || 0, r.streak, r.best, r.lessons, r.bosses || 0, Math.round(r.secs / 60), Math.round(r.secs7 / 60), r.activeTotal || 0, r.acc ?? '', r.speak ?? '', r.cards || 0, r.missOpen || 0, r.exam || r.placed || '', r.goal || '', fmt(r.last), fmt(r.createdDay), r.social ? 'sim' : 'não', r.friends, r.notify ? 'sim' : 'não', r.rank || ''].map(q).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\r\n');
}
