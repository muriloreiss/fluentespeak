import test from 'node:test';
import assert from 'node:assert/strict';
import { badName, safeName } from '../../js/core/names.js';

test('nomes ofensivos são barrados (português, inglês, disfarçados)', () => {
  for (const n of ['vc é idiota', 'eu kkk vc é idiota', 'IDIOTA', '1d10t4', 'i d i o t a', 'idiooota', 'Burro', 'porra', 'PORRAAA', 'fdp', 'Filho da puta',
    'caralhoooo', 'Fuck you', 'bitch', 'otário', 'imbecil', 'kkk', 'merda', 'arrombado', 'Vai se foder', 'vtnc', 'Hitler', 'retardado', 'estúpido',
    'stupid', 'f u c k', 'sh1t', 'puta', 'Cuzão', 'viado', 'babaca', 'vagabunda', 'nazista', 'ass', 'p0rra']) {
    assert.ok(badName(n), `deveria barrar: ${n}`);
  }
});

test('nomes normais passam (sem falso positivo)', () => {
  for (const n of ['Maria', 'Murilo Reis', 'Lídio Tavares', 'Tamer Dias', 'Nigel', 'Ana2010', 'Cunha', 'Assis', 'Cássio', 'Lucas', 'Kauã', 'Nazira', 'Nazaré',
    'Pietro', 'Putin', 'Bianca', 'Fodor', 'João e Maria', 'A. B. Souza', 'Kkkkk', 'Ás do inglês', 'Caraíbas', 'Morón', 'Estudante', 'Jogador', 'Bia', 'Ana',
    'Mercedes', 'Cuca', 'Dumbo', 'Shirley', 'Scott', 'Pusinha', 'Bruna', 'Bruno Silva']) {
    assert.ok(!badName(n), `não deveria barrar: ${n}`);
  }
  assert.equal(safeName('vc é idiota'), 'Jogador');
  assert.equal(safeName('Maria'), 'Maria');
  assert.equal(safeName('', 'Amigo'), 'Amigo');
});
