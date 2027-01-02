// Contas do tabletop, sem tela. As peças são guardadas em casas da grade (x, y do canto de cima), não em pixels.
export const METROS_POR_CASA = 1.5;

export const limitar = (n, min, max) => Math.min(Math.max(n, min), Math.max(min, max));

/** Tamanho de peça em casas, de meia em meia. */
export const ajustarTamanho = (n) => limitar(Math.round(n * 2) / 2, 0.5, 10);

/** Casa mais próxima de um ponto do mapa em pixels. O centro da peça nunca sai do mapa. */
export function encaixar({ largura, altura, grade }, px, py, tamanho = 1) {
  const passo = Number.isInteger(tamanho) ? 1 : 0.5;
  const eixo = (ponto, inicio, total) => {
    const casa = (pixels, arredondar) => arredondar(pixels / grade.tamanho / passo) * passo;
    const meia = (tamanho * grade.tamanho) / 2;
    return limitar(casa(ponto - inicio, Math.round), casa(-inicio - meia, Math.ceil), casa(total - inicio - meia, Math.floor)) + 0;
  };
  return { x: eixo(px, grade.x, largura), y: eixo(py, grade.y, altura) };
}

/** Em metros; a diagonal conta como uma casa. */
export const distancia = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * METROS_POR_CASA;

/** Procura à direita e depois embaixo uma casa sem outra peça. */
export function casaLivre(cena, pecas, { x, y }, tamanho) {
  const ocupada = (c) => pecas.some((p) => c.x < p.x + p.tamanho && p.x < c.x + tamanho && c.y < p.y + p.tamanho && p.y < c.y + tamanho);
  for (let linha = 0; linha < 6; linha++) {
    for (let coluna = 0; coluna < 6; coluna++) {
      const tentativa = { x: x + coluna * tamanho, y: y + linha * tamanho };
      const { tamanho: lado, x: gx, y: gy } = cena.grade;
      const dentro = encaixar(cena, gx + tentativa.x * lado, gy + tentativa.y * lado, tamanho);
      if (dentro.x === tentativa.x && dentro.y === tentativa.y && !ocupada(tentativa)) return tentativa;
    }
  }
  return { x, y };
}

/** "Goblin" vira "Goblin 2" se já houver um no mapa. */
export function nomeLivre(nome, usados) {
  if (!usados.includes(nome)) return nome;
  const base = nome.replace(/ \d+$/, '');
  let n = 2;
  while (usados.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Letras do token sem imagem: "Goblin Arqueiro" vira GA, "Goblin 12" vira G12. */
export const iniciais = (nome) =>
  (nome ?? '').trim().split(/\s+/).slice(0, 2).map((p) => (/^\d+$/.test(p) ? p.slice(0, 2) : [...p][0] ?? '')).join('').toUpperCase() || '?';

/** Muitos mapas trazem o tamanho no nome do arquivo ("Taverna 30x20.jpg"); sem isso, começa com 25 casas de largura. */
export function gradeInicial(arquivo, largura, altura) {
  const [, colunas, linhas] = arquivo.match(/(?<!\d)(\d{1,2})\s*[x×]\s*(\d{1,2})(?!\d)/i) ?? [];
  const confere = colunas > 0 && linhas > 0 && Math.abs(colunas / linhas / (largura / altura) - 1) < 0.05;
  return { tamanho: largura / (confere ? Number(colunas) : 25), x: 0, y: 0, linhas: 'claras' };
}
