// Tradução dos textos em inglês da ficha. O tradutor (tradutor.js) roda no próprio navegador: o texto não vai para
// servidor nenhum.
import { PERICIAS } from './regras.js';
import { abrirTradutor } from './tradutor.js';

const contar = (texto, palavras) => texto.match(new RegExp(`(?<!\\p{L})(?:${palavras})(?!\\p{L})`, 'giu'))?.length ?? 0;
const ingles = (texto) => contar(texto, 'the|you|your|and|with|when|this|that|of|or|can|is|are|to|for|from|an|at|by|it');
const portugues = (texto) => contar(texto, 'os|um|uma|você|seu|sua|de|da|do|das|dos|que|com|para|não|em|ao|é|ou|por|quando') + (/[ãõçê]/i.test(texto) ? 1 : 0);
export const emIngles = (texto) => ingles(texto) > portugues(texto);
const jaTraduzido = (texto) => portugues(texto) > ingles(texto);

const CAMPOS = new Set(['texto', 'armaduras', 'armas', 'ferramentas', 'equipamento', 'bonusLivre', 'tamanho', 'idiomas', 'periciasLivre']);
/** Lugares com texto dos campos dados: [{dono, chave}]. */
function textosDe(valor, campos = CAMPOS) {
  if (!valor || typeof valor !== 'object') return [];
  return Object.entries(valor).flatMap(([chave, v]) => (typeof v !== 'string' ? textosDe(v, campos) : campos.has(chave) ? [{ dono: valor, chave }] : []));
}
/**
 * Nomes de classe, habilidade e magia não são traduzidos ("Chill Bolt" viraria "Parafuso de calafrio"), nem quando uma
 * descrição cita outro. Os de uma palavra só ficam de fora, porque também aparecem com o sentido comum.
 */
const nomesDe = (objeto) => [...new Set(textosDe(objeto, new Set(['nome'])).map(({ dono }) => dono.nome.trim()))].filter((nome) => nome.includes(' ')).sort((a, b) => b.length - a.length);
export const temIngles = (objeto) => textosDe(objeto).some(({ dono, chave }) => emIngles(dono[chave]));

const NUMERO = '\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?';
const MEDIDAS = [[/^f/i, 0.3, 'meter'], [/^m/i, 1.5, 'kilometer']];
/** Pés viram metros e milhas viram quilômetros, na conta do livro em português: 5 pés = 1,5 m. */
export const converterMedidas = (texto) =>
  texto.replace(new RegExp(`((?:(?:${NUMERO})\\s*(?:/|to|or|and|by|x|–|-)\\s*)*(?:${NUMERO}))(\\s*-?\\s*)(feet|foot|ft\\b\\.?|miles?)(?!\\p{L})`, 'giu'), (_, numeros, entre, medida) => {
    const [, fator, nome] = MEDIDAS.find(([qual]) => qual.test(medida));
    const convertidos = numeros.replace(new RegExp(NUMERO, 'g'), (n) => String(Math.round(Number(n.replaceAll(',', '')) * fator * 10) / 10));
    return `${convertidos}${entre || ' '}${nome}${entre.includes('-') || convertidos === '1' ? '' : 's'}`;
  });

