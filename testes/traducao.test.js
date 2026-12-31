import test from 'node:test';
import assert from 'node:assert/strict';
import { codificar, converterMedidas, decodificar, emIngles, temIngles, traduzir, usarTermos } from '../js/traducao.js';

test('reconhece inglês', () => {
  assert.equal(emIngles('You can use your action to brew a cup of tea.'), true);
  assert.equal(emIngles('Você pode usar sua ação para preparar um chá.'), false);
  assert.equal(emIngles('Teapot'), false);
});

test('pés e milhas viram metros e quilômetros', () => {
  assert.equal(converterMedidas('within 30 feet'), 'within 9 meters');
  assert.equal(converterMedidas('a 5-foot cube, 20/60 ft. range'), 'a 1.5-meter cube, 6/18 meters range');
  assert.equal(converterMedidas('15 to 30 feet; 1,000 feet; 2 miles'), '4.5 to 9 meters; 300 meters; 3 kilometers');
  assert.equal(converterMedidas('takes 3d6 damage and 2 creatures'), 'takes 3d6 damage and 2 creatures');
});

/** Faz o papel do tradutor: troca só as palavras dadas e copia os códigos. */
const passar = (ingles, frase) => {
  const { texto, termos } = codificar(ingles);
  return decodificar(frase(texto), termos);
};

test('termos do jogo viram códigos e voltam em português', () => {
  const pares = {
    'an extra 1d6 fire damage': '1d6 de dano de fogo extra',
    '2d6 cold or fire damage': '2d6 de dano de frio ou de fogo',
    'bludgeoning, piercing, and slashing damage': 'dano de concussão, perfurante e cortante',
    'DC 10 Wisdom saving throw': 'Teste de resistência de Sabedoria CD 10',
    'Dexterity (Stealth) checks': 'Testes de Destreza (Furtividade)',
    '1d8 + 3 temporary hit points': '1d8 + 3 pontos de vida temporários',
  };
  for (const [ingles, esperado] of Object.entries(pares)) assert.equal(passar(ingles, (t) => t).toLowerCase(), esperado.toLowerCase(), ingles);
  assert.equal(codificar('It takes 2d8 fire damage on a failed save, or half as much damage on a successful one.').texto, 'It suffers X1 if it fails, or half that damage if it succeeds.');
  assert.equal(codificar('You deal 1d6 + your Strength modifier force damage.').texto, 'You cause X1 equal to 1d6 + your X2.');
});

test('o artigo concorda com o termo que voltou', () => {
  assert.equal(passar('Make an attack roll and use your spell slots.', () => 'Faça um X1 e use o seu X2.'), 'Faça uma jogada de ataque e use os seus espaços de magia.');
  assert.equal(passar('against your spell save DC', () => 'contra o X1'), 'contra a CD das suas magias');
  assert.equal(passar('a long rest', () => 'um descanso'), null); // o tradutor perdeu o código
});

test('acerta o que não vai em código', () => {
  assert.equal(usarTermos('Lance este feitiço de 2o nível e todos os feitiços.'), 'Lance esta magia de 2º nível e todas as magias.');
  assert.equal(usarTermos('Ganhe 1 ponto de acerto na CA; a DC é 15 e role um D6.'), 'Ganhe 1 ponto de vida na CA; a CD é 15 e role um d6.');
});

test('traduz uma cópia, linha a linha, sem mexer nos nomes nem no que já está em português', async () => {
  const pedidos = [];
  let fechado = false;
  const abrir = async () => ({ traduzir: async (textos) => textos.map((t) => { pedidos.push(t); return `<${t}>`; }), fechar: () => (fechado = true) });
  const recursos = [[['Steam Die', '1d4']], [['Steam Die', '1d6']]];
  const ficha = {
    classe: { id: '', homebrew: { nome: 'Tea Mage', url: 'https://x', armas: 'Daggers', recursos, habilidades: [{ nivel: 1, nome: 'Tea Sense', texto: 'You smell the tea and roll your Steam Kettle.\nd6 | Blend\n1 | Black' }, { nivel: 2, nome: 'Steam Kettle', texto: 'It is the same.' }], subclasses: [{ id: 'green', nome: 'Green Path', habilidades: [] }] } },
    raca: { id: 'dwarf', homebrew: null },
    magias: [null, { id: '', nome: 'Luz', texto: 'Uma luz que segue você.' }],
  };
  assert.equal(temIngles(ficha), true);
  const { classe, raca, magias } = await traduzir(ficha, () => {}, undefined, abrir);
  const c = classe.homebrew;
  assert.deepEqual([c.nome, c.url, c.armas, c.subclasses[0].id, c.subclasses[0].nome], ['Tea Mage', 'https://x', '<daggers>', 'green', 'Green Path']);
  assert.deepEqual(c.habilidades.map((h) => h.nome), ['Tea Sense', 'Steam Kettle']);
  assert.equal(c.habilidades[0].texto, '<You smell the tea and roll your Steam Kettle.>\nd6 | <blend>\n1 | <black>');
  assert.ok(pedidos.includes('You smell the tea and roll your X1.'));
  assert.deepEqual(c.recursos[1], [['Steam Die', '1d6']]);
  assert.equal(temIngles({ nome: 'Path of the Green Tea', texto: 'Caminho do chá.' }), false);
  assert.deepEqual([raca, magias[0], magias[1].texto], [{ id: 'dwarf', homebrew: null }, null, 'Uma luz que segue você.']);
  assert.equal(ficha.classe.homebrew.armas, 'Daggers');
  assert.equal(fechado, true);
  const cancelar = new AbortController();
  cancelar.abort();
  await assert.rejects(traduzir(ficha, () => {}, cancelar.signal, abrir), { name: 'AbortError' });
  const quebrado = async () => ({ traduzir: async (textos) => textos.map(() => 'cha\uFFFD'), fechar() {} });
  assert.equal((await traduzir({ armas: 'Daggers' }, () => {}, undefined, quebrado)).armas, 'Daggers');
});
