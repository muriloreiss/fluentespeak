// XP, níveis, ofensiva (com escudos), missões diárias e conquistas.
import { rng, shuffle } from './util.js';

export const XP = { correct: 10, intro: 2, comboEvery: 5, comboBonus: 5, lesson: 20, perfect: 10, boss: 50, session: 30, mission: 20, allMissions: 30 };
export const STREAK_MIN_XP = 20;
export const MAX_FREEZES = 2;

export const xpForLevel = L => Math.round(100 * Math.pow(Math.max(0, L - 1), 1.5));
export function levelInfo(xp) {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  const a = xpForLevel(L), b = xpForLevel(L + 1);
  return { level: L, cur: xp - a, need: b - a, pct: (xp - a) / (b - a) };
}

// Ofensiva exibida hoje (0 se quebrou e não há escudos suficientes).
export function streakNow(st, today) {
  if (st.lastDay == null) return 0;
  const gap = today - st.lastDay;
  if (gap <= 1) return st.count;
  return gap - 1 <= st.freezes ? st.count : 0;
}
// Conta o dia de hoje na ofensiva. Retorna null se já contou, ou { count, used, reset }.
export function creditDay(st, today) {
  if (st.lastDay === today) return null;
  let used = 0, reset = false;
  if (st.lastDay == null) st.count = 1;
  else {
    const gap = today - st.lastDay;
    if (gap === 1) st.count++;
    else if (gap > 1 && gap - 1 <= st.freezes) { used = gap - 1; st.freezes -= used; st.count++; }
    else { reset = st.count > 0; st.count = 1; }
  }
  st.lastDay = today;
  st.best = Math.max(st.best || 0, st.count);
  return { count: st.count, used, reset };
}

export const MISSIONS = [
  { id: 'xp', ic: 'zap', key: 'xp', base: [40, 80, 120], txt: n => `Ganhe ${n} XP` },
  { id: 'session', ic: 'target', key: 'session', base: [1, 1, 1], txt: () => 'Conclua o estudo do dia' },
  { id: 'speak', ic: 'mic', key: 'speak', base: [4, 8, 12], txt: n => `Pronuncie bem ${n} frases` },
  { id: 'combo', ic: 'flame', key: 'combo', base: [6, 10, 15], txt: n => `Acerte ${n} respostas seguidas` },
  { id: 'reviews', ic: 'refresh', key: 'reviews', base: [10, 20, 30], txt: n => `Revise ${n} frases` },
  { id: 'games', ic: 'gamepad', key: 'games', base: [1, 2, 3], txt: n => n > 1 ? `Conclua ${n} jogos` : 'Conclua um jogo' },
  { id: 'listen', ic: 'headphones', key: 'listen', base: [5, 10, 15], txt: n => `Acerte ${n} exercícios de escuta` },
  { id: 'new', ic: 'sparkles', key: 'new', base: [4, 6, 10], txt: n => `Aprenda ${n} frases novas` },
  { id: 'extra', ic: 'book', key: 'extra', base: [1, 1, 2], txt: n => n > 1 ? `Faça ${n} atividades de leitura, conversa ou escrita` : 'Faça uma atividade de leitura, conversa ou escrita' },
  { id: 'mins', ic: 'clock', key: 'secs', div: 60, base: [5, 10, 20], txt: n => `Estude ${n} minutos` },
  { id: 'perfect', ic: 'star', key: 'perfect', base: [1, 1, 2], txt: n => n > 1 ? `Termine ${n} lições sem errar` : 'Termine uma lição sem errar' },
  { id: 'social', ic: 'users', key: 'social', base: [1, 1, 2], txt: n => n > 1 ? `Mande ${n} mensagens ou desafios a amigos` : 'Mande uma mensagem ou desafio a um amigo' }
];
// Metas do dia sob medida: cada pessoa recebe as suas (o sorteio usa o dia e a pessoa), nada impossível
// (só pede revisão se há frases para revisar, fala se o microfone está ligado, escuta se o áudio está ligado,
// amigos se a pessoa tem amigos) e evita repetir as metas de ontem.
// ctx: { salt, due, mic, audio, friends, prev: [ids de ontem] }
export function dailyMissions(day, goalMin = 10, ctx = {}) {
  const r = rng(day * 7919 + 13 + (ctx.salt || 0) % 100003);
  const tier = goalMin >= 20 ? 2 : goalMin >= 10 ? 1 : 0;
  const prev = new Set(ctx.prev || []);
  const ok = m => {
    if (m.id === 'speak' && ctx.mic === false) return false;
    if (m.id === 'listen' && ctx.audio === false) return false;
    if (m.id === 'social' && !(ctx.friends > 0)) return false;
    if (m.id === 'reviews' && ctx.due != null && ctx.due < 5) return false;
    return true;
  };
  const size = m => m.id === 'reviews' && ctx.due != null ? Math.max(5, Math.min(m.base[tier], Math.floor(ctx.due / 5) * 5)) : m.base[tier];
  const pool = shuffle(MISSIONS.filter(ok), r);
  // Primeiro as que não foram de ontem; se faltar, completa com as de ontem.
  const order = [...pool.filter(m => !prev.has(m.id)), ...pool.filter(m => prev.has(m.id))];
  const out = [];
  const clash = (a, b) => (a === 'xp' && b === 'session') || (a === 'session' && b === 'xp') || (a === 'mins' && b === 'session') || (a === 'session' && b === 'mins') || (a === 'xp' && b === 'mins') || (a === 'mins' && b === 'xp');
  for (const m of order) {
    if (out.length === 3) break;
    if (out.some(x => clash(x.id, m.id))) continue;
    out.push({ id: m.id, n: size(m) });
  }
  return out;
}
export const missionDef = id => MISSIONS.find(m => m.id === id);
export function missionProgress(m, daily) {
  const d = missionDef(m.id);
  return d ? Math.min(m.n, Math.floor((daily[d.key] || 0) / (d.div || 1))) : 0;
}

