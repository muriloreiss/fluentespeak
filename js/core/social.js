// Semana, XP da semana e metas da semana (funções puras, testáveis).
import { STREAK_MIN_XP } from './gamify.js';

// Dias são números (como em util.dayNum). A semana começa na segunda-feira.
export const weekStart = d => d - ((new Date(d * 86400000).getUTCDay() + 6) % 7);
export const weekId = d => 'w' + weekStart(d);
export function weekXP(s, d) {
  const a = weekStart(d);
  let n = 0;
  for (let x = a; x < a + 7; x++) n += s.xp.days[x] || 0;
  return n;
}

// Três metas por semana, ajustadas à meta diária da pessoa (com recompensa em XP).
export function challenges(s, d) {
  const a = weekStart(d), tier = s.profile.goal >= 20 ? 2 : s.profile.goal >= 10 ? 1 : 0;
  let days = 0, perfect = 0;
  for (let x = a; x <= Math.min(d, a + 6); x++) {
    if ((s.xp.days[x] || 0) >= STREAK_MIN_XP) days++;
    const g = s.goals[x];
    if (g && g.all) perfect++;
  }
  const xpGoal = [250, 450, 750][tier];
  const daysGoal = [4, 5, 6][tier];
  const claimed = s.social.claimed[weekId(d)] || [];
  return [
    { id: 'days', ic: 'calendar', t: `Estude ${daysGoal} dias nesta semana`, p: days, n: daysGoal, xp: 50 },
    { id: 'xp', ic: 'zap', t: `Ganhe ${xpGoal} XP nesta semana`, p: weekXP(s, d), n: xpGoal, xp: 50 },
    { id: 'perfect', ic: 'trophy', t: 'Cumpra todas as metas do dia em 3 dias', p: perfect, n: 3, xp: 80 }
  ].map(c => ({ ...c, p: Math.min(c.p, c.n), done: c.p >= c.n, claimed: claimed.includes(c.id) }));
}
// Dias que faltam para a semana acabar (contando hoje).
export const daysLeft = d => weekStart(d) + 7 - d;

// Código de amigo: 6 letras/números fáceis de ditar (sem 0/O, 1/I).
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode(rand = Math.random) {
  let c = '';
  for (let i = 0; i < 6; i++) c += ABC[Math.floor(rand() * ABC.length)];
  return c;
}
export const cleanCode = x => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
