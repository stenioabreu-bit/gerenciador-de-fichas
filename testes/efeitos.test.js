import test from 'node:test';
import assert from 'node:assert/strict';
import { temDesenho } from '../js/aura.js';
import { EFEITOS, desenhosDe, efeitosDe } from '../js/efeitos.js';

test('ignora efeito desconhecido e peça sem efeitos', () => {
  assert.deepEqual(efeitosDe({ efeitos: ['lixo', 'cego'] }), [['cego', 'Cego']]);
  assert.deepEqual([efeitosDe({}), desenhosDe({ efeitos: ['lixo'] })], [[], []]);
});

test('no token cabem três desenhos, os mais visíveis; morto não tem nenhum', () => {
  assert.deepEqual(desenhosDe({ efeitos: ['surdo', 'lento', 'voando', 'queimando'] }), ['queimando', 'voando', 'surdo']);
  assert.deepEqual(desenhosDe({ efeitos: ['queimando', 'morto'] }), []);
});

test('todo efeito tem o seu desenho', () => {
  assert.deepEqual(Object.keys(EFEITOS).filter((id) => id !== 'morto' && !temDesenho(id)), []);
});
