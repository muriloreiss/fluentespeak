// Habilidades, compreensão estimada e cronograma até o C2.
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const LEVEL_NAMES = { A1: 'Iniciante', A2: 'Básico', B1: 'Intermediário', B2: 'Intermediário avançado', C1: 'Avançado', C2: 'Proficiente' };
// Horas guiadas acumuladas (estimativas Cambridge/CEFR, ponto médio).
export const LEVEL_HOURS = { A1: 90, A2: 190, B1: 380, B2: 560, C1: 780, C2: 1100 };
export const MODULES_PER_LEVEL = 8;
export const SKILLS = [
  { id: 'speak', name: 'Fala', ic: 'mic' },
  { id: 'listen', name: 'Escuta', ic: 'headphones' },
  { id: 'read', name: 'Leitura', ic: 'book' },
  { id: 'write', name: 'Escrita', ic: 'pen' },
  { id: 'vocab', name: 'Vocabulário', ic: 'sparkles' },
  { id: 'grammar', name: 'Gramática', ic: 'blocks' }
];
const LW = { A1: 1, A2: 1.5, B1: 2, B2: 3, C1: 4, C2: 5 };
const STEPS = [0, 250, 800, 2000, 4200, 7500, 12000];

export function addSkill(stats, skill, ok, level = 'A1') {
  const s = stats.skills[skill] || (stats.skills[skill] = { n: 0, ok: 0, pts: 0 });
  s.n++;
  if (ok) { s.ok++; s.pts = Math.round((s.pts + (LW[level] || 1)) * 10) / 10; }
}
export function skillLevel(pts = 0) {
  let i = 0;
  while (i < 6 && pts >= STEPS[i + 1]) i++;
  if (i >= 6) return { label: 'C2', pct: 1, done: true };
  return { label: LEVELS[i], pct: (pts - STEPS[i]) / (STEPS[i + 1] - STEPS[i]) };
}

// Cobertura acumulada do vocabulário mais frequente em conversas (aproximação de estudos de corpus).
const CURVE = [[1, 0.06], [10, 0.25], [100, 0.5], [1000, 0.8], [2000, 0.87], [3000, 0.9], [5000, 0.94], [10000, 0.97], [20000, 0.985]];
export function cumCoverage(r) {
  if (r <= 0) return 0;
  if (r <= 1) return CURVE[0][1];
  for (let k = 1; k < CURVE.length; k++) {
    const [r0, c0] = CURVE[k - 1], [r1, c1] = CURVE[k];
    if (r <= r1) {
      const t = (Math.log(r) - Math.log(r0)) / (Math.log(r1) - Math.log(r0));
      return c0 + t * (c1 - c0);
    }
  }
  return CURVE[CURVE.length - 1][1];
}
export function coverage(ranks) {
  let c = 0;
  for (const r of new Set(ranks)) if (r >= 1) c += cumCoverage(r) - cumCoverage(r - 1);
  return Math.min(0.99, c);
}

// Horas equivalentes pelo avanço na trilha (módulos vencidos + nivelamento).
export function pathHours(levelFrac) {
  let h = 0, prev = 0;
  for (const L of LEVELS) {
    const f = Math.min(1, Math.max(0, levelFrac[L] || 0));
    h += (LEVEL_HOURS[L] - prev) * f;
    prev = LEVEL_HOURS[L];
  }
  return h;
}
// Média de minutos por dia (últimos 14 dias desde que começou); usa a meta se houver pouco histórico.
export function avgMinutes(secsByDay, today, goalMin) {
  const days = Object.keys(secsByDay).map(Number).filter(d => d <= today);
  if (!days.length) return goalMin;
  const first = Math.min(...days);
  const span = Math.min(14, today - first + 1);
  if (span < 3) return Math.max(goalMin, (secsByDay[today] || 0) / 60);
  let s = 0;
  for (let d = today - span + 1; d <= today; d++) s += secsByDay[d] || 0;
  return Math.max(1, s / 60 / span);
}
// Data prevista para cada nível.
export function projection({ studiedH, pathH, avgMin, today }) {
  const eq = Math.max(studiedH, pathH);
  return LEVELS.map(L => {
    const left = LEVEL_HOURS[L] - eq;
    if (left <= 0) return { level: L, done: true, day: null, left: 0 };
    const days = Math.ceil(left * 60 / Math.max(1, avgMin));
    return { level: L, done: false, day: today + days, days, left };
  });
}
