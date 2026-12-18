import test from 'node:test';
import assert from 'node:assert/strict';
import { division, delta, expected, seasonOf, seasonEnds, seasonStart, START, PLACEMENT, ladder, trophyDelta, trophyStart } from '../../js/online/rank.js';
import { rng, seededShuffle, pickSolo, pickDuo, tally, timeline, phase, finalScores, teams, botScore, botFactor, botPlay, botLevel, BOT_LEVELS, withBots, range, VOTE_MS, COUNT_MS, PLAY_MS, JOIN_MS } from '../../js/online/logic.js';
import { MSGS, MSG, CATS, render, QUICK_MATCH } from '../../js/online/phrases.js';

test('ligas e níveis pelos troféus', () => {
  assert.equal(division(0).label, 'Bronze III');
  assert.equal(division(99).label, 'Bronze III');
  assert.equal(division(100).label, 'Bronze II');
  assert.equal(division(299).label, 'Bronze I');
  assert.equal(division(300).label, 'Prata III');
  assert.equal(division(1000).id, 'ouro');
  assert.equal(division(1400).id, 'platina');
  assert.equal(division(3000).label, 'Mestre');
  assert.equal(division(5000).label, 'Mestre');
  for (const t of [0, 50, 299, 750, 1349, 2999, 3500]) { const d = division(t); assert.ok(d.pts >= 0 && d.pts <= 99, `${t} → ${d.pts}`); }
  const d = division(40);
  assert.equal(d.next, 'Bronze II'); assert.equal(d.need, 60); assert.equal(d.at, 0);
  assert.equal(division(320).at, 300); assert.equal(division(500).at, 450); assert.equal(division(3200).at, 3000);
  assert.equal(division(250).next, 'Prata III'); assert.equal(division(250).need, 50);
  assert.equal(division(2900).next, 'Mestre');
  const l = ladder();
  assert.equal(l.length, 16); assert.equal(l[0].label, 'Bronze III'); assert.equal(l[15].label, 'Mestre');
  for (let i = 1; i < l.length; i++) assert.ok(l[i].at > l[i - 1].at);
});

test('troféus por partida: vitória, derrota, empate e patente que desce', () => {
  const win = trophyDelta(500, 1000, 1000, 1), lose = trophyDelta(500, 1000, 1000, 0);
  assert.equal(win, 30); assert.equal(lose, -20);
  assert.ok(trophyDelta(500, 1000, 1400, 1) > win, 'ganhar de mais forte vale mais');
  assert.ok(trophyDelta(500, 1000, 1400, 0) > lose, 'perder para mais forte tira menos');
  assert.equal(trophyDelta(500, 1000, 1000, 0.5), 0);
  for (const [my, op] of [[600, 3000], [3000, 600], [1000, 1000]]) for (const s of [0, 0.5, 1]) {
    const x = trophyDelta(800, my, op, s, { premade: true, vsRandom: true });
    assert.ok(x >= -40 && x <= 40, `limite ±40 (regras): ${x}`);
  }
  assert.equal(trophyDelta(0, 1000, 1000, 0), 0, 'não fica negativo');
  assert.equal(trophyDelta(10, 1000, 1000, 0), -10, 'para em 0');
  assert.equal(trophyDelta(310, 1000, 1000, 0), -20, 'derrota sempre tira troféus');
  assert.equal(division(310 + trophyDelta(310, 1000, 1000, 0)).label, 'Bronze I', 'e a patente desce');
  assert.equal(trophyDelta(3000, 1000, 1000, 0), -20, 'até do Mestre');
  assert.ok(trophyDelta(500, 1000, 1000, 1, { premade: true, vsRandom: true }) < win);
  assert.equal(trophyStart(1001), 0); assert.equal(trophyStart(undefined), 0); assert.equal(division(trophyStart(5000)).label, 'Bronze III');
});

test('nota: vitória sobe, derrota desce, limites e colocação', () => {
  assert.ok(Math.abs(expected(1000, 1000) - 0.5) < 1e-9);
  assert.equal(delta(1000, 1000, 1, 10), 12);
  assert.equal(delta(1000, 1000, 0, 10), -12);
  assert.equal(delta(1000, 1000, 1, 0), 20); // colocação vale mais
  assert.ok(delta(1000, 1400, 1, 10) > delta(1000, 1000, 1, 10)); // ganhar de alguém mais forte vale mais
  assert.ok(Math.abs(delta(800, 3000, 1, 0)) <= 60);
  const pw = delta(1000, 1000, 1, 10, { premade: true, vsRandom: true }), pl = delta(1000, 1000, 0, 10, { premade: true, vsRandom: true });
  assert.ok(pw < 12 && pl < -12, 'dupla de amigos contra aleatórios ganha menos e perde mais');
  assert.equal(PLACEMENT, 5);
});

