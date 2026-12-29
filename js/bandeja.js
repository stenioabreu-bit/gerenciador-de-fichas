// Bandeja de dados: fica no rodapé em todas as telas e mostra ao vivo o que a mesa rola.
import { rolar, sortear, testar } from './dados.js';
import { observarRolagens, publicarRolagem } from './nuvem.js';
import { comSinal } from './regras.js';
import { h, tentar } from './tela.js';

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
let quem = null; // quando há alguém na mesa, devolve o nome que aparece nas rolagens
let secreta = false;
const historico = new Map(); // só as 30 últimas, na ordem da lista
const vistas = new Set(); // ids que já passaram por aqui, para não anunciar duas vezes

const total = h('output', { class: 'total', 'aria-live': 'polite' }, 'd20');
const nome = h('strong', {}, 'Role um dado');
const detalhe = h('span', {}, 'Toque num dado, num atributo ou num ataque.');
const lista = h('ol', { class: 'historico' });
const chegando = h('ol', { class: 'chegando', 'aria-live': 'polite' });
const botaoSecreta = h('button', { type: 'button', class: 'secreta', hidden: true, title: 'As próximas rolagens não aparecem para os jogadores', onclick: () => mudarSecreta(!secreta) }, 'Secreta');
const botoesModo = MODOS.map(([id, rotulo]) => h('button', { type: 'button', onclick: () => mudarModo(id) }, rotulo));

function mudarModo(novo) {
  modo = novo;
  botoesModo.forEach((b, i) => b.setAttribute('aria-pressed', MODOS[i][0] === novo));
}

function mudarSecreta(nova) {
  secreta = nova;
  botaoSecreta.setAttribute('aria-pressed', nova);
}

/** Embaralha números no elemento antes de mostrar o total. */
function animar(el, { total: valor, destaque }) {
  let relogio;
  const terminar = () => {
    clearInterval(relogio);
    el.textContent = valor;
    el.className = `total ${destaque}`;
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) terminar();
  else {
    let passos = 7;
    el.className = 'total rolando';
    relogio = setInterval(() => (passos-- ? (el.textContent = sortear(20)) : terminar()), 45);
  }
  return relogio;
}

function guardar(rolagens) {
  for (const r of rolagens) {
    historico.set(r.id, r);
    vistas.add(r.id);
  }
  const recentes = [...historico.values()].sort((a, b) => b.quando - a.quando);
  recentes.splice(30).forEach((r) => historico.delete(r.id));
  lista.replaceChildren(...recentes.map((r) => h('li', { class: r.destaque }, h('b', {}, r.total), ' ', r.quem && h('strong', {}, `${r.quem}: `), `${r.titulo} `, h('small', {}, r.detalhe))));
}

function mostrar(titulo, resultado, destaque = '') {
  clearInterval(animacao);
  nome.textContent = titulo;
  detalhe.textContent = resultado.detalhe;
  const rolagem = { quem: (quem?.() ?? '').slice(0, 200), titulo: titulo.slice(0, 200), total: resultado.total, detalhe: resultado.detalhe.slice(0, 1000), destaque };
  animacao = animar(total, rolagem);
  let id = crypto.randomUUID();
  if (quem && !secreta) {
    const publicada = publicarRolagem(rolagem);
    id = publicada.id;
    tentar(() => publicada.pronto, 'A mesa não viu esta rolagem.');
  }
  guardar([{ ...rolagem, id, quando: Date.now(), ...(quem && secreta && { titulo: `${titulo} (secreta)` }) }]);
  return resultado;
}

/** Liga a bandeja à mesa e devolve a função que desliga. */
export function conectar({ mestre, nome: nomeAtual }, falhar) {
  quem = nomeAtual;
  botaoSecreta.hidden = !mestre;
  mudarSecreta(false);
  const parar = observarRolagens((rolagens, aoVivo) => {
    const novas = rolagens.filter((r) => !vistas.has(r.id));
    guardar(rolagens);
    if (aoVivo) novas.slice(0, 4).reverse().forEach(anunciar);
  }, falhar);
  return () => {
    parar();
    quem = null;
    botaoSecreta.hidden = true;
    historico.clear();
    vistas.clear();
    guardar([]);
    chegando.replaceChildren();
  };
}

function anunciar(rolagem) {
  const valor = h('output', {});
  const el = h('li', {}, valor, h('span', { class: 'explicacao' }, h('strong', {}, rolagem.quem), h('span', {}, rolagem.titulo)));
  animar(valor, rolagem);
  chegando.append(el);
  while (chegando.children.length > 4) chegando.firstChild.remove();
  setTimeout(() => el.remove(), 7000);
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
    chegando,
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
    h('div', { class: 'ajustes' }, h('div', { class: 'modo', role: 'group', 'aria-label': 'Próximo d20' }, botoesModo), botaoSecreta),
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
