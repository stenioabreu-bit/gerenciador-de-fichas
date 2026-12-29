import test from 'node:test';
import assert from 'node:assert/strict';
import { calcular, calcularAtaque, descansoLongo, normalizarClasse, normalizarFicha, proficiencia } from '../js/regras.js';
import { rolar, testar } from '../js/dados.js';

const semHabilidades = { habilidades: [], subclasses: [], recursos: [] };
const livro = {
  classes: [
    { ...semHabilidades, id: 'wizard', dadoVida: 6, salvaguardas: ['int', 'wis'], conjuracao: 'int', espacos: [[2], [3], [4, 2]] },
    { ...semHabilidades, id: 'barbarian', dadoVida: 12, salvaguardas: ['str', 'con'], conjuracao: null, espacos: [] },
    { ...semHabilidades, id: 'fighter', dadoVida: 10, salvaguardas: [], conjuracao: null, espacos: [[], [], []], subclasses: [{ id: 'arcano', conjuracao: 'int', espacos: [[], [], [2]], habilidades: [{ nivel: 3, nome: 'A' }, { nivel: 7, nome: 'B' }] }] },
  ],
  racas: [{ id: 'dwarf', bonus: { con: 2 }, deslocamento: 7.5, tracos: [], subracas: [{ id: 'colina', bonus: { wis: 1 }, tracos: [{ nome: 'Tenacidade Anã' }] }] }],
};

test('bônus de proficiência por nível', () => assert.deepEqual([1, 4, 5, 9, 13, 17, 20].map(proficiencia), [2, 2, 3, 4, 5, 6, 6]));

test('mago anão da colina de nível 3', () => {
  const f = normalizarFicha({ nivel: 3, classe: { id: 'wizard' }, raca: { id: 'dwarf' }, subraca: 'colina', atributos: { con: 14, int: 16, wis: 11 }, pericias: { arcana: 1, perception: 2 } });
  const c = calcular(f, livro);
  assert.equal(c.totais.con, 16);
  assert.equal(c.pvMaximo, 6 + 4 * 2 + 3 * (3 + 1)); // dado cheio, médias, CON e Tenacidade Anã
  assert.equal(c.cdMagia, 13);
  assert.deepEqual(c.espacos.slice(0, 3), [4, 2, 0]);
  assert.equal(c.pericias.arcana, 5);
  assert.equal(c.percepcaoPassiva, 10 + 1 + 4);
  assert.deepEqual([c.salvaguardas.int, c.salvaguardas.str], [5, 0]);
  assert.equal(c.deslocamento, 7.5);
});

test('subclasse conjuradora usa os próprios espaços e só mostra o que já ganhou', () => {
  const c = calcular(normalizarFicha({ nivel: 3, classe: { id: 'fighter' }, subclasse: 'arcano' }), livro);
  assert.equal(c.conjuracao, 'int');
  assert.equal(c.espacos[0], 2);
  assert.deepEqual(c.daSubclasse.map((h) => h.nome), ['A']);
});

test('valores escritos à mão vencem os calculados', () => {
  const f = normalizarFicha({ classe: { id: 'barbarian' }, atributos: { dex: 14, con: 16 }, pvMaximo: 40 });
  const c = calcular(f, livro);
  assert.deepEqual([c.ca, c.pvMaximo, c.pvCalculado], [15, 40, 15]);
  assert.equal(calcular({ ...f, ca: 18 }, livro).ca, 18);
});

test('antecedente do livro, homebrew e no formato antigo da ficha', () => {
  const comAntecedentes = { ...livro, antecedentes: [{ nome: 'Órfão', pericias: ['stealth'], caracteristica: { nome: 'Segredos da Cidade', texto: 'x' } }] };
  const antiga = normalizarFicha({ antecedente: 'Órfão' });
  assert.deepEqual(antiga.antecedente, { id: 'Órfão', homebrew: null });
  assert.equal(calcular(antiga, comAntecedentes).doAntecedente[0].nome, 'Segredos da Cidade');
  assert.deepEqual(normalizarFicha(antiga).antecedente, antiga.antecedente);
  const wiki = normalizarFicha({ antecedente: { homebrew: { nome: 'Tea Seller', caracteristicas: [{ nome: 'Free Tea', texto: 'y' }] } } });
  assert.deepEqual([calcular(wiki, livro).antecedente.nome, calcular(wiki, livro).doAntecedente[0].nome], ['Tea Seller', 'Free Tea']);
  assert.deepEqual(calcular(normalizarFicha({}), livro).doAntecedente, []);
});

test('ficha vazia calcula sem classe nem raça', () => assert.equal(calcular(normalizarFicha({}), { classes: [], racas: [] }).pvMaximo, 8));

test('dados inválidos são descartados', () => {
  const f = normalizarFicha({ nivel: 99, nome: { a: 1 }, atributos: { str: 'x' }, magias: 'oi', ca: '', classe: { homebrew: { url: 'javascript:alert(1)', salvaguardas: ['foo', 'dex'] } } });
  assert.deepEqual([f.nivel, f.nome, f.atributos.str, f.magias, f.ca], [20, '', 10, [], null]);
  assert.equal(f.classe.homebrew.url, '');
  assert.deepEqual(f.classe.homebrew.salvaguardas, ['dex']);
  assert.deepEqual(normalizarFicha(f), f);
  assert.equal(normalizarClasse({ url: 'https://www.dandwiki.com/wiki/X' }).url, 'https://www.dandwiki.com/wiki/X');
});

test('ataque e descanso longo', () => {
  const f = normalizarFicha({ nivel: 5, dadosVidaGastos: 4, espacosGastos: [2], atributos: { str: 18 } });
  const c = calcular(f, livro);
  assert.deepEqual(calcularAtaque({ atributo: 'str', proficiente: true, bonus: 1 }, c), { acerto: 8, dano: 5 });
  assert.equal(calcularAtaque({ atributo: 'str', proficiente: true, bonus: 1, danoSemAtributo: true }, c).dano, 1);
  assert.equal(descansoLongo(f, c).dadosVidaGastos, 2);
  assert.equal(descansoLongo(f, c).espacosGastos[0], 0);
});

test('rolagens', () => {
  const sempre = (n) => () => n;
  assert.equal(rolar('2d6+3', { sorteio: sempre(4) }).total, 11);
  assert.equal(rolar('1d8 + 1d6 - 2', { sorteio: sempre(5) }).total, 8);
  assert.equal(rolar('d6+2', { sorteio: sempre(6), critico: true }).total, 14);
  for (const ruim of ['', 'abc', '2d', '999d6', '1d1', '2d6+', 'd6;alert(1)']) assert.equal(rolar(ruim), null, ruim);
  const fila = [3, 17];
  assert.equal(testar(2, 'desvantagem', () => fila.shift()).total, 5);
  for (let i = 0; i < 500; i++) assert.ok(rolar('d20').total >= 1 && rolar('d20').total <= 20);
});
