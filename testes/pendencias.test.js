import test from 'node:test';
import assert from 'node:assert/strict';
import { abertas, novidades, pendencias, vagasDeMagia } from '../js/pendencias.js';
import { calcular, normalizarFicha } from '../js/regras.js';

const espacos = [[2], [3], [4, 2], [4, 3], [4, 3, 2]];
const incremento = { nivel: 4, nome: 'Incremento no Valor de Habilidade', texto: 'No 4° nível e novamente no 8° e 12° nível, aumente um valor em 2.' };
const base = { recursos: [], pericias: { escolher: 2, de: ['arcana'] }, dadoVida: 6, salvaguardas: [], equipamento: '' };
const livro = {
  classes: [
    { ...base, id: 'sorcerer', nome: 'Feiticeiro', conjuracao: 'cha', espacos, recursos: [2, 3, 4, 5, 6].map((n) => [['Truques conhecidos', n > 4 ? '5' : '4'], ['Magias conhecidas', String(n)]]), habilidades: [incremento, { nivel: 3, nome: 'Metamágica', texto: '', opcoes: [{ nome: 'A' }, { nome: 'B' }, { nome: 'C' }] }], subclasses: [{ id: 's', nome: 'S', habilidades: [{ nivel: 3, nome: 'X', texto: '' }] }] },
    { ...base, id: 'wizard', nome: 'Mago', conjuracao: 'int', espacos, habilidades: [], subclasses: [] },
  ],
  racas: [{ id: 'meio', nome: 'Meio', bonus: {}, bonusLivre: 'Mais +1 em dois outros atributos', deslocamento: 9, subracas: [], tracos: [{ nome: 'V', texto: 'Você ganha proficiência em duas perícias, à sua escolha.' }] }],
  antecedentes: [{ nome: 'Nobre', pericias: ['history', 'persuasion'] }],
};
const montar = (dados) => {
  const ficha = normalizarFicha(dados);
  return [ficha, calcular(ficha, livro)];
};
const tipos = (dados) => Object.fromEntries(pendencias(...montar(dados)).map((p) => [p.tipo, p.texto]));

test('ficha nova pede o começo', () => {
  assert.deepEqual(Object.keys(tipos({})), ['raca', 'classe', 'antecedente', 'atributos']);
});

test('conta perícias, pontos, truques e magias de todas as origens', () => {
  const t = tipos({ nivel: 1, classe: { id: 'sorcerer' }, raca: { id: 'meio' }, antecedente: { id: 'Nobre' }, pericias: { history: 1, persuasion: 1 }, magias: [{ nome: 'x', nivel: 0 }, { nome: 'y', nivel: 1 }] });
  assert.equal(t.pericias, 'Faltam 4 perícias');
  assert.equal(t.aumento, 'Faltam 2 pontos de atributo para distribuir');
  assert.equal(t.truques, 'Faltam 3 truques');
  assert.equal(t.magias, 'Falta 1 magia');
  assert.equal(t.subclasse, undefined); // só no nível 3
});

test('nível, talento e opções da habilidade', () => {
  const dados = { nivel: 4, classe: { id: 'sorcerer' }, escolhas: { Metamágica: ['A'] } };
  assert.equal(tipos(dados).opcoes, 'Falta 1 escolha');
  assert.equal(tipos(dados).subclasse, 'Falta escolher a subclasse');
  assert.equal(tipos(dados).aumento, 'Faltam 2 pontos de atributo para distribuir');
  assert.equal(tipos({ ...dados, talentos: [{ nome: 'Sortudo' }] }).aumento, undefined);
});

test('mago tem grimório e prepara', () => {
  const t = tipos({ nivel: 3, classe: { id: 'wizard' }, atributos: { int: 16 } });
  assert.deepEqual([t.magias, t.preparar], ['Faltam 10 magias', 'Faltam 6 magias para preparar']);
});

test('dispensar esconde até a exigência crescer', () => {
  const ver = (nivel, dispensadas) => abertas(...montar({ nivel, classe: { id: 'sorcerer' }, dispensadas })).some((p) => p.tipo === 'magias');
  assert.deepEqual([ver(1, []), ver(1, ['magias:2']), ver(2, ['magias:2'])], [true, false, true]);
});

test('novidades do nível', () => {
  const [ficha] = montar({ nivel: 3, classe: { id: 'sorcerer' } });
  assert.deepEqual(novidades(ficha, 2, livro).slice(0, 4), ['1 magia nova, até o 2º círculo', '1 espaço de magia de 1º círculo', '2 espaços de magia de 2º círculo', 'a escolha da subclasse']);
});

test('vagas de truque e magia param no limite, menos no grimório', () => {
  const vagas = (dados, circulo) => vagasDeMagia(...montar({ nivel: 1, ...dados }), circulo);
  const magias = [...Array(4).fill({ nivel: 0 }), { nivel: 1 }];
  assert.deepEqual([vagas({ classe: { id: 'sorcerer' }, magias }, 0), vagas({ classe: { id: 'sorcerer' }, magias }, 1)], [0, 1]);
  assert.deepEqual([vagas({ classe: { id: 'wizard' }, magias }, 1), vagas({}, 0)], [Infinity, Infinity]);
});