// ---------- termos do jogo
// Tradutor nenhum acerta o vocabulário do D&D sempre ("saving throw" vira "lançamento de economia"). Então cada termo sai
// do texto em inglês como um código (X1, X2...), que o tradutor só copia, e volta depois com as palavras do livro.
const DANOS = { acid: 'ácido', bludgeoning: 'de concussão', cold: 'de frio', fire: 'de fogo', force: 'de energia', lightning: 'elétrico', necrotic: 'necrótico', piercing: 'perfurante', poison: 'de veneno', psychic: 'psíquico', radiant: 'radiante', slashing: 'cortante', thunder: 'trovejante' };
const ATRIBUTO = { strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma' };
const PERICIA = Object.fromEntries(Object.entries(PERICIAS).map(([id, [nome]]) => [id.replaceAll('-', ' '), nome]));
const ACAO = { dash: 'Disparada', dodge: 'Esquivar', disengage: 'Desengajar', hide: 'Esconder', help: 'Ajudar', ready: 'Preparar', search: 'Procurar' };
const opcoes = (mapa) => Object.keys(mapa).join('|');
const de = (mapa, nome) => mapa[nome.toLowerCase()];
const regra = (padrao) => new RegExp(`(?<![\\p{L}\\d])(?:${padrao})(?![\\p{L}\\d])`, 'giu');

const DADOS = '\\d+d\\d+(?:\\s*\\+\\s*\\d+)?';
const PARCELAS = "(?:\\s*\\+\\s*(?:your|the) (?:[\\p{L}'-]+ ){1,5}?(?:modifier|bonus|level))+";
const LISTA = `(?:${opcoes(DANOS)})(?:(?:, (?:and |or )?| and | or )(?:${opcoes(DANOS)}))*`;
const danos = (lista) => {
  const nomes = lista.match(new RegExp(opcoes(DANOS), 'gi')).map((d) => de(DANOS, d));
  return `dano ${nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} ${/ or /i.test(lista) ? 'ou' : 'e'} ` : ''}${nomes.at(-1)}`;
};
const extra = (sim) => (sim ? ' extra' : '');

// Frases que ficam melhores reescritas em inglês mesmo
const ANTES = [
  [`(${DADOS}${PARCELAS})\\s+(?:points of )?(${opcoes(DANOS)}) damage`, '$2 damage equal to $1'],
  ['deal(s?)(?= (?:an? )?(?:extra |additional )?(?:\\d|[a-z]+ damage))', 'cause$1'],
  ['take(s?)(?= (?:an? )?(?:extra |additional )?\\d+d\\d)', 'suffer$1'],
  ['on a failed (?:save|one)', 'if it fails'],
  ['half as much(?: damage)? on a success(?:ful (?:save|one))?', 'half that damage if it succeeds'],
  ['on a success(?:ful (?:save|one))?', 'if it succeeds'],
  ['on a hit', 'if it hits'],
  ['take(s?)(?= the [a-z]+ action)', 'use$1'],
  ['as normal', 'as usual'],
  ['knocked prone', 'knocked down'],
].map(([padrao, para]) => [regra(padrao), para]);

// [padrão, (grupos) => termo, gênero e número: m, f, mp, fp; '' quando não leva artigo; sem nada, o artigo fica como veio]
const TERMOS = [
  [`(?:an )?(extra |additional )?(${DADOS}) (extra |additional )?(?:points of )?(?:(${LISTA}) )?damage`, (e1, dados, e2, lista) => [`${dados} de ${lista ? danos(lista) : 'dano'}${extra(e1 ?? e2)}`, '']],
  [`(?:an )?(extra |additional )?(${DADOS}) (extra |additional )?(temporary )?hit points`, (e1, dados, e2, t) => [`${dados} pontos de vida${t ? ' temporários' : ''}${e1 ?? e2 ? ' extras' : ''}`, '']],
  [`(${LISTA}) damage`, (lista) => [danos(lista), 'm']],
  [`(?:DC (\\d+) )?(${opcoes(ATRIBUTO)}) saving throw(s?)`, (cd, a, s) => [`teste${s} de resistência de ${de(ATRIBUTO, a)}${cd ? ` CD ${cd}` : ''}`, s ? 'mp' : 'm']],
  ['saving throw(s?)', (s) => [`teste${s} de resistência`, s ? 'mp' : 'm']],
  [`(${opcoes(ATRIBUTO)})(?: \\((${opcoes(PERICIA)})\\))? check(s?)`, (a, p, s) => [`teste${s} de ${de(ATRIBUTO, a)}${p ? ` (${de(PERICIA, p)})` : ''}`, s ? 'mp' : 'm']],
  ['ability check(s?)', (s) => [`teste${s} de habilidade`, s ? 'mp' : 'm']],
  ['ability score(s?)', (s) => [`valor${s ? 'es' : ''} de habilidade`, s ? 'mp' : 'm']],
  ['(?:your|the) spell save DC', () => ['a CD das suas magias', '']],
  ['spell save DC', () => ['CD das magias', 'f']],
  ['(ranged|melee)? ?spell attack(s?)', (tipo, s) => [`ataque${s} ${{ ranged: 'à distância ', melee: 'corpo a corpo ' }[tipo?.toLowerCase()] ?? ''}com magia`, s ? 'mp' : 'm']],
  ['(attack|damage) roll(s?)', (tipo, s) => [`jogada${s} de ${/^a/i.test(tipo) ? 'ataque' : 'dano'}`, s ? 'fp' : 'f']],
  ['unarmed strike(s?)', (s) => [`ataque${s} desarmado${s}`, s ? 'mp' : 'm']],
  ['spell slot(s?)', (s) => [`espaço${s} de magia`, s ? 'mp' : 'm']],
  ['cantrip(s?)', (s) => [`truque${s}`, s ? 'mp' : 'm']],
  ['short or long rest', () => ['descanso curto ou longo', 'm']],
  ['(short|long) rest(s?)', (tipo, s) => [`descanso${s} ${/^s/i.test(tipo) ? 'curto' : 'longo'}${s}`, s ? 'mp' : 'm']],
  ['temporary hit points', () => ['pontos de vida temporários', 'mp']],
  ['hit point maximum', () => ['máximo de pontos de vida', 'm']],
  ['hit point(s?)', (s) => [`ponto${s} de vida`, s ? 'mp' : 'm']],
  ['hit dice', () => ['Dados de Vida', 'mp']],
  [`(${opcoes(ACAO)}) action`, (a) => [`ação de ${de(ACAO, a)}`, 'f']],
  ['turns', () => ['turnos', 'mp']],
  [`(${opcoes(ATRIBUTO)}) modifier`, (a) => [`modificador de ${de(ATRIBUTO, a)}`, 'm']],
  ['spellcasting ability', () => ['habilidade de conjuração', 'f']],
  ['proficiency bonus', () => ['bônus de proficiência', 'm']],
].map(([padrao, para]) => [regra(padrao), para]);

/** Devolve {texto, termos}: o inglês com os códigos e o que cada código vale. nomes são os que ficam no original. */
export function codificar(texto, nomes = []) {
  const termos = [];
  const comNomes = nomes.reduce((t, nome) => t.replace(new RegExp(`(?<![\\p{L}\\d])${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'gu'), () => `X${termos.push([nome])}`), converterMedidas(texto));
  const simples = ANTES.reduce((t, [padrao, para]) => t.replace(padrao, (...m) => comoEra(m[0], para.replace(/\$(\d)/g, (_, n) => m[n] ?? ''))), comNomes);
  return {
    termos,
    texto: TERMOS.reduce((t, [padrao, para]) => t.replace(padrao, (...m) => `X${termos.push(para(...m.slice(1, m.findIndex((x) => typeof x === 'number'))))}`), simples),
  };
}

