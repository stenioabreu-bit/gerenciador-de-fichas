// Acha no texto de uma magia ou habilidade o que dá para rolar: dano, cura, ataque mágico e teste de resistência.
// Lê o português do livro e da tradução e o inglês do D&D Wiki. Sem tela.
import { ATRIBUTOS } from './regras.js';

const NOMES = { str: 'força|strength', dex: 'destreza|dexterity', con: 'constituição|constitution', int: 'inteligência|intelligence', wis: 'sabedoria|wisdom', cha: 'carisma|charisma' };
const TIPOS = {
  ácido: 'ácido|acid', concussão: 'concussão|contundente|bludgeoning', cortante: 'cortante|slashing', elétrico: 'elétrico|relâmpago|raio|lightning', energia: 'energia|força|force', fogo: 'fogo|fire', frio: 'frio|gelo|cold',
  necrótico: 'necrótico|necrotic', perfurante: 'perfurante|piercing', psíquico: 'psíquico|psychic', radiante: 'radiante|radiant', trovejante: 'trovejante|trovão|thunder', veneno: 'veneno|poison',
};
const juntar = (mapa) => Object.values(mapa).join('|');
const achar = (mapa, palavra) => Object.keys(mapa).find((k) => mapa[k].split('|').includes(palavra.toLowerCase()));

const ORDINAL = '(?:[°ºª]|st|nd|rd|th)';
const NIVEL = '(?:n[ií]vel|level)';
const DADO = /(\d+)\s*d\s*(\d+)/gi;
const TIPO = new RegExp(`(?<!\\p{L})(${juntar(TIPOS)})(?!\\p{L})`, 'giu');
const RESISTENCIA = new RegExp(`(?:resistência|salvaguarda)\\s+(?:de\\s+)?(${juntar(NOMES)})|(${juntar(NOMES)})\\s+sav(?:e|ing)`, 'iu');
const ATAQUE = /ataques?[^.]{0,40}\b(?:com|de) magia|ataques? mágicos?|spell attack/i;
/** "+ 4", "+ seu modificador de Carisma", "+ your fighter level"... logo depois dos dados ou do 8 da CD. */
const PARCELA = new RegExp(
  `\\s*\\+\\s*(?:(\\d+)(?!\\s*d\\s*\\d)|(?:[oa]\\s+)?(?:(?:seu|sua|your|the)\\s+)?(?:modificador\\s+(?:de\\s+|d[oa]\\s+)?(?:(?:habilidade|atributo)\\s+(?:de\\s+)?)?(conjuração|${juntar(NOMES)})|(spellcasting|${juntar(NOMES)})(?:\\s+ability)?\\s+modifier|(bônus\\s+de\\s+proficiência|proficiency\\s+bonus)|(nível(?:\\s+d[eoa]\\s+\\p{L}+)?|(?:[\\p{L}'-]+\\s+){0,4}?level)))`,
  'iuy',
);

/** Soma as parcelas a partir de uma posição do texto. */
function somar(texto, inicio, { mods, prof, conjuracao }, nivel) {
  let total = 0;
  let fim = inicio;
  for (;;) {
    PARCELA.lastIndex = fim;
    const m = PARCELA.exec(texto);
    if (!m) return { total, fim };
    const [, numero, emPortugues, emIngles, proficiencia] = m;
    const nome = emPortugues ?? emIngles;
    if (numero) total += Number(numero);
    else if (nome) total += mods[achar(NOMES, nome) ?? conjuracao] ?? 0;
    else total += proficiencia ? prof : nivel;
    fim = PARCELA.lastIndex;
  }
}

