// O que ainda falta escolher na ficha e o que chegou ao subir de nível. Sem tela: a janela está em janela-pendencias.js.
// É lembrete, não trava: só entra aqui o que dá para conferir, e o jogador pode dispensar qualquer item.
import { calcular } from './regras.js';

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, três: 3, quatro: 4, one: 1, two: 2, three: 3, four: 4 };
const NUMERO = Object.keys(NUMEROS).join('|');
export const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const porNivel = (tabela, nivel) => tabela.filter(([desde]) => desde <= nivel).at(-1)?.[1] ?? 0;

// Magias conhecidas do cavaleiro e do trapaceiro arcanos, que não têm coluna na tabela da classe
const ARCANOS = [[3, 3], [4, 4], [7, 5], [8, 6], [10, 7], [11, 8], [13, 9], [14, 10], [16, 11], [19, 12], [20, 13]];
const ARCANA_MISTICA = [[11, 1], [13, 2], [15, 3], [17, 4]];
const ESPECIALIZACOES = { rogue: [[1, 2], [6, 4]], bard: [[3, 2], [10, 4]] };
// Habilidades em que o jogador fica com algumas das opções
const OPCOES = { 'Estilo de Luta': [[1, 1]], 'Dádiva do Pacto': [[1, 1]], Metamágica: [[3, 2], [10, 3], [17, 4]] };
export const opcoesDe = (nome, { recursos }, nivel) => (nome === 'Invocações Místicas' ? Number(recursos.find(([r]) => r === 'Invocações')?.[1]) || 0 : porNivel(OPCOES[nome] ?? [], nivel));

const recurso = ({ recursos }, padrao) => Number(recursos.find(([nome]) => padrao.test(nome))?.[1]) || 0;
export const circuloMaximo = ({ classe, espacos }, nivel) => Math.max(espacos.findLastIndex(Boolean) + 1, classe?.id === 'warlock' && nivel >= 11 ? 5 + porNivel(ARCANA_MISTICA, nivel) : 0);
export const nivelDaSubclasse = (classe) => Math.min(...classe.subclasses.flatMap((s) => s.habilidades.map((h) => h.nivel)));

/** Quantos truques e magias o personagem deve ter na ficha, e quantas prepara; 0 quando não dá para saber. */
function conjuracao(ficha, calc) {
  const { nivel } = ficha;
  const { classe, subclasse, mods, tracos } = calc;
  let truques = recurso(calc, /^(?:truques conhecidos|cantrips known)$/i);
  let magias = recurso(calc, /^(?:magias conhecidas|spells known)$/i);
  let preparadas = 0;
  if (!classe?.conjuracao && subclasse?.conjuracao) {
    truques = (classe.id === 'rogue' ? 3 : 2) + (nivel >= 10 ? 1 : 0);
    magias = porNivel(ARCANOS, nivel);
  }
  if (classe?.id === 'warlock') magias += porNivel(ARCANA_MISTICA, nivel);
  if (classe?.id === 'wizard') magias = 6 + 2 * (nivel - 1);
  if (['wizard', 'cleric', 'druid'].includes(classe?.id)) preparadas = Math.max(1, nivel + mods[classe.conjuracao]);
  if (classe?.id === 'paladin' && nivel >= 2) preparadas = Math.max(1, Math.floor(nivel / 2) + mods.cha);
  truques += tracos.filter((t) => /(?:conhece|possui) (?:um|o) truque|you know the .{1,40} cantrip/i.test(t.texto)).length;
  return { truques, magias, preparadas };
}

/** Quantos truques (círculo 0) ou magias ainda cabem; Infinity quando não há limite: o mago copia para o grimório e quem prepara vê a lista toda. */
export function vagasDeMagia(ficha, calc, circulo) {
  const { truques, magias } = conjuracao(ficha, calc);
  const limite = circulo === 0 ? truques : calc.classe?.id === 'wizard' ? 0 : magias;
  return limite ? Math.max(0, limite - ficha.magias.filter((m) => (m.nivel === 0) === (circulo === 0)).length) : Infinity;
}

