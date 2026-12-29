// Transforma uma página do D&D Wiki, copiada e colada, num rascunho de classe, raça ou antecedente.
// Trabalha só com texto: nada do HTML colado é inserido na página.
import { PERICIAS } from './regras.js';

const INGLES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const CONTAGEM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const FIM = /^(multiclassing|navigation menu|random height and weight|back to main page)/i;
const NAO_E_HABILIDADE = /^(quick build|hit points|proficiencies|equipment|table:|creating an? )/i;

const achatar = (t) => t.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
const chave = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
const ordinal = (t) => {
  const n = Number(/^(\d{1,2})(?:st|nd|rd|th)$/i.exec(t.trim())?.[1]);
  return n >= 1 && n <= 20 ? n : null;
};
const nivelNoTexto = (t) => {
  const n = Number(/\b(\d{1,2})(?:st|nd|rd|th)[- ]level\b/i.exec(t)?.[1]);
  return n >= 1 && n <= 20 ? n : null;
};

function entidades(t) {
  const nomes = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
  return t.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (tudo, dec, hex, nome) => {
    const codigo = dec ? Number(dec) : hex ? parseInt(hex, 16) : null;
    return codigo ? String.fromCodePoint(Math.min(codigo, 0x10ffff)) : (nomes[nome?.toLowerCase()] ?? tudo);
  });
}

/** HTML -> blocos {tipo: 'titulo'|'linha'|'tabela', ...}. */
export function htmlParaBlocos(html) {
  const inicio = html.indexOf('mw-parser-output');
  const limpo = (inicio < 0 ? html : html.slice(html.indexOf('>', inicio) + 1))
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<tr[^>]*display:\s*none[\s\S]*?<\/tr>/gi, '');
  const blocos = [];
  const tabelas = [];
  let buffer = '';
  let titulo = 0;

  const emitir = () => {
    for (const parte of buffer.split('\n')) {
      const [, negrito] = /^\s*\x01([^\x02]{1,60})\x02/.exec(parte) ?? [];
      const linha = achatar(parte.replace(/[\x01\x02]/g, ''));
      if (!linha || linha === '[edit]') continue;
      if (titulo) blocos.push({ tipo: 'titulo', nivel: titulo, texto: linha.replace(/\s*\[edit\]$/, '') });
      else blocos.push({ tipo: 'linha', texto: linha, rotulo: negrito ? achatar(negrito).replace(/[.:]\s*$/, '') : '' });
    }
    buffer = '';
  };
  const fecharCelula = (t) => {
    if (t.celula) t.celula.texto = buffer;
    t.celula = null;
    buffer = '';
  };
  const fecharTabela = () => {
    const t = tabelas.pop();
    fecharCelula(t);
    const linhas = t.linhas.filter((l) => l.length);
    if (Math.max(0, ...linhas.map((l) => l.length)) > 1) {
      const tabela = { tipo: 'tabela', linhas: expandir(linhas) };
      if (tabelas.length) buffer = `${t.antes}\n${tabela.linhas.map((l) => l.join(' | ')).join('\n')}\n`;
      else blocos.push(tabela);
      return;
    }
    // tabela de uma coluna é só moldura: o conteúdo vira texto corrido
    buffer = `${t.antes}\n${linhas.flat().map((c) => c.texto).join('\n')}\n`;
    if (!tabelas.length) emitir();
  };

  for (const [pedaco, barra, nome, resto] of limpo.matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|[^<]+|</gi)) {
    if (!nome) {
      buffer += entidades(pedaco.replace(/\s+/g, ' '));
      continue;
    }
    const tag = nome.toLowerCase();
    const abre = !barra;
    const t = tabelas.at(-1);
    if (tag === 'b' || tag === 'strong') buffer += abre ? '\x01' : '\x02';
    else if (tag === 'table') {
      if (!abre) {
        if (t) fecharTabela();
        continue;
      }
      if (!t) emitir();
      tabelas.push({ linhas: [], celula: null, antes: t ? buffer : '' });
      buffer = '';
    } else if (t && (tag === 'tr' || tag === 'caption')) {
      fecharCelula(t);
      if (tag === 'tr' && abre) t.linhas.push([]);
    } else if (t && (tag === 'td' || tag === 'th')) {
      fecharCelula(t);
      if (abre) {
        const vao = (a) => Math.min(20, Number(new RegExp(`${a}="?(\\d+)`, 'i').exec(resto)?.[1] ?? 1)) || 1;
        t.celula = { texto: '', colunas: vao('colspan'), linhas: vao('rowspan') };
        if (!t.linhas.length) t.linhas.push([]);
        t.linhas.at(-1).push(t.celula);
      }
    } else if (/^(p|div|li|br|ul|ol|dl|dd|tbody|thead)$/.test(tag)) {
      if (t) buffer += '\n';
      else emitir();
    } else if (!t && (/^h[1-6]$/.test(tag) || tag === 'dt')) {
      emitir();
      titulo = abre ? (tag === 'dt' ? 6 : Number(tag[1])) : 0;
    }
  }
  while (tabelas.length) fecharTabela();
  emitir();
  return blocos;
}