// O que vem antes dos dados e mostra que eles não são a rolagem, e sim o quanto ela muda
const MUDANCA = /(?:aumenta\w*|increases?)\s+(?:em|e|by|para|pra|to)\s*$|(?:reduz\w*|reduced?|diminu\w+)\s+(?:em|por|by)\s*$|(?:máximo|maximum)\s+(?:de|of)\s*$|(?:ao invés de|em vez de|instead of)[^.]*$/i;
const MAIS = /(?:mais|plus|\+|jogue|role|roll)\s*(?:an?\s+(?:extra|additional)\s*)?$/i;
const POR_CADA = /^[^.]{0,60}(?:para|por|for)\s+(?:cada|each|every)/i;
const DE_NIVEL = new RegExp(`^\\s*(?:\\)|(?:no|ao|em|at)\\s+(?:o\\s+)?\\d+\\s*${ORDINAL})`, 'i');
const LIGACAO = /^\s*(?:(?:de\s+)?dano(?:\s+de)?\s+\p{L}+|\p{L}+\s+damage),?\s+(?:e|mais|assim como|and|plus|as well as)\s*$/iu;

/** Dano, cura, PV temporários ou uma jogada pedida pelo texto; null quando os dados são outra coisa. */
function classificar(antes, depois) {
  if (/^\s*(?:de\s+)?(?:pontos de vida tempor|temporary hit points)/i.test(depois)) return 'temporarios';
  if (/^\s*(?:de\s+)?(?:pontos de vida|hit points)/i.test(depois) || /(?:pontos de vida|hit points)[^.]{0,30}(?:igua(?:l|is) a|equal to)\s*$/i.test(antes)) return 'cura';
  if (/^\s*(?:(?:pontos?\s+)?de\s+)?dano(?! a menos)/i.test(depois) || /^\s*(?:(?:extra|additional|points? of)\s+)*(?:\p{L}+(?:,? or \p{L}+)?\s+)?damage/iu.test(depois)) return 'dano';
  if (new RegExp(`^\\s*de\\s+(?:${juntar(TIPOS)})\\s+(?:adicional|extra)`, 'iu').test(depois) || /^\s*(?:n?as jogadas de dano|to (?:the|your) damage)/i.test(depois)) return 'dano';
  if (/(?:dano|damage)[^.]{0,45}\s(?:igual a|equal to|é de|é|is)\s*$/i.test(antes)) return 'dano';
  return /(?:jogue|role|rolar|roll)\s*$/i.test(antes) ? 'rolar' : null;
}

