import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acoesDaFicha, criarMemoria, golpeDoAtaque, lerAlcance, lerRaio, metrosAte, naArea, numeroDo, paraMesa, resultadoDoTeste, resultadoProvavel } from '../js/acoes.js';
import { avanco, duracao, momentoDoImpacto, reacao } from '../js/golpes.js';
import { calcular, normalizarFicha } from '../js/regras.js';

test('o golpe sai da escolha, do nome e do tipo; um que não existe mais cai no automático', () => {
  const golpe = (a) => golpeDoAtaque({ nome: '', tipo: '', ...a });
  assert.equal(golpe({ nome: 'Rapieira', tipo: 'perfurante' }), 'estocada');
  assert.equal(golpe({ nome: 'Arco Curto', tipo: 'perfurante' }), 'flecha');
  assert.equal(golpe({ nome: 'Machado', tipo: 'cortante' }), 'corte');
  assert.equal(golpe({ nome: 'Clava', tipo: 'concussão' }), 'impacto');
  assert.equal(golpe({ golpe: 'gelo', tipo: 'cortante' }), 'gelo');
  assert.equal(golpe({ golpe: 'sumiu', tipo: 'cortante' }), 'corte');
});

test('alcance e raio saem do texto da magia', () => {
  assert.deepEqual(['45 metros', 'Toque', '1,5 quilômetro', 'Pessoal', undefined].map(lerAlcance), [45, 1.5, 1500, null, null]);
  assert.equal(lerRaio('Cada criatura em uma esfera de 6 metros de raio, centrada no ponto'), 6);
  assert.equal(lerRaio('Um alvo sofre 1d10 de dano.'), 0);
});

test('a ficha vira ações, com acerto, dano, alcance e área', () => {
  const ficha = normalizarFicha({
    nivel: 3, atributos: { dex: 16 },
    ataques: [{ nome: 'Rapieira', atributo: 'dex', proficiente: true, dano: '1d8', tipo: 'perfurante' }],
    fixadas: { 'Bola de Fogo': true },
    magias: [{ nome: 'Bola de Fogo', nivel: 3, texto: 'Alcance: 45 metros. Uma esfera de 6 metros de raio. Sofre 8d6 de dano de fogo.' }, { nome: 'Luz', texto: 'Brilha.' }],
  });
  const calc = calcular(ficha, { classes: [], racas: [], magias: [], antecedentes: [], talentos: [], armas: [] });
  const [rapieira, bola, ...resto] = acoesDaFicha({ ficha, calc }, ficha.magias);
  assert.deepEqual([rapieira.golpe, rapieira.bonus, rapieira.expressao, rapieira.alcance], ['estocada', 5, '1d8+3', 1.5]);
  assert.deepEqual([bola.golpe, bola.bonus, bola.expressao, bola.alcance, bola.raio], ['fogo', null, '8d6', 45, 6]);
  assert.equal(resto.length, 0);
  const nomes = (fixadas) => acoesDaFicha({ ficha: { ...ficha, fixadas }, calc }, ficha.magias).map((a) => a.nome);
  assert.deepEqual(nomes({}), ['Rapieira']); // sem escolher nada, só os ataques
  assert.deepEqual(nomes({ Rapieira: false, 'Bola de Fogo': true }), ['Bola de Fogo']);
});

test('a distância conta as casas entre as bordas', () => {
  const a = { x: 0, y: 0, tamanho: 1 };
  assert.equal(metrosAte(a, { x: 1, y: 1, tamanho: 1 }), 1.5);
  assert.equal(metrosAte(a, { x: 3, y: 0, tamanho: 2 }), 4.5);
  assert.equal(metrosAte({ x: 0, y: 0, tamanho: 2 }, { x: 2, y: 0, tamanho: 1 }), 1.5);
  assert.deepEqual(naArea([{ id: 1, ...a }, { id: 2, x: 5, y: 0, tamanho: 1 }], { x: 0.5, y: 0.5, raio: 4 }).map((p) => p.id), [1]);
});

