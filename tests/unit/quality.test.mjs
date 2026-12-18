// Qualidade do conteúdo e dos textos da IA: resposta certa não pode ser "a maior" e o nível do texto tem que bater.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { grade, fits, longestGiveaway } from '../../js/core/readability.js';

const load = f => JSON.parse(fs.readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
function questions(o, out = []) {
  if (Array.isArray(o)) o.forEach(x => questions(x, out));
  else if (o && typeof o === 'object') {
    if (Array.isArray(o.o) && Number.isInteger(o.a)) out.push({ options: o.o, answer: o.a });
    Object.values(o).forEach(x => questions(x, out));
  }
  return out;
}

test('perguntas prontas: a resposta certa quase nunca é a opção claramente maior', () => {
  for (const f of ['readings.json', 'listening.json']) {
    const qs = questions(load(f));
    assert.ok(qs.length > 100, f);
    const n = longestGiveaway(qs);
    assert.ok(n / qs.length < 0.1, `${f}: ${n} de ${qs.length}`);
  }
});

test('nível do texto: texto difícil não passa como A2, texto simples passa', () => {
  const hard = 'Welcome back, gastronomes and curious minds. Today, we are dissecting something far more profound than mere sustenance. Food is not merely fuel; it is a gastronomic palimpsest, a layered archive of human history, migration, and identity.';
  const easy = 'Hello and welcome! Today I want to talk about food. I love food from many countries. When I was a child, my grandmother made bread every Sunday. The kitchen smelled very good.';
  assert.equal(fits(hard, 'A2').ok, false);
  assert.equal(fits(easy, 'A2').ok, true);
  assert.equal(fits(hard, 'C2').ok, true);
  assert.ok(grade(hard).grade > grade(easy).grade + 5);
  assert.equal(grade('').grade, 0);
});

test('perguntas da IA: detecta quando a certa é sempre a maior', () => {
  const qs = [
    { options: ['A long and very detailed correct answer', 'No', 'Yes'], answer: 0 },
    { options: ['Short', 'The correct one is much much longer here', 'Tiny'], answer: 1 },
    { options: ['Same size A', 'Same size B', 'Same size C'], answer: 2 }
  ];
  assert.equal(longestGiveaway(qs), 2);
});
