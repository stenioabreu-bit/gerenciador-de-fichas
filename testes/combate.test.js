import test from 'node:test';
import assert from 'node:assert/strict';
import { lerPv, naOrdem, novoPv, passarVez } from '../js/combate.js';
import { alterarPv } from '../js/regras.js';

const pecas = [
  { id: 'a', nome: 'Goblin', iniciativa: 12 },
  { id: 'b', nome: 'Lia', iniciativa: 19 },
  { id: 'c', nome: 'Baú' },
  { id: 'd', nome: 'Arqueiro', iniciativa: 12 },
  { id: 'e', nome: 'Fora', iniciativa: null },
];

test('maior iniciativa primeiro; empate vai pelo nome e quem não rolou fica fora', () => {
  assert.deepEqual(naOrdem(pecas).map((p) => p.id), ['b', 'd', 'a']);
});

test('a vez passa, vira a rodada e volta', () => {
  const ordem = naOrdem(pecas);
  const passar = (rodada, vez, passo = 1) => Object.values(passarVez(ordem, { rodada, vez }, passo));
  assert.deepEqual(passar(1, 'b'), [1, 'd']);
  assert.deepEqual(passar(1, 'a'), [2, 'b']);
  assert.deepEqual(passar(2, 'b', -1), [1, 'a']);
  assert.deepEqual(passar(1, 'b', -1), [1, 'b']);
  assert.deepEqual(passar(3, 'sumiu'), [3, 'b']);
  assert.deepEqual(passarVez([], { rodada: 2, vez: 'b' }, 1), { rodada: 2, vez: null });
});

test('PV digitado na lista', () => {
  assert.deepEqual(['-5', '−5', '+ 3', '12', '7/20'].map(lerPv), [{ quanto: -5 }, { quanto: -5 }, { quanto: 3 }, { pv: 12 }, { pv: 7, maximo: 20 }]);
  assert.deepEqual(['', 'abc', '-5/10', '1d6'].map(lerPv), [null, null, null, null]);
});

test('peça sem ficha: o primeiro valor vira o total e os PV ficam entre zero e ele', () => {
  assert.deepEqual(novoPv({}, { pv: 7 }), { pv: 7, pvMaximo: 7 });
  assert.equal(novoPv({}, { quanto: -5 }), null);
  assert.deepEqual(novoPv({ pv: 7, pvMaximo: 7 }, { quanto: -10 }), { pv: 0, pvMaximo: 7 });
  assert.deepEqual(novoPv({ pv: 3, pvMaximo: 7 }, { quanto: 10 }), { pv: 7, pvMaximo: 7 });
  assert.deepEqual(novoPv({ pv: 3, pvMaximo: 7 }, { pv: 9, maximo: 20 }), { pv: 9, pvMaximo: 20 });
});

test('na ficha, o dano gasta primeiro os PV temporários', () => {
  const ficha = { pv: 10, pvTemporario: 4 };
  assert.deepEqual(alterarPv(ficha, { pvMaximo: 12 }, -6), { pv: 8, pvTemporario: 0, mortes: { sucessos: 0, falhas: 0 } });
  assert.deepEqual(alterarPv(ficha, { pvMaximo: 12 }, -50), { pv: 0, pvTemporario: 0 });
  assert.equal(alterarPv(ficha, { pvMaximo: 12 }, 9).pv, 12);
});