/** Resolve colspan/rowspan e devolve uma grade de textos. */
function expandir(linhas) {
  const grade = linhas.map(() => []);
  linhas.forEach((celulas, y) => {
    let x = 0;
    for (const c of celulas) {
      while (grade[y][x] !== undefined) x++;
      const texto = achatar(c.texto.replace(/[\x01\x02]/g, '')).replace(/\n+/g, ' ');
      for (let dy = 0; dy < c.linhas && y + dy < grade.length; dy++) for (let dx = 0; dx < c.colunas; dx++) grade[y + dy][x + dx] = texto;
      x += c.colunas;
    }
  });
  return grade.map((l) => Array.from(l, (c) => c ?? ''));
}

/** Texto puro (celular costuma copiar assim) -> mesmos blocos, com títulos deduzidos. */
export function textoParaBlocos(texto) {
  const blocos = [];
  for (const bruta of texto.split(/\r?\n/)) {
    if (bruta.includes('\t')) {
      const celulas = bruta.split('\t').map(achatar);
      if (blocos.at(-1)?.tipo === 'tabela') blocos.at(-1).linhas.push(celulas);
      else blocos.push({ tipo: 'tabela', linhas: [celulas] });
      continue;
    }
    const linha = achatar(bruta);
    if (linha) blocos.push({ tipo: 'linha', texto: linha, rotulo: '' });
  }
  const conhecidos = new Set(lerTabela(blocos)?.habilidades.keys() ?? []);
  return blocos.map((b, i) => {
    if (b.tipo !== 'linha') return b;
    if (/^(class features|.{2,40} traits|suggested characteristics|(alternate |variant |optional )?feature: .{2,80})$/i.test(b.texto)) return { tipo: 'titulo', nivel: 3, texto: b.texto };
    if (FIM.test(b.texto)) return { tipo: 'titulo', nivel: 2, texto: b.texto };
    if (conhecidos.has(chave(b.texto))) return { tipo: 'titulo', nivel: 4, texto: b.texto };
    const proximo = blocos[i + 1];
    const curto = b.texto.length <= 45 && /^[A-Z]/.test(b.texto) && !/[.:,;!?]/.test(b.texto);
    return curto && proximo?.tipo === 'linha' && proximo.texto.length > 60 ? { tipo: 'titulo', nivel: 6, texto: b.texto } : b;
  });
}