test('temporadas', () => {
  assert.equal(seasonOf(new Date(2026, 11, 16)), 's6');
  assert.equal(seasonOf(new Date(2027, 0, 2)), 's7');
  assert.equal(seasonEnds(new Date(2026, 11, 16)).getMonth(), 0);
  assert.equal(seasonStart(0, 2), START[2]);
  assert.equal(seasonStart(1400), 1200);
  assert.equal(seasonStart(3000), 1600);
});

test('semente: mesmos sorteios em todos os aparelhos', () => {
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  assert.deepEqual(seededShuffle([1, 2, 3, 4, 5], 9), seededShuffle([1, 2, 3, 4, 5], 9));
});

test('fila solo: mais próximo dentro da faixa, faixa abre com a espera', () => {
  const now = 1e6;
  const q = { me: { u: ['me'], r: 1000, t: now - 1000 }, a: { u: ['a'], r: 1090, t: now - 1000 }, b: { u: ['b'], r: 1050, t: now - 1000 }, c: { u: ['c'], r: 1300, t: now - 1000 }, d: { u: ['d'], r: 1001, t: now - 1000, m: 'x' }, e: { u: ['e'], r: 1000, t: now - 90000 } };
  assert.equal(pickSolo('me', q, now), 'b');
  assert.equal(range(5000), 100); assert.equal(range(15000), 200); assert.equal(range(40000), 400);
  const far = { me: { u: ['me'], r: 1000, t: now - 1000, t0: now - 30000 }, c: { u: ['c'], r: 1300, t: now - 1000 } };
  assert.equal(pickSolo('me', far, now), 'c');
  assert.equal(pickSolo('me', { me: { u: ['me'], r: 1000, t: now, m: 'x' } }, now), null);
});

test('fila dupla: só dupla formada puxa; contra dupla formada ou duas pessoas aleatórias', () => {
  const now = 1e6, t = now - 1000;
  const q = { p: { u: ['p', 'p2'], pre: true, r: 1000, t }, s1: { u: ['s1'], r: 980, t }, s2: { u: ['s2'], r: 1030, t }, s3: { u: ['s3'], r: 1500, t } };
  assert.deepEqual(pickDuo('p', q, now), { other: ['s1', 's2'], random: true });
  assert.equal(pickDuo('s1', q, now), null, 'sozinho não puxa');
  q.p3 = { u: ['p3', 'p4'], pre: true, r: 1040, t };
  assert.deepEqual(pickDuo('p', q, now), { other: ['p3'], random: false });
  assert.equal(pickDuo('p', { p: q.p, s1: q.s1 }, now), null, 'uma pessoa só não forma dupla');
});

test('votação: maioria, empate pela semente', () => {
  const opts = ['flash', 'rain', 'pairs', 'gap'];
  assert.equal(tally({ a: { g: 'rain' }, b: { g: 'rain' }, c: { g: 'flash' } }, opts, 1).g, 'rain');
  const t1 = tally({ a: { g: 'rain' }, b: { g: 'flash' } }, opts, 5).g, t2 = tally({ b: { g: 'flash' }, a: { g: 'rain' } }, opts, 5).g;
  assert.equal(t1, t2); assert.ok(['rain', 'flash'].includes(t1));
  assert.ok(opts.includes(tally({}, opts, 3).g));
  assert.equal(tally({ a: { g: 'hack' } }, opts, 3).count.hack, undefined);
});

test('linha do tempo da partida', () => {
  const m = { t0: 1000, pl: { a: {}, b: {} }, j: { a: 1500, b: 2500 } };
  let t = timeline(m);
  assert.equal(t.L, 2500); assert.equal(t.V, 2500 + VOTE_MS); assert.equal(t.P, t.V + COUNT_MS); assert.equal(t.E, t.P + PLAY_MS);
  m.v = { a: { g: 'x', t: 4000 }, b: { g: 'x', t: 5000 } };
  t = timeline(m);
  assert.equal(t.V, 6000, 'todos votaram: termina antes');
  const late = { t0: 1000, pl: { a: {}, b: {} }, j: { a: 1500 } };
  assert.equal(timeline(late).L, 1000 + JOIN_MS, 'quem não entrou não segura a partida');
  assert.equal(phase(late, 1200), 'join');
  assert.equal(phase(m, 5500), 'vote');
  assert.equal(phase(m, 7000), 'count');
  assert.equal(phase(m, t.P + 100), 'play');
  // tempo fixo: terminar antes não encerra; acaba quando o tempo acaba
  assert.equal(phase({ ...m, f: { a: 3, b: 4 } }, t.P + 100), 'play');
  assert.equal(phase({ ...m, f: { a: 3, b: 4 } }, t.E + 10), 'end');
  assert.equal(phase(m, t.E + 60000), 'end');
});

