// Painel do administrador: números das contas a partir do progresso salvo na nuvem.
// Puro (sem DOM nem rede), para rodar também nos testes do Node.
import { dayNum, sum } from './util.js';
import { levelInfo, streakNow } from './gamify.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const secsOf = s => (s && s.stats && s.stats.secs) || {};

// Último dia em que a pessoa estudou (tempo ou XP); sem registro, o dia da última gravação.
export function lastDay(s, updatedMs) {
  const days = [...Object.keys(secsOf(s)), ...Object.keys((s && s.xp && s.xp.days) || {})].map(Number).filter(Number.isFinite);
  const best = days.length ? Math.max(...days) : null;
  return best != null ? best : updatedMs ? dayNum(updatedMs) : null;
}

// Uma linha por conta: { id, email, updated, created, data } -> resumo para a lista.
export function userRow(u, d) {
  const s = u.data || {};
  const p = s.profile || {}, secs = secsOf(s);
  const created = s.created || u.created || null;
  const exams = Array.isArray(s.exams) ? s.exams : [];
  return {
    id: u.id,
    email: u.email || '',
    name: (p.name || '').trim() || 'Sem nome',
    photo: typeof p.photo === 'string' && p.photo.startsWith('data:image/') ? p.photo : '',
    xp: (s.xp && s.xp.total) || 0,
    level: levelInfo((s.xp && s.xp.total) || 0).level,
    streak: s.streak ? streakNow(s.streak, d) : 0,
    best: (s.streak && s.streak.best) || 0,
    last: lastDay(s, u.updated),
    createdDay: created ? dayNum(created) : null,
    lessons: Object.keys((s.progress && s.progress.lessons) || {}).length,
    secs: sum(Object.values(secs).map(Number).filter(Number.isFinite)),
    secs7: sum(Object.entries(secs).filter(([k]) => +k > d - 7 && +k <= d).map(([, v]) => +v || 0)),
    placed: LEVELS.includes(p.placed) ? p.placed : null,
    exam: exams.length ? exams[exams.length - 1].level || null : null,
    goal: p.goal || 0,
    onboarded: !!p.onboarded,
    social: !!(s.social && s.social.on),
    friends: (s.social && Array.isArray(s.social.friends) && s.social.friends.length) || 0,
    notify: !!(s.settings && s.settings.notify)
  };
}

// Totais do painel a partir das linhas.
export function summarize(rows, d) {
  const act = n => rows.filter(r => r.last != null && r.last > d - n).length;
  const a7 = act(7);
  const old = rows.filter(r => r.createdDay != null && r.createdDay <= d - 7);
  const levels = Object.fromEntries([...LEVELS, '—'].map(L => [L, 0]));
  for (const r of rows) levels[r.exam || r.placed || '—']++;
  const daily = [];
  for (let k = 13; k >= 0; k--) daily.push({ day: d - k, n: rows.filter(r => r.activeDays && r.activeDays.has(d - k)).length });
  return {
    total: rows.length,
    today: act(1),
    week: a7,
    month: act(30),
    new7: rows.filter(r => r.createdDay != null && r.createdDay > d - 7).length,
    retention: old.length ? Math.round(old.filter(r => r.last != null && r.last > d - 7).length * 100 / old.length) : null,
    min7: Math.round(sum(rows.map(r => r.secs7)) / 60),
    avg7: a7 ? Math.round(sum(rows.map(r => r.secs7)) / 60 / a7) : 0,
    hours: Math.round(sum(rows.map(r => r.secs)) / 3600),
    social: rows.filter(r => r.social).length,
    notify: rows.filter(r => r.notify).length,
    levels,
    daily
  };
}

// Dias com estudo (para contar ativos por dia).
export function withDays(row, s) {
  row.activeDays = new Set(Object.entries(secsOf(s)).filter(([, v]) => +v > 0).map(([k]) => +k));
  return row;
}

// Planilha (CSV, separador ;) para abrir no Excel ou no Google Planilhas.
export function toCSV(rows, fmt = n => (n == null ? '' : String(n))) {
  const head = ['Nome', 'E-mail', 'Nível de XP', 'XP', 'Sequência', 'Maior sequência', 'Lições', 'Minutos (total)', 'Minutos (7 dias)', 'Nível (prova/nivelamento)', 'Último estudo', 'Cadastro', 'Ranking', 'Amigos', 'Avisos'];
  const q = v => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = rows.map(r => [r.name, r.email, r.level, r.xp, r.streak, r.best, r.lessons, Math.round(r.secs / 60), Math.round(r.secs7 / 60), r.exam || r.placed || '', fmt(r.last), fmt(r.createdDay), r.social ? 'sim' : 'não', r.friends, r.notify ? 'sim' : 'não'].map(q).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\r\n');
}