/** Encontra a tabela de níveis: habilidades por nível, espaços de magia e demais colunas. */
function lerTabela(blocos) {
  const tabela = blocos.find((b) => b.tipo === 'tabela' && b.linhas.filter((l) => ordinal(l[0])).length >= 5);
  if (!tabela) return null;
  const primeira = tabela.linhas.findIndex((l) => ordinal(l[0]));
  const largura = tabela.linhas[primeira].length;
  const cabecalho = Array.from({ length: largura }, (_, x) => tabela.linhas.slice(0, primeira).reduce((nome, l) => l[x] || nome, ''));
  const coluna = (padrao) => cabecalho.findIndex((c) => padrao.test(c));
  const colHabilidades = coluna(/features?/i);
  const colCirculo = coluna(/slot level/i);
  const colEspacos = coluna(/spell slots|^slots/i);

  const habilidades = new Map();
  const espacos = Array.from({ length: 20 }, () => Array(9).fill(0));
  const recursos = Array.from({ length: 20 }, () => []);
  for (const linha of tabela.linhas.slice(primeira)) {
    const n = ordinal(linha[0]);
    if (!n) continue;
    (linha[colHabilidades] ?? '').split(/,(?![^(]*\))/).forEach((nome) => {
      const k = chave(nome);
      if (k && !habilidades.has(k)) habilidades.set(k, n);
    });
    linha.forEach((valor, x) => {
      const nome = cabecalho[x] ?? '';
      if (!x || x === colHabilidades || /^prof/i.test(nome) || /^[-–—]?$/.test(valor.trim())) return;
      const circulo = ordinal(nome);
      if (circulo) espacos[n - 1][circulo - 1] = parseInt(valor, 10) || 0;
      else if (colCirculo >= 0 && colEspacos >= 0 && (x === colCirculo || x === colEspacos)) {
        if (x === colEspacos) espacos[n - 1][(ordinal(linha[colCirculo]) ?? 1) - 1] = parseInt(valor, 10) || 0;
      } else recursos[n - 1].push([nome || `Coluna ${x + 1}`, valor]);
    });
  }
  return { habilidades, espacos, recursos, bloco: tabela };
}

const textoDe = (blocos) =>
  blocos.map((b) => (b.tipo === 'tabela' ? b.linhas.map((l) => l.join(' | ')).join('\n') : b.texto)).join('\n');

/** Agrupa os blocos sob seus títulos: [{nivel, titulo, blocos}]. */
function secoesDe(blocos) {
  const secoes = [];
  for (const b of blocos) {
    if (b.tipo === 'titulo') secoes.push({ nivel: b.nivel, titulo: b.texto, blocos: [] });
    else secoes.at(-1)?.blocos.push(b);
  }
  return secoes;
}

const periciasEm = (t) => Object.keys(PERICIAS).filter((id) => new RegExp(id.replaceAll('-', '[ -]').replace('sleight', 'sl[ei]+ght'), 'i').test(t));
const atributosEm = (t) => Object.keys(INGLES).filter((a) => new RegExp(INGLES[a], 'i').test(t));

