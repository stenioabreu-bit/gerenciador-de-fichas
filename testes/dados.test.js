import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretar, sugerir } from '../js/comandos.js';
import { rolar } from '../js/dados.js';
import { calcular, normalizarFicha, rolagensDaFicha } from '../js/regras.js';

/** Rola tirando os valores da lista, em ordem. */
const com = (expressao, ...valores) => {
  const r = rolar(expressao, { sorteio: () => valores.shift() });
  return r && [r.total, r.detalhe];
};

test('contas com dados', () => {
  assert.deepEqual(com('3d20+4', 14, 3, 9), [30, '[14, 3, 9] + 4']);
  assert.deepEqual(com('1d8 + 1d6 − 2', 5, 4), [7, '[5] + [4] − 2']);
  assert.deepEqual(com('(1d8+2)*3', 4), [18, '([4] + 2) × 3']);
  assert.deepEqual(com('8d6/2', 1, 1, 1, 1, 1, 1, 1, 2), [4, '[1, 1, 1, 1, 1, 1, 1, 2] ÷ 2']); // arredonda para baixo
  assert.deepEqual(com('d+5', 11), [16, '[11] + 5']);
  assert.deepEqual(com('-1d4+10', 3), [7, '−[3] + 10']);
  assert.ok(rolar('d%').total <= 100);
});

test('manter, descartar, vantagem, explodir e refazer', () => {
  assert.deepEqual(com('4d6k3', 2, 6, 1, 5), [13, '[2, 6, ~1~, 5]']);
  assert.deepEqual(com('4d6d1', 2, 6, 1, 5), [13, '[2, 6, ~1~, 5]']);
  assert.deepEqual(com('2d20kl1', 15, 4), [4, '[~15~, 4]']);
  assert.deepEqual(com('5d10dh2', 1, 9, 3, 10, 2), [6, '[1, ~9~, 3, ~10~, 2]']);
  assert.deepEqual(com('d20adv+5', 7, 18), [23, '[~7~, 18] + 5']);
  assert.deepEqual(com('d20 dis', 7, 18), [7, '[7, ~18~]']);
  assert.deepEqual(com('2d6!', 6, 6, 2, 3), [17, '[6, 2, 6, 3]']);
  assert.deepEqual(com('2d6ro<=2', 1, 5, 2), [7, '[~1~, 2, 5]']);
  assert.deepEqual(com('1d8+1', 3, 4), [4, '[3] + 1']);
  assert.equal(rolar('1d8+3', { critico: true, sorteio: () => 4 }).total, 11);
});

test('dados que explodem ou refazem sempre não travam', () => {
  assert.ok(rolar('d6!>=1').total >= 100);
  assert.ok(rolar('d6r<=6'));
});

test('natural só quando um único d20 conta', () => {
  const natural = (e, v) => rolar(e, { sorteio: () => v }).natural;
  assert.deepEqual([natural('1d20+5', 20), natural('d20adv', 1), natural('2d20', 20), natural('1d6', 6)], [20, 1, null, null]);
});

test('notação inválida', () => {
  for (const ruim of ['', 'abc', '999d6', '0d6', '1d1', '2d6+', '1d20 3', '1d20+5 3', '(1d6', '1d6/0', 'd6;alert(1)', '4d6k0']) assert.equal(rolar(ruim), null, ruim);
  for (let i = 0; i < 500; i++) assert.ok(rolar('d20').total >= 1 && rolar('d20').total <= 20);
});

const ficha = normalizarFicha({ atributos: { dex: 16, int: 14 }, pericias: { stealth: 1 }, salvaguardas: ['dex'], ataques: [{ nome: 'Adaga', atributo: 'dex', proficiente: true, dano: '1d4' }] });
const rolagens = rolagensDaFicha(ficha, calcular(ficha, { classes: [], racas: [] }));
const ler = (texto, lista = rolagens) => {
  const r = interpretar(texto, lista);
  return r.erro ?? [r.titulo, r.expressao, r.vezes, r.secreta];
};

