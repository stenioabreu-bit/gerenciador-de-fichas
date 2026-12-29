// Bandeja de dados: fica no rodapé em todas as telas.
import { rolar, sortear, testar } from './dados.js';
import { comSinal } from './regras.js';
import { h } from './tela.js';

// silhueta de cada dado, num quadro de 40x40
const FORMAS = {
  4: '20,3 38,35 2,35',
  6: '5,5 35,5 35,35 5,35',
  8: '20,2 37,20 20,38 3,20',
  10: '20,2 37,17 34,26 20,38 6,26 3,17',
  12: '20,2 31,6 38,15 38,26 31,35 20,38 9,35 2,26 2,15 9,6',
  20: '20,2 36,11 36,29 20,38 4,29 4,11',
  100: '20,2 37,17 34,26 20,38 6,26 3,17',
};
const MODOS = [['desvantagem', 'Desvantagem'], ['normal', 'Normal'], ['vantagem', 'Vantagem']];

let modo = 'normal';
let animacao;
const historico = [];

const total = h('output', { class: 'total', 'aria-live': 'polite' }, 'd20');
const nome = h('strong', {}, 'Role um dado');
const detalhe = h('span', {}, 'Toque num dado, num atributo ou num ataque.');
const lista = h('ol', { class: 'historico' });
const botoesModo = MODOS.map(([id, rotulo]) => h('button', { type: 'button', onclick: () => mudarModo(id) }, rotulo));

function mudarModo(novo) {
  modo = novo;
  botoesModo.forEach((b, i) => b.setAttribute('aria-pressed', MODOS[i][0] === novo));
}

function mostrar(titulo, resultado, destaque = '') {
  clearInterval(animacao);
  nome.textContent = titulo;
  detalhe.textContent = resultado.detalhe;
  const terminar = () => {
    clearInterval(animacao);
    total.textContent = resultado.total;
    total.className = `total ${destaque}`;
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) terminar();
  else {
    let passos = 7;
    total.className = 'total rolando';
    animacao = setInterval(() => (passos-- ? (total.textContent = sortear(20)) : terminar()), 45);
  }
  historico.unshift(h('li', { class: destaque }, h('b', {}, resultado.total), ` ${titulo} `, h('small', {}, resultado.detalhe)));
  historico.length = Math.min(historico.length, 30);
  lista.replaceChildren(...historico);
  return resultado;
}

export function rolarTeste(titulo, bonus) {
  const r = testar(bonus, modo);
  const sufixo = modo === 'normal' ? '' : ` com ${modo}`;
  mudarModo('normal');
  return mostrar(`${titulo} (${comSinal(bonus)})${sufixo}`, r, r.natural === 20 ? 'critico' : r.natural === 1 ? 'falha' : '');
}

/** Devolve null quando a expressão não é válida. */
export function rolarExpressao(titulo, expressao, critico = false) {
  const r = rolar(expressao, { critico });
  return r && mostrar(critico ? `${titulo}, crítico` : titulo, r);
}

export function criarBandeja() {
  const expressao = h('input', { type: 'text', placeholder: '2d6+3', 'aria-label': 'Expressão de dados', autocomplete: 'off' });
  mudarModo('normal');
  return h(
    'footer',
    { class: 'bandeja' },
    h('details', { class: 'resultado' }, h('summary', { 'aria-label': 'Último resultado; abra para ver o histórico' }, total, h('span', { class: 'explicacao' }, nome, detalhe)), lista),
    h(
      'div',
      { class: 'dados' },
      [4, 6, 8, 10, 12, 20, 100].map((faces) => {
        const b = h('button', { type: 'button', 'aria-label': `Rolar d${faces}`, onclick: () => (faces === 20 ? rolarTeste('d20', 0) : rolarExpressao(`d${faces}`, `1d${faces}`)) });
        b.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="${FORMAS[faces]}"/><text x="20" y="${faces === 4 ? 30 : 25}">${faces}</text></svg>`;
        return b;
      }),
    ),
    h('div', { class: 'modo', role: 'group', 'aria-label': 'Próximo d20' }, botoesModo),
    h(
      'form',
      {
        class: 'livre',
        onsubmit: (e) => {
          e.preventDefault();
          const ok = rolarExpressao(expressao.value, expressao.value);
          expressao.setCustomValidity(ok ? '' : 'Use algo como 2d6+3.');
          expressao.reportValidity();
        },
      },
      expressao,
      h('button', {}, 'Rolar'),
    ),
  );
}
