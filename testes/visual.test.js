import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { enderecoDaSilhueta } from '../js/silhuetas.js';
import { blocoEm, casarArquivo, deOutraColecao, encobre, espelhada, guardarVisual, lerVisual, lugarDe, medidas, olharDe, pintarBlocos, profundidade, rastro, relatorio, sombraDaLuz, sombraDoSol, visualDoMonstro } from '../js/visual.js';

const arte = lerVisual({ f: 'c~1', w: 200, h: 400 });
test('a arte mantém a proporção, passa da casa e os pés ficam dentro dela', () => {
  const m = medidas(arte, 1);
  assert.ok(Math.abs(m.largura / m.altura - 0.5) < 1e-9);
  assert.ok(m.altura > 1.5 && m.altura < 2.1);
  assert.ok(m.pe.y > 0.5 && m.pe.y < 1);
  assert.ok(medidas(arte, 4).altura > medidas(arte, 2).altura && medidas(arte, 2).altura > m.altura && m.altura > medidas(arte, 0.5).altura);
  // a escala do mestre muda o desenho, não o lugar dos pés
  const grande = medidas({ ...arte, escala: 2 }, 1);
  assert.equal(grande.altura, m.altura * 2);
  assert.deepEqual(grande.pe, m.pe);
});

test('quem está mais embaixo na tela fica na frente', () => assert.ok(profundidade(5.2) > profundidade(5) && profundidade(0) >= 100));

test('a figura vira para onde anda e a imagem só espelha quando precisa', () => {
  assert.deepEqual([olharDe('d', -3, 0), olharDe('e', 2, 1), olharDe('e', 0, 2), olharDe('d', 0, -2), olharDe(undefined, 0, 1)], ['e', 'd', 'e', 'dc', 'd']);
  assert.deepEqual([espelhada('direita', 'e'), espelhada('direita', 'd'), espelhada('esquerda', 'd'), espelhada('esquerda', 'ec'), espelhada('esquerda', '')], [true, false, true, false, false]);
});

test('visual do banco é limpo, e só o que foge do padrão é guardado', () => {
  assert.equal(lerVisual(undefined), null);
  const v = lerVisual({ f: 'c~1', w: 10, h: 20, tom: 'url(x)', efeito: 'nada', escala: 99, x: 'a' });
  assert.deepEqual([v.tom, v.efeito, v.escala, v.x], ['', '', 4, 0]);
  assert.deepEqual(guardarVisual({ f: 'c~1', w: 10, h: 20, escala: 1, voa: false, tom: 'azul' }), { f: 'c~1', w: 10, h: 20, tom: 'azul' });
});

test('a sombra acompanha o sol e foge da luz', () => {
  const [manha, meioDia, tarde, noite] = [480, 720, 960, 60].map((h) => sombraDoSol(h));
  assert.ok(manha.inclina > 0 && tarde.inclina < 0 && meioDia.inclina === 0);
  assert.ok(manha.alonga > meioDia.alonga && meioDia.forca > noite.forca);
  assert.ok(sombraDoSol(720, true).forca < meioDia.forca);
  assert.ok(sombraDaLuz(2, 0).inclina < 0 && sombraDaLuz(-2, 0).inclina > 0);
});

const quadrado = (tipo, x, y, l) => ({ tipo, pontos: [[x, y], [x + l, y], [x + l, y + l], [x, y + l]] });
test('água, escuro e luz valem para quem tem os pés ali; a luz vence o escuro', () => {
  const camadas = [quadrado('escura', 0, 0, 10), quadrado('clara', 2, 2, 2), quadrado('agua', 20, 0, 5)];
  assert.deepEqual(['agua', 'escura'].map((k) => lugarDe([1, 1], camadas)[k]), [false, true]);
  assert.equal(lugarDe([3, 3], camadas).escura, false);
  assert.ok(lugarDe([3, 3], camadas).clara);
  assert.equal(lugarDe([21, 1], camadas).agua, true);
});
test('coleção nova herda as figuras escolhidas na que ela substitui', () => {
  const nova = { id: 'arte-2', substitui: ['velha', 'arte'] };
  assert.deepEqual([{ f: 'arte~1v', w: 5 }, { f: 'artes~1v' }, { f: '' }, null].map((v) => deOutraColecao(v, nova)), [{ f: 'arte-2~1v', w: 5 }, { f: 'artes~1v' }, { f: '' }, null]);
  assert.deepEqual(deOutraColecao({ f: 'arte~1v' }, undefined), { f: 'arte~1v' });
});
test('blocos pintados ficam no mapa, a borracha apaga e o bloco vence a área de água', () => {
  const mapa = [6, 4];
  const rio = pintarBlocos([], rastro([0, 2], [5, 2]), 1, 'agua', mapa);
  assert.deepEqual(rio, ['', '', 'AAAAAA']);
  const ponte = pintarBlocos(rio, [[2, 2]], 3, 'madeira', mapa);
  assert.deepEqual([blocoEm(ponte, 2, 2), blocoEm(ponte, 3, 3), blocoEm(ponte, 5, 2), blocoEm(ponte, 9, 9), blocoEm(undefined, 0, 0)], ['madeira', 'madeira', 'agua', null, null]);
  assert.deepEqual(pintarBlocos(['T'], [[0, 0]], 5, '', mapa), []);
  const area = [{ tipo: 'agua', pontos: [[0, 0], [6, 0], [6, 4], [0, 4]] }];
  assert.deepEqual([lugarDe([2.5, 2.9], area, ponte).chao, lugarDe([5.5, 0.5], area, ponte).chao, lugarDe([5.5, 0.5], [], ponte).chao], ['madeira', 'agua', null]);
  assert.equal(rastro([0, 0], [4, 2]).length, 5);
});
test('objeto da frente só encobre quem está atrás dele', () => {
  const arvore = quadrado('frente', 4, 2, 4); // pé da árvore em y = 6
  assert.equal(encobre(arvore, { x1: 5, y1: 3, x2: 6, y2: 5 }), true);
  assert.equal(encobre(arvore, { x1: 5, y1: 5, x2: 6, y2: 7 }), false);
  assert.equal(encobre(arvore, { x1: 9, y1: 3, x2: 10, y2: 5 }), false);
});

