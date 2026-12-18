// Regras do modo online que não dependem de rede (testadas em tests/unit/online.test.mjs):
// busca de adversário, votação do modo, linha do tempo da partida, placar dos times e robôs.

// Gerador de números com semente: todos os aparelhos da partida tiram os mesmos "sorteios".
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const newSeed = () => (Math.random() * 2 ** 31) >>> 0;
export function seededShuffle(list, seed) {
  const r = rng(seed), a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- busca de adversário ----------
export const FRESH = 45000;   // entrada da fila sem sinal de vida há mais que isso é ignorada
export const BOT_AFTER = 30000; // depois disso o app oferece jogar contra robô enquanto procura
// Diferença de nota aceita cresce com a espera: ±100, depois ±200, depois ±400.
export const range = waitMs => (waitMs < 10000 ? 100 : waitMs < 25000 ? 200 : 400);
const free = (e, now) => e && !e.m && Array.isArray(e.u) && e.u.length && now - (e.t || 0) < FRESH;
const fits = (a, b, now) => Math.abs(a.r - b.r) <= Math.max(range(now - (a.t0 || a.t)), range(now - (b.t0 || b.t)));

// Solo: o adversário livre com a nota mais próxima dentro da faixa.
export function pickSolo(meKey, queue, now) {
  const me = queue && queue[meKey];
  if (!free(me, now)) return null;
  let best = null;
  for (const [k, e] of Object.entries(queue)) {
    if (k === meKey || !free(e, now) || e.u.length !== 1 || !fits(me, e, now)) continue;
    if (!best || Math.abs(e.r - me.r) < Math.abs(queue[best].r - me.r)) best = k;
  }
  return best;
}

// Dupla: só uma dupla formada (pre) puxa a partida. Adversário: outra dupla formada ou duas
// pessoas sozinhas que viram uma dupla. Devolve { other: [chaves da fila] } ou null.
export function pickDuo(meKey, queue, now) {
  const me = queue && queue[meKey];
  if (!free(me, now) || !me.pre || me.u.length !== 2) return null;
  let best = null;
  for (const [k, e] of Object.entries(queue)) {
    if (k === meKey || !free(e, now) || !e.pre || e.u.length !== 2 || !fits(me, e, now)) continue;
    if (!best || Math.abs(e.r - me.r) < Math.abs(queue[best].r - me.r)) best = k;
  }
  if (best) return { other: [best], random: false };
  const solos = Object.entries(queue).filter(([k, e]) => k !== meKey && free(e, now) && e.u.length === 1 && fits(me, e, now))
    .sort((a, b) => Math.abs(a[1].r - me.r) - Math.abs(b[1].r - me.r));
  return solos.length >= 2 ? { other: [solos[0][0], solos[1][0]], random: true } : null;
}

// ---------- votação do modo ----------
// Maioria vence; empate (ou ninguém votou) é decidido pela semente, igual em todos os aparelhos.
export function tally(votes, opts, seed) {
  const count = Object.fromEntries(opts.map(g => [g, 0]));
  for (const v of Object.values(votes || {})) if (v && v.g in count) count[v.g]++;
  const max = Math.max(...Object.values(count));
  const top = opts.filter(g => count[g] === max);
  return { g: top.length === 1 ? top[0] : seededShuffle(top, seed + 7)[0], count };
}

// ---------- linha do tempo ----------
// __MP_FAST (só nos testes automáticos) acelera a partida inteira.
const SPEED = (typeof globalThis !== 'undefined' && +globalThis.__MP_FAST) || 1;
export const JOIN_MS = 20000 / SPEED, VOTE_MS = 12000 / SPEED, COUNT_MS = 3500 / SPEED, PLAY_MS = 75000 / SPEED, GRACE_MS = 5000 / SPEED;
// L = começo da votação, V = fim da votação, P = começo do jogo, E = fim do jogo (hora do servidor).
export function timeline(m) {
  const people = Object.keys(m.pl || {});
  const j = m.j || {};
  const all = people.length && people.every(u => j[u]);
  // Partida por convite: começa quando quem convidou toca em "Começar" (go).
  const invited = m.inv && Object.keys(m.inv).length;
  const L = invited ? (m.go || Infinity) : all ? Math.max(m.t0, ...people.map(u => j[u])) : m.t0 + JOIN_MS;
  const here = people.filter(u => j[u] && j[u] <= L + 1500);
  const v = m.v || {};
  const voted = here.length && here.every(u => v[u]);
  const V = voted ? Math.min(L + VOTE_MS, Math.max(...here.map(u => v[u].t)) + 1000) : L + VOTE_MS;
  const P = V + COUNT_MS, E = P + PLAY_MS;
  return { L, V, P, E, all: !!all, here };
}
export function phase(m, now) {
  const t = timeline(m);
  if (t.L === Infinity || (!t.all && now < t.L)) return 'join';
  if (now < t.V) return 'vote';
  if (now < t.P) return 'count';
  const people = Object.keys(m.pl || {});
  const done = people.every(u => (m.f || {})[u] !== undefined || !t.here.includes(u));
  // Tempo fixo para todos: a partida só acaba quando o tempo acaba; aí vence quem tiver mais pontos.
  if (now < t.E) return 'play';
  if (now < t.E + GRACE_MS && !done) return 'wait';
  return 'end';
}

// ---------- placar ----------
// Pontos finais de cada um (quem não terminou fica com o último placar enviado).
export function finalScores(m) {
  const out = {};
  for (const u of Object.keys(m.pl || {})) out[u] = (m.f || {})[u] ?? (m.s || {})[u] ?? 0;
  for (const [b, x] of Object.entries(m.bots || {})) out[b] = x.f ?? x.s ?? 0;
  return out;
}
// Times: tm[uid] = 0 ou 1 (no 1 contra 1, cada um é um time). Devolve totais e o time vencedor (-1 = empate).
export function teams(m, scores = finalScores(m)) {
  const tm = { ...(m.tm || {}) };
  for (const [b, x] of Object.entries(m.bots || {})) tm[b] = x.tm;
  const tot = [0, 0];
  for (const [u, t] of Object.entries(tm)) tot[t] += scores[u] || 0;
  return { tot, win: tot[0] > tot[1] ? 0 : tot[1] > tot[0] ? 1 : -1, tm };
}

// ---------- robôs ----------
// O robô acompanha o ritmo dos humanos da partida (cada jogo pontua numa escala diferente):
// placar = média dos humanos × fator (0.75 a 1.2, sorteado pela semente) com um pouco de atraso.
// Dificuldade escolhida (f = fácil, m = médio, d = difícil): faixa do fator [mínimo, largura].
// O médio é o padrão (e o único na fila da ranqueada): joga no ritmo de uma pessoa comum.
// Sem dificuldade (partidas antigas) fica a faixa antiga, 0.75 a 1.2.
export const BOT_LEVELS = { f: [0.45, 0.2], m: [0.8, 0.2], d: [1.2, 0.25] };
export const BOT_LABEL = { f: 'Fácil', m: 'Médio', d: 'Difícil' };
export const botLevel = d => (Object.prototype.hasOwnProperty.call(BOT_LEVELS, d) ? d : 'm');
export function botFactor(seed, k, d) {
  const r = rng(seed + k * 101);
  const [lo, w] = Object.prototype.hasOwnProperty.call(BOT_LEVELS, d) ? BOT_LEVELS[d] : [0.75, 0.45];
  return lo + r() * w;
}
export function botScore(humans, factor, frac) {
  const v = Object.values(humans || {});
  const avg = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  const lag = Math.max(0, Math.min(1, frac * 1.15 - 0.05));
  return Math.max(0, Math.round(avg * factor * (0.85 + 0.15 * lag)));
}

// Votos dos robôs (sorteados pela semente, um pouco depois do começo da votação).
export function botVotes(m) {
  const t = timeline(m), out = {};
  for (const [b, x] of Object.entries(m.bots || {})) {
    const at = t.L + 2500 + x.k * 1500;
    if (at < t.V) out[b] = { g: seededShuffle(m.opts, m.seed + x.k * 13)[0], t: at };
  }
  return out;
}
// Ritmo de cada jogo para o robô: [pontos por acerto, segundos por resposta].
export const BOT_PACE = { rain: [11, 2.6], flash: [1.6, 1.4], pairs: [10, 5], gap: [10, 5], build: [13, 9], dictation: [13, 10], errors: [13, 6], ear: [13, 4], spell: [8, 8], survival: [1.3, 1.9], speak: [12, 7] };
// Placar do robô no instante "now": responde uma pergunta por vez (sorteado pela semente, igual em
// todos os aparelhos); quanto mais habilidoso (factor 0.75 a 1.2), mais rápido e mais certeiro.
export function botPlay(seed, k, gid, factor, P, now, E = Infinity) {
  const [pts, sec] = BOT_PACE[gid] || [10, 5];
  const r = rng(seed + k * 7907 + 3);
  const acc = Math.min(0.95, 0.55 + factor * 0.3);
  let t = P + 1200, s = 0;
  const end = Math.min(now, E);
  for (let i = 0; i < 500; i++) {
    t += (sec * 1000 * (0.7 + r() * 0.6)) / factor;
    const hit = r() < acc, var_ = 0.85 + r() * 0.3;
    if (t > end) break;
    if (hit) s += pts * var_;
  }
  return Math.max(0, Math.round(s));
}
// Partida com os robôs "jogando": votos e placar calculados igual em todos os aparelhos.
export function withBots(m, now) {
  if (!m || !m.bots) return m;
  const t = timeline(m);
  const humansNow = {}, humansEnd = {};
  for (const u of Object.keys(m.pl || {})) { humansNow[u] = (m.f || {})[u] ?? (m.s || {})[u] ?? 0; humansEnd[u] = humansNow[u]; }
  const ended = phase(m, now) === 'end';
  const votes = { ...(m.v || {}), ...botVotes(m) };
  const gid = tally(votes, m.opts, m.seed).g;
  const bots = {};
  for (const [b, x] of Object.entries(m.bots)) {
    const f = botFactor(m.seed, x.k, x.d);
    bots[b] = { ...x, s: now < t.P ? 0 : botPlay(m.seed, x.k, gid, f, t.P, now, t.E) };
    if (ended) bots[b].f = botPlay(m.seed, x.k, gid, f, t.P, t.E, t.E);
  }
  return { ...m, bots, v: votes };
}
