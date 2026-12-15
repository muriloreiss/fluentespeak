// Ligas semanais: lógica pura usada pelo robô (send.mjs) e pelos testes.
// Cada pessoa que entrou nas ligas e ganhou XP na semana vai para um grupo de até 20 pessoas da
// liga dela. No fim da semana os primeiros sobem e os últimos descem (as mesmas zonas do app:
// js/core/league.js — os testes conferem que as duas contas batem).
export const TIERS = ['Bronze', 'Prata', 'Ouro', 'Platina', 'Diamante'];
export const GROUP_MAX = 20;
export const weekStart = d => d - ((new Date(d * 86400000).getUTCDay() + 6) % 7);
export const weekId = d => 'w' + weekStart(d);
// Quantas pessoas sobem e quantas descem num grupo de n.
export const zones = n => ({ up: n >= 3 ? Math.max(1, Math.round(n * 0.2)) : n === 2 ? 1 : 0, down: n >= 5 ? Math.max(1, Math.round(n * 0.2)) : 0 });
// XP de uma pessoa numa semana, pelo perfil público (semana atual ou a anterior).
export const xpIn = (p, wk) => (!p ? 0 : p.week === wk ? p.weekXP || 0 : p.pweek === wk ? p.pweekXP || 0 : 0);
const clampTier = t => Math.min(TIERS.length - 1, Math.max(0, Number.isInteger(t) ? t : 0));

// Fecha as semanas que já acabaram: devolve { uid: documento novo } para quem estava num grupo.
export function rollover(league, profiles, cur) {
  const groups = {};
  for (const [u, L] of Object.entries(league)) if (L.grp && L.week && L.week !== cur) (groups[L.grp] ||= []).push(u);
  const out = {};
  for (const uids of Object.values(groups)) {
    const wk = league[uids[0]].week;
    const rows = uids.map(u => ({ u, xp: xpIn(profiles[u], wk) })).sort((a, b) => b.xp - a.xp || (a.u < b.u ? -1 : 1));
    const { up, down } = zones(rows.length);
    rows.forEach((r, i) => {
      const t = clampTier(league[r.u].tier);
      let move = 'stay', nt = t;
      if (i < up && r.xp > 0 && t < TIERS.length - 1) { move = 'up'; nt = t + 1; }
      else if (i >= rows.length - down && t > 0) { move = 'down'; nt = t - 1; }
      out[r.u] = { tier: nt, grp: '', week: '', lastWeek: wk, lastPos: i + 1, lastN: rows.length, lastMove: move, lastTier: t };
    });
  }
  return out;
}

// Põe num grupo da semana atual quem está nas ligas e já ganhou XP; tira do grupo quem saiu das ligas.
export function assign(league, profiles, cur) {
  const out = {}, size = {};
  for (const L of Object.values(league)) if (L.grp && L.week === cur) size[L.grp] = (size[L.grp] || 0) + 1;
  const ids = Object.keys(profiles)
    .filter(u => profiles[u].lg === 1 && xpIn(profiles[u], cur) > 0 && !(league[u] && league[u].grp && league[u].week === cur))
    .sort();
  for (const u of ids) {
    const L = league[u] || {}, t = clampTier(L.tier);
    let g = Object.keys(size).filter(k => k.startsWith(`${cur}-${t}-`) && size[k] < GROUP_MAX).sort()[0];
    if (!g) { let n = 0; while (size[`${cur}-${t}-${n}`] !== undefined) n++; g = `${cur}-${t}-${n}`; size[g] = 0; }
    size[g]++;
    out[u] = { ...L, tier: t, grp: g, week: cur };
  }
  for (const [u, L] of Object.entries(league)) if (L.grp && L.week === cur && !(profiles[u] && profiles[u].lg === 1)) out[u] = { ...L, grp: '', week: '' };
  return out;
}
