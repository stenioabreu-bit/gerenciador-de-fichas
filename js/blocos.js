// Pincel de blocos: o mestre marca de que é feito cada quadradinho do mapa, e quem pisa ali levanta o que houver no chão.
import { TERRENOS } from './poeira.js';
import { LETRAS, blocoEm, pintarBlocos, rastro } from './visual.js';
import { atualizarTela, campo, h } from './tela.js';

const CASA = 32; // pixels de cada quadradinho na camada de marcação
const PINCEIS = [[1, '1 quadradinho'], [3, '3 × 3'], [5, '5 × 5']];

/** camada é o elemento das peças; cena(), o mapa aberto; ajustar(mudancas) grava no mapa. */
export function criarBlocos({ mestre, camada, cena, ajustar }) {
  const marcas = h('canvas', { class: 'marcas-blocos', 'aria-hidden': 'true' });
  let tipo = null; // bloco no pincel; '' é a borracha
  let lado = 1;
  let ultimo = null; // última casa pintada no gesto
  let pintada = '';
  const tamanhoEmCasas = () => { const { grade: g, largura, altura } = cena(); return [Math.ceil((largura - g.x) / g.tamanho), Math.ceil((altura - g.y) / g.tamanho)]; };
  const largar = () => { if (tipo === null) return false; tipo = ultimo = null; atualizarTela(); return true; };
  const botao = (id, nome, cor) => h('button', { type: 'button', class: 'secundario bloco-chao', 'aria-pressed': () => String(tipo === id), onclick: () => { tipo = tipo === id ? null : id; atualizarTela(); } }, cor && h('i', { style: `background:${cor}` }), nome);

  return {
    largar,
    pintando: () => tipo !== null,
    /** Pinta da última casa do gesto até (x, y), em casas; comecou é o primeiro toque. */
    pintar({ x, y }, comecou) {
      const casa = [Math.floor(x), Math.floor(y)];
      if (!comecou && (!ultimo || (casa[0] === ultimo[0] && casa[1] === ultimo[1]))) return;
      const blocos = pintarBlocos(cena().blocos, rastro(comecou ? casa : ultimo, casa), lado, tipo, tamanhoEmCasas());
      ultimo = casa;
      ajustar({ blocos });
    },
    soltar: () => { ultimo = null; },
    /** Marcação por cima do mapa, só para o mestre com o painel aberto ou o pincel na mão. */
    desenhar(aberto) {
      const c = cena();
      marcas.hidden = !mestre || !c || !(aberto || tipo !== null);
      if (marcas.hidden) return;
      const { grade: g, blocos = [] } = c;
      const [colunas, linhas] = tamanhoEmCasas();
      const chave = JSON.stringify([c.id, blocos, g, colunas, linhas]);
      if (marcas.parentNode !== camada) camada.append(marcas);
      marcas.classList.toggle('pintando', tipo !== null);
      if (chave === pintada) return;
      pintada = chave;
      const p = Math.min(CASA, Math.floor(4096 / Math.max(colunas, linhas)));
      marcas.width = colunas * p;
      marcas.height = linhas * p;
      marcas.style.cssText = `left:${g.x}px;top:${g.y}px;width:${colunas * g.tamanho}px;height:${linhas * g.tamanho}px`;
      const q = marcas.getContext('2d');
      q.font = `700 ${p * 0.42}px system-ui`;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      blocos.forEach((linha, y) => [...linha].forEach((_, x) => {
        const t = TERRENOS[blocoEm(blocos, x, y)];
        if (!t) return;
        q.globalAlpha = 0.5;
        q.fillStyle = t.marca;
        q.fillRect(x * p + 1, y * p + 1, p - 2, p - 2);
        q.globalAlpha = 0.95;
        q.fillStyle = '#fff';
        q.strokeStyle = '#0b1512';
        q.lineWidth = p * 0.1;
        q.strokeText(t.nome[0], (x + 0.5) * p, (y + 0.54) * p);
        q.fillText(t.nome[0], (x + 0.5) * p, (y + 0.54) * p);
      }));
    },
    aviso: () => h('div', { class: 'mira flutuante', role: 'status', hidden: () => tipo === null }, h('span', {}, () => `${tipo ? TERRENOS[tipo]?.nome : 'Borracha'}: clique ou arraste nos quadradinhos.`), h('button', { type: 'button', class: 'principal', onclick: largar }, 'Concluir')),
    painel: () =>
      h(
        'section',
        {},
        h('h3', {}, 'Blocos do chão'),
        h('p', { class: 'dica' }, 'Escolha um bloco e pinte os quadradinhos. Cada passo solta a animação do bloco pisado. O que ficar sem pintar usa o chão geral.'),
        h('div', { class: 'acoes' }, Object.values(LETRAS).map((id) => botao(id, TERRENOS[id].nome, TERRENOS[id].marca)), botao('', 'Borracha')),
        campo({ rotulo: 'Pincel', tipo: 'select', opcoes: PINCEIS, ler: () => lado, gravar: (v) => (lado = Number(v)) }),
        h('button', { type: 'button', class: 'secundario', hidden: () => !cena()?.blocos?.length, onclick: () => confirm('Tirar todos os blocos deste mapa?') && ajustar({ blocos: [] }) }, 'Limpar blocos'),
      ),
  };
}
