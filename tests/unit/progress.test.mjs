// Progresso das áreas: estrelas por acertos e o próximo item recomendado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { starsByScore, nextItem } from '../../js/ui/progress.js';

test('estrelas por acertos', () => {
  assert.equal(starsByScore(3, 3), 3);
  assert.equal(starsByScore(2, 3), 2);
  assert.equal(starsByScore(1, 3), 1);
  assert.equal(starsByScore(0, 3), 1, 'fez, mas errou tudo: 1 estrela');
  assert.equal(starsByScore(0, 0), 3, 'sem perguntas conta como completo');
});

test('próximo recomendado: nível da pessoa, depois acima, depois abaixo', () => {
  const it = (id, level, stars = 0) => ({ id, level, stars });
  const items = [it('a', 'A1'), it('b', 'B1', 2), it('c', 'B1'), it('d', 'B2'), it('e', 'A2')];
  assert.equal(nextItem(items, 'B1').id, 'c');
  items[2].stars = 1;
  assert.equal(nextItem(items, 'B1').id, 'd', 'nível feito: vai para o de cima');
  items[3].stars = 3;
  assert.equal(nextItem(items, 'B1').id, 'e', 'acima feito: volta para o de baixo mais próximo');
  items.forEach(x => { x.stars = 3; });
  assert.equal(nextItem(items, 'B1'), null);
});
