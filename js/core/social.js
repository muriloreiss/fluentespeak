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
// Parece um código de amigo (6 letras/números, sem espaço no meio)?
export const looksLikeCode = x => /^[A-Za-z2-9]{6}$/.test(String(x || '').trim());

// ---------- busca pelo nome ----------
export const normName = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Começos de cada palavra do nome ("Murilo Reis" → mu, mur, …, murilo, re, rei, reis): a busca acha por qualquer palavra.
export function nameTokens(name) {
  const out = new Set();
  for (const w of normName(name).split(' ').filter(Boolean).slice(0, 5)) for (let i = 2; i <= Math.min(w.length, 12); i++) out.add(w.slice(0, i));
  return [...out].slice(0, 80);
}
// Palavra usada na consulta (a maior que a pessoa digitou).
export function searchKey(q) {
  const ws = normName(q).split(' ').filter(w => w.length >= 2).sort((a, b) => b.length - a.length);
  return ws.length ? ws[0].slice(0, 12) : '';
}
// O nome bate com tudo o que foi digitado? ("mur re" acha "Murilo Reis")
export const nameMatches = (name, q) => {
  const n = normName(name).split(' ');
  return normName(q).split(' ').filter(Boolean).every(w => n.some(x => x.startsWith(w)));
};

// ---------- lista de amigos com histórico ----------
// fat = quando cada amigo foi adicionado; rm = quando foi removido. Assim, juntar o progresso de dois
// aparelhos nunca "ressuscita" um amigo removido nem apaga um adicionado depois.
export function liveFriends(soc) {
  const all = new Set([...(soc.friends || []), ...Object.keys(soc.fat || {})]);
  return [...all].filter(u => ((soc.fat || {})[u] || 1) > ((soc.rm || {})[u] || 0));
}
export function addFriendTo(soc, uid, now = Date.now()) {
  soc.fat[uid] = Math.max(now, (soc.rm[uid] || 0) + 1);
  delete soc.sent[uid];
  soc.friends = liveFriends(soc);
}
export function dropFriendFrom(soc, uid, now = Date.now()) {
  soc.rm[uid] = Math.max(now, (soc.fat[uid] || 1) + 1);
  delete soc.sent[uid];
  soc.friends = liveFriends(soc);
}
