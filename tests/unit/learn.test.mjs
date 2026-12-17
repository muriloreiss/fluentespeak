import test from 'node:test';
import assert from 'node:assert/strict';
import { twins, whyWrong } from '../../js/core/twins.js';
import { chunks, normalize, words } from '../../js/core/text.js';

const ens = en => twins(en).map(t => t.en);

test('frases gêmeas: erros típicos, sempre diferentes da certa', () => {
  assert.ok(ens('She works in a bank.').includes('She work in a bank.'));
  assert.ok(ens("I didn't go to the party.").includes("I didn't went to the party."));
  assert.ok(ens('I have lived here for two years.').includes('I has lived here for two years.'));
  assert.ok(ens('I have lived here for two years.').includes('I have lived here since two years.'));
  assert.ok(ens("I'm 25 years old.").includes('I have 25 years.'));
  assert.ok(ens('It depends on the weather.').includes('It depends of the weather.'));
  assert.ok(ens('We met on Monday.').includes('We met in Monday.'));
  assert.ok(ens('Let me give you an example.').includes('Let me give you a example.'));
  assert.ok(ens('There are two cats.').includes('There is two cats.'));
  assert.ok(ens('People are friendly here.').includes('People is friendly here.'));
  assert.ok(ens('I agree with you.').includes('I am agree with you.'));
  assert.ok(ens('Many people like coffee.').includes('Much people like coffee.'));
  assert.ok(ens('She is older than me.').some(x => /more older than/.test(x)));
  for (const en of ['She works in a bank.', 'I have lived here for two years.', "I don't know.", 'We went home early.']) {
    for (const t of twins(en)) {
      assert.notEqual(normalize(t.en), normalize(en), en);
      assert.ok(t.why && t.why.length > 10, 'tem explicação');
    }
  }
});

test('frases gêmeas: não inventa erro onde a variação também é certa', () => {
  assert.equal(ens('If it was me, I would go.').some(x => /it were/.test(x)), false, 'if it were também é certo');
  assert.equal(ens('It costs ten dollars.').some(x => /It cost ten/.test(x)), false, 'it cost (passado) também é certo');
  assert.equal(ens('She reads a lot.').some(x => /She read a lot/.test(x)), false);
  // A outra resposta aceita nunca vira alternativa errada.
  assert.equal(twins('I am tired.', ["I'm tired."]).some(t => normalize(t.en) === normalize("I'm tired.")), false);
});

test('por quê do erro: reconhece quando a pessoa escreve exatamente o erro típico', () => {
  assert.match(whyWrong('She work in a bank', 'She works in a bank.'), /-s/);
  assert.match(whyWrong('i didnt went to the party', "I didn't go to the party."), /forma básica/);
  assert.equal(whyWrong('She is a doctor', 'She works in a bank.'), '');
  assert.equal(whyWrong('', 'She works in a bank.'), '');
});

test('frase em partes: 2 a 5 palavras, na ordem, sem perder nada', () => {
  for (const en of ['While I understand your point, I disagree.', 'We regret to inform you that the event has been cancelled.', 'I waited in the queue for an hour.',
    'As soon as I arrived, I called you.', 'Hello there.', 'The number of tourists fell sharply in 2020.']) {
    const cs = chunks(en);
    assert.equal(normalize(cs.join(' ')), normalize(en), en);
    if (words(en).length >= 4) for (const c of cs) { const n = c.split(' ').length; assert.ok(n >= 2 && n <= 6, `${en} → ${c}`); }
  }
  assert.deepEqual(chunks('While I understand your point, I disagree.'), ['While I understand your point', 'I disagree']);
});
