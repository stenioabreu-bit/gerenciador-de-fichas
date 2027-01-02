// Camadas do cenário desenhadas pelo mestre sobre o mapa: primeiro plano que esconde quem passa atrás, áreas escuras e
// iluminadas e água. Ficam no documento do mapa, em casas da grade. O primeiro plano é um recorte da própria imagem do mapa.
import { limitar } from './grade.js';
import { CAMADAS, caixaDe, encobre, profundidade } from './visual.js';
import { atualizarTela, aviso, bloco, h } from './tela.js';

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, atributos) => { const el = document.createElementNS(SVG, tag); Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v)); return el; };
const meia = (n) => Math.round(n * 4) / 4; // pontos grudam em um quarto de casa

/** camada é o elemento das peças e luz, o que escurece o mapa; cena(), o mapa aberto; enderecoDoMapa(), a URL da imagem; ajustar(mudancas) grava no mapa. */
export function criarCamadas({ mestre, camada, luz, cena, enderecoDoMapa, ajustar }) {
  const desenho = svg('svg', { class: 'desenho-camadas', 'aria-hidden': 'true' });
  const recortes = new Map(); // id -> elemento do primeiro plano
  let tipo = null; // camada que o mestre está desenhando
  let pontos = [];
  let mostrar = false; // contornos à vista com o painel aberto
  const lista = () => cena()?.camadas ?? [];
  const guardar = (camadas) => ajustar({ camadas });

  function desenhar(aberto) {
    if (aberto !== undefined) mostrar = aberto;
    const c = cena();
    if (!c) return;
    const { grade: g } = c;
    const px = ([x, y]) => [limitar(g.x + x * g.tamanho, 0, c.largura), limitar(g.y + y * g.tamanho, 0, c.altura)];
    const frente = lista().filter((l) => l.tipo === 'frente');
    for (const [id, el] of recortes) if (!frente.some((l) => l.id === id)) { el.remove(); recortes.delete(id); }
    for (const l of frente) {
      const caixa = caixaDe(l.pontos.map(px));
      if (!recortes.has(l.id)) { const el = h('div', { class: 'camada-frente' }); recortes.set(l.id, el); camada.append(el); }
      const el = recortes.get(l.id);
      const url = enderecoDoMapa();
      const chave = JSON.stringify([caixa, url, c.largura]);
      if (el.dataset.chave === chave) continue;
      el.dataset.chave = chave;
      Object.assign(el.style, {
        left: `${caixa.x1}px`, top: `${caixa.y1}px`, width: `${caixa.x2 - caixa.x1}px`, height: `${caixa.y2 - caixa.y1}px`,
        backgroundImage: url ? `url("${url}")` : '', backgroundSize: `${c.largura}px ${c.altura}px`, backgroundPosition: `${-caixa.x1}px ${-caixa.y1}px`,
        clipPath: `polygon(${l.pontos.map(px).map(([x, y]) => `${x - caixa.x1}px ${y - caixa.y1}px`).join(',')})`,
        zIndex: profundidade(caixaDe(l.pontos).y2),
      });
    }
    // a área iluminada abre um clarão na camada que escurece o mapa
    const claras = JSON.stringify([lista().filter((l) => l.tipo === 'clara').map((l) => l.pontos), g]);
    if (luz.dataset.claras !== claras) {
      luz.dataset.claras = claras;
      luz.replaceChildren(...lista().filter((l) => l.tipo === 'clara').map((l) => { const k = caixaDe(l.pontos.map(px)); const [w, a] = [k.x2 - k.x1, k.y2 - k.y1]; return h('i', { class: 'clarao', style: `left:${k.x1 - w * 0.25}px;top:${k.y1 - a * 0.25}px;width:${w * 1.5}px;height:${a * 1.5}px` }); }));
    }
    desenho.setAttribute('viewBox', `0 0 ${c.largura} ${c.altura}`);
    const contornos = mestre && (mostrar || tipo) ? lista().map((l) => svg('polygon', { 'data-tipo': l.tipo, points: l.pontos.map((p) => px(p).join()).join(' ') })) : [];
    const novo = tipo ? [svg('polyline', { 'data-tipo': tipo, points: pontos.map((p) => px(p).join()).join(' ') }), ...pontos.map((p) => { const [cx, cy] = px(p); return svg('circle', { cx, cy, r: g.tamanho * 0.09 }); })] : [];
    desenho.replaceChildren(...contornos, ...novo);
    if (desenho.parentNode !== camada) camada.append(desenho);
  }
  function concluir() {
    if (pontos.length > 2) guardar([...lista(), { id: crypto.randomUUID(), tipo, pontos }]);
    else if (pontos.length) aviso('Marque pelo menos três pontos em volta da área.', true);
    tipo = null;
    pontos = [];
    atualizarTela();
  }
  function largar() {
    if (!tipo) return false;
    tipo = null;
    pontos = [];
    atualizarTela();
    return true;
  }
  /** O objeto que tapa a peça escolhida fica meio transparente. caixa é a da figura, em casas, ou null. */
  function revelar(caixa) {
    lista().forEach((l) => recortes.get(l.id)?.classList.toggle('transparente', Boolean(caixa) && encobre(l, caixa)));
  }

  return {
    lista,
    desenhar,
    revelar,
    largar,
    desenhando: () => Boolean(tipo),
    /** Um ponto novo, em casas. Tocar de novo no primeiro fecha a área. */
    marcar({ x, y }) {
      const ponto = [meia(x), meia(y)];
      if (pontos.length > 2 && Math.hypot(ponto[0] - pontos[0][0], ponto[1] - pontos[0][1]) < 0.4) return concluir();
      pontos = [...pontos, ponto];
      desenhar();
    },
    aviso: () => h('div', { class: 'mira flutuante', role: 'status', hidden: () => !tipo }, h('span', {}, () => `${CAMADAS[tipo]}: toque em volta da área.${tipo === 'frente' ? ' O ponto mais baixo é onde o objeto toca o chão.' : ''}`), h('button', { type: 'button', class: 'principal', onclick: concluir }, 'Concluir'), h('button', { type: 'button', class: 'secundario', onclick: largar }, 'Cancelar')),
    painel: () =>
      h(
        'section',
        {},
        h('h3', {}, 'Profundidade do cenário'),
        h('p', { class: 'dica' }, 'Contorne árvores e construções para os tokens passarem atrás delas. Áreas escuras, iluminadas e água mudam quem está dentro.'),
        h('div', { class: 'acoes' }, Object.entries(CAMADAS).map(([id, nome]) => h('button', { type: 'button', class: 'secundario', 'aria-pressed': () => String(tipo === id), onclick: () => { tipo = tipo === id ? null : id; pontos = []; atualizarTela(); } }, nome))),
        bloco(() => lista().map((l) => [l.id, l.tipo]), () => lista().length > 0 && h('ul', { class: 'lista-camadas' }, lista().map((l, i) => h('li', { onpointerenter: () => desenho.children[i]?.setAttribute('stroke-dasharray', '12 8'), onpointerleave: () => desenho.children[i]?.removeAttribute('stroke-dasharray') }, `${CAMADAS[l.tipo]} ${lista().slice(0, i + 1).filter((o) => o.tipo === l.tipo).length}`, h('button', { type: 'button', class: 'apagar', 'aria-label': `Apagar ${CAMADAS[l.tipo]}`, onclick: () => guardar(lista().filter((o) => o.id !== l.id)) }, '×'))))),
      ),
  };
}
