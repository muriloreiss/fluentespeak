// Jogos: fases liberadas, estrelas, desafio do dia e juntar o progresso de dois aparelhos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, N_LV, unlocked, totalStars, allStars, maxStars, daily, starsAt } from '../../js/games/list.js';
import { defaultState, sanitize, mergeStates } from '../../js/core/store.js';

const st = stars => ({ stats: { gameStars: stars, gameDays: {} } });

test('fase 1 sempre liberada; cada estrela libera a próxima; não passa da última', () => {
  assert.equal(unlocked(st({}), 'rain'), 1);
  assert.equal(unlocked(st({ 'rain:1': 1 }), 'rain'), 2);
  assert.equal(unlocked(st({ 'rain:1': 3, 'rain:2': 1, 'rain:4': 3 }), 'rain'), 3, 'fase 3 ainda sem estrela segura o resto');
  const all = {}; for (let n = 1; n <= N_LV; n++) all[`rain:${n}`] = 2;
  assert.equal(unlocked(st(all), 'rain'), N_LV);
  assert.equal(totalStars(st(all), 'rain'), N_LV * 2);
  assert.equal(unlocked(st({ 'survival:1': 3 }), 'survival'), 1, 'jogo sem fases fica na fase 1');
});

test('contagem total de estrelas', () => {
  assert.equal(maxStars(), GAMES.reduce((t, g) => t + g.lv * 3, 0));
  assert.equal(allStars(st({ 'rain:1': 3, 'flash:2': 1, 'survival:1': 2 })), 6);
  assert.equal(starsAt(st({}), 'rain', 1), 0);
});

test('desafio do dia: muda a cada dia, fase entre 3 e 12, marca feito', () => {
  const s = st({});
  const ids = new Set();
  for (let d = 20000; d < 20009; d++) { const x = daily(s, d); ids.add(x.g.id); assert.ok(x.n >= 3 && x.n <= N_LV); assert.ok(x.g.lv > 1); }
  assert.ok(ids.size >= 8, 'o jogo do dia deveria variar');
  s.stats.gameDays = { 20001: 2 };
  assert.equal(daily(s, 20001).done, true);
  assert.equal(daily(s, 20001).stars, 2);
  assert.equal(daily(s, 20002).done, false);
});

test('estrelas sobrevivem a juntar dois aparelhos (vale a maior)', () => {
  const a = defaultState(1); a.profile.onboarded = true; a.updated = 10;
  a.stats.gameStars = { 'rain:1': 3, 'rain:2': 1 }; a.stats.gameDays = { 20000: 1 };
  const b = defaultState(1); b.profile.onboarded = true; b.updated = 20;
  b.stats.gameStars = { 'rain:1': 1, 'flash:1': 2 }; b.stats.gameDays = { 20001: 3 };
  const m = mergeStates(a, b);
  assert.deepEqual(m.stats.gameStars, { 'rain:1': 3, 'rain:2': 1, 'flash:1': 2 });
  assert.deepEqual(m.stats.gameDays, { 20000: 1, 20001: 3 });
});

test('dados estranhos de jogos são limpos', () => {
  const s = defaultState(1);
  s.stats.gameStars = { 'rain:1': 9, 'x:abc': 2, 'flash:2': -1, 'pairs:3': 'oi' };
  const c = sanitize(s);
  assert.deepEqual(c.stats.gameStars, { 'rain:1': 3 });
});

test('desafio do dia sem áudio para quem marcou "não consigo ouvir"', () => {
  const s = { settings: { noAudio: true }, stats: { gameStars: {}, gameDays: {} } };
  for (let d = 0; d < 60; d++) assert.ok(!daily(s, d).g.audio, 'desafio com áudio no dia ' + d);
  const ids = new Set(); for (let d = 0; d < 60; d++) ids.add(daily({ stats: {} }, d).g.id);
  assert.ok(ids.has('dictation') || ids.has('ear') || ids.has('spell'), 'sem a opção, os jogos de áudio continuam no rodízio');
});
