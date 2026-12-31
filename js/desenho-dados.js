// Desenha os dados das rolagens com a forma de cada um: d4, d6, d8, d10, d12 e d20.
const SVG = 'http://www.w3.org/2000/svg';
// contorno, arestas de dentro e onde fica o centro do número, num quadro de 100 por 100
const FORMAS = {
  4: ['50,5 97,80 80,95 3,88', 'M50 5L80 95', [46, 68]],
  6: ['6,26 24,6 94,6 94,76 76,94 6,94', 'M6 26H76V94M76 26L94 6', [41, 61]],
  8: ['50,2 93,28 93,72 50,98 7,72 7,28', 'M50 2L93 72H7Z', [50, 52]],
  10: ['50,2 97,40 97,60 50,98 3,60 3,40', 'M50 2L80 56L50 74L20 56ZM80 56L97 60M20 56L3 60M50 74V98', [50, 46]],
  12: ['50,2 79,11 97,36 97,64 79,89 50,98 21,89 3,64 3,36 21,11', 'M50 18L81 40L69 76H31L19 40ZM50 18V2M81 40L97 36M69 76L79 89M31 76L21 89M19 40L3 36', [50, 51]],
  20: ['50,2 93,26 93,74 50,98 7,74 7,26', 'M50 20L80 71H20ZM50 20V2M50 20L93 26M50 20L7 26M80 71L93 26M80 71L93 74M80 71L50 98M20 71L7 26M20 71L7 74M20 71L50 98', [50, 54]],
};
const REDONDO = ['50,2 74,8 92,26 98,50 92,74 74,92 50,98 26,92 8,74 2,50 8,26 26,8', '', [50, 51]]; // d3, d7...

/**
 * Faces de cada grupo de dados do detalhe, "[3] + [1] + 4", pela expressão que está no título. Teste da ficha não traz a
 * expressão: é um d20. Devolve [] quando não dá para saber.
 */
export function facesDe(titulo, detalhe) {
  const grupos = detalhe.split('\n')[0].match(/\[/g)?.length ?? 0;
  const ler = (texto) => [...texto.matchAll(/(?<![\p{L}\d])\d*d(%|\d+)/giu)].map(([, f]) => (f === '%' ? 100 : Number(f)));
  const daConta = ler([...titulo.matchAll(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].at(-1)?.[1] ?? titulo);
  if (grupos && daConta.length === grupos) return daConta;
  if (grupos && daConta.length === grupos - 1) return [20, ...daConta]; // "Furtividade (+5+1d4)"
  const todas = ler(titulo);
  return grupos && todas.length >= grupos ? todas.slice(-grupos) : [];
}

/** Dado com um número; devolve {el, escrever(numero)}. */
export function desenharDado(faces, numero, tag = 'i') {
  const [contorno, arestas, [x, y]] = FORMAS[faces === 100 ? 10 : faces] ?? REDONDO;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  const parte = (nome, atributo, valor) => {
    const p = document.createElementNS(SVG, nome);
    p.setAttribute(atributo, valor);
    svg.append(p);
  };
  parte('polygon', 'points', contorno);
  parte('path', 'd', arestas);
  const texto = document.createElement('b');
  Object.assign(texto.style, { left: `${x}%`, top: `${y}%` });
  const el = document.createElement(tag);
  el.className = 'dado';
  el.title = faces ? `d${faces}` : '';
  el.append(svg, texto);
  const escrever = (n) => {
    texto.textContent = n;
    texto.dataset.digitos = String(n).length;
  };
  escrever(numero);
  return { el, escrever };
}

const MUITOS = 20;
/** Conta da rolagem com cada dado desenhado; o que não valeu fica apagado. Sem as faces, ou com dados demais, vira texto. */
export function contaDesenhada(detalhe, faces) {
  const dados = detalhe.match(/\d+(?=~?[,\]])/g)?.length ?? 0;
  if (!faces.length || dados > MUITOS) return detalhe.split(/~(\d+)~/).map((parte, i) => (i % 2 ? Object.assign(document.createElement('s'), { textContent: parte }) : parte));
  let grupo = 0;
  return detalhe.split(/(\[[^\]]*\])/).flatMap((parte) => {
    if (parte[0] !== '[') return parte;
    const f = faces[grupo++];
    return parte.slice(1, -1).split(', ').map((valor) => {
      const { el } = desenharDado(f, valor.replaceAll('~', ''));
      if (valor[0] === '~') el.classList.add('fora');
      return el;
    });
  });
}
