// FSRS-5 (Free Spaced Repetition Scheduler) com os pesos padrão.
// Cartão = [vencimento(dia), estabilidade, dificuldade, repetições, lapsos, últimoDia]
// Notas: 1 = Errei, 2 = Difícil, 3 = Bom, 4 = Fácil.
export const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;
export const RETENTION = 0.9;

const clampD = d => Math.min(10, Math.max(1, d));
const r3 = x => Math.round(x * 1000) / 1000;

export function retrievability(elapsed, s) {
  if (s <= 0) return 0;
  return Math.pow(1 + FACTOR * Math.max(0, elapsed) / s, DECAY);
}
export const initS = g => Math.max(0.1, W[g - 1]);
export const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
export function nextD(d, g) {
  const dp = d + (-W[6] * (g - 3)) * (10 - d) / 9;
  return clampD(W[7] * initD(4) + (1 - W[7]) * dp);
}
export function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
}
export function forgetS(d, s, r) {
  const sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  return Math.min(sf, s);
}
export function interval(s, retention = RETENTION) {
  const i = s / FACTOR * (Math.pow(retention, 1 / DECAY) - 1);
  return Math.min(36500, Math.max(1, Math.round(i)));
}

// Atualiza (ou cria) um cartão. Só a primeira avaliação do dia altera o cartão.
export function schedule(card, g, today) {
  g = Math.min(4, Math.max(1, Math.round(g)));
  if (!card) {
    // Item novo: primeira revisão sempre no dia seguinte (passo de aprendizagem).
    return [today + 1, r3(initS(g)), r3(initD(g)), 1, 0, today];
  }
  const [, s, d, reps, lapses, last] = card;
  if (last === today) return card;
  const r = retrievability(today - last, s);
  let ns = g === 1 ? forgetS(d, s, r) : recallS(d, s, r, g);
  ns = Math.min(36500, Math.max(0.1, ns));
  const nd = nextD(d, g);
  const ivl = g === 1 ? 1 : interval(ns);
  return [today + ivl, r3(ns), r3(nd), reps + 1, lapses + (g === 1 ? 1 : 0), today];
}

export function isValidCard(c) {
  return Array.isArray(c) && c.length === 6 && c.every(x => typeof x === 'number' && Number.isFinite(x)) && c[1] > 0;
}
// Retenção estimada hoje (0–1).
export function cardR(c, today) { return retrievability(today - c[5], c[1]); }