export function interpretarClasse(blocos, nomeSugerido = '') {
  const tabela = lerTabela(blocos);
  const inicio = Math.max(0, blocos.findIndex((b) => b.tipo === 'titulo' && /^class features$/i.test(b.texto)));
  const base = blocos[inicio]?.tipo === 'titulo' ? blocos[inicio].nivel : 3;
  const fim = blocos.findIndex((b, i) => i > inicio && b.tipo === 'titulo' && FIM.test(b.texto));
  const corpo = blocos.slice(inicio, fim < 0 ? undefined : fim).filter((b) => b !== tabela?.bloco);

  const campo = (nome) => {
    const padrao = new RegExp(`^${nome}\\s*:\\s*(.+)`, 'i');
    for (const b of corpo) {
      const achado = b.tipo === 'linha' && padrao.exec(b.texto);
      if (achado) return achado[1].trim();
    }
    return '';
  };
  const pericias = campo('Skills');
  const nomesPericias = periciasEm(pericias);
  const quantas = /\b(one|two|three|four|five|six|\d)\b/i.exec(pericias)?.[1].toLowerCase();

  const iEquip = corpo.findIndex((b) => /^equipment$/i.test(b.texto ?? ''));
  const depois = corpo.slice(iEquip + 1);
  const equipamento = iEquip < 0 ? [] : depois.slice(0, Math.max(0, depois.findIndex((b) => b.tipo !== 'linha')));

  // Abaixo de "Class Features": títulos mais fundos são habilidades; do mesmo nível para cima, subclasses e listas.
  const habilidades = [];
  const extras = [];
  let destino = habilidades;
  for (const s of secoesDe(corpo).slice(1)) {
    if (NAO_E_HABILIDADE.test(s.titulo)) continue;
    const texto = textoDe(s.blocos);
    const dentroDeGrupo = destino === extras && extras.at(-1).nivel < base && s.nivel <= base + 1;
    if (s.nivel <= base || dentroDeGrupo) {
      destino = extras;
      extras.push({ nivel: dentroDeGrupo ? extras.at(-1).nivel : s.nivel, nome: s.titulo, texto, partes: [] });
    } else if (destino === extras) {
      extras.at(-1).partes.push({ nome: s.titulo, texto });
    } else if (s.nivel >= 5 && habilidades.length) {
      habilidades.at(-1).texto += `\n${s.titulo}\n${texto}`;
    } else if (texto) {
      const nivel = tabela?.habilidades.get(chave(s.titulo)) ?? nivelNoTexto(texto);
      habilidades.push({ nivel: nivel ?? 1, nome: s.titulo, texto, duvida: !nivel });
    }
  }
  const subclasses = [];
  for (const e of extras) {
    const tudo = [e.texto, ...e.partes.map((p) => p.texto)].join('\n');
    const primeiro = nivelNoTexto(tudo);
    if (primeiro && !/spell list/i.test(e.nome)) {
      let nivel = primeiro;
      const partes = e.partes.map((p) => {
        const achado = nivelNoTexto(p.texto); // menor que o da subclasse = fala do nível de uma magia
        if (achado >= primeiro) nivel = achado;
        return { nivel, nome: p.nome, texto: p.texto };
      });
      subclasses.push({ id: chave(e.nome), nome: e.nome, habilidades: [{ nivel: primeiro, nome: e.nome, texto: e.texto }, ...partes].filter((h) => h.texto) });
    } else if (tudo.trim()) {
      habilidades.push({ nivel: 1, nome: e.nome, texto: [e.texto, ...e.partes.map((p) => `${p.nome}\n${p.texto}`)].join('\n').trim(), duvida: true });
    }
  }
  habilidades.sort((a, b) => a.nivel - b.nivel);

  const tudo = textoDe(corpo);
  const conjuracao = atributosEm(
    /(\w+) is your spellcasting ability|spellcasting ability (?:for \w+ )?is (\w+)|spell save DC\s*=\s*8[^.\n]*?your (\w+) modifier/i.exec(tudo)?.slice(1).join(' ') ?? '',
  )[0] ?? null;
  const dadoVida = Number(/d(\d+)/.exec(campo('Hit Dice'))?.[1]) || 0;
  const salvaguardas = atributosEm(campo('Saving Throws'));
  const temEspacos = tabela?.espacos.some((l) => l.some(Boolean));

  return {
    classe: {
      nome: nomeSugerido || /As an? (.{2,40}?),? you gain the following/i.exec(tudo)?.[1] || '',
      dadoVida: dadoVida || 8,
      salvaguardas,
      pericias: {
        escolher: /^\d$/.test(quantas) ? Number(quantas) : (CONTAGEM[quantas] ?? 0),
        de: /\bany\b/i.test(pericias) && !nomesPericias.length ? Object.keys(PERICIAS) : nomesPericias,
      },
      armaduras: campo('Armor'),
      armas: campo('Weapons'),
      ferramentas: campo('Tools'),
      equipamento: textoDe(equipamento),
      conjuracao,
      espacos: temEspacos ? tabela.espacos : [],
      recursos: tabela?.recursos ?? [],
      habilidades: habilidades.map(({ duvida, ...h }) => h),
      subclasses,
    },
    avisos: [
      !dadoVida && 'Dado de vida não encontrado: usei d8.',
      !salvaguardas.length && 'Testes de resistência não encontrados.',
      !nomesPericias.length && !/\bany\b/i.test(pericias) && 'Lista de perícias não encontrada.',
      !tabela && 'Tabela de níveis não encontrada: confira o nível de cada habilidade.',
      !habilidades.length && 'Nenhuma habilidade encontrada.',
      habilidades.some((h) => h.duvida) && `Confira o nível de: ${habilidades.filter((h) => h.duvida).map((h) => h.nome).join(', ')}.`,
      conjuracao && !temEspacos && 'A classe conjura magias, mas a tabela não traz os espaços: escolha uma progressão.',
    ].filter(Boolean),
  };
}

