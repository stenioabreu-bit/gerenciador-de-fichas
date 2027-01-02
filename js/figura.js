// Token em pé: monta e atualiza a figura de corpo inteiro dentro da peça. As animações são CSS, com uma propriedade para
// cada uma (scale respira, translate anda, rotate balança, transform derruba), então elas se somam sem brigar.
import { tingida } from './recolorir.js';
import { espelhada, medidas } from './visual.js';
import { h } from './tela.js';

// enxame: [x, y, escala] de cada cópia, em partes da figura
const ENXAME = [[-0.3, 0.02, 0.5], [0.3, 0.05, 0.48], [0, -0.04, 0.56], [-0.2, 0.24, 0.42], [0.22, 0.28, 0.44], [0, 0.44, 0.38]];
const ATRASO = (id, k = 0) => `${-(([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) + k * 1371) % 4000)}ms`;

/** Partes da figura. enderecoDe(f) devolve a URL da arte; f termina em "~c" quando é a de costas. */
export function criarFigura(id, enderecoDe) {
  const projecao = h('span', { class: 'projecao', 'aria-hidden': 'true' });
  const sombra = h('span', { class: 'sombra-chao', 'aria-hidden': 'true' });
  const reflexo = h('span', { class: 'reflexo', 'aria-hidden': 'true', hidden: true });
  const corpos = h('span', { class: 'corpos' });
  let montada = ''; // figura e efeito que as imagens mostram agora
  let costas = null;

  const imagem = (src) => h('img', { src, alt: '', draggable: false });
  async function montar(v, proprio) {
    const chave = `${v.f || proprio}|${v.efeito}|${v.costas}|${v.tom}`;
    if (chave === montada) return;
    montada = chave;
    costas = null;
    const naCor = async (endereco) => (endereco && v.tom && !v.silhueta ? tingida(endereco, v.tom) : endereco);
    const url = await enderecoDe(v.f || proprio, !v.f).then(naCor).catch(() => null);
    if (montada !== chave) return; // já trocou de novo enquanto baixava
    if (!url) { montada = ''; return; }
    const quantas = v.efeito === 'enxame' ? ENXAME : [[0, 0, 1]];
    corpos.replaceChildren(...quantas.map(([x, y, e], k) => {
      const corpo = h('span', { class: 'corpo' }, h('span', { class: 'queda' }, imagem(url)));
      corpo.style.cssText = `--atraso:${ATRASO(id, k)};left:calc(${x} * var(--w));bottom:calc(${y} * var(--w));--copia:${e}`;
      return corpo;
    }));
    projecao.replaceChildren(imagem(url));
    reflexo.replaceChildren(imagem(url));
    if (v.costas) enderecoDe(`${v.f}~c`).then(naCor).then((u) => { if (u && montada === chave) { costas = u; corpos.dataset.frente = url; } }, () => {});
  }

  return {
    partes: [reflexo, projecao, sombra],
    corpos,
    /**
     * el é a peça e figura, o elemento que os golpes inclinam. luz = {inclina, alonga, forca} da sombra; lugar, ver lugarDe().
     * casa é o lado da casa em pixels do mapa.
     */
    atualizar(el, figura, p, v, { casa, luz, lugar, proprio }) {
      montar(v, proprio);
      const m = medidas(v, p.tamanho);
      const px = (n) => `${Math.round(n * casa * 10) / 10}px`;
      const estilo = { '--w': px(m.largura), '--h': px(m.altura), '--px': px(m.pe.x), '--py': px(m.pe.y), '--a': v.a, '--sombra': px(m.sombra * (v.efeito === 'enxame' ? 1.1 : 1)), '--casa-px': `${casa}px`, '--forca': v.sombra, '--inclina': `${luz.inclina}deg`, '--alonga': luz.alonga, '--luz-sombra': luz.forca, '--area': lugar.escura ? 0.42 : 1, '--vira': espelhada(v.olha, p.olhar) ? -1 : 1 };
      for (const [k, valor] of Object.entries(estilo)) if (el.style.getPropertyValue(k) !== String(valor)) el.style.setProperty(k, valor);
      el.classList.toggle('voa', (v.voa || Boolean(p.efeitos?.includes('voando'))) && !el.classList.contains('morto'));
      el.classList.toggle('quieta', v.quieta);
      el.classList.toggle('silhueta', v.silhueta);
      el.classList.toggle('de-jogador', Boolean(p.ficha));
      el.classList.toggle('na-luz', Boolean(lugar.clara));
      el.dataset.figura = v.efeito;
      reflexo.hidden = !lugar.agua;
      if (costas) {
        const src = p.olhar?.endsWith('c') ? costas : corpos.dataset.frente;
        corpos.querySelectorAll('img').forEach((i) => { if (i.src !== src) i.src = src; });
      }
      return m;
    },
  };
}

const PASSO = 300; // o mesmo tempo da animação "passo", em que o corpo troca de pé
/** Caminhada até o lugar novo: balança durante o percurso e pousa. pisar(chegou) é chamado a cada pé no chão. */
export function andar(el, ms, pisar) {
  clearTimeout(el.chegada);
  clearInterval(el.passos);
  el.style.setProperty('--percurso', `${ms}ms`);
  el.classList.add('andando');
  el.classList.remove('pousou');
  el.passos = setInterval(() => pisar(false), PASSO);
  el.chegada = setTimeout(() => {
    clearInterval(el.passos);
    el.classList.remove('andando');
    el.classList.add('pousou');
    pisar(true);
    el.chegada = setTimeout(() => el.classList.remove('pousou'), 320);
  }, ms);
}
