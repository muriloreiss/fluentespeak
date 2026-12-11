import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, mergeStates, sanitize } from '../../js/core/store.js';
import { liveFriends, addFriendTo, dropFriendFrom, nameTokens, searchKey, nameMatches, normName, looksLikeCode } from '../../js/core/social.js';

test('amigos antigos (sem histórico) continuam amigos depois da atualização', () => {
  const old = defaultState(1000);
  delete old.social.fat; delete old.social.rm; delete old.social.sent; delete old.social.told; delete old.social.findable;
  old.social.friends = ['uA', 'uB'];
  old.xp.total = 500;
  const s = sanitize(old);
  assert.deepEqual(s.social.friends, ['uA', 'uB']);
  assert.equal(s.xp.total, 500);
  assert.equal(s.social.findable, true);
});

test('remover num aparelho não ressuscita o amigo ao juntar com o outro aparelho', () => {
  const a = defaultState(1000), b = defaultState(1000);
  a.social.friends = ['uA', 'uB']; b.social.friends = ['uA', 'uB'];
  dropFriendFrom(a.social, 'uA', 5000);
  a.updated = 6000; b.updated = 7000;
  const m = mergeStates(a, b);
  assert.deepEqual(m.social.friends, ['uB']);
  // E adicionar de novo depois vale.
  addFriendTo(m.social, 'uA', 9000);
  const m2 = mergeStates(m, b);
  assert.ok(m2.social.friends.includes('uA'));
});

test('amigo adicionado num aparelho aparece no outro e o pedido enviado some', () => {
  const a = defaultState(1000), b = defaultState(1000);
  b.social.sent.uC = 2000;
  addFriendTo(a.social, 'uC', 3000);
  const m = mergeStates(a, b);
  assert.ok(m.social.friends.includes('uC'));
  assert.equal(m.social.sent.uC, undefined);
  assert.deepEqual(liveFriends(m.social), m.social.friends);
});

test('busca pelo nome: sem acento, por qualquer palavra, começo da palavra', () => {
  assert.equal(normName('  João   Conceição '), 'joao conceicao');
  const t = nameTokens('Murilo Reis');
  for (const x of ['mu', 'mur', 'murilo', 're', 'reis']) assert.ok(t.includes(x), x);
  assert.ok(!t.includes('m'));
  assert.equal(searchKey('mu reis'), 'reis');
  assert.equal(searchKey('a'), '');
  assert.ok(nameMatches('Murilo Reis', 'mur re'));
  assert.ok(nameMatches('Conceição Silva', 'conceicao'));
  assert.ok(!nameMatches('Murilo Reis', 'ana'));
  assert.ok(looksLikeCode('k7p2qx') && looksLikeCode('BIA222') && !looksLikeCode('ana souza') && !looksLikeCode('abc'));
});
