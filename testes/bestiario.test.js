import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acaoDoTexto, acoesDoMonstro, buscarMonstros, niveis, salvaguardaDoMonstro } from '../js/bestiario.js';
import { rolar } from '../js/dados.js';

const ler = (texto, nome = 'Golpe') => acaoDoTexto({ nome, texto });

test('lê bônus, alcance, distância longa e dano de um ataque', () => {
  const espada = ler('Ataque Corpo-a-Corpo com Arma: +4 para atingir, alcance 1,5 m, um alvo. Acerto: 5 (1d6 + 2) de dano cortante.');
  assert.deepEqual([espada.bonus, espada.alcance, espada.longo, espada.expressao, espada.golpe], [4, 1.5, 0, '1d6+2', 'corte']);
  const arco = ler('Ataque à Distância com Arma: +4 para atingir, distância 24/96 m, um alvo. Acerto: 5 (1d6 + 2) de dano perfurante.');
  assert.deepEqual([arco.alcance, arco.longo, arco.golpe], [24, 96, 'flecha']);
});
test('soma dano extra, ignora a alternativa de duas mãos e aceita dano fixo', () => {
  assert.equal(ler('Ataque Corpo-a-Corpo com Arma: +14 para atingir, alcance 3 m, um alvo. Acerto: 19 (2d10 + 8) de dano perfurante mais 9 (2d8) de dano de fogo.').expressao, '2d10+8+2d8');
  assert.equal(ler('Ataque Corpo-a-Corpo com Arma: +5 para atingir, alcance 1,5 m, um alvo. Acerto: 7 (1d8 + 3) de dano cortante ou 8 (1d10 + 3) de dano cortante se usada com as duas mãos.').expressao, '1d8+3');
  assert.equal(ler('Ataque Corpo-a-Corpo com Arma: +0 para atingir, alcance 1,5 m, um alvo. Acerto: 1 de dano de concussão.').expressao, '1');
});
test('sopro vira cone ou linha com CD e metade', () => {
  const s = ler('A fera de teste cospe brasas num cone de 18 metros. Quem está ali faz um teste de resistência de Destreza CD 21 e toma 63 (18d6) de dano de fogo, ou metade se passar.');
  assert.deepEqual([s.forma, s.raio, s.cd, s.atributo, s.metade, s.expressao, s.golpe], ['cone', 18, 21, 'dex', true, '18d6', 'fogo']);
  const l = ler('O jato de teste segue uma linha com 27 metros de comprimento e 3 metros de largura. Quem está nela faz um teste de resistência de Destreza CD 22 e toma 67 (15d8) de dano de ácido.');
  assert.deepEqual([l.forma, l.raio, l.largura, l.metade], ['linha', 27, 3, false]);
  assert.equal(ler('A fera de teste ataca três vezes.'), null);
});
test('procura sem acento e por tipo; salvaguarda usa a escrita ou o atributo', () => {
  const lista = [{ nome: 'Cão Infernal', tipo: 'Corruptor Médio', nd: '3' }, { nome: 'Goblin', tipo: 'Humanoide Pequeno', nd: '1/4' }];
  assert.equal(buscarMonstros(lista, 'cao corrup').length, 1);
  assert.equal(buscarMonstros(lista, '', '1/4')[0].nome, 'Goblin');
  assert.deepEqual(niveis(lista), ['1/4', '3']);
  const m = { salvaguardas: { dex: 7 }, atributos: { dex: 10, con: 14 } };
  assert.deepEqual([salvaguardaDoMonstro(m, 'dex'), salvaguardaDoMonstro(m, 'con')], [7, 2]);
});

// o livro não está no repositório: confere tudo só onde ele existe
const { existsSync, readFileSync } = await import('node:fs');
test('todo monstro do livro tem números válidos e ataques que dá para rolar', { skip: !existsSync('privado/bestiario.json') }, () => {
  const { monstros, artes } = JSON.parse(readFileSync('privado/bestiario.json', 'utf8'));
  const ruins = monstros.filter((m) => !(m.ca >= 5 && m.ca <= 25 && m.pv > 0 && m.tamanho && Object.values(m.atributos).every((v) => v >= 1 && v <= 30) && (!m.arte || artes[m.arte])));
  assert.deepEqual(ruins.map((m) => m.nome), []);
  const acoes = monstros.flatMap((m) => acoesDoMonstro(m).map((a) => [m.nome, a]));
  assert.deepEqual(acoes.filter(([, a]) => a.expressao && !rolar(a.expressao)).map(([n, a]) => `${n}: ${a.expressao}`), []);
  const ataques = monstros.flatMap((m) => m.acoes.filter((a) => /^Ataque .{0,60}:/.test(a.texto)).map((a) => [m.nome, a]));
  assert.deepEqual(ataques.filter(([, a]) => acaoDoTexto(a)?.bonus == null).map(([n, a]) => `${n}: ${a.nome}`), []);
});
