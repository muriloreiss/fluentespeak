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

import { ALERT_TEXT, alertUrl, weeklyText, dangerZone, leagueText } from '../../tools/push/messages.mjs';
import { zones } from '../../tools/push/league.mjs';
import { ALERT_KINDS } from '../../js/alerts.js';

test('todo tipo de aviso de amigo tem texto no robô', () => {
  for (const k of ALERT_KINDS) { const [t, b] = ALERT_TEXT[k]('Ana', 'x'); assert.ok(t && b, k); }
  assert.deepEqual(ALERT_TEXT.msg('Ana', 'Wanna play? (Bora jogar?)'), ['Ana', 'Wanna play? (Bora jogar?)']);
  assert.equal(alertUrl('chal'), '#/social');
  assert.equal(alertUrl('req'), '#/friends');
  // Convite recente abre a sala (ou a dupla); antigo ou mensagem abre a conversa com quem chamou.
  assert.equal(alertUrl('inv', 'm:c1abc', 'u9', 2), '#/match/c1abc');
  assert.equal(alertUrl('inv', 'd:u9', 'u9', 2), '#/play/duo/u9');
  assert.equal(alertUrl('inv', 'm:c1abc', 'u9', 30), '#/chat/u9');
  assert.equal(alertUrl('msg', 'Hi!', 'u9'), '#/chat/u9');
  assert.equal(alertUrl('inv', 'm:<script>', 'u9', 1), '#/chat/u9');
  assert.match(ALERT_TEXT.inv('Ana', 'm:c1', 30)[1], /chamar de volta/);
  assert.match(ALERT_TEXT.inv('Ana', 'd:u9', 1)[0], /dupla/);
});

test('resumo da semana', () => {
  assert.match(weeklyText({ streak: 5 }, { week: 'w1', weekXP: 340 }, 'w1').title, /340 XP/);
  assert.match(weeklyText({ streak: 5 }, { week: 'w1', weekXP: 340 }, 'w1').body, /5 dias/);
  assert.match(weeklyText({}, { week: 'w0', weekXP: 340 }, 'w1').body, /Semana nova/);
});

test('zona de queda da liga: só quem pode cair, com o XP que falta', () => {
  const league = {}; const xp = {};
  for (let i = 0; i < 10; i++) { league['u' + i] = { grp: 'g', week: 'w1', tier: 1 }; xp['u' + i] = 100 - i * 10; }
  league.u9.tier = 0; // na primeira liga ninguém cai
  league.x = { grp: 'h', week: 'w0', tier: 2 }; // semana velha
  const d = dangerZone(league, u => xp[u] || 0, 'w1', zones);
  assert.deepEqual(Object.keys(d), ['u8']);
  assert.equal(d.u8.need, 11); // 30 XP do 8º (a salvo) - 20 + 1
  assert.match(leagueText(d.u8).body, /9º de 10/);
});
