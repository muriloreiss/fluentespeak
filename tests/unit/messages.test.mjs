import test from 'node:test';
import assert from 'node:assert/strict';
import { reminderText } from '../../tools/push/messages.mjs';

test('lembrete: sempre diz algo concreto (sequência, revisão ou lição)', () => {
  const D = 1000;
  // Sequência em risco: fala da sequência e do que fazer
  let m = reminderText({ streak: 7, lastDay: D - 1, due: 12, nx: 'No café' }, D);
  assert.match(m.title, /sequência de 7 dias/);
  assert.match(m.body, /Revise 12 frases/);
  m = reminderText({ streak: 3, lastDay: D - 1, due: 0, nx: 'No café' }, D);
  assert.match(m.body, /lição “No café”/);
  // Muitas frases para revisar (dia par) → revisão; dia ímpar com lição → lição
  assert.match(reminderText({ due: 9, nx: 'No café', lastDay: D - 1 }, D).title, /9 frases estão quase esquecidas/);
  assert.match(reminderText({ due: 9, nx: 'No café', lastDay: D - 1 }, D + 1).title, /Próxima lição: No café/);
  // Sumido há dias
  assert.match(reminderText({ nx: 'Família', lastDay: D - 6 }, D).body, /Faz 6 dias/);
  // Nada de mensagem de tutorial
  for (const f of [{}, { nc: 40 }, { due: 1 }, { streak: 2, lastDay: D - 1 }]) {
    const t = reminderText(f, D);
    assert.ok(t.title && t.body, JSON.stringify(f));
    assert.doesNotMatch(t.title + t.body, /Vamos te avisar|tutorial/i);
  }
});
