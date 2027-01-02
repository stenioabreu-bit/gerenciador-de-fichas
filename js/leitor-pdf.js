// Transforma o que está escrito numa ficha em PDF em dados da ficha. Sem DOM: quem abre o arquivo é janela-pdf.js.
// Página: {largura, altura, campos: [{nome, marca, valor, x1, y1, x2, y2}], textos: [{texto, x, y}]}, com y de baixo para cima.
// A folha oficial é lida pela posição, porque cada tradução dá outro nome aos campos, e alguns nomes estão trocados.
import { nomeEmPortugues } from './nomes-ingles.js';
import { ATRIBUTOS, PERICIAS, calcular, normalizarFicha } from './regras.js';

const [LARGURA, ALTURA] = [612, 792]; // a folha oficial; as outras são medidas em proporção
const CHAVES = Object.keys(ATRIBUTOS);
// campo -> retângulo na folha oficial
export const PAGINA_1 = {
  classe: [270, 728, 376, 744], antecedente: [384, 728, 470, 744], jogador: [480, 728, 570, 744], nome: [48, 708, 221, 731], raca: [269, 702, 376, 718], tendencia: [384, 702, 474, 718], xp: [480, 702, 570, 718],
  inspiracao: [97, 644, 118, 661], prof: [97, 606, 118, 623], ca: [234, 626, 261, 651], deslocamento: [344, 618, 380, 651],
  str: [37, 612, 78, 638], dex: [37, 540, 78, 566], con: [37, 469, 78, 495], int: [37, 397, 78, 423], wis: [37, 326, 78, 351], cha: [37, 254, 78, 280],
  pvMaximo: [291, 585, 380, 595], pv: [231, 549, 380, 579], pvTemporario: [231, 497, 380, 528], dadosTotal: [247, 464, 295, 474], dados: [232, 440, 295, 461],
  tracos: [419, 603, 572, 651], ideais: [419, 548, 572, 582], ligacoes: [419, 492, 572, 527], defeitos: [419, 438, 572, 472],
  ...Object.fromEntries([385, 365, 344].flatMap((y, i) => [[`arma${i}`, [224, y, 286, y + 14]], [`acerto${i}`, [292, y, 322, y + 14]], [`dano${i}`, [328, y, 389, y + 14]]])),
  ataques: [223, 225, 389, 338], pc: [230, 175, 259, 193], pp: [230, 149, 259, 167], pe: [230, 123, 259, 141], po: [230, 98, 259, 115], pl: [230, 72, 259, 89],
  proficiencias: [34, 36, 200, 165], equipamento: [269, 36, 389, 199], habilidades: [412, 36, 578, 405],
};
const LINHAS_TR = [581, 567, 554, 540, 527, 513]; // altura de cada teste de resistência
const LINHAS_PERICIA = Array.from({ length: 18 }, (_, i) => 466 - i * 13.5);
const PAGINA_2 = { idade: [266, 725, 372, 741], altura: [379, 725, 465, 741], peso: [475, 725, 573, 741], olhos: [265, 699, 372, 715], pele: [379, 699, 469, 715], cabelos: [475, 699, 573, 715], aliados: [225, 442, 401, 661], historia: [35, 37, 199, 407], maisHabilidades: [224, 212, 577, 417], tesouro: [224, 37, 577, 189] };
// página de magias: [coluna, altura do cabeçalho] de cada círculo; os nomes ficam abaixo dele
const CIRCULOS = [[0, 650], [0, 467], [0, 240], [1, 635], [1, 410], [1, 183], [2, 635], [2, 465], [2, 296], [2, 155]];
const coluna = (x) => (x < 210 ? 0 : x < 398 ? 1 : 2);

const EM_PORTUGUES = ['acrobatics', 'arcana', 'athletics', 'performance', 'deception', 'stealth', 'history', 'intimidation', 'insight', 'investigation', 'animal-handling', 'medicine', 'nature', 'perception', 'persuasion', 'sleight-of-hand', 'religion', 'survival'];
const EM_INGLES = ['acrobatics', 'animal-handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight-of-hand', 'stealth', 'survival'];