/** Perícias que raça, classe e antecedente dão: {total, daClasse, fixas}. */
export function periciasDevidas({ classe, antecedente, tracos }) {
  const textos = tracos.map((t) => t.texto).join('\n');
  const livres = [...textos.matchAll(new RegExp(`(?:proficiência em|proficiency (?:in|with)) (${NUMERO}) (?:perícias?|skills?)`, 'gi'))].reduce((soma, [, n]) => soma + NUMEROS[n.toLowerCase()], 0);
  const daRaca = [...textos.matchAll(/(?:tem|ganha|adquire|possui) proficiência na perícia|proficiency in the [\p{L} ]+ skill/giu)].length;
  return { total: (classe?.pericias.escolher ?? 0) + (antecedente?.pericias.length ?? 0) + livres + daRaca, daClasse: classe?.pericias.de ?? [], doAntecedente: antecedente?.pericias ?? [] };
}

/** Pontos que o jogador distribui em "Outros": os livres da raça e 2 por incremento. Um talento vale um incremento. */
function pontosDevidos({ nivel }, { raca, daClasse, tracos }) {
  const daRaca = [...(raca?.bonusLivre ?? '').matchAll(new RegExp(`\\+(\\d) em (${NUMERO})`, 'gi'))].reduce((soma, [, n, vezes]) => soma + n * NUMEROS[vezes.toLowerCase()], 0);
  const niveis = new Set();
  for (const h of daClasse.filter((x) => /^(?:incremento no valor de habilidade|ability score (?:improvement|increase))/i.test(x.nome))) {
    niveis.add(h.nivel);
    for (const [, n] of h.texto.matchAll(/(\d+)\s*(?:[°ºª]|st|nd|rd|th)/g)) niveis.add(Number(n));
  }
  const talento = raca?.id === 'human-variant' || tracos.some((t) => /^(?:talento|feat)$/i.test(t.nome)) ? 2 : 0;
  return daRaca + talento + 2 * [...niveis].filter((n) => n <= nivel).length;
}

