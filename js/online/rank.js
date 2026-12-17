// Ranqueada: troféus visíveis (ligas e níveis), nota escondida (Elo) só para achar adversário do
// mesmo nível, e temporadas. Funções puras (testadas em tests/unit/online.test.mjs).

// Patentes da ranqueada pelos troféus. Cada liga tem 3 patentes (III → II → I); a patente sobe e
// desce junto com os troféus. Partidas com amigos e contra o robô não mexem em troféus nem patente.
export const DIVS = [
  { id: 'bronze', name: 'Bronze', min: 0, c: '#C9844E' },
  { id: 'prata', name: 'Prata', min: 300, c: '#AEB9C7' },
  { id: 'ouro', name: 'Ouro', min: 750, c: '#F5B523' },
  { id: 'platina', name: 'Platina', min: 1350, c: '#35CFC4' },
  { id: 'diamante', name: 'Diamante', min: 2100, c: '#6A9BFF' },
  { id: 'mestre', name: 'Mestre', min: 3000, c: '#C06BFF' }
];
const SUBS = ['III', 'II', 'I'];
export const PLACEMENT = 5;
// Nota inicial pelo nível de inglês (A1…C2): cada um começa contra gente do próprio nível.
export const START = [800, 900, 1000, 1100, 1200, 1300];
export const TROPHY_MAX = 20000;

// Liga, nível (III → I), progresso (0 a 99) e meta do próximo nível, pelos troféus.
export function division(t) {
  t = Math.max(0, Math.round(t || 0));
  let i = DIVS.length - 1;
  while (i > 0 && t < DIVS[i].min) i--;
  const d = DIVS[i];
  // at = troféus em que esta patente começa (abaixo disso, desce).
  if (d.id === 'mestre') return { ...d, sub: '', pts: Math.min(99, Math.floor((t - d.min) / 10)), label: d.name, idx: i, next: null, need: 0, at: d.min };
  const lo = d.min, hi = DIVS[i + 1].min, w = (hi - lo) / 3;
  const k = Math.max(0, Math.min(2, Math.floor((t - lo) / w)));
  const pts = Math.max(0, Math.min(99, Math.floor(((t - lo) - k * w) / w * 100)));
  const goal = Math.round(lo + (k + 1) * w);
  const next = k < 2 ? `${d.name} ${SUBS[k + 1]}` : DIVS[i + 1].id === 'mestre' ? 'Mestre' : `${DIVS[i + 1].name} III`;
  return { ...d, sub: SUBS[k], pts, label: `${d.name} ${SUBS[k]}`, idx: i, next, need: Math.max(1, goal - t), goal, at: Math.round(lo + k * w) };
}
// Todos os níveis com a meta de troféus de cada um (para a tela "Como funciona").
export function ladder() {
  const out = [];
  DIVS.forEach((d, i) => {
    if (d.id === 'mestre') { out.push({ ...d, label: d.name, at: d.min }); return; }
    const w = (DIVS[i + 1].min - d.min) / 3;
    SUBS.forEach((s, k) => out.push({ ...d, label: `${d.name} ${s}`, at: Math.round(d.min + k * w) }));
  });
  return out;
}
// Troféus de uma partida: vitória +25 a +35, derrota −15 a −25 (mais contra adversário mais forte
// e menos contra mais fraco), empate −5 a +5. A patente segue os troféus: perdeu troféus abaixo da
// meta, desce de patente. Só não fica com menos de 0.
export function trophyDelta(t, my, opp, s, { premade = false, vsRandom = false } = {}) {
  t = Math.max(0, Math.round(t || 0));
  const e = expected(my, opp);
  let d = s === 1 ? 25 + 10 * (1 - e) : s === 0 ? -(15 + 10 * e) : 10 * (0.5 - e);
  if (premade && vsRandom) d *= d > 0 ? 0.85 : 1.15;
  d = Math.max(-30, Math.min(35, Math.round(d)));
  return Math.max(-t, d) || 0;
}
// Troféus no começo de uma temporada nova: metade dos que você tinha.
export const trophyStart = prev => Math.max(0, Math.floor((+prev || 0) / 2));

export const expected = (ra, rb) => 1 / (1 + 10 ** ((rb - ra) / 400));
// Variação da nota: s = 1 vitória, 0 derrota, 0.5 empate; n = partidas já jogadas na temporada.
// Dupla de amigos (que combina melhor) ganha um pouco menos e perde um pouco mais contra dupla aleatória.
export function delta(my, opp, s, n = PLACEMENT, { premade = false, vsRandom = false } = {}) {
  const K = n < PLACEMENT ? 40 : 24;
  let d = K * (s - expected(my, opp));
  if (premade && vsRandom) d *= d > 0 ? 0.85 : 1.15;
  return Math.max(-60, Math.min(60, Math.round(d)));
}

// Temporadas de 2 meses: s1 = jan–fev/2026, s2 = mar–abr/2026…
export function seasonOf(date = new Date()) {
  const y = date.getFullYear(), m = date.getMonth();
  return 's' + ((y - 2026) * 6 + Math.floor(m / 2) + 1);
}
export function seasonEnds(date = new Date()) {
  const m = date.getMonth();
  return new Date(date.getFullYear(), m - (m % 2) + 2, 1);
}
// Nota no começo de uma temporada: metade do caminho entre a nota antiga e 1000 (ou a inicial pelo nível).
export function seasonStart(prev, lv = 0) {
  const r = prev ? Math.round(1000 + (prev - 1000) / 2) : START[Math.max(0, Math.min(5, lv | 0))];
  return Math.max(600, Math.min(1600, r));
}
