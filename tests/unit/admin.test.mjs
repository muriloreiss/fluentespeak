import test from 'node:test';
import assert from 'node:assert/strict';
import { userRow, summarize, withDays, toCSV, lastDay } from '../../js/core/admin.js';
import { defaultState } from '../../js/core/store.js';
import { DAY_MS } from '../../js/core/util.js';

const D = 20000;
const mk = (name, secs, extra = {}) => {
  const s = defaultState(D * DAY_MS - 40 * DAY_MS);
  s.profile.name = name;
  s.stats.secs = secs;
  return Object.assign(s, extra);
};

test('painel: linhas e totais das contas', () => {
  const a = mk('Ana', { [D]: 600, [D - 3]: 300 }, { xp: { total: 450, days: { [D]: 50 } } });
  a.profile.placed = 'A2';
  const b = mk('Bia', { [D - 10]: 1200 });
  b.exams = [{ day: D - 10, level: 'B1' }];
  const c = mk('', {});
  const rows = [
    withDays(userRow({ id: 'a', email: 'a@x', data: a }, D), a),
    withDays(userRow({ id: 'b', email: 'b@x', data: b }, D), b),
    withDays(userRow({ id: 'c', email: 'c@x', data: c, updated: (D - 2) * DAY_MS + 12 * 3600000 }, D), c)
  ];
  assert.equal(rows[0].name, 'Ana');
  assert.equal(rows[2].name, 'Sem nome');
  assert.equal(rows[0].last, D);
  assert.equal(rows[0].secs7, 900);
  assert.equal(rows[1].secs7, 0);
  const S = summarize(rows, D);
  assert.equal(S.total, 3);
  assert.equal(S.today, 1);
  assert.equal(S.week, 2); // Ana (hoje) e a conta sem estudo, que gravou há 2 dias
  assert.equal(S.month, 3);
  assert.equal(S.levels.A2, 1);
  assert.equal(S.levels.B1, 1);
  assert.equal(S.levels['—'], 1);
  assert.equal(S.min7, 15);
  assert.equal(S.daily.length, 14);
  assert.equal(S.daily[13].n, 1);
  assert.equal(S.daily[10].n, 1);
  assert.equal(S.retention, 67);
});

test('painel: conta vazia ou estragada não quebra', () => {
  const r = userRow({ id: 'z', data: null }, D);
  assert.equal(r.xp, 0);
  assert.equal(lastDay({}, null), null);
  const S = summarize([withDays(r, null)], D);
  assert.equal(S.total, 1);
  assert.equal(S.avg7, 0);
});

test('painel: planilha CSV com aspas e ponto e vírgula', () => {
  const s = mk('Ana; "A"', { [D]: 60 });
  const csv = toCSV([userRow({ id: 'a', email: 'a@x', data: s }, D)]);
  assert.ok(csv.startsWith('﻿Nome;E-mail'));
  assert.ok(csv.includes('"Ana; ""A"""'));
});
