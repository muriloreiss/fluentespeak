// Ligas semanais (parte do app). Os grupos são montados pelo robô (tools/push/league.mjs), que usa
// exatamente as mesmas zonas de subida e descida (os testes conferem).
export const TIERS = ['Bronze', 'Prata', 'Ouro', 'Platina', 'Diamante'];
export const zones = n => ({ up: n >= 3 ? Math.max(1, Math.round(n * 0.2)) : n === 2 ? 1 : 0, down: n >= 5 ? Math.max(1, Math.round(n * 0.2)) : 0 });
export const xpIn = (p, wk) => (!p ? 0 : p.week === wk ? p.weekXP || 0 : p.pweek === wk ? p.pweekXP || 0 : 0);
export const tierName = t => TIERS[Math.min(TIERS.length - 1, Math.max(0, t || 0))];
