import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, sanitize, mergeStates } from '../../js/core/store.js';

const base = (o = {}) => ({ ...defaultState(1000), profile: { ...defaultState().profile, onboarded: true }, ...o });

test('palavras salvas: validadas e juntadas entre aparelhos (nada some)', () => {
  const s = sanitize(base({ saved: [{ id: 'sv:abc', en: 'cat', pt: 'gato', t: 1 }, { id: 'xx', en: 'bad' }, { id: 'sv:abc', en: 'cat', pt: 'gato', t: 1 }, null] }));
  assert.equal(s.saved.length, 1);
  const a = base({ updated: 5, saved: [{ id: 'sv:a', en: 'dog', pt: 'cachorro', t: 1 }] });
  const b = base({ updated: 9, saved: [{ id: 'sv:b', en: 'bird', pt: 'pássaro', t: 2 }] });
  const m = mergeStates(a, b);
  assert.deepEqual(m.saved.map(x => x.id).sort(), ['sv:a', 'sv:b']);
});

test('meus erros: junta pelo erro mais recente e guarda quando foi resolvido', () => {
  const a = base({ updated: 5, miss: { x: { n: 2, d: 100, ok: 1, fx: 0 }, y: { n: 1, d: 50, ok: 2, fx: 60 } } });
  const b = base({ updated: 9, miss: { x: { n: 1, d: 200, ok: 0, fx: 0 }, z: { n: 1, d: 10, ok: 0, fx: 0 } } });
  const m = mergeStates(a, b);
  assert.deepEqual(m.miss.x, { n: 2, d: 200, ok: 0, fx: 0 });
  assert.equal(m.miss.y.fx, 60);
  assert.ok(m.miss.z);
  assert.deepEqual(sanitize(base({ miss: { q: 'lixo', w: { d: 'x' } } })).miss, {});
});

test('diário do dia: junta pelo maior valor de cada coisa', () => {
  const a = base({ updated: 5, hist: { 10: { lessons: 2, games: 1 }, 11: { reviews: 3 } } });
  const b = base({ updated: 9, hist: { 10: { lessons: 1, games: 4, mp: 2 } } });
  const m = mergeStates(a, b);
  assert.deepEqual(m.hist[10], { lessons: 2, games: 4, mp: 2 });
  assert.deepEqual(m.hist[11], { reviews: 3 });
  assert.deepEqual(sanitize(base({ hist: { abc: { x: 1 }, 12: { lessons: -1, ok: 2, 'Bad Key': 3 } } })).hist, { 12: { ok: 2 } });
});

test('partidas online recompensadas não se perdem', () => {
  const a = base({ updated: 5, stats: { ...defaultState().stats, mpDone: { m1: 'w' } } });
  const b = base({ updated: 9, stats: { ...defaultState().stats, mpDone: { m2: 'l', bad: 'x' } } });
  assert.deepEqual(mergeStates(a, b).stats.mpDone, { m1: 'w', m2: 'l' });
});