const n = (x) => x || 0;
export const ACH = [
  { id: 'first', ic: '🌱', t: 'Primeiro passo', d: 'Aprenda suas primeiras frases', f: s => Object.keys(s.cards).length >= 1 },
  { id: 'lesson1', ic: '📘', t: 'Lição completa', d: 'Termine uma lição inteira', f: s => n(s.stats.lessons) >= 1 },
  { id: 'perfect', ic: '💯', t: 'Perfeição', d: 'Termine uma lição sem errar', f: s => n(s.stats.perfect) >= 1 },
  { id: 'streak3', ic: '🔥', t: 'Constância', d: 'Estude 3 dias seguidos', f: s => n(s.streak.best) >= 3 },
  { id: 'streak7', ic: '📅', t: 'Uma semana', d: 'Estude 7 dias seguidos', f: s => n(s.streak.best) >= 7 },
  { id: 'streak30', ic: '🏅', t: 'Hábito formado', d: 'Estude 30 dias seguidos', f: s => n(s.streak.best) >= 30 },
  { id: 'streak100', ic: '💎', t: 'Disciplina', d: 'Estude 100 dias seguidos', f: s => n(s.streak.best) >= 100 },
  { id: 'streak365', ic: '👑', t: 'Um ano de estudo', d: 'Estude 365 dias seguidos', f: s => n(s.streak.best) >= 365 },
  { id: 'xp1k', ic: '⚡', t: 'Mil XP', d: 'Ganhe 1.000 XP', f: s => s.xp.total >= 1000 },
  { id: 'xp10k', ic: '🌩️', t: 'Dez mil XP', d: 'Ganhe 10.000 XP', f: s => s.xp.total >= 10000 },
  { id: 'xp50k', ic: '🌟', t: 'Cinquenta mil XP', d: 'Ganhe 50.000 XP', f: s => s.xp.total >= 50000 },
  { id: 'cards100', ic: '📚', t: '100 frases', d: 'Aprenda 100 frases', f: s => Object.keys(s.cards).length >= 100 },
  { id: 'cards500', ic: '🧠', t: '500 frases', d: 'Aprenda 500 frases', f: s => Object.keys(s.cards).length >= 500 },
  { id: 'cards1000', ic: '🏛️', t: '1.000 frases', d: 'Aprenda 1.000 frases', f: s => Object.keys(s.cards).length >= 1000 },
  { id: 'cards2500', ic: '🌌', t: '2.500 frases', d: 'Aprenda 2.500 frases', f: s => Object.keys(s.cards).length >= 2500 },
  { id: 'boss1', ic: '⚔️', t: 'Primeira avaliação', d: 'Seja aprovado na primeira avaliação de módulo', f: s => n(s.stats.bosses) >= 1 },
  { id: 'boss10', ic: '🐉', t: 'Dez avaliações', d: 'Seja aprovado em 10 avaliações de módulo', f: s => n(s.stats.bosses) >= 10 },
  { id: 'combo25', ic: '☄️', t: 'Precisão', d: 'Acerte 25 respostas seguidas', f: s => n(s.stats.bestCombo) >= 25 },
  { id: 'speak50', ic: '🎤', t: 'Boa dicção', d: 'Pronuncie bem 50 frases', f: s => n(s.stats.speakOk) >= 50 },
  { id: 'speak500', ic: '🗣️', t: 'Fala fluente', d: 'Pronuncie bem 500 frases', f: s => n(s.stats.speakOk) >= 500 },
  { id: 'pron95', ic: '🥇', t: 'Pronúncia de ouro', d: 'Tire 95 ou mais numa frase de 5+ palavras', f: s => n(s.stats.pron95) >= 1 },
  { id: 'talk1', ic: '💬', t: 'Primeira conversa', d: 'Conclua uma conversa', f: s => n(s.stats.talks) >= 1 },
  { id: 'talk10', ic: '🤝', t: 'Conversador', d: 'Conclua 10 conversas', f: s => n(s.stats.talks) >= 10 },
  { id: 'read5', ic: '📖', t: 'Leitor', d: 'Leia 5 textos', f: s => n(s.stats.reads) >= 5 },
  { id: 'write5', ic: '✍️', t: 'Escritor', d: 'Faça 5 escritas', f: s => n(s.stats.writes) >= 5 },
  { id: 'games10', ic: '🎮', t: 'Jogador', d: 'Conclua 10 jogos', f: s => n(s.stats.games) >= 10 },
  { id: 'diary7', ic: '🎙️', t: 'Minha voz', d: 'Grave sua voz em 7 dias', f: s => n(s.stats.diary) >= 7 },
  { id: 'shadow50', ic: '🪞', t: 'Ouvir e repetir', d: 'Repita 50 frases junto com o áudio', f: s => n(s.stats.shadow) >= 50 },
  { id: 'yt1', ic: '▶️', t: 'Conteúdo real', d: 'Conclua um vídeo no modo Música e vídeos', f: s => n(s.stats.yt) >= 1 },
  { id: 'pron1', ic: '👅', t: 'Ouvido treinado', d: 'Complete uma unidade de pronúncia', f: s => Object.keys(s.done.pron || {}).length >= 1 },
  { id: 'night', ic: '🦉', t: 'Estudo noturno', d: 'Estude depois das 23h', f: s => !!s.stats.night },
  { id: 'early', ic: '🐓', t: 'Estudo matinal', d: 'Estude antes das 7h', f: s => !!s.stats.early },
  { id: 'comeback', ic: '🔄', t: 'Retomada', d: 'Volte a estudar após 7 dias ou mais', f: s => !!s.stats.comeback },
  { id: 'friend1', ic: '🤝', t: 'Em boa companhia', d: 'Adicione um amigo no app', f: s => !!(s.social && s.social.friends.length) },
  { id: 'weekall', ic: '🏅', t: 'Semana completa', d: 'Cumpra as 3 metas de uma semana', f: s => !!(s.social && Object.values(s.social.claimed || {}).some(v => v.length >= 3)) },
  { id: 'exam1', ic: '🎓', t: 'Primeira prova', d: 'Faça uma prova de nível', f: s => !!(s.exams && s.exams.length) },
  { id: 'lvA1', ic: '🥉', t: 'A1 concluído', d: 'Conclua todas as avaliações do A1', f: s => !!s.progress.levels.A1 },
  { id: 'lvA2', ic: '🥈', t: 'A2 concluído', d: 'Conclua todas as avaliações do A2', f: s => !!s.progress.levels.A2 },
  { id: 'lvB1', ic: '🥇', t: 'B1 concluído', d: 'Conclua todas as avaliações do B1', f: s => !!s.progress.levels.B1 },
  { id: 'lvB2', ic: '🏆', t: 'B2 concluído', d: 'Conclua todas as avaliações do B2', f: s => !!s.progress.levels.B2 },
  { id: 'lvC1', ic: '🎖️', t: 'C1 concluído', d: 'Conclua todas as avaliações do C1', f: s => !!s.progress.levels.C1 },
  { id: 'lvC2', ic: '👑', t: 'Fluência', d: 'Conclua todas as avaliações do C2', f: s => !!s.progress.levels.C2 }
];
export function checkAchievements(state, today) {
  const got = [];
  for (const a of ACH) {
    if (state.achievements[a.id]) continue;
    let ok = false;
    try { ok = a.f(state); } catch { ok = false; }
    if (ok) { state.achievements[a.id] = today; got.push(a); }
  }
  return got;
}