test('comandos de dados', () => {
  assert.deepEqual(ler('/1d20'), ['1d20', '1d20', 1, false]);
  assert.deepEqual(ler('/d 1d20+5'), ['1d20+5', '1d20+5', 1, false]);
  assert.deepEqual(ler('/dados 2d6'), ['2d6', '2d6', 1, false]);
  assert.deepEqual(ler('/d'), ['1d20', '1d20', 1, false]);
  assert.deepEqual(ler('/d20'), ['d20', 'd20', 1, false]);
  assert.deepEqual(ler('/dh 1d20'), ['1d20', '1d20', 1, true]);
  assert.deepEqual(ler('/d20 vantagem'), ['d20 adv', 'd20 adv', 1, false]);
  assert.deepEqual(ler('/6#4d6k3'), ['6× 4d6k3', '4d6k3', 6, false]);
  assert.deepEqual(ler('/2d6 + 3 bola de fogo'), ['bola de fogo (2d6 + 3)', '2d6 + 3', 1, false]);
  assert.deepEqual(ler('/1d20+5 3 goblins'), ['3 goblins (1d20+5)', '1d20+5', 1, false]);
  for (const t of ['/1d20 # ataque', '/1d20 // ataque', '/1d20 [ataque]']) assert.deepEqual(ler(t), ['ataque (1d20)', '1d20', 1, false], t);
});

test('comandos pela ficha', () => {
  assert.deepEqual(ler('/furtividade'), ['Furtividade (+5)', '1d20+5', 1, false]);
  assert.deepEqual(ler('/furt adv +1d4'), ['Furtividade (+5+1d4) com vantagem', '1d20adv+5+1d4', 1, false]);
  assert.deepEqual(ler('/dh furtividade desvantagem'), ['Furtividade (+5) com desvantagem', '1d20dis+5', 1, true]);
  assert.deepEqual(ler('/iniciativa+2'), ['Iniciativa (+3+2)', '1d20+3+2', 1, false]);
  assert.deepEqual(ler('/força'), ['Força (+0)', '1d20', 1, false]);
  assert.deepEqual(ler('/des'), ['Destreza (+3)', '1d20+3', 1, false]);
  assert.deepEqual(ler('/int'), ['Inteligência (+2)', '1d20+2', 1, false]);
  assert.deepEqual(ler('/resistência destreza'), ['Resistência de Destreza (+5)', '1d20+5', 1, false]);
  assert.deepEqual(ler('/ataque adaga'), ['Ataque com Adaga (+5)', '1d20+5', 1, false]);
  assert.deepEqual(ler('/dano adaga'), ['Dano de Adaga (1d4+3)', '1d4+3', 1, false]);
});

test('comandos que não dá para entender', () => {
  assert.match(ler('/per'), /^Qual delas\? Percepção, Persuasão\.$/);
  assert.match(ler('/banana'), /Não entendi/);
  assert.match(ler('/furtividade', []), /abra uma ficha/);
  assert.match(ler('/50#d20'), /1 a 20/);
  for (const t of ['/', '/ ', '/2', '/???', '/dh', '/#']) assert.ok(ler(t), t);
});

test('sugestões enquanto digita', () => {
  assert.deepEqual(sugerir('oi', rolagens), []);
  assert.ok(sugerir('/', rolagens).length > 3);
  assert.deepEqual(sugerir('/dh fur', rolagens), [['/dh furtividade', '+5']]);
  assert.deepEqual(sugerir('/1d20', rolagens), []);
  for (const [comando] of sugerir('/ad', rolagens)) assert.ok(Array.isArray(ler(comando)), comando);
  // tudo que é sugerido, e todos os exemplos, funcionam
  for (const [comando] of [...sugerir('/', rolagens), ...rolagens.map((r) => [`/${r.nome.toLowerCase()}`])]) assert.ok(Array.isArray(ler(comando)), comando);
});
