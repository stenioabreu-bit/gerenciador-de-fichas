import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGINA_1, lerFichaPdf, separarHabilidades } from '../js/leitor-pdf.js';
import { calcular, calcularAtaque, normalizarFicha } from '../js/regras.js';

const sem = { habilidades: [], subclasses: [], recursos: [], espacos: [] };
const livro = {
  classes: [{ ...sem, id: 'rogue', nome: 'Ladino', dadoVida: 8, salvaguardas: ['dex', 'int'], subclasses: [{ id: 'ladrao', nome: 'Ladrão', habilidades: [] }] }, { ...sem, id: 'bard', nome: 'Bardo', dadoVida: 8, salvaguardas: ['dex', 'cha'], conjuracao: 'cha' }],
  racas: [{ id: 'elf', nome: 'Elfo', bonus: { dex: 2 }, deslocamento: 9, tracos: [], subracas: [{ id: 'floresta', nome: 'Elfo da Floresta', bonus: { wis: 1 }, deslocamento: 10.5, tracos: [] }] }],
  magias: [{ id: 'curar', nome: 'Curar Ferimentos', nivel: 1 }, { id: 'ilusao', nome: 'Ilusão Menor', nivel: 0 }],
  antecedentes: [{ nome: 'Nobre', caracteristicas: [] }], talentos: [],
  armas: [{ nome: 'Rapieira', dano: '1d8', tipo: 'perfurante', acuidade: true, distancia: false }],
};
const campo = (valor, [x1, y1, x2, y2], marca = false) => ({ nome: 'Campo sem sentido', marca, valor, x1, y1, x2, y2 });
/** Folha oficial com os nomes de campo trocados, em outra escala, como nas traduções. */
function folha(valores, { pericias = {}, resistencias = {} } = {}, escala = 1) {
  const linha = (y, x1, x2, valor, marca) => campo(valor, [x1, y - 4, x2, y + 4], marca);
  const linhas = (dados, alturas) => alturas.flatMap((y, i) => [linha(y, 112, 126, dados[i]?.[1] ?? ''), linha(y, 101, 107, Boolean(dados[i]?.[0]), true)]);
  const campos = [
    ...Object.entries(PAGINA_1).map(([id, r]) => campo(valores[id] ?? '', r)),
    ...linhas(resistencias, [581, 567, 554, 540, 527, 513]),
    ...linhas(pericias, Array.from({ length: 18 }, (_, i) => 466 - i * 13.5)),
  ].map((c) => ({ ...c, x1: c.x1 * escala, x2: c.x2 * escala, y1: c.y1 * escala, y2: c.y2 * escala }));
  return { largura: 612 * escala, altura: 792 * escala, campos, textos: [] };
}
const PERSONAGEM = { nome: 'Lia', classe: 'Ladina (ladrão) nível 3', raca: 'Wood Elf', antecedente: 'Noble', str: '8', dex: '18', con: '14', int: '12', wis: '11', cha: '10', ca: '14', deslocamento: '35ft', pvMaximo: '24', pv: '9', arma0: 'Rapieira', acerto0: '+6', dano0: '1d8+4', po: '30' };

test('a folha oficial é lida pela posição, em qualquer escala', () => {
  for (const escala of [1, 0.97]) {
    // em português a sexta linha é Furtividade: +8 com Des 18 e proficiência 2 é especialização
    const { mudancas, avisos } = lerFichaPdf([folha(PERSONAGEM, { pericias: { 0: [true, '+6'], 5: [true, '+8'] }, resistencias: { 1: [true, '+6'], 3: [true, '+3'] } }, escala)], { livro });
    const ficha = normalizarFicha(mudancas);
    const calc = calcular(ficha, livro);
    assert.deepEqual([ficha.nome, ficha.nivel, calc.classe.nome, calc.subclasse.nome, calc.subraca.nome, calc.antecedente.nome], ['Lia', 3, 'Ladino', 'Ladrão', 'Elfo da Floresta', 'Nobre']);
    assert.deepEqual([calc.totais.dex, ficha.atributos.dex, calc.totais.wis], [18, 16, 11]); // sem contar a raça duas vezes
    assert.deepEqual([ficha.pericias.acrobatics, ficha.pericias.stealth, ficha.pericias.history], [1, 2, 0]);
    assert.deepEqual([ficha.ca, ficha.deslocamento, ficha.pvMaximo, ficha.salvaguardas], [null, null, null, null]); // iguais aos calculados
    assert.deepEqual([ficha.pv, calc.pvMaximo, calc.ca, calc.deslocamento, ficha.dinheiro], [9, 24, 14, 10.5, '30 PO']);
    assert.deepEqual(calcularAtaque(ficha.ataques[0], calc), { acerto: 6, dano: 4 });
    assert.deepEqual(avisos, []);
  }
});