// uma linha por palavra que concorda com o termo: masculino, feminino, masculino plural e feminino plural
const CONCORDANCIA = 'o a os as,um uma uns umas,do da dos das,no na nos nas,ao à aos às,pelo pela pelos pelas,num numa nuns numas,seu sua seus suas,este esta estes estas,esse essa esses essas,deste desta destes destas,desse dessa desses dessas,neste nesta nestes nestas,nesse nessa nesses nessas,todo toda todos todas,algum alguma alguns algumas,nenhum nenhuma nenhuns nenhumas,outro outra outros outras,dois duas dois duas'.split(',').map((l) => l.split(' '));
const COLUNA = { m: 0, f: 1, mp: 2, fp: 3 };
const ANTES_DO_TERMO = `((?:(?:${CONCORDANCIA.flat().join('|')}) ){0,2})`;
const concordar = (palavras, genero) => palavras.replace(/\p{L}+/gu, (p) => comoEra(p, CONCORDANCIA.find((l) => l.includes(p.toLowerCase()))[COLUNA[genero]]));

/** Põe os termos no lugar dos códigos; null se o tradutor perdeu algum. */
export function decodificar(texto, termos) {
  let pronto = texto;
  for (const [i, [termo, genero]] of termos.entries()) {
    const codigo = new RegExp(`(?<!\\p{L})${ANTES_DO_TERMO}X${i + 1}(?!\\d)`, 'giu');
    if (!codigo.test(pronto)) return null;
    pronto = pronto.replace(codigo, (tudo, antes, onde, inteiro) => {
      const novo = (genero ? concordar(antes, genero) : genero === '' ? antes.replace(/(?:um|uma|o|a) $/i, '') : antes) + termo;
      return /(?:^|[.!?:•]\s*)$/.test(inteiro.slice(0, onde)) ? maiuscula(novo) : novo;
    });
  }
  return pronto;
}