function acharBases(texto, calc, nivel) {
  const bases = [];
  for (const m of texto.matchAll(DADO)) {
    const antes = texto.slice(0, m.index).split(/[.\n;]/).at(-1);
    const { total, fim } = somar(texto, m.index + m[0].length, calc, nivel);
    const [depois] = texto.slice(fim).split(/[.\n;]/);
    if (MUDANCA.test(antes) || DE_NIVEL.test(depois) || (MAIS.test(antes) && POR_CADA.test(depois))) continue;
    const tipo = classificar(antes, depois);
    if (!tipo) continue;
    const dado = { n: Number(m[1]), faces: Number(m[2]) };
    // o tipo do dano vem logo depois ("8d6 de dano de fogo") ou antes ("dano de fogo igual a 8d6")
    const perto = [...depois.slice(0, 45).split(/\d+d\d+|\(/)[0].matchAll(TIPO)];
    const doDano = tipo === 'dano' ? (perto.length ? perto : [...antes.slice(-45).matchAll(TIPO)]).map(([, t]) => achar(TIPOS, t)) : [];
    const ultima = bases.at(-1);
    if (tipo === 'dano' && ultima?.tipo === 'dano' && LIGACAO.test(texto.slice(ultima.fim, m.index))) {
      // "2d8 de dano de concussão e 4d6 de dano de frio" é uma rolagem só
      ultima.dados.push(dado);
      ultima.soma += total;
      ultima.de = [...new Set([...ultima.de, ...doDano])];
      ultima.fim = fim;
    } else bases.push({ tipo, dados: [dado], soma: total, de: [...new Set(doDano)], fim });
  }
  return bases;
}

/** Valores trocados num nível: "11° nível (3d8)", "3d6 no 6° nível", "no 14° nível, o dano aumenta para 2d8". */
function acharTrocas(texto) {
  const padroes = [
    [`(\\d+)\\s*${ORDINAL}?\\s*${NIVEL}\\s*\\(\\s*(\\d+)d(\\d+)\\s*\\)`, (m) => [m[1], m[2], m[3]]],
    [`(\\d+)d(\\d+)\\s+(?:no|ao|em|at)\\s+(?:o\\s+)?(\\d+)\\s*${ORDINAL}`, (m) => [m[3], m[1], m[2]]],
    [`(\\d+)\\s*${ORDINAL}?(?:\\s*(?:ou|or)\\s*\\d+\\s*${ORDINAL}?)?[\\s-]*${NIVEL}[^.]{0,120}?(?:aumenta\\w*|increases?)\\s+(?:para|pra|to)\\s+(\\d+)d(\\d+)`, (m) => [m[1], m[2], m[3]]],
  ];
  return padroes
    .flatMap(([padrao, ler]) => [...texto.matchAll(new RegExp(padrao, 'gi'))].map(ler))
    .map((m) => m.map(Number))
    .map(([desde, n, faces]) => ({ desde, n, faces }))
    .sort((a, b) => a.desde - b.desde);
}

/** "aumenta em 1d6 para cada dois níveis do espaço acima do 2°": {acimaDe: 2, passo: 2, dados: [{n: 1, faces: 6}], maximo}. */
function acharAumento(texto) {
  for (const frase of texto.split(/[.\n]/)) {
    const m = /(?:para|por|for)\s+(?:(?:cada|each|every)\s+)?(dois|two)?[^.]{0,45}?(?:n[ií]ve(?:l|is)|espaços?|levels?)[^.]{0,45}?(?:acima d[oe]|maior(?:es)? (?:do )?que o|superior(?:es)? ao?|above|higher than)\s+(?:the\s+)?(\d+)/i.exec(frase);
    if (!m) continue;
    const dados = [...frase.matchAll(DADO)].filter((d) => /(?:aumenta\w*|increases?)\s+(?:em|e|by)\s*$/i.test(frase.slice(0, d.index)) || MAIS.test(frase.slice(0, d.index)));
    if (!dados.length) continue;
    const maximo = /(?:máximo|maximum)\s+(?:de|of)\s+(\d+)d\d+/i.exec(frase)?.[1];
    return { acimaDe: Number(m[2]), passo: m[1] ? 2 : 1, dados: dados.map((d) => ({ n: Number(d[1]), faces: Number(d[2]) })), maximo: maximo ? Number(maximo) : Infinity };
  }
  return null;
}

const escrever = ({ dados, soma }) => dados.map(({ n, faces }) => `${n}d${faces}`).join('+') + (soma ? `${soma < 0 ? '-' : '+'}${Math.abs(soma)}` : '');

/** Menor círculo de um texto que rende mais com espaços maiores, ou null. circulo é o da magia; habilidade não tem. */
export function cresceDesde(texto, circulo = 0) {
  const aumento = acharAumento(texto);
  return aumento?.acimaDe ?? (circulo > 0 && acharTrocas(texto).length ? circulo : null);
}

/**
 * Lê o texto para um personagem. calc vem de calcular(); magia diz se o texto é de uma magia; circulo é o espaço usado
 * e dado, o valor da tabela da classe que substitui o do texto ("3d6" do Ataque Furtivo).
 * Devolve {rolagens: [{tipo, expressao, de}], ataque, teste: {atributo, cd} | null}.
 */
export function lerTexto(texto, calc, { nivel, magia = false, circulo = 0, dado = '' }) {
  const bases = acharBases(texto, calc, nivel);
  const [, n, faces] = /^(\d*)d(\d+)$/i.exec(dado) ?? [];
  if (faces) {
    const daTabela = { n: Number(n || 1), faces: Number(faces) };
    if (bases.length) bases[0].dados[0] = daTabela;
    else bases.push({ tipo: 'rolar', dados: [daTabela], soma: 0, de: [] });
  }

  // truques e habilidades mudam com o nível do personagem; magias de círculo, com o espaço usado
  const troca = !faces && acharTrocas(texto).filter((t) => t.desde <= (circulo || nivel)).at(-1);
  if (troca) {
    const alvo = bases.find((b) => b.dados[0].faces === troca.faces) ?? (bases.length === 1 ? bases[0] : null);
    if (alvo) alvo.dados[0] = { n: troca.n, faces: troca.faces };
  }
  const aumento = acharAumento(texto);
  const vezes = aumento ? Math.floor((circulo - aumento.acimaDe) / aumento.passo) : 0;
  if (vezes > 0) {
    const umPorBase = aumento.dados.length > 1 && aumento.dados.length === bases.length && aumento.dados.every((d) => d.faces === aumento.dados[0].faces);
    bases.forEach((b, i) => {
      for (const extra of umPorBase ? [aumento.dados[i]] : aumento.dados) {
        const alvo = b.dados.find((d) => d.faces === extra.faces);
        if (!alvo) continue;
        alvo.n = Math.min(aumento.maximo, alvo.n + extra.n * vezes);
        break;
      }
    });
  }

  const unicas = new Map();
  for (const b of bases) {
    const expressao = escrever(b);
    const igual = unicas.get(b.tipo + expressao);
    if (igual) igual.de = [...new Set([...igual.de, ...b.de])];
    else unicas.set(b.tipo + expressao, { tipo: b.tipo, expressao, de: b.de });
  }
  return { rolagens: [...unicas.values()].slice(0, 6), ataque: Boolean(calc.conjuracao && ATAQUE.test(texto)), teste: acharTeste(texto, calc, nivel, magia) };
}

/**
 * O que uma magia ou habilidade da ficha rola agora. item = {nome, texto, circulo}; circulo só existe em magia, e
 * escolhido é o círculo do espaço que a pessoa quer gastar. Devolve lerTexto() mais {magia, circulo, minimo, circulos}.
 */
export function lerItem({ nome, texto, circulo: doTexto }, { ficha, calc }, escolhido) {
  const magia = doTexto !== undefined;
  const minimo = cresceDesde(texto, doTexto);
  const circulos = minimo ? calc.espacos.flatMap((total, i) => (total && i + 1 >= minimo ? [i + 1] : [])) : [];
  const circulo = circulos.includes(escolhido) ? escolhido : circulos[0] ?? minimo ?? doTexto ?? 0;
  const dado = calc.recursos.find(([recurso]) => recurso.toLowerCase() === nome.toLowerCase())?.[1];
  const lido = lerTexto(texto, calc, { nivel: ficha.nivel, magia, circulo, dado });
  return { ...lido, ataque: lido.ataque && (magia || lido.rolagens.length > 0), magia, circulo, minimo, circulos };
}

function acharTeste(texto, calc, nivel, magia) {
  const m = RESISTENCIA.exec(texto);
  if (!m) return null;
  // a CD pode estar escrita junto do teste, vir de uma conta ("8 + ...") ou ser a das magias
  const fixa = /^\s*\(?(?:CD|DC)\s+(\d+)/i.exec(texto.slice(m.index + m[0].length)) ?? /\bDC (\d+)\s*$/i.exec(texto.slice(0, m.index));
  const conta = /\b(?:CD|DC)\b[^.]{0,90}?\b8(?=\s*\+)/i.exec(texto);
  const cd = fixa ? Number(fixa[1]) : conta ? 8 + somar(texto, conta.index + conta[0].length, calc, nivel).total : magia || /\bCD\b[^.]{0,40}magia|spell save DC/i.test(texto) ? calc.cdMagia : null;
  return { atributo: ATRIBUTOS[achar(NOMES, m[1] ?? m[2])], cd };
}