test('o que não está no livro vira aviso e anotação, sem se perder', () => {
  const { mudancas, avisos } = lerFichaPdf([folha({ ...PERSONAGEM, classe: 'Bucaneiro 2', raca: 'Dhampir', pvMaximo: '16', pv: '28' })], { livro });
  assert.equal(avisos.length, 4); // classe, raça, bônus da raça e PV
  assert.deepEqual([mudancas.nivel, mudancas.pv, mudancas.atributos.dex, 'classe' in mudancas], [2, 16, 18, false]);
  assert.match(mudancas.notas, /Bucaneiro 2.*Dhampir/);
  const homebrew = [{ tipo: 'classe', conteudo: { nome: 'Bucaneiro', subclasses: [], salvaguardas: [], dadoVida: 10 } }];
  assert.equal(lerFichaPdf([folha({ ...PERSONAGEM, classe: 'BUCANEIRO 2' })], { livro: { ...livro }, homebrew: homebrew.map((x) => ({ ...x, conteudo: { ...sem, ...x.conteudo } })) }).mudancas.classe.homebrew.nome, 'Bucaneiro');
});

test('magias em inglês ou com erro de digitação acham a do livro e o círculo vem da posição', () => {
  const pagina = { largura: 612, altura: 792, textos: [], campos: [campo('Cure Wounds', [41, 422, 199, 432]), campo(true, [32, 421, 38, 430], true), campo('Minor Ilusion\nIlusao Menor', [40, 607, 199, 620]), campo('Raio Inventado', [230, 606, 388, 616])] };
  const { mudancas } = lerFichaPdf([folha(PERSONAGEM), folha({}), pagina], { livro });
  assert.deepEqual(mudancas.magias.map((m) => [m.id, m.nome, m.nivel, m.preparada]), [['curar', 'Curar Ferimentos', 1, true], ['ilusao', 'Ilusão Menor', 0, false], ['', 'Raio Inventado', 3, false]]);
});

test('outro modelo é lido pelo nome dos campos', () => {
  const campos = Object.entries({ CharacterName: 'Lia', 'CLASS  LEVEL': 'Bard 2', RACE: 'Elf', STR: '10', DEX: '14', CON: '12', INT: '10', WIS: '10', CHA: '16', Stealth: '+4', MaxHP: '15', spellName0: 'Cure Wounds' }).map(([nome, valor], i) => ({ nome, marca: false, valor, x1: 10, y1: i * 20, x2: 60, y2: i * 20 + 10 }));
  const { mudancas } = lerFichaPdf([{ largura: 600, altura: 800, campos, textos: [] }], { livro });
  assert.deepEqual([mudancas.nome, mudancas.classe.id, mudancas.nivel, mudancas.atributos.dex, mudancas.pericias.stealth, mudancas.magias[0].id], ['Lia', 'bard', 2, 12, 1, 'curar']);
});

test('PDF que não é ficha não vira ficha', () => {
  assert.equal(lerFichaPdf([{ largura: 595, altura: 842, campos: [], textos: [{ texto: 'Recibo', x: 50, y: 700 }] }], { livro }), null);
  assert.equal(lerFichaPdf([], { livro }), null);
});

test('o quadro de características vira habilidades separadas', () => {
  assert.deepEqual(separarHabilidades('- Visão: enxerga a\n18 m.\n- Golpe - soma 1d4.\n\nLADINA (nível 2)\nGíria de ladrão.'), [{ nome: 'Visão', texto: 'enxerga a 18 m.' }, { nome: 'Golpe', texto: 'soma 1d4.' }, { nome: 'LADINA (nível 2)', texto: 'Gíria de ladrão.' }]);
});

test('atualizar mantém o que o PDF não traz', () => {
  const base = normalizarFicha({ nome: 'Lia', nivel: 1, classe: { id: 'rogue' }, subclasse: 'ladrao', notas: 'Minhas notas', talentos: [{ nome: 'Atleta', texto: '' }], ataques: [{ nome: 'Rapieira', atributo: 'dex', golpe: 'corte' }] });
  const { mudancas } = lerFichaPdf([folha({ ...PERSONAGEM, classe: 'Ladino 2', habilidades: 'Sorte: rola de novo.' })], { livro, base });
  assert.deepEqual([mudancas.nivel, 'subclasse' in mudancas, 'notas' in mudancas, mudancas.ataques[0].golpe], [2, false, false, 'corte']);
  assert.deepEqual(mudancas.talentos.map((t) => t.nome), ['Atleta', 'Sorte']);
});
