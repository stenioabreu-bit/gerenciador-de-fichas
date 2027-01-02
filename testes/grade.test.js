import test from 'node:test';
import assert from 'node:assert/strict';
import { ajustarTamanho, casaLivre, distancia, encaixar, gradeInicial, iniciais, nomeLivre } from '../js/grade.js';

const cena = { largura: 1000, altura: 500, grade: { tamanho: 100, x: 0, y: 0 } };

test('peça encaixa na casa mais próxima', () => {
  assert.deepEqual(encaixar(cena, 149, 151), { x: 1, y: 2 });
  assert.deepEqual(encaixar({ ...cena, grade: { tamanho: 100, x: 30, y: -20 } }, 135, 80), { x: 1, y: 1 });
  assert.deepEqual(encaixar(cena, 160, 40, 0.5), { x: 1.5, y: 0.5 });
});

test('tamanho de meia em meia casa', () => {
  assert.deepEqual([0.1, 0.7, 1.2, 1.3, 3.8, 99].map(ajustarTamanho), [0.5, 0.5, 1, 1.5, 4, 10]);
  assert.deepEqual(encaixar(cena, 160, 40, 1.5), { x: 1.5, y: 0.5 });
  assert.deepEqual(encaixar(cena, 160, 40, 2), { x: 2, y: 0 });
});

test('peça não sai do mapa', () => {
  assert.deepEqual(encaixar(cena, -900, 9000), { x: 0, y: 4 });
  assert.deepEqual(encaixar(cena, 9000, -900, 2), { x: 9, y: -1 }); // metade da peça grande ainda no mapa
  assert.deepEqual(encaixar(cena, -900, 9000, 0.5), { x: 0, y: 4.5 });
});

test('distância em metros, diagonal igual a reta', () => {
  assert.equal(distancia({ x: 0, y: 0 }, { x: 6, y: 0 }), 9);
  assert.equal(distancia({ x: 2, y: 2 }, { x: 5, y: 4 }), 4.5);
});

test('peça nova vai para uma casa livre', () => {
  assert.deepEqual(casaLivre(cena, [], { x: 3, y: 1 }, 1), { x: 3, y: 1 });
  assert.deepEqual(casaLivre(cena, [{ x: 3, y: 1, tamanho: 2 }], { x: 3, y: 1 }, 1), { x: 3, y: 0 });
  assert.deepEqual(casaLivre(cena, [{ x: 9, y: 0, tamanho: 1 }], { x: 9, y: 0 }, 1), { x: 9, y: 1 });
  // várias de uma vez no canto de baixo não se empilham
  const grupo = [];
  const canto = { x: Math.floor(cena.largura / cena.grade.tamanho) - 2, y: Math.floor(cena.altura / cena.grade.tamanho) - 2 };
  for (let i = 0; i < 5; i++) grupo.push({ ...casaLivre(cena, grupo, canto, 1), tamanho: 1 });
  assert.equal(new Set(grupo.map(({ x, y }) => `${x},${y}`)).size, 5);
});

test('nomes repetidos ganham número', () => {
  assert.equal(nomeLivre('Goblin', []), 'Goblin');
  assert.equal(nomeLivre('Goblin', ['Goblin', 'Goblin 2']), 'Goblin 3');
  assert.equal(nomeLivre('Goblin 2', ['Goblin 2']), 'Goblin 3');
});

test('iniciais do token sem imagem', () => {
  assert.deepEqual(['Goblin', 'goblin arqueiro', 'Goblin 12', '  '].map(iniciais), ['G', 'GA', 'G12', '?']);
});

test('tamanho da grade pelo nome do arquivo', () => {
  assert.equal(gradeInicial('Taverna 30x20.jpg', 3000, 2000).tamanho, 100);
  assert.equal(gradeInicial('Taverna_[30X20].jpg', 3000, 2000).tamanho, 100);
  assert.equal(gradeInicial('foto 1920x1080.jpg', 1920, 1080).tamanho, 1920 / 25);
  assert.equal(gradeInicial('sala 10x10.png', 3000, 2000).tamanho, 120); // não bate com a imagem
});