/** Tudo que falta, na ordem de resolver: [{id, tipo, texto, dica, ...}]. O id muda quando a exigência cresce. */
export function pendencias(ficha, calc) {
  const { nivel } = ficha;
  const { raca, subraca, classe, subclasse, antecedente } = calc;
  const lista = [];
  const falta = (tipo, texto, dica = '', extra = {}) => lista.push({ id: extra.total ? `${extra.nome ?? tipo}:${extra.total}` : tipo, tipo, texto, dica, ...extra });
  const vazia = (escolha) => !escolha.id && !escolha.homebrew;

  if (vazia(ficha.raca)) falta('raca', 'Falta escolher a raça');
  else if (raca?.subracas.length && !subraca) falta('subraca', 'Falta escolher a sub-raça', raca.nome);
  if (vazia(ficha.classe)) falta('classe', 'Falta escolher a classe');
  else if (classe?.subclasses.length && !subclasse && nivelDaSubclasse(classe) <= nivel) falta('subclasse', 'Falta escolher a subclasse', `${classe.nome} escolhe no nível ${nivelDaSubclasse(classe)}`);
  if (vazia(ficha.antecedente)) falta('antecedente', 'Falta escolher o antecedente');
  if (Object.values(ficha.atributos).every((v) => v === 10)) falta('atributos', 'Falta definir os valores de atributo', 'Todos ainda estão em 10');

  const contar = (tipo, total, tem, um, varios, dica, extra) => {
    if (total > tem) falta(tipo, `${total - tem === 1 ? 'Falta' : 'Faltam'} ${quantos(total - tem, um, varios)}`, dica, { total, ...extra });
  };
  const pontos = Object.values(ficha.ajustes).reduce((soma, n) => soma + Math.max(0, n), 0) + 2 * ficha.talentos.length;
  contar('aumento', pontosDevidos(ficha, calc), pontos, 'ponto de atributo para distribuir', 'pontos de atributo para distribuir', 'Vêm da raça e dos níveis; um talento vale 2 pontos');
  const graus = Object.values(ficha.pericias);
  if (classe || antecedente) contar('pericias', periciasDevidas(calc).total, graus.filter(Boolean).length, 'perícia', 'perícias', 'Somando classe, raça e antecedente');
  contar('especializacao', porNivel(ESPECIALIZACOES[classe?.id] ?? [], nivel), graus.filter((g) => g === 2).length, 'especialização em perícia', 'especializações em perícia', 'O bônus de proficiência conta em dobro');

  for (const h of [...calc.daClasse, ...calc.daSubclasse].filter((x) => x.opcoes?.length > 1)) {
    const total = opcoesDe(h.nome, calc, nivel);
    contar('opcoes', Math.min(total, h.opcoes.length), (ficha.escolhas[h.nome] ?? []).length, 'escolha', 'escolhas', `Em ${h.nome}`, { nome: h.nome });
  }

  const { truques, magias, preparadas } = conjuracao(ficha, calc);
  const circulo = circuloMaximo(calc, nivel);
  const deCirculo = ficha.magias.filter((m) => m.nivel > 0);
  contar('truques', truques, ficha.magias.length - deCirculo.length, 'truque', 'truques', 'Contando os da raça, se houver');
  if (circulo) contar('magias', magias, deCirculo.length, 'magia', 'magias', `${classe?.id === 'wizard' ? 'No grimório, ' : ''}${classe?.id === 'wizard' ? 'até' : 'Até'} o ${circulo}º círculo`);
  if (circulo) contar('preparar', preparadas, deCirculo.filter((m) => m.preparada).length, 'magia para preparar', 'magias para preparar', `Você prepara ${preparadas} por dia`);

  if (classe && !ficha.equipamento.trim()) falta('equipamento', 'Falta anotar o equipamento inicial');
  if (raca && !ficha.proficiencias.trim()) falta('proficiencias', 'Falta anotar os idiomas e outras proficiências');
  return lista;
}
export const abertas = (ficha, calc) => pendencias(ficha, calc).filter((p) => !ficha.dispensadas.includes(p.id));

/** O que o personagem ganhou desde o nível "antes": lista de frases. */
export function novidades(ficha, antes, livro) {
  const velha = { ...ficha, nivel: antes };
  const [a, b] = [calcular(velha, livro), calcular(ficha, livro)];
  const [ca, cb] = [conjuracao(velha, a), conjuracao(ficha, b)];
  const frases = [];
  const ganhou = (n, um, varios) => n > 0 && frases.push(quantos(n, um, varios));
  const maximo = circuloMaximo(b, ficha.nivel);
  ganhou(cb.truques - ca.truques, 'truque novo', 'truques novos');
  ganhou(cb.magias - ca.magias, `magia nova, até o ${maximo}º círculo`, `magias novas, até o ${maximo}º círculo`);
  b.espacos.forEach((total, i) => ganhou(total - a.espacos[i], `espaço de magia de ${i + 1}º círculo`, `espaços de magia de ${i + 1}º círculo`));
  ganhou((pontosDevidos(ficha, b) - pontosDevidos(velha, a)) / 2, 'aumento de atributo ou talento', 'aumentos de atributo ou talentos');
  if (b.classe?.subclasses.length && nivelDaSubclasse(b.classe) > antes && nivelDaSubclasse(b.classe) <= ficha.nivel) frases.push('a escolha da subclasse');
  if (b.prof > a.prof) frases.push(`bônus de proficiência +${b.prof}`);
  ganhou(b.pvCalculado - a.pvCalculado, 'ponto de vida no máximo', 'pontos de vida no máximo');
  const novas = [...b.daClasse, ...b.daSubclasse].filter((h) => h.nivel > antes).map((h) => h.nome);
  if (novas.length) frases.push(`${novas.length === 1 ? 'habilidade' : 'habilidades'}: ${[...new Set(novas)].join(', ')}`);
  return frases;
}