test('placar dos times e robôs', () => {
  const m = { pl: { a: {}, b: {} }, tm: { a: 0, b: 1 }, s: { a: 10, b: 30 }, f: { a: 50 } };
  assert.deepEqual(finalScores(m), { a: 50, b: 30 });
  assert.equal(teams(m).win, 0);
  const d = { pl: { a: {}, b: {} }, tm: { a: 0, b: 0 }, f: { a: 20, b: 20 }, bots: { x: { tm: 1, f: 15, n: 'R', k: 1 }, y: { tm: 1, f: 30, n: 'R', k: 2 } } };
  assert.deepEqual(teams(d).tot, [40, 45]); assert.equal(teams(d).win, 1);
  const f = botFactor(7, 1); assert.ok(f >= 0.75 && f <= 1.2);
  assert.equal(botScore({ a: 100 }, 1, 1), 100);
  assert.ok(botScore({ a: 100 }, 1, 0.1) < 100);
});

test('mensagens prontas: completas, únicas e sem texto livre', () => {
  assert.ok(MSGS.length >= 60);
  assert.equal(new Set(MSGS.map(m => m.k)).size, MSGS.length);
  for (const m of MSGS) { assert.match(m.k, /^[a-z0-9_]{1,24}$/); assert.ok(CATS.some(c => c.id === m.c), m.k); assert.ok(m.en && m.pt); }
  for (const c of CATS) assert.ok(MSGS.filter(m => m.c === c.id).length >= 8, c.id);
  assert.deepEqual(render('play_g', 'rain', () => 'Chuva de palavras'), { en: "Let's play Chuva de palavras!", pt: 'Vamos jogar Chuva de palavras!', emoji: false, m: MSG.play_g });
  for (const k of QUICK_MATCH) assert.ok(MSG[k], k);
});

test('robô joga sozinho: pontos sobem com o tempo, param no fim e são iguais em todo aparelho', () => {
  const P = 1000, E = P + PLAY_MS;
  assert.equal(botPlay(7, 1, 'pairs', 1, P, P), 0);
  const mid = botPlay(7, 1, 'pairs', 1, P, P + PLAY_MS / 2, E), end = botPlay(7, 1, 'pairs', 1, P, E, E);
  assert.ok(mid > 0 && end > mid, `subiu: ${mid} -> ${end}`);
  assert.equal(botPlay(7, 1, 'pairs', 1, P, E + 60000, E), end);
  assert.equal(botPlay(7, 1, 'pairs', 1, P, E, E), end);
  assert.ok(botPlay(7, 1, 'pairs', 1.2, P, E, E) >= botPlay(7, 1, 'pairs', 0.75, P, E, E));
  for (const g of ['rain', 'flash', 'gap', 'build', 'errors', 'ear', 'spell', 'survival']) assert.ok(botPlay(3, 1, g, 1, P, E, E) > 0, g);
});

test('dificuldade do robô: fácil < médio < difícil, padrão médio e partidas antigas iguais', () => {
  assert.equal(botLevel('x'), 'm'); assert.equal(botLevel(undefined), 'm'); assert.equal(botLevel('__proto__'), 'm'); assert.equal(botLevel('d'), 'd');
  for (let s = 1; s < 200; s++) {
    for (const [d, [lo, w]] of Object.entries(BOT_LEVELS)) { const f = botFactor(s, 1, d); assert.ok(f >= lo && f <= lo + w, d); }
    const old = botFactor(s, 1); assert.ok(old >= 0.75 && old <= 1.2);
  }
  // Média de muitas partidas: cada nível faz claramente mais pontos que o anterior.
  const P = 1000, E = P + PLAY_MS, avg = d => { let t = 0; for (let s = 1; s <= 300; s++) t += botPlay(s, 1, 'pairs', botFactor(s, 1, d), P, E, E); return t / 300; };
  const [f, m, d] = ['f', 'm', 'd'].map(avg);
  assert.ok(f < m * 0.8 && m < d * 0.8, `${f} ${m} ${d}`);
  // a dificuldade guardada no robô é a usada na partida
  const base = { seed: 9, t0: 0, pl: { a: { n: 'A' } }, j: { a: 0 }, opts: ['pairs'], v: { a: { g: 'pairs', t: 1 } } };
  const end = 10 * 60 * 1000;
  const sf = withBots({ ...base, bots: { b1: { n: 'R', tm: 1, k: 1, d: 'f' } } }, end).bots.b1.f;
  const sd = withBots({ ...base, bots: { b1: { n: 'R', tm: 1, k: 1, d: 'd' } } }, end).bots.b1.f;
  assert.ok(sd > sf, `${sf} < ${sd}`);
});