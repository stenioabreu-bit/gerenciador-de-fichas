import test from 'node:test';
import assert from 'node:assert/strict';
import { EFEITOS, auraDe, efeitosDe } from '../js/efeitos.js';

test('ignora efeito desconhecido e peça sem efeitos', () => {
  assert.deepEqual(efeitosDe({ efeitos: ['lixo', 'cego'] }), [['cego', 'Cego']]);
  assert.deepEqual([efeitosDe({}), auraDe({}), auraDe({ efeitos: ['lixo'] })], [[], null, null]);
});

test('o efeito mais visível manda no token, e morto tem visual próprio', () => {
  assert.deepEqual(auraDe({ efeitos: ['caido', 'queimando'] }), { cores: [EFEITOS.queimando[2], EFEITOS.caido[2]], movimento: 'chama' });
  assert.deepEqual(auraDe({ efeitos: ['surdo'] }), { cores: [EFEITOS.surdo[2], EFEITOS.surdo[2]], movimento: 'pulsa' });
  assert.equal(auraDe({ efeitos: ['queimando', 'morto'] }), null);
});