test('resultado e número: esquiva não tira PV, resistir corta pela metade e cura não passa do máximo', () => {
  assert.equal(resultadoProvavel({ total: 25, natural: 20 }, 30), 'critico');
  assert.equal(resultadoProvavel({ total: 14, natural: 9 }, 15), 'erro');
  assert.equal(resultadoProvavel({ total: 15, natural: 10 }, 15), 'acerto');
  assert.equal(numeroDo('esquiva', 8), 0);
  assert.equal(numeroDo('acerto', 8), -8);
  assert.equal(numeroDo('resistiu', 9), -4);
  assert.equal(numeroDo('acerto', 8, true, { pv: 20, maximo: 24 }), 4);
});

const pecas = [{ id: 'lia', oculta: false }, { id: 'guarda', oculta: false }, { id: 'vulto', oculta: true }];
const jogada = { id: 'j1', estado: 'feita', golpe: 'flecha', semente: 4, origem: 'lia', nome: 'Arco', impactos: [{ alvo: 'guarda', resultado: 'acerto', numero: -8 }] };
test('a mesa não recebe número secreto nem nada de peça oculta', () => {
  assert.deepEqual(paraMesa(jogada, pecas, () => true).impactos, [{ alvo: 'guarda', resultado: 'acerto', numero: -8 }]);
  assert.deepEqual(paraMesa(jogada, pecas, () => false).impactos, [{ alvo: 'guarda', resultado: 'acerto' }]);
  const deOculto = paraMesa({ ...jogada, origem: 'vulto', nome: 'Garra', ponto: { x: 1, y: 1, raio: 2 } }, pecas, () => true);
  assert.deepEqual([deOculto.origem, deOculto.nome, deOculto.ponto], ['', '', null]);
  assert.doesNotMatch(JSON.stringify(deOculto), /vulto|Garra/);
  assert.equal(paraMesa({ ...jogada, impactos: [{ alvo: 'vulto', resultado: 'acerto', numero: -3 }] }, pecas, () => true), null);
});

test('cada jogada passa uma vez só', () => {
  const nova = criarMemoria(2);
  assert.deepEqual([nova('a'), nova('a'), nova('b'), nova('c'), nova('c')], [true, false, true, true, false]);
});

test('a estocada recua, avança e volta; quem esquiva sai de lado e quem leva o golpe vai para trás', () => {
  assert.ok(avanco('estocada', 69) < -0.03 && avanco('estocada', 150) > 0.13 && avanco('estocada', 360) === 0);
  assert.equal(momentoDoImpacto('estocada', 1), 150);
  assert.ok(momentoDoImpacto('flecha', 1) < momentoDoImpacto('flecha', 8) && momentoDoImpacto('flecha', 99) <= 520);
  assert.ok(reacao('esquiva', 'estocada', 200, 150)[1] > 0.1 && reacao('esquiva', 'estocada', 200, 150)[0] === 0);
  assert.ok(reacao('acerto', 'estocada', 160, 150)[0] > 0);
  assert.equal(duracao('estocada', 1), 900);
});

test('longe demais não alcança: cada arma tem o alcance normal e o longo', () => {
  const ficha = normalizarFicha({ ataques: [{ nome: 'Arco Curto', dano: '1d6', tipo: 'perfurante' }, { nome: 'Alabarda', dano: '1d10', tipo: 'cortante' }, { nome: 'Arco Curto', alcance: 12 }] });
  const calc = calcular(ficha, { classes: [], racas: [], magias: [], antecedentes: [], talentos: [], armas: [] });
  assert.deepEqual(acoesDaFicha({ ficha, calc }, []).map((a) => [a.alcance, a.longo]), [[24, 96], [3, 0], [12, 0]]);
});

test('cone e linha pegam só quem está na frente', () => {
  const gente = [[3, 0], [0, 3], [6, 2], [6, 5], [20, 0], [-3, 0]].map(([x, y], id) => ({ id, x, y, tamanho: 1 }));
  const de = { x: 0.5, y: 0.5, raio: 10, angulo: 0, largura: 1 };
  assert.deepEqual(naArea(gente, { ...de, forma: 'cone' }).map((p) => p.id), [0, 2]);
  assert.deepEqual(naArea(gente, { ...de, forma: 'linha' }).map((p) => p.id), [0]);
});

test('resistência: falhar toma tudo; passar toma metade ou nada', () => {
  assert.deepEqual([resultadoDoTeste(9, 10, true), resultadoDoTeste(10, 10, true), resultadoDoTeste(10, 10, false)], ['acerto', 'resistiu', 'ileso']);
  assert.equal(numeroDo('ileso', 20), 0);
});
