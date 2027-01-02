// Regras do token em pé (2.5D), sem tela. A casa que a peça ocupa não muda nunca: aqui só se decide como ela aparece.
// visual da peça: {f, costas, w, h, tom, efeito, escala, largura, altura, x, y, sombra, olha, voa, quieta, silhueta}.
// f é a figura na coleção ("paper-forge~108v") ou '' para a imagem do próprio token; w e h são as medidas da arte e a, onde
// estão os pés na largura dela, de 0 a 1.
import { limitar } from './grade.js';
import { silhuetaDe } from './silhuetas.js';

const tingir = (giro, cor, brilho) => `sepia(0.9) hue-rotate(${giro}deg) saturate(${cor}) brightness(${brilho})`;
/** Variações de cor. São feitas na hora de desenhar: o arquivo do artista não é alterado. */
export const TONS = {
  fogo: ['Fogo', tingir(-34, 3, 0.9)], ouro: ['Ouro', tingir(6, 2.4, 1.15)], bronze: ['Bronze', tingir(-10, 2, 0.85)], terra: ['Terra', tingir(-12, 1.3, 0.78)], castanho: ['Castanho', tingir(-14, 1, 0.62)],
  verde: ['Verde', tingir(62, 1.7, 0.9)], verdeagua: ['Verde-água', tingir(112, 1.5, 0.95)], agua: ['Água', tingir(150, 1.8, 1.05)], azul: ['Azul', tingir(178, 2.2, 0.9)], gelo: ['Gelo', tingir(155, 0.9, 1.3)], violeta: ['Violeta', tingir(225, 1.7, 0.85)],
  claro: ['Claro', 'saturate(0.35) brightness(1.35)'], osso: ['Osso', 'sepia(0.5) saturate(0.45) brightness(1.35)'], cinza: ['Cinza', 'saturate(0.12) brightness(0.95)'], preto: ['Preto', 'saturate(0.3) brightness(0.48)'], sombra: ['Sombra', 'sepia(0.6) hue-rotate(215deg) saturate(0.9) brightness(0.4)'],
};
export const EFEITOS_DA_FIGURA = { fogo: 'Em brasa', etereo: 'Etéreo', enxame: 'Enxame' };
const entre = (v, min, max, padrao) => (Number.isFinite(v) ? limitar(v, min, max) : padrao);

/** Completa e limpa um visual. null quando a peça é das antigas, deitada no mapa. */
export function lerVisual(v) {
  if (!v || typeof v !== 'object') return null;
  return {
    f: String(v.f ?? ''), costas: v.costas === true, w: entre(v.w, 1, 9999, 100), h: entre(v.h, 1, 9999, 150), a: entre(v.a, 0, 1, 0.5),
    tom: Object.hasOwn(TONS, v.tom ?? '') ? v.tom : '', efeito: Object.hasOwn(EFEITOS_DA_FIGURA, v.efeito ?? '') ? v.efeito : '',
    escala: entre(v.escala, 0.3, 4, 1), largura: entre(v.largura, 0.4, 2.5, 1), altura: entre(v.altura, 0.4, 2.5, 1), x: entre(v.x, -1, 1, 0), y: entre(v.y, -1, 1, 0), sombra: entre(v.sombra, 0, 2, 1),
    olha: v.olha === 'esquerda' ? 'esquerda' : 'direita', voa: v.voa === true, quieta: v.quieta === true, silhueta: v.silhueta === true,
  };
}
/** Só o que foge do padrão vai para o banco. */
export function guardarVisual(v) {
  const padrao = lerVisual({});
  return Object.fromEntries(Object.entries(lerVisual(v)).filter(([k, valor]) => ['f', 'w', 'h'].includes(k) || valor !== padrao[k]));
}

/**
 * Medidas em casas. pe é onde os pés tocam o chão, a partir do canto da peça; a arte mantém a proporção original e pode
 * passar da casa. Criatura grande cresce um pouco menos que a área que ocupa, para caber na tela.
 */