const monstros = [{ id: 'goblin', nome: 'Goblin', ingles: 'Goblin', tipo: 'Humanoide Pequeno', tamanho: 1 }, { id: 'chefe', nome: 'Chefe Goblin', ingles: 'Goblin Boss', tipo: 'Humanoide Pequeno', tamanho: 1 }, { id: 'lobo', nome: 'Lobo Atroz', ingles: 'Dire Wolf', tipo: 'Besta Grande', tamanho: 2 }];
test('arquivo acha o monstro pelo nome em inglês ou português', () => {
  assert.deepEqual(casarArquivo('pasta/831_DireWolf_Free.png', monstros), { id: 'lobo', certeza: 'exata' });
  assert.deepEqual(casarArquivo('lobo atroz.webp', monstros), { id: 'lobo', certeza: 'exata' });
  assert.deepEqual(casarArquivo('Goblin Boss with axe.png', monstros), { id: 'chefe', certeza: 'revisar' });
  assert.equal(casarArquivo('castle.png', monstros), null);
});
test('relatório conta arte própria, família e o que falta', () => {
  const r = relatorio(monstros, { goblin: { tipo: 'exata' }, chefe: { tipo: 'familia' } });
  assert.deepEqual([r.total, r.exatas, r.familia, r.sem.map((m) => m.id), r.cobertura], [3, 1, 1, ['lobo'], 66.7]);
});
test('as variações se revezam e o padrão do mestre vale por cima', () => {
  const colecao = { id: 'c', figuras: { a: { w: 10, h: 20 }, b: { w: 20, h: 10, olha: 'esquerda' } }, monstros: { goblin: { figuras: ['a', 'b'], tipo: 'exata', tom: 'verde' } }, ajustes: { goblin: { escala: 1.5 } } };
  assert.deepEqual([0, 1, 2].map((v) => visualDoMonstro(colecao, monstros[0], v).f), ['c~a', 'c~b', 'c~a']);
  assert.deepEqual(visualDoMonstro(colecao, monstros[0], 1), { f: 'c~b', w: 20, h: 10, olha: 'esquerda', tom: 'verde', escala: 1.5 });
  assert.equal(visualDoMonstro(null, monstros[2]), null);
  const semArte = visualDoMonstro(colecao, monstros[2]); // fica com a silhueta da categoria
  assert.deepEqual([semArte.f, semArte.silhueta], ['silhueta~besta', true]);
  assert.match(enderecoDaSilhueta(semArte.f), /^data:image\/svg/);
  assert.equal(enderecoDaSilhueta('bestiario-completo~1v'), null);
  // figura trocada no editor vale inteira, sem herdar nada da arte antiga
  assert.deepEqual(visualDoMonstro({ ...colecao, ajustes: { goblin: { f: 'c~x', w: 5, h: 9 } } }, monstros[0], 1), { f: 'c~x', w: 5, h: 9 });
});

const arquivo = new URL('../privado/colecao-paper-forge.json', import.meta.url);
test('a coleção do mestre cobre o bestiário inteiro com figuras que existem', { skip: !existsSync(arquivo) }, () => {
  const colecao = JSON.parse(readFileSync(arquivo));
  const { monstros: todos } = JSON.parse(readFileSync(new URL('../privado/bestiario.json', import.meta.url)));
  for (const m of todos) assert.ok(visualDoMonstro(colecao, m), m.nome);
  for (const m of Object.values(colecao.monstros)) for (const f of m.figuras) assert.ok(colecao.figuras[f]?.frente, f);
});
