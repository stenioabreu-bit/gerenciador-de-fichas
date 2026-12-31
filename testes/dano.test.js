import test from 'node:test';
import assert from 'node:assert/strict';
import { cresceDesde, lerTexto } from '../js/dano.js';

// frases inventadas com a construção das do jogo
const calc = { mods: { str: 1, dex: 2, con: 3, int: 4, wis: 5, cha: 0 }, prof: 3, conjuracao: 'int', cdMagia: 15 };
const ler = (texto, opcoes = {}) => lerTexto(texto, calc, { nivel: 5, ...opcoes });
const rola = (texto, opcoes) => ler(texto, opcoes).rolagens.map((r) => [r.tipo, r.expressao, r.de.join()].filter(Boolean).join(' '));

test('dano, tipo, teste e espaço maior', () => {
  const texto = 'Quem estiver na área faz um teste de resistência de Destreza. Um alvo sofre 3d6 de dano de fogo se falhar, ou metade desse dano.\nEm Níveis Superiores: com um espaço de 3° nível ou superior, o dano aumenta em 1d6 para cada nível do espaço acima do 2°.';
  assert.equal(cresceDesde(texto, 2), 2);
  assert.deepEqual(rola(texto, { magia: true, circulo: 2 }), ['dano 3d6 fogo']);
  assert.deepEqual(rola(texto, { magia: true, circulo: 4 }), ['dano 5d6 fogo']);
  assert.deepEqual(ler(texto, { magia: true, circulo: 2 }).teste, { atributo: 'Destreza', cd: 15 });
});

test('truque cresce com o personagem e pede ataque mágico', () => {
  const texto = 'Faça um ataque à distância com magia. Se atingir, o alvo sofre 1d8 de dano de frio.\nO dano aumenta em 1d8 quando você alcança o 5° nível (2d8), 11° nível (3d8) e 17° nível (4d8).';
  assert.deepEqual([4, 5, 16, 20].map((nivel) => rola(texto, { nivel, magia: true })[0]), ['dano 1d8 frio', 'dano 2d8 frio', 'dano 3d8 frio', 'dano 4d8 frio']);
  assert.equal(ler(texto, { magia: true }).ataque, true);
  assert.equal(lerTexto(texto, { ...calc, conjuracao: null }, { nivel: 1 }).ataque, false);
});

test('soma modificadores, nível e proficiência', () => {
  assert.deepEqual(rola('O alvo recupera pontos de vida igual a 1d8 + seu modificador de habilidade de conjuração.'), ['cura 1d8+4']);
  assert.deepEqual(rola('Sofre dano radiante igual a 2d10 + seu nível de clérigo se falhar.'), ['dano 2d10+5 radiante']);
  assert.deepEqual(ler('A CD do teste de resistência de Constituição é 8 + seu modificador de Força + seu bônus de proficiência. Sofre 2d6 de dano.').teste, { atributo: 'Constituição', cd: 12 });
});

test('dois danos juntos são uma rolagem; em momentos diferentes, duas', () => {
  assert.deepEqual(rola('Sofre 2d8 de dano de concussão e 4d6 de dano de frio se falhar.'), ['dano 2d8+4d6 concussão,frio']);
  assert.deepEqual(rola('Sofre 4d4 de dano de ácido imediatamente e 2d4 de dano de ácido no fim do turno.'), ['dano 4d4 ácido', 'dano 2d4 ácido']);
});

test('dados que não são rolagem ficam de fora', () => {
  assert.deepEqual(rola('Leva 1d4 x 10 minutos. O dano é reduzido em 1d10. A idade cai em 3d10 anos. O dano aumenta em 1d6.'), []);
});

test('valor da tabela da classe vence o do texto', () => {
  assert.deepEqual(rola('Você pode adicionar 1d6 nas jogadas de dano.', { dado: '3d6' }), ['dano 3d6']);
  assert.deepEqual(rola('Você pode rolar um d4 no lugar do dano normal.', { dado: 'd8' }), ['rolar 1d8']);
  assert.deepEqual(rola('Sem dados.', { dado: '4' }), []);
});

test('habilidade melhora no nível certo', () => {
  const texto = 'O ataque causa 1d8 de dano extra. Quando alcançar o 14º nível, o dano extra aumenta para 2d8.';
  assert.deepEqual([13, 14].map((nivel) => rola(texto, { nivel })[0]), ['dano 1d8', 'dano 2d8']);
});

test('inglês do D&D Wiki', () => {
  const texto = 'Each creature must make a Dexterity saving throw (DC equal to 8 + your proficiency bonus + your Wisdom modifier). It takes 2d6 fire damage on a failed save. This damage increases to 3d6 at 5th level and 4d6 at 11th level.';
  assert.deepEqual(rola(texto), ['dano 3d6 fogo']);
  assert.deepEqual(ler(texto).teste, { atributo: 'Destreza', cd: 16 });
  assert.deepEqual(rola('You regain hit points equal to 1d10 + your fighter level.'), ['cura 1d10+5']);
  assert.deepEqual(rola('The target takes an extra 1d8 radiant damage.'), ['dano 1d8 radiante']);
  assert.deepEqual(rola('It deals 1d6 + your Strength modifier slashing damage.'), ['dano 1d6+1 cortante']);
  const magia = 'Make a ranged spell attack. On a hit, the target takes 2d8 cold damage. When you cast it with a higher slot, the damage increases by 1d8 for each slot level above 1st.';
  assert.deepEqual([rola(magia, { magia: true, circulo: 3 }), ler(magia).ataque], [['dano 4d8 frio'], true]);
});
