import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../tools/push/league.mjs';
import * as A from '../../js/core/league.js';
import { weekId as appWeekId } from '../../js/core/social.js';

test('app e robô usam as mesmas zonas, semanas e nomes de liga', () => {
  for (let n = 0; n <= 25; n++) assert.deepEqual(A.zones(n), R.zones(n), 'n=' + n);
  for (let d = 20400; d < 20420; d++) assert.equal(R.weekId(d), appWeekId(d));
  assert.deepEqual(A.TIERS, R.TIERS);
  const p = { week: 'w2', weekXP: 50, pweek: 'w1', pweekXP: 30 };
  assert.equal(A.xpIn(p, 'w2'), 50); assert.equal(R.xpIn(p, 'w1'), 30); assert.equal(R.xpIn(p, 'w0'), 0);
});

test('grupo de até 20 por liga; só entra quem está nas ligas e ganhou XP', () => {
  const prof = {};
  for (let i = 0; i < 45; i++) prof['u' + String(i).padStart(2, '0')] = { lg: 1, week: 'w9', weekXP: 10 + i };
  prof.off = { lg: 0, week: 'w9', weekXP: 99 };
  prof.zero = { lg: 1, week: 'w9', weekXP: 0 };
  prof.old = { lg: 1, week: 'w8', weekXP: 99 };
  const league = { u44: { tier: 2 } };
  const ch = R.assign(league, prof, 'w9');
  assert.ok(!ch.off && !ch.zero && !ch.old);
  const sizes = {};
  for (const L of Object.values(ch)) sizes[L.grp] = (sizes[L.grp] || 0) + 1;
  assert.deepEqual(sizes, { 'w9-0-0': 20, 'w9-0-1': 20, 'w9-0-2': 4, 'w9-2-0': 1 });
  // Rodar de novo não muda ninguém de grupo.
  Object.assign(league, ch);
  assert.deepEqual(R.assign(league, prof, 'w9'), {});
  // Quem sai das ligas deixa o grupo.
  prof.u03.lg = 0;
  const ch2 = R.assign(league, prof, 'w9');
  assert.deepEqual(Object.keys(ch2), ['u03']);
  assert.equal(ch2.u03.grp, '');
});

test('fim da semana: primeiros sobem, últimos descem, ninguém passa dos limites', () => {
  const prof = {}, league = {};
  for (let i = 0; i < 10; i++) {
    const u = 'p' + i;
    prof[u] = { lg: 1, week: 'w10', weekXP: 5, pweek: 'w9', pweekXP: 100 - i * 10 };
    league[u] = { tier: i === 0 ? 4 : 1, grp: 'w9-1-0', week: 'w9' };
  }
  const ch = R.rollover(league, prof, 'w10');
  assert.equal(Object.keys(ch).length, 10);
  assert.equal(ch.p0.lastMove, 'stay'); assert.equal(ch.p0.tier, 4); // já está na última liga
  assert.equal(ch.p1.lastMove, 'up'); assert.equal(ch.p1.tier, 2);
  assert.equal(ch.p5.lastMove, 'stay');
  assert.equal(ch.p8.lastMove, 'down'); assert.equal(ch.p9.tier, 0);
  assert.equal(ch.p9.lastPos, 10); assert.equal(ch.p9.lastN, 10);
  assert.ok(Object.values(ch).every(L => L.grp === '' && L.lastWeek === 'w9'));
  // Semana atual não é fechada.
  assert.deepEqual(R.rollover({ a: { tier: 1, grp: 'w10-1-0', week: 'w10' } }, prof, 'w10'), {});
});
