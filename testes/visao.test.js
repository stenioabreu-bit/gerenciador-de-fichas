import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventosQueDisparam, executar, passosValidos, sinoDoCais } from '../js/roteiro.js';
import { atravessa, bloqueiaLuz, bloqueiaPasso, entrou, pecaAVista, poligonoDeVisao, retangulo, segmento } from '../js/visao.js';

const mapa = { x1: 0, y1: 0, x2: 20, y2: 10 };
// parede de cima a baixo no meio, com uma porta entre y 4 e 6
const sala = (aberta) => [{ x1: 10, y1: 0, x2: 10, y2: 4, tipo: 'parede' }, { x1: 10, y1: 4, x2: 10, y2: 6, tipo: 'porta', aberta }, { x1: 10, y1: 6, x2: 10, y2: 10, tipo: 'parede' }];
const ve = (aberta, peca, olho = { x: 5.5, y: 5.5 }) => pecaAVista({ tamanho: 1, ...peca }, [poligonoDeVisao(olho, sala(aberta).filter(bloqueiaLuz), mapa)]);

test('porta fechada esconde o outro lado para os dois; aberta, mostra o que está em linha reta', () => {
  assert.equal(ve(false, { x: 15, y: 5 }), false);
  assert.equal(ve(false, { x: 5, y: 5 }, { x: 15.5, y: 5.5 }), false);
  assert.equal(ve(true, { x: 15, y: 5 }), true);
  assert.equal(ve(true, { x: 11, y: 0 }), false);
  assert.equal(ve(false, { x: 2, y: 8 }), true);
});

test('janela deixa ver e não deixa passar; porta aberta deixa os dois', () => {
  assert.deepEqual([bloqueiaLuz({ tipo: 'janela' }), bloqueiaPasso({ tipo: 'janela' })], [false, true]);
  assert.deepEqual([bloqueiaLuz({ tipo: 'porta', aberta: true }), bloqueiaPasso({ tipo: 'porta', aberta: true })], [false, false]);
  const caminho = [{ x: 9.5, y: 5.5 }, { x: 10.5, y: 5.5 }];
  assert.equal(atravessa(caminho, sala(false).filter(bloqueiaPasso)), true);
  assert.equal(atravessa(caminho, sala(true).filter(bloqueiaPasso)), false);
});

test('desenhos prendem na meia casa e ignoram um clique sem arrasto', () => {
  assert.deepEqual(retangulo({ x: 5.1, y: 4 }, { x: 2.2, y: 1.9 }), { x: 2, y: 2, l: 3, a: 2 });
  assert.equal(retangulo({ x: 1, y: 1 }, { x: 1.1, y: 4 }), null);
  assert.equal(segmento({ x: 1, y: 1 }, { x: 1.1, y: 1.1 }), null);
});

const ponte = { x: 11, y: 10, l: 2, a: 3 };
test('entrar conta uma vez, mesmo atravessando direto; já estar dentro não conta', () => {
  assert.equal(entrou({ x: 12, y: 8 }, { x: 12, y: 11 }, ponte), true);
  assert.equal(entrou({ x: 12, y: 8 }, { x: 12, y: 15 }, ponte), true);
  assert.equal(entrou({ x: 12, y: 11 }, { x: 12, y: 12 }, ponte), false);
  const evento = { ...sinoDoCais(), regiao: ponte };
  const antes = new Map([['a', { x: 12, y: 8 }], ['b', { x: 11.5, y: 8 }]]);
  const juntos = [{ id: 'a', centro: { x: 12, y: 11 } }, { id: 'b', centro: { x: 11.5, y: 11 } }];
  assert.equal(eventosQueDisparam([evento], antes, juntos).length, 1);
  assert.equal(eventosQueDisparam([{ ...evento, feito: true }], antes, juntos).length, 0);
  assert.equal(eventosQueDisparam([evento], new Map(), juntos).length, 0);
});

test('só passos conhecidos e com valor válido são executados, em ordem', () => {
  const passos = passosValidos([{ tipo: 'titulo', em: 3, valor: 'Oi' }, { tipo: 'alert(1)', em: 0 }, { tipo: 'clima', em: 1, valor: 'chuva' }, { tipo: 'clima', em: 1, valor: 'meteoros' }, { tipo: 'revelar', em: 2, valor: 'x' }], []);
  assert.deepEqual(passos.map((p) => p.tipo), ['clima', 'titulo']);
});

test('parar cancela o que falta e termina uma vez só', async () => {
  const feitos = [];
  let fins = 0;
  const parar = executar([{ tipo: 'a', em: 0 }, { tipo: 'b', em: 0.05 }], (p) => feitos.push(p.tipo), () => fins++);
  await new Promise((r) => setTimeout(r, 15));
  parar();
  parar();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual([feitos, fins], [['a'], 1]);
});