/** Acertos no que não vai em código. */
const DEPOIS = [
  [/testículo(s?)/gi, 'teste$1'],
  [new RegExp(`(?<!\\p{L})${ANTES_DO_TERMO}feitiço(s?)(?!\\p{L})`, 'giu'), (_, antes, s) => `${concordar(antes, s ? 'fp' : 'f')}magia${s}`],
  [/(\d)o(?![\p{L}\d])/gu, '$1º'],
  [/pontos? de (?:impacto|acerto|golpe|saúde|rebatidas?)/gi, (t) => (/^pontos/i.test(t) ? 'pontos de vida' : 'ponto de vida')],
  [/(?<!\p{L})D(?=(?:4|6|8|10|12|20|100)(?!\d))/gu, 'd'],
  [/\bDC\b/g, 'CD'],
  [/\bAC\b/g, 'CA'],
  [/\bHP\b/g, 'PV'],
  [/\bDM\b|\bMestre d[eao]s? (?:Masmorras?|Calabouços?|Jogos?)/g, 'Mestre'],
];
export const usarTermos = (texto) => DEPOIS.reduce((t, [padrao, para]) => t.replace(padrao, para), texto);

const maiuscula = (texto) => texto.replace(/^\p{L}/u, (l) => l.toUpperCase());
const comoEra = (antes, depois) => (/^\p{Lu}/u.test(antes) ? maiuscula(depois) : depois);

const TAMANHO = { tiny: 'Miúdo', small: 'Pequeno', medium: 'Médio', large: 'Grande', huge: 'Enorme', gargantuan: 'Imenso' };
const LOTE = 8; // trechos por vez, para o andamento aparecer
const temPalavra = (trecho) => /\p{L}{2}/u.test(trecho);
const TITULO = /^(?:\p{Lu}[\p{L}'’-]*|of|the|and|to|in|with|for|an?)(?: (?:\p{Lu}[\p{L}'’-]*|of|the|and|to|in|with|for|an?)){0,6}$/u;
const comoTitulo = (trecho) => (TITULO.test(trecho) ? trecho.toLowerCase() : trecho); // só maiúsculas atrapalham o tradutor

/** Devolve uma cópia com as descrições em português. avisar(texto) recebe o andamento. */
export async function traduzir(objeto, avisar, signal, abrir = abrirTradutor) {
  const tradutor = await abrir(avisar, signal);
  const copia = structuredClone(objeto);
  const nomes = nomesDe(copia);
  const textos = textosDe(copia).filter(({ dono, chave }) => temPalavra(dono[chave]) && !jaTraduzido(dono[chave]));
  // linha a linha e, nas tabelas, célula a célula, para manter o formato; o que se repete é traduzido uma vez só
  const partir = (texto) => texto.split(/(\n| \| )/);
  const prontos = new Map();
  const faltam = [...new Set(textos.flatMap(({ dono, chave }) => partir(dono[chave])))].filter((trecho) => {
    const tamanho = TAMANHO[trecho.trim().toLowerCase()];
    if (tamanho) prontos.set(trecho, tamanho);
    return !tamanho && !nomes.includes(trecho.trim()) && temPalavra(trecho);
  });
  faltam.sort((a, b) => a.length - b.length); // um título junto de frases longas sai cortado
  try {
    for (let i = 0; i < faltam.length; i += LOTE) {
      signal?.throwIfAborted();
      avisar(`Traduzindo ${Math.min(i + LOTE, faltam.length)} de ${faltam.length} trechos…`);
      const lote = faltam.slice(i, i + LOTE);
      const codificados = lote.map((trecho) => codificar(comoTitulo(trecho), nomes));
      const saidas = await tradutor.traduzir(codificados.map((c) => c.texto));
      for (const [k, trecho] of lote.entries()) {
        const pronto = decodificar(saidas[k], codificados[k].termos) ?? (await tradutor.traduzir([converterMedidas(trecho)]))[0];
        // letra quebrada é sinal de que o tradutor se perdeu: melhor deixar o inglês
        prontos.set(trecho, pronto.includes('\uFFFD') ? trecho : maiuscula(usarTermos(pronto)));
      }
    }
  } finally {
    tradutor.fechar();
  }
  for (const { dono, chave } of textos) dono[chave] = partir(dono[chave]).map((trecho) => prontos.get(trecho) ?? trecho).join('');
  return copia;
}