export function medidas(v, tamanho) {
  const alto = tamanho * (0.95 + 0.85 / Math.sqrt(Math.max(tamanho, 0.5)));
  const fator = Math.min(alto / v.h, (alto * 0.95) / v.w) * v.escala;
  return { largura: v.w * fator * v.largura, altura: v.h * fator * v.altura, pe: { x: tamanho * (0.5 + v.x), y: tamanho * (0.8 + v.y) }, sombra: tamanho * 0.8 };
}
/** Ordem de desenho: quem tem os pés mais embaixo na tela fica na frente. y em casas. */
export const profundidade = (y) => 100 + Math.round(y * 20);

/** Para onde a figura fica virada depois de andar. olhar: 'd' ou 'e', com 'c' quando mostra as costas. */
export function olharDe(antes, dx, dy) {
  const lado = Math.abs(dx) < 0.01 ? (antes ?? 'd')[0] : dx < 0 ? 'e' : 'd';
  return lado + (dy < 0 && Math.abs(dy) > Math.abs(dx) ? 'c' : '');
}
/** Se a imagem precisa ser espelhada para olhar para aquele lado. */
export const espelhada = (olha, olhar = '') => (olhar ? (olhar[0] === 'e') !== (olha === 'esquerda') : false);
/** Duração do percurso em ms, para todo mundo ver a mesma caminhada. */
export const tempoDeAndar = (casas) => limitar(casas * 130, 220, 1400);

/** Sombra projetada conforme a hora (minutos do dia): {inclina em graus, alonga, forca}. */
export function sombraDoSol(hora, nublado = false) {
  const t = (hora - 720) / 360; // -1 às 6h, 0 ao meio-dia, 1 às 18h
  const dia = Math.abs(t) < 1;
  const forca = dia ? 0.3 * Math.sqrt(1 - t * t) + 0.06 : 0.12;
  return { inclina: Math.round(dia ? t * -58 : 32), alonga: dia ? 0.26 + 0.3 * Math.abs(t) : 0.34, forca: Math.round(forca * (nublado ? 0.35 : 1) * 100) / 100 };
}
/** Sombra de quem está perto de uma luz: foge dela. dx é a distância em casas, para a direita da luz. */
export const sombraDaLuz = (dx, dy) => ({ inclina: Math.round(limitar(dx * -22, -62, 62)), alonga: dy < 0 ? 0.2 : 0.45, forca: 0.34 });

// ---------- camadas do cenário: {id, tipo, pontos: [[x, y]] em casas}
export const CAMADAS = { frente: 'Primeiro plano', escura: 'Área escura', clara: 'Área iluminada', agua: 'Água' };
export function dentro([x, y], pontos) {
  let sim = false;
  for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
    const [[ax, ay], [bx, by]] = [pontos[i], pontos[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) sim = !sim;
  }
  return sim;
}
export const caixaDe = (pontos) => { const [xs, ys] = [0, 1].map((k) => pontos.map((p) => p[k])); return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) }; };
/** O que o lugar faz com a peça que tem os pés ali. */
export function lugarDe(pe, camadas, blocos) {
  const bloco = blocoEm(blocos, ...pe.map(Math.floor)); // o bloco pintado vale mais que a área: dá para pôr ponte sobre o rio
  const em = (tipo) => camadas.find((c) => c.tipo === tipo && dentro(pe, c.pontos));
  const agua = bloco ? bloco === 'agua' : Boolean(em('agua'));
  return { agua, chao: agua ? 'agua' : bloco, clara: em('clara') ?? null, escura: !em('clara') && Boolean(em('escura')) };
}
/** Se um objeto do primeiro plano está cobrindo a figura: os pés estão atrás dele e as duas caixas se cruzam. */
export function encobre(camada, { x1, y1, x2, y2 }) {
  const c = caixaDe(camada.pontos);
  return y2 < c.y2 && x1 < c.x2 && x2 > c.x1 && y1 < c.y2 && y2 > c.y1;
}