function lerBonus(t) {
  const bonus = {};
  if (/(?:each|all)[^.]{0,30}ability scores?[^.]{0,20}increases? by 1|ability scores each increase by 1/i.test(t)) return { bonus: Object.fromEntries(Object.keys(INGLES).map((a) => [a, 1])), livre: '' };
  let inicio = 0;
  for (const m of t.matchAll(/increases? by (\d)|\+(\d)/gi)) {
    for (const a of atributosEm(t.slice(inicio, m.index))) bonus[a] = Number(m[1] ?? m[2]);
    inicio = m.index + m[0].length;
  }
  return { bonus, livre: /choice|choose/i.test(t) ? t : '' };
}

/** Separa "Rótulo. texto" em traços e preenche os campos conhecidos. */
function lerTracos(blocos) {
  const r = { bonus: {}, bonusLivre: '', tracos: [] };
  let ultimo = null;
  const semNegrito = !blocos.some((b) => b.rotulo);
  for (const b of blocos) {
    const texto = b.tipo === 'tabela' ? textoDe([b]) : b.texto;
    const rotulo = b.rotulo || (semNegrito && b.tipo === 'linha' && /^([A-Z][\w’' /()-]{2,45})\.\s+\S/.exec(texto)?.[1]) || '';
    if (!rotulo) {
      if (ultimo) ultimo.texto += `\n${texto}`;
      continue;
    }
    const resto = texto.slice(rotulo.length).replace(/^[\s.:]+/, '');
    ultimo = null;
    if (/^ability score/i.test(rotulo)) Object.assign(r, (({ bonus, livre }) => ({ bonus, bonusLivre: livre }))(lerBonus(resto)));
    else if (/^size$/i.test(rotulo)) r.tamanho = /size is (\w+)|\b(tiny|small|medium|large)\b/i.exec(resto)?.slice(1).find(Boolean) ?? '';
    else if (/^languages?$/i.test(rotulo)) r.idiomas = resto;
    else if (/^speed$/i.test(rotulo)) r.deslocamento = Number(/(\d+)\s*(?:feet|ft)/i.exec(resto)?.[1] ?? 0) * 0.3 || undefined;
    else if (!/^(age|alignment|subraces?)$/i.test(rotulo)) r.tracos.push((ultimo = { nome: rotulo, texto: resto }));
    // deslocamentos extras (voo, natação) não cabem no campo: ficam também como traço
    if (/^speed$/i.test(rotulo) && /fly|swim|climb|burrow/i.test(resto)) r.tracos.push({ nome: rotulo, texto: resto });
  }
  if (r.deslocamento) r.deslocamento = Math.round(r.deslocamento * 10) / 10;
  return r;
}

export function interpretarRaca(blocos, nomeSugerido = '') {
  const secoes = secoesDe(blocos);
  const tem = (s) => s.blocos.some((b) => /^ability score increase/i.test(b.texto ?? ''));
  let i = secoes.findIndex((s) => /traits$/i.test(s.titulo) && s.blocos.length);
  if (i < 0) i = secoes.findIndex(tem);
  const base = lerTracos(secoes[i]?.blocos ?? blocos);
  const subracas = [];
  for (const s of i < 0 ? [] : secoes.slice(i + 1)) {
    if (s.nivel <= secoes[i].nivel || FIM.test(s.titulo)) break;
    const { bonus, deslocamento, tracos } = lerTracos(s.blocos);
    if (tracos.length || Object.keys(bonus).length) subracas.push({ id: chave(s.titulo), nome: s.titulo, bonus, deslocamento, tracos });
  }
  const semBonus = !Object.keys(base.bonus).length && !base.bonusLivre && !subracas.some((s) => Object.keys(s.bonus).length);
  return {
    raca: { nome: nomeSugerido || (secoes[i]?.titulo.replace(/\s*(racial )?traits$/i, '') ?? ''), ...base, subracas },
    avisos: [
      semBonus && 'Bônus de atributo não encontrado.',
      !base.deslocamento && 'Deslocamento não encontrado: usei 9 m.',
      !base.tracos.length && !subracas.length && 'Nenhum traço racial encontrado.',
    ].filter(Boolean),
  };
}

/** "Athletics, and Persuasion or Performance": Athletics é certa, o resto o jogador escolhe. */
function lerPericias(t) {
  const partes = t.split(/[,;]|\band\b/i).map((p) => p.trim()).filter(Boolean);
  const tudoLivre = /\b(choose|choice|any|either|one of|two of|(one|two|three) skills?)\b/i.test(t) || partes.some((p) => /^or\b/i.test(p));
  const certas = tudoLivre ? [] : periciasEm(partes.filter((p) => !/\bor\b/i.test(p)).join(', '));
  return { pericias: certas, periciasLivre: tudoLivre || /\bor\b/i.test(t) ? t : '' };
}

export function interpretarAntecedente(blocos, nomeSugerido = '') {
  const fim = blocos.findIndex((b) => /^(<vote|back to main page|retrieved from|navigation menu)/i.test(b.texto ?? ''));
  const corpo = blocos.slice(0, fim < 0 ? undefined : fim);
  const ROTULO = /^(skill|tool|language|equipment)s?(?: proficienc(?:y|ies))?\s*:\s*/i;
  const inicio = corpo.findIndex((b) => b.tipo === 'linha' && ROTULO.test(b.texto));
  const depois = corpo.slice(Math.max(0, inicio));

  // os campos vêm antes do primeiro título; uma lista logo abaixo continua o campo
  const campos = {};
  let atual = '';
  for (const b of inicio < 0 ? [] : depois) {
    if (b.tipo === 'titulo') break;
    const texto = textoDe([b]);
    const nome = ROTULO.exec(texto)?.[1].toLowerCase();
    if (nome) campos[(atual = nome)] = texto.replace(ROTULO, '');
    else if (b.rotulo) atual = '';
    else if (atual) campos[atual] = `${campos[atual]}\n${texto}`.trim();
  }

  const caracteristicas = [];
  const sugestoes = [];
  let ultima = null;
  for (const s of secoesDe(depois)) {
    const texto = textoDe(s.blocos);
    const [, alternativa, nome] = /^(alternate |variant |optional )?feature\b\s*[:–—-]?\s*(.*)$/i.exec(s.titulo) ?? [];
    if (nome !== undefined) caracteristicas.push((ultima = { nivel: s.nivel, nome: `${nome || 'Feature'}${alternativa ? ' (alternativa)' : ''}`, texto }));
    else if (ultima && s.nivel > ultima.nivel) ultima.texto += `\n${s.titulo}\n${texto}`;
    else if (texto) sugestoes.push((ultima = { nivel: s.nivel, nome: s.titulo, texto }));
  }
  const limpar = (lista) => lista.map(({ nome, texto }) => ({ nome, texto: texto.trim() }));
  const { pericias, periciasLivre } = lerPericias(campos.skill ?? '');
  return {
    antecedente: { nome: nomeSugerido, pericias, periciasLivre, ferramentas: campos.tool ?? '', idiomas: campos.language ?? '', equipamento: campos.equipment ?? '', caracteristicas: limpar(caracteristicas), sugestoes: limpar(sugestoes) },
    avisos: [
      periciasLivre && `Perícias à escolha: ${periciasLivre} Marque abaixo as escolhidas.`,
      !pericias.length && !periciasLivre && 'Perícias não encontradas.',
      !caracteristicas.length && 'Característica do antecedente não encontrada.',
    ].filter(Boolean),
  };
}

const INTERPRETAR = { classe: interpretarClasse, raca: interpretarRaca, antecedente: interpretarAntecedente };

/** Entrada única: recebe o que veio da área de transferência. */
export function importar(tipo, { html, texto }, nome) {
  const blocos = html ? htmlParaBlocos(html) : textoParaBlocos(texto);
  return INTERPRETAR[tipo](blocos, nome);
}