const simples = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Palavras sem a vogal do fim, para "Ladina" achar "Ladino" e "Elf", "Elfo". */
const raizes = (t) => simples(t).split(' ').filter((p) => p && !/^(?:d[aeo]s?|of|the|e|and)$/.test(p)).map((p) => p.replace(/[aeo]+$/, '') || p);
const NOMES_PERICIA = [...Object.entries(PERICIAS).flatMap(([id, [nome]]) => [[simples(nome), id], [simples(id), id]]), ['blefar', 'deception'], ['blefe', 'deception'], ['lidar com animais', 'animal-handling'], ['trato com animais', 'animal-handling'], ['percepcao', 'perception']];
const periciaDe = (texto) => NOMES_PERICIA.find(([nome]) => simples(texto).startsWith(nome))?.[1];
const inteiro = (t) => { const m = /[-−+]?\s*\d+/.exec(t ?? ''); return m ? Number(m[0].replace('−', '-').replace(/\s/g, '')) : null; };

const naFolha = ({ largura, altura }, { x1, y1, x2, y2 }) => ({ x: ((x1 + x2) / 2 / largura) * LARGURA, y: ((y1 + y2) / 2 / altura) * ALTURA });
const meio = ([x1, y1, x2, y2]) => ({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 });
const limparTexto = (t) => String(t ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim();

/** Campo mais perto de um ponto da folha, se houver um dentro do limite. */
function campoEm(campos, ponto, limite) {
  const [perto] = campos.map((c) => ({ c, longe: Math.hypot(c.x - ponto.x, c.y - ponto.y) })).sort((a, b) => a.longe - b.longe);
  return perto?.longe <= limite ? perto.c : null;
}
/** Texto impresso dentro de um retângulo, linha a linha. Serve para PDF sem campos, como o que passou por "Imprimir em PDF". */
function textoEm(textos, [x1, y1, x2, y2]) {
  const linhas = [];
  for (const t of textos.filter(({ x, y }) => x >= x1 - 3 && x <= x2 && y >= y1 - 2 && y <= y2 + 1).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const linha = linhas.find((l) => Math.abs(l.y - t.y) < 3);
    if (linha) linha.texto += (linha.texto.endsWith(' ') || t.texto.startsWith(' ') ? '' : ' ') + t.texto;
    else linhas.push({ y: t.y, texto: t.texto });
  }
  const passo = Math.min(...linhas.slice(1).map((l, i) => linhas[i].y - l.y));
  return linhas.map((l, i) => (i && linhas[i - 1].y - l.y > passo * 1.6 ? '\n' : '') + l.texto.trim()).join('\n'); // vão maior é linha em branco
}

/** Lê a folha oficial. Devolve {valores, resistencias, pericias, magias, usados} ou null se o PDF é de outro modelo. */
function lerFolhaOficial(paginas) {
  const [frente] = paginas;
  const folhas = paginas.map((p) => ({
    textos: p.textos.map((t) => ({ ...t, x: (t.x / p.largura) * LARGURA, y: (t.y / p.altura) * ALTURA })),
    escritos: p.campos.filter((c) => !c.marca).map((c) => ({ ...c, ...naFolha(p, c) })),
    marcas: p.campos.filter((c) => c.marca).map((c) => ({ ...c, ...naFolha(p, c) })),
  }));
  const comCampos = folhas[0].escritos.length > 0;
  const ler = (folha, mapa, limite = 18) => Object.fromEntries(Object.entries(mapa).map(([id, r]) => [id, limparTexto(comCampos ? campoEm(folha?.escritos ?? [], meio(r), limite)?.valor : textoEm(folha?.textos ?? [], r))]));

  const rotulos = folhas[0].textos.filter(({ x }) => x > 125 && x < 205);
  if (comCampos) {
    const achados = Object.values(PAGINA_1).filter((r) => campoEm(folhas[0].escritos, meio(r), 18)).length;
    if (achados < Object.keys(PAGINA_1).length * 0.8) return null;
  } else if (rotulos.filter((t) => periciaDe(t.texto)).length < 15 || Math.abs(frente.largura / frente.altura - LARGURA / ALTURA) > 0.03) return null;

  const numeroEm = (x, y) => inteiro(comCampos ? campoEm(folhas[0].escritos, { x, y }, 6)?.valor : textoEm(folhas[0].textos, [110, y - 5, 128, y + 4]));
  const marcaEm = (folha, x, y, limite = 6) => Boolean(campoEm(folha.marcas, { x, y }, limite)?.valor);
  // a ordem das perícias muda com o idioma: vale o nome impresso ao lado e, sem ele, a ordem em português
  const ingles = folhas[0].textos.some((t) => /animal handling/i.test(t.texto));
  const linhaDe = (y, i) => periciaDe(rotulos.find((t) => Math.abs(t.y - y) < 6 && periciaDe(t.texto))?.texto ?? '') ?? (ingles ? EM_INGLES : EM_PORTUGUES)[i];

  const magias = [];
  const gastos = {};
  if (folhas[2]) {
    const { escritos, marcas, textos } = folhas[2];
    const linhas = comCampos ? escritos.filter((c) => c.valor && c.y < 622 && c.x2 - c.x1 > 120) : textos.filter((t) => t.y < 622 && t.y > 38 && t.texto.trim().length > 2 && t.texto !== t.texto.toUpperCase());
    for (const c of linhas) {
      const nivel = CIRCULOS.findLastIndex(([col, y]) => col === coluna(c.x) && y - 12 > c.y);
      if (nivel < 0) continue;
      const preparada = marcas.some((m) => m.valor && coluna(m.x + 8) === coluna(c.x) && Math.abs(m.y - c.y) < 6);
      limparTexto(c.valor ?? c.texto).split('\n').filter(Boolean).forEach((nome) => magias.push({ nome: nome.trim(), nivel, preparada: preparada && nivel > 0 }));
    }
    if (comCampos) CIRCULOS.forEach(([col, y], n) => { if (n) gastos[n] = inteiro(campoEm(escritos, { x: [150, 338, 525][col], y }, 14)?.valor); });
  }
  return {
    valores: { ...ler(folhas[0], PAGINA_1), ...ler(folhas[1], PAGINA_2) },
    resistencias: Object.fromEntries(CHAVES.map((a, i) => [a, { marca: marcaEm(folhas[0], 104, LINHAS_TR[i]), bonus: numeroEm(120, LINHAS_TR[i]) }])),
    pericias: Object.fromEntries(LINHAS_PERICIA.map((y, i) => [linhaDe(y, i), { marca: marcaEm(folhas[0], 104, y), bonus: numeroEm(119, y) }])),
    magias,
    gastos,
  };
}

// outros modelos preenchíveis em inglês ou português: vale o nome do campo
const PELO_NOME = {
  nome: /^(?:character ?name|nome do personagem|nome)$/, classe: /^(?:class ?level|class|classe e nivel|classe)$/, antecedente: /^(?:background|antecedente)$/, jogador: /^(?:player ?name|nome do jogador|jogador)$/, raca: /^(?:race|species|raca)$/, tendencia: /^(?:alignment|tendencia|alinhamento)$/, xp: /^(?:xp|experience points|pontos de experiencia)$/,
  ca: /^(?:ac|armor ?class|classe de armadura|ca)$/, deslocamento: /^(?:speed|deslocamento)$/, pvMaximo: /^(?:hp ?max|max ?hp|pv total|pv maximo)$/, pv: /^(?:hp ?current|current ?hp|pv|pv atual)$/, pvTemporario: /^(?:hp ?temp|temp ?hp|pv temporario)$/,
  str: /^(?:str|strength|forca|for)$/, dex: /^(?:dex|dexterity|destreza|des)$/, con: /^(?:con|constitution|constituicao)$/, int: /^(?:int|intelligence|inteligencia)$/, wis: /^(?:wis|wisdom|sabedoria|sab)$/, cha: /^(?:cha|charisma|carisma|car)$/,
  tracos: /^(?:personality ?traits|tracos de personalidade)$/, ideais: /^(?:ideals|ideais)$/, ligacoes: /^(?:bonds|ligacoes|vinculos)$/, defeitos: /^(?:flaws|defeitos|fraquezas)$/,
  arma0: /^(?:wpn name(?: 1)?|arma 1)$/, acerto0: /^(?:wpn1 atkbonus|bonus 1)$/, dano0: /^(?:wpn1 damage|dano tipo 1)$/, arma1: /^(?:wpn name 2|arma 2)$/, acerto1: /^(?:wpn2 atkbonus|bonus 2)$/, dano1: /^(?:wpn2 damage|dano tipo 2)$/, arma2: /^(?:wpn name 3|arma 3)$/, acerto2: /^(?:wpn3 atkbonus|bonus 3)$/, dano2: /^(?:wpn3 damage|dano tipo 3)$/,
  pc: /^(?:cp|pc)$/, pp: /^(?:sp)$/, pe: /^(?:ep|pe)$/, po: /^(?:gp|po)$/, pl: /^(?:pp|pl)$/,
  proficiencias: /^(?:proficiencieslang|idiomas e outras proficiencias)$/, equipamento: /^(?:equipment|equipamento)$/, habilidades: /^(?:features and traits|featurestraits\d*|caracteristicas e habilidades)$/, historia: /^(?:backstory|historia do personagem)$/,
};
function lerPeloNome(paginas) {
  const campos = paginas.flatMap((p) => p.campos);
  const valores = Object.fromEntries(Object.entries(PELO_NOME).map(([id, padrao]) => [id, campos.filter((c) => !c.marca && padrao.test(simples(c.nome))).map((c) => limparTexto(c.valor)).filter(Boolean).join('\n')]));
  if (!valores.nome && !CHAVES.some((a) => valores[a])) return null;
  const linha = (testar) => { const achados = campos.filter((c) => testar(c.nome)); return { marca: achados.some((c) => c.marca && c.valor), bonus: inteiro(achados.find((c) => !c.marca && inteiro(c.valor) !== null)?.valor) }; };
  return {
    valores,
    resistencias: Object.fromEntries(CHAVES.map((a) => [a, linha((n) => new RegExp(`^(?:st|save|res) ?(?:${a}|${simples(ATRIBUTOS[a])}|${{ str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' }[a]})\\b`).test(simples(n)))])),
    pericias: Object.fromEntries(Object.keys(PERICIAS).map((id) => [id, linha((n) => periciaDe(n.replace(/^(?:rb|cb)[- ]/i, '')) === id || (id === 'animal-handling' && simples(n) === 'animal') || simples(n) === id.replaceAll('-', ''))])),
    magias: campos.filter((c) => !c.marca && /^spell ?name ?\d+$/.test(simples(c.nome)) && limparTexto(c.valor)).map((c) => ({ nome: limparTexto(c.valor), nivel: null, preparada: false })),
    gastos: {},
  };
}

// ---------- do texto para a ficha
/** Item da lista cujo nome tem todas as palavras no texto; no empate, o de nome maior. nomes(x) devolve as formas de cada um. */
function reconhecer(lista, texto, nomes) {
  const tem = new Set(raizes(texto));
  return lista
    .map((x) => ({ x, peso: Math.max(0, ...nomes(x).map(raizes).map((r) => (r.length && r.every((p) => tem.has(p)) ? r.join('').length : 0))) }))
    .filter(({ peso }) => peso)
    .sort((a, b) => b.peso - a.peso)[0]?.x;
}
const daMesa = (homebrew, tipo, texto) => homebrew.filter((x) => x.tipo === tipo && x.conteudo?.nome).find((x) => raizes(x.conteudo.nome).join() === raizes(texto.replace(/\d+|\b(?:n[ií]vel|level|lvl|lv)\b/gi, ' ')).join())?.conteudo;

function diferenca(a, b) {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) linha = linha.reduce((nova, v, j) => { nova.push(j ? Math.min(v + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] !== b[j - 1])) : i); return nova; }, []);
  return linha[b.length];
}
/** Magia do livro pelo nome em português ou inglês, aceitando um ou dois erros de digitação. */
function magiaDoLivro(magias, nome) {
  const alvos = [nome, nomeEmPortugues(nome)].filter(Boolean).map((n) => simples(n.replace(/\(.*?\)/g, '')));
  const exata = magias.find((m) => alvos.includes(simples(m.nome)));
  if (exata) return exata;
  const [perto] = magias.map((m) => ({ m, erros: Math.min(...alvos.map((a) => diferenca(a, simples(m.nome)))) })).sort((a, b) => a.erros - b.erros);
  return perto && perto.erros <= (simples(nome).length > 8 ? 2 : 1) ? perto.m : null;
}