// ---------- coleções
const simples = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const SOBRAS = /\b(?:free|full ?body|token|vtt|png|webp|color|colour|portrait|front|final|copy|img|image|hd|transparent|paper ?forge|monster|dnd|e)\b/g;
/** Liga um nome de arquivo a um monstro. Devolve {id, certeza}: 'exata' quando o nome bate inteiro, 'revisar' quando só contém. */
export function casarArquivo(arquivo, monstros) {
  const nome = simples(arquivo.split('/').pop().replace(/\.\w+$/, '')).replace(SOBRAS, ' ').replace(/\s+/g, ' ').trim();
  if (!nome) return null;
  const nomes = monstros.flatMap((m) => [m.nome, m.ingles].filter(Boolean).map((n) => [simples(n), m.id]));
  const igual = nomes.find(([n]) => n === nome);
  if (igual) return { id: igual[1], certeza: 'exata' };
  const contido = nomes.filter(([n]) => n.length > 3 && ` ${nome} `.includes(` ${n} `)).sort((a, b) => b[0].length - a[0].length)[0];
  return contido ? { id: contido[1], certeza: 'revisar' } : null;
}
/** Números da cobertura do bestiário por uma coleção. */
export function relatorio(monstros, mapa) {
  const por = (tipo) => monstros.filter((m) => mapa[m.id]?.tipo === tipo);
  const [exatas, familia, silhuetas, revisar] = ['exata', 'familia', 'silhueta', 'revisar'].map(por);
  const sem = monstros.filter((m) => !mapa[m.id]);
  const comArte = exatas.length + familia.length + revisar.length;
  return { total: monstros.length, exatas: exatas.length, familia: familia.length, revisar, sem: [...silhuetas, ...sem], cobertura: monstros.length ? Math.round((comArte / monstros.length) * 1000) / 10 : 0 };
}
/** Visual de uma nova peça desse monstro. vez escolhe entre as variações; ajustes são os padrões que o mestre salvou. */
export function visualDoMonstro(colecao, monstro, vez = 0) {
  if (!colecao) return null;
  const padrao = colecao.ajustes?.[monstro.id];
  if (padrao?.f) return guardarVisual(padrao);
  const m = colecao.monstros[monstro.id];
  const f = m?.figuras[vez % m.figuras.length];
  const arte = colecao.figuras[f];
  if (!arte) return guardarVisual({ ...silhuetaDe(monstro), ...padrao });
  const pequeno = /^\S+ (?:Pequen|Miúd)/i.test(monstro.tipo ?? '') && monstro.tamanho >= 1;
  return guardarVisual({ f: `${colecao.id}~${f}`, w: arte.w, h: arte.h, a: arte.pe, costas: arte.costas, olha: arte.olha, voa: arte.voa || m.efeito === 'voa', tom: m.tom, efeito: m.efeito, silhueta: m.tipo === 'silhueta', escala: m.efeito === 'enxame' && monstro.tamanho < 1 ? 2 : pequeno ? 0.8 : 1, ...padrao });
}

// Blocos do chão: uma linha de texto por fileira da grade, uma letra por quadradinho. '.' é sem bloco.
export const LETRAS = { T: 'terra', G: 'grama', P: 'pedra', M: 'madeira', R: 'areia', A: 'agua', N: 'neve', C: 'cinza' };
/** Terreno pintado na casa, ou null. */
export const blocoEm = (blocos, x, y) => LETRAS[blocos?.[y]?.[x]] ?? null;
/** Casas de uma reta entre duas, para o pincel não falhar quando a mão corre. */
export function rastro([x1, y1], [x2, y2]) {
  const passos = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  return Array.from({ length: passos + 1 }, (_, i) => [Math.round(x1 + ((x2 - x1) * i) / passos), Math.round(y1 + ((y2 - y1) * i) / passos)]);
}
/** Blocos com as casas pintadas de um tipo ('' apaga), num pincel de lado x lado. Nada sai do mapa. */
export function pintarBlocos(blocos = [], casas, lado, tipo, [colunas, linhas]) {
  const letra = Object.keys(LETRAS).find((l) => LETRAS[l] === tipo) ?? '.';
  const novas = Array.from({ length: Math.max(linhas, blocos.length) }, (_, y) => [...(blocos[y] ?? '').padEnd(colunas, '.')]);
  const meio = (lado - 1) / 2;
  for (const [cx, cy] of casas) for (let y = Math.max(0, cy - meio); y <= Math.min(linhas - 1, cy + meio); y++) for (let x = Math.max(0, cx - meio); x <= Math.min(colunas - 1, cx + meio); x++) novas[y][x] = letra;
  const textos = novas.map((linha) => linha.join('').replace(/\.+$/, ''));
  while (textos.length && !textos.at(-1)) textos.pop();
  return textos;
}
