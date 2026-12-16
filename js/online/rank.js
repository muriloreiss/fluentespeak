// Ranqueada: nota escondida (Elo), divisões visíveis, partidas de colocação e temporadas.
// Funções puras (testadas em tests/unit/online.test.mjs).

export const DIVS = [
  { id: 'bronze', name: 'Bronze', min: 0, c: '#C9844E' },
  { id: 'prata', name: 'Prata', min: 1000, c: '#AEB9C7' },
  { id: 'ouro', name: 'Ouro', min: 1200, c: '#F5B523' },
  { id: 'platina', name: 'Platina', min: 1400, c: '#35CFC4' },
  { id: 'diamante', name: 'Diamante', min: 1600, c: '#6A9BFF' },
  { id: 'mestre', name: 'Mestre', min: 1800, c: '#C06BFF' }
];
const SUBS = ['III', 'II', 'I'];
export const PLACEMENT = 5;
// Nota inicial pelo nível de inglês (A1…C2): cada um começa contra gente do próprio nível.
export const START = [800, 900, 1000, 1100, 1200, 1300];

// Divisão, subdivisão (III → I) e progresso (0 a 99) dentro dela.
export function division(r) {
  r = Math.round(r || 0);
  let i = DIVS.length - 1;
  while (i > 0 && r < DIVS[i].min) i--;
  const d = DIVS[i];
  if (d.id === 'mestre') return { ...d, sub: '', pts: Math.min(999, r - d.min), label: d.name, idx: i };
  const lo = i === 0 ? 800 : d.min, hi = DIVS[i + 1].min, w = (hi - lo) / 3;
  const k = Math.max(0, Math.min(2, Math.floor((r - lo) / w)));
  const pts = Math.max(0, Math.min(99, Math.floor(((r - lo) - k * w) / w * 100)));
  return { ...d, sub: SUBS[k], pts, label: `${d.name} ${SUBS[k]}`, idx: i };
}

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