const TIPOS_DE_DANO = [[/perfurante|piercing|\bperf\b|\bp\b/i, 'perfurante'], [/cortante|slashing|\bcort\b|\b[sc]\b/i, 'cortante'], [/concuss|contundente|bludgeoning|\bb\b/i, 'concussão'], [/fogo|fire/i, 'fogo'], [/frio|gelo|cold/i, 'frio'], [/el[ée]tric|lightning/i, 'elétrico'], [/[áa]cid/i, 'ácido'], [/veneno|poison/i, 'veneno'], [/necr[óo]tic/i, 'necrótico'], [/radian/i, 'radiante'], [/ps[íi]quic|psychic/i, 'psíquico'], [/trov|thunder/i, 'trovejante'], [/energia|force\b/i, 'energia']];
const SIGLAS = { str: /\b(?:for|str)\b/i, dex: /\b(?:des|dex)\b/i, con: /\b(?:con|cos)\b/i, int: /\bint\b/i, wis: /\b(?:sab|wis)\b/i, cha: /\b(?:car|cha)\b/i };
function lerAtaque(nome, acerto, dano, { mods, prof }, armas) {
  const arma = reconhecer(armas, nome, (a) => [a.nome]);
  const escrito = `${acerto} ${dano}`;
  const bonus = inteiro(acerto);
  const provaveis = arma?.distancia ? ['dex'] : arma?.acuidade ? ['dex', 'str'] : ['str', 'dex'];
  const atributo = CHAVES.find((a) => SIGLAS[a].test(escrito))
    ?? (bonus === null ? null : [...provaveis, ...CHAVES].find((a) => mods[a] + prof === bonus))
    ?? provaveis.sort((a, b) => mods[b] - mods[a])[0];
  const proficiente = bonus === null || bonus >= mods[atributo] + prof || bonus !== mods[atributo];
  const extra = bonus === null ? 0 : bonus - mods[atributo] - (proficiente ? prof : 0);
  const dados = dano.match(/\d*d\d+/gi) ?? [];
  const fixo = [...dano.replace(/\d*d\d+/gi, '').matchAll(/([+-−])\s*(\d+)/g)].reduce((soma, [, sinal, n]) => soma + (sinal === '+' ? 1 : -1) * Number(n), 0);
  const sobra = fixo ? fixo - mods[atributo] - extra : 0;
  return {
    nome,
    atributo,
    proficiente,
    bonus: extra,
    dano: `${dados.join('+') || arma?.dano || ''}${sobra ? `${sobra > 0 ? '+' : '-'}${Math.abs(sobra)}` : ''}`,
    tipo: TIPOS_DE_DANO.find(([padrao]) => padrao.test(dano.replace(/\d*d\d+/gi, ' ')))?.[1] ?? arma?.tipo ?? '',
  };
}

const metros = (texto) => {
  const n = Number(/\d+(?:[.,]\d+)?/.exec(texto)?.[0].replace(',', '.'));
  if (!n) return null;
  return /\d\s*(?:ft|feet|p[ée]s|')/i.test(texto) || (n >= 20 && !/\d\s*m/i.test(texto)) ? Math.round(n * 0.3 * 2) / 2 : n;
};
/** Junta as linhas que o PDF quebrou no meio da frase. */
const desquebrar = (texto) => texto.replace(/([^\n.;:!?])\n(?=[\p{Ll}\d(])/gu, '$1 ');
const SEM_NOME = 'Características do PDF';
const TITULO = /^([^:.\n]{2,45}?)(?::| [-–]) +(?=\S)/;
/** Separa o quadro de características: cada bloco com título em maiúsculas e cada "Nome: texto" vira uma habilidade. */
export function separarHabilidades(texto) {
  const blocos = desquebrar(texto).split(/\n\s*\n|\n(?=\s*[-•*–]\s)/).map((t) => t.trim().replace(/^[-•*–]\s*/, '')).filter(Boolean);
  return blocos.flatMap((bloco) => {
    const [primeira, ...resto] = bloco.split('\n');
    const titulo = primeira.replace(/\(.*?\)|:$/g, '').trim();
    if (resto.length && titulo.length <= 50 && titulo === titulo.toUpperCase()) return [{ nome: primeira.replace(/:$/, ''), texto: resto.join('\n') }];
    return bloco.split(/\n(?=[^:.\n]{2,45}?(?::| [-–]) +\S)/).map((parte) => {
      const nome = TITULO.exec(parte)?.[1];
      if (nome) return { nome: nome.trim(), texto: parte.replace(TITULO, '') };
      return parte.length > 50 ? { nome: SEM_NOME, texto: parte } : { nome: parte, texto: '' };
    });
  });
}
const juntar = (partes) => partes.filter(([, t]) => t).map(([rotulo, t]) => (rotulo ? `${rotulo}: ${t}` : t)).join('\n');

/**
 * Lê o PDF e devolve {mudancas, avisos}: o que preencher na ficha, só com o que o PDF traz, e o que a pessoa precisa conferir.
 * base é a ficha que vai receber. Devolve null se nada foi reconhecido.
 */
export function lerFichaPdf(paginas, { livro, homebrew = [], base = normalizarFicha({}) }) {
  const lido = paginas.length ? lerFolhaOficial(paginas) ?? lerPeloNome(paginas) : null;
  if (!lido || !(lido.valores.nome || CHAVES.some((a) => lido.valores[a]))) return null;
  const v = new Proxy(lido.valores, { get: (o, k) => o[k] ?? '' });
  const avisos = [];
  const anotar = [];
  const m = {};
  const copiar = (...ids) => ids.forEach((id) => v[id] && (m[id] = v[id]));
  copiar('nome', 'jogador', 'tendencia', 'historia');
  if (v.proficiencias) m.proficiencias = desquebrar(v.proficiencias);
  if (inteiro(v.xp) !== null) m.xp = Number(v.xp.replace(/\D/g, ''));
  if (v.inspiracao) m.inspiracao = !/^(?:0|n[ãa]o)$/i.test(v.inspiracao);

  // classe, raça e antecedente
  const niveis = (v.classe.match(/\d+/g) ?? []).map(Number);
  const nivel = niveis.length ? niveis.reduce((a, b) => a + b) : inteiro(v.dadosTotal) ?? inteiro(v.dados);
  if (nivel) m.nivel = Math.min(20, Math.max(1, nivel));
  const naoAchei = (oque, texto) => { avisos.push(`${oque} "${texto}" não está no livro nem na mesa. Escolha ou importe na ficha.`); anotar.push(`${oque}: ${texto}`); };
  if (v.classe) {
    const propria = daMesa(homebrew, 'classe', v.classe);
    const partes = v.classe.split(/[/,;&+]|\be\b|\band\b/).map((t) => reconhecer(livro.classes, t, (c) => [c.nome, c.id])).filter(Boolean);
    const classe = propria ?? partes[0];
    if (classe) {
      m.classe = propria ? { id: '', homebrew: propria } : { id: classe.id, homebrew: null };
      const sub = reconhecer(classe.subclasses, v.classe, (s) => [s.nome]);
      const mesma = base.classe.id === m.classe.id && base.classe.homebrew?.nome === propria?.nome;
      if (sub || !mesma) m.subclasse = sub?.id ?? '';
      if (new Set(partes).size > 1) { avisos.push(`"${v.classe}" tem mais de uma classe. A ficha usa só ${classe.nome}, com o nível somado.`); anotar.push(`Classes: ${v.classe}`); }
    } else naoAchei('Classe', v.classe);
  }
  if (v.raca) {
    const propria = daMesa(homebrew, 'raca', v.raca);
    const texto = `${v.raca} ${nomeEmPortugues(v.raca) ?? ''}`;
    const comSub = propria ? null : livro.racas.flatMap((r) => r.subracas.map((s) => ({ r, s }))).sort((a, b) => b.s.nome.length - a.s.nome.length).find(({ s }) => reconhecer([s], texto, () => [s.nome, s.nome.replace(/\(.*?\)/, '')]));
    const raca = propria ?? comSub?.r ?? reconhecer(livro.racas, v.raca, (r) => [r.nome, r.id]);
    if (raca) {
      m.raca = propria ? { id: '', homebrew: propria } : { id: raca.id, homebrew: null };
      const mesma = base.raca.id === m.raca.id && base.raca.homebrew?.nome === propria?.nome;
      if (comSub || !mesma) m.subraca = comSub?.s.id ?? '';
    } else {
      naoAchei('Raça', v.raca);
      avisos.push('Os atributos do PDF já incluem o bônus da raça. Ao escolher a raça, desconte esse bônus da base.');
    }
  }
  if (v.antecedente) {
    const propria = daMesa(homebrew, 'antecedente', v.antecedente);
    const achado = propria ?? reconhecer(livro.antecedentes, `${v.antecedente} ${nomeEmPortugues(v.antecedente) ?? ''}`, (a) => [a.nome]);
    if (achado) m.antecedente = propria ? { id: '', homebrew: propria } : { id: achado.nome, homebrew: null };
    else naoAchei('Antecedente', v.antecedente);
  }

  // o PDF traz o atributo já somado; a ficha guarda sem o bônus da raça
  const totais = Object.fromEntries(CHAVES.map((a) => [a, inteiro(v[a])]));
  const { bonusRacial } = calcular(normalizarFicha({ ...base, ...m }), livro);
  m.atributos = Object.fromEntries(CHAVES.map((a) => [a, totais[a] === null ? base.atributos[a] : totais[a] - bonusRacial[a] - base.ajustes[a]]));
  const faltam = CHAVES.filter((a) => totais[a] === null);
  if (faltam.length) avisos.push(`O PDF não traz ${faltam.map((a) => ATRIBUTOS[a]).join(', ')}.`);
  const calc = calcular(normalizarFicha({ ...base, ...m }), livro);
  const { mods, prof } = calc;

  // proficiências: a bolinha e, com o número escrito, a especialização; sem nenhuma bolinha, só o número
  const graus = (linhas, modDe) => {
    const comMarca = Object.values(linhas).some((l) => l.marca);
    return Object.fromEntries(Object.entries(linhas).map(([id, { marca, bonus }]) => {
      const sobra = bonus === null ? null : bonus - modDe(id);
      return [id, marca || (!comMarca && sobra >= prof && sobra !== null) ? (sobra >= prof * 2 ? 2 : 1) : 0];
    }));
  };
  const algo = (linhas) => Object.values(linhas).some((l) => l.marca || l.bonus !== null);
  if (algo(lido.pericias)) m.pericias = graus(lido.pericias, (id) => mods[PERICIAS[id][1]]);
  if (algo(lido.resistencias)) {
    const boas = Object.entries(graus(lido.resistencias, (a) => mods[a])).filter(([, g]) => g).map(([a]) => a);
    if (boas.length) m.salvaguardas = calc.classe && boas.join() === CHAVES.filter((a) => calc.classe.salvaguardas.includes(a)).join() ? null : boas;
  }

  // números que a ficha calcula ficam vazios quando o PDF diz o mesmo
  const calculado = (chave, lidoNoPdf, conta) => { if (lidoNoPdf !== null) m[chave] = lidoNoPdf === conta ? null : lidoNoPdf; };
  calculado('ca', inteiro(v.ca), calc.caCalculada);
  calculado('deslocamento', metros(v.deslocamento), calc.deslocamentoCalculado);
  calculado('pvMaximo', inteiro(v.pvMaximo), calc.pvCalculado);
  const maximo = 'pvMaximo' in m ? m.pvMaximo ?? calc.pvCalculado : base.pvMaximo ?? calc.pvCalculado;
  const pv = inteiro(v.pv);
  m.pv = Math.min(pv ?? maximo, maximo);
  if (pv > maximo) avisos.push(`Os PV atuais (${pv}) passam do total (${maximo}). Confira qual vale.`);
  if (inteiro(v.pvTemporario) !== null) m.pvTemporario = inteiro(v.pvTemporario);

  const armas = [0, 1, 2].filter((i) => v[`arma${i}`]).map((i) => lerAtaque(v[`arma${i}`].replace(/\n/g, ' '), v[`acerto${i}`], v[`dano${i}`], calc, livro.armas)).map((a) => {
    const { gif, golpe, alcance } = base.ataques.find((b) => b.nome === a.nome) ?? {};
    return { ...a, gif, golpe, alcance };
  });
  if (armas.length) m.ataques = armas;
  const semDano = armas.filter((a) => !a.dano);
  if (semDano.length) avisos.push(`Falta o dano de ${semDano.map((a) => a.nome).join(', ')}.`);

  // magias
  if (lido.magias.length) {
    const vistas = new Set();
    m.magias = lido.magias.flatMap(({ nome, nivel: n, preparada }) => {
      const doLivro = magiaDoLivro(livro.magias, nome);
      const chave = doLivro?.id ?? simples(nome);
      if (!chave || vistas.has(chave)) return [];
      vistas.add(chave);
      return [{ id: doLivro?.id ?? '', nome: doLivro?.nome ?? nome, nivel: doLivro?.nivel ?? n ?? 0, texto: '', preparada, gif: base.magias.find((b) => b.nome === (doLivro?.nome ?? nome))?.gif }];
    });
    const proprias = m.magias.filter((x) => !x.id);
    if (proprias.length) avisos.push(`Não achei no livro: ${proprias.map((x) => x.nome).join(', ')}. ${proprias.length > 1 ? 'Entraram como magias próprias' : 'Entrou como magia própria'}, sem texto.`);
  }
  if (Object.values(lido.gastos).some(Boolean)) m.espacosGastos = Array.from({ length: 9 }, (_, i) => lido.gastos[i + 1] ?? 0);

  // textos
  const habilidades = [v.habilidades, v.maisHabilidades].filter(Boolean).flatMap(separarHabilidades);
  if (habilidades.length) m.talentos = [...base.talentos.filter((t) => t.nome !== SEM_NOME && !habilidades.some((h) => h.nome === t.nome)), ...habilidades];
  const equipamento = juntar([['', v.equipamento], ['Tesouro', v.tesouro]]);
  if (equipamento) m.equipamento = equipamento;
  const dinheiro = [['PC', v.pc], ['PP', v.pp], ['PE', v.pe], ['PO', v.po], ['PL', v.pl]].filter(([, n]) => inteiro(n)).map(([sigla, n]) => `${n} ${sigla}`).join(', ');
  if (dinheiro) m.dinheiro = dinheiro;
  const personalidade = juntar([['Traços', v.tracos], ['Ideais', v.ideais], ['Ligações', v.ligacoes], ['Defeitos', v.defeitos]]);
  if (personalidade) m.personalidade = personalidade;
  const aparencia = juntar([['Idade', v.idade], ['Altura', v.altura], ['Peso', v.peso], ['Olhos', v.olhos], ['Pele', v.pele], ['Cabelos', v.cabelos]]);
  if (aparencia) m.aparencia = aparencia;
  const notas = [...(anotar.length ? [`Do PDF: ${anotar.join('. ')}.`] : []), ...(v.ataques ? [`Ataques e magias: ${v.ataques}`] : []), ...(v.aliados ? [`Aliados: ${v.aliados}`] : [])].filter((t) => !base.notas.includes(t));
  if (notas.length) m.notas = [base.notas, ...notas].filter(Boolean).join('\n');
  return { mudancas: m, avisos };
}
