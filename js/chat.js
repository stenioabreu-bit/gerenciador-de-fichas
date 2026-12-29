// Chat da mesa: mensagens e rolagens de todos, ao vivo.
// Mensagem e rolagem são o mesmo registro: a mensagem não tem título e guarda o texto em "detalhe".
import { sortear } from './dados.js';
import { observarChat, publicarNoChat } from './nuvem.js';
import { aviso, h, tentar } from './tela.js';

const LIMITE = 100;
const largo = matchMedia('(min-width: 64rem)'); // aqui o chat fica ao lado; em telas menores, por cima

let nomes = null; // quando há alguém na mesa: {fala(), rola()}, os nomes que aparecem nas mensagens e nas rolagens
let aberto = false;
let naoLidas = 0;
const registros = new Map(); // id -> {quando, el}
const vistos = new Set(); // ids que já passaram por aqui, para não anunciar duas vezes

const lista = h('ol', { class: 'conversa', role: 'log', 'aria-label': 'Mensagens e rolagens', tabIndex: 0 });
const passando = h('ol', { class: 'passando', 'aria-live': 'polite' });
const naoVistas = h('b', {});
const botao = h('button', { type: 'button', class: 'abrir-chat', hidden: true, onclick: () => abrir(true, true) }, 'Chat', naoVistas);
let painel;

/** Embaralha números no elemento antes de mostrar o total. */
function animar(el, { total, destaque }) {
  let passos = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 7;
  el.className = 'total rolando';
  const passo = () => {
    el.textContent = passos ? sortear(20) : total;
    if (passos--) setTimeout(passo, 45);
    else el.className = `total ${destaque}`;
  };
  passo();
}

const hora = (quando) => {
  const data = new Date(quando);
  const hoje = data.toDateString() === new Date().toDateString();
  return data.toLocaleString('pt-BR', { ...(!hoje && { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' });
};

function criarItem(r, nova) {
  const topo = h('header', {}, h('strong', {}, r.quem || 'Você'), h('time', {}, r.secreta ? 'secreta' : hora(r.quando)));
  if (!r.titulo) return h('li', { class: 'mensagem' }, topo, h('p', {}, r.detalhe));
  const total = h('output', { class: `total ${r.destaque}` }, r.total);
  if (nova) animar(total, r);
  return h('li', { class: r.secreta ? 'rolagem secreta' : 'rolagem' }, topo, total, h('div', {}, h('b', {}, r.titulo), h('small', {}, r.detalhe)));
}

function guardar(novos, animarNovos = false) {
  const noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80;
  const { scrollTop } = lista;
  for (const r of novos) {
    const el = registros.get(r.id)?.el ?? criarItem(r, animarNovos && !vistos.has(r.id));
    registros.set(r.id, { quando: r.quando, el });
    vistos.add(r.id);
  }
  const ordem = [...registros].sort(([, a], [, b]) => a.quando - b.quando);
  ordem.splice(0, Math.max(0, ordem.length - LIMITE)).forEach(([id]) => registros.delete(id));
  lista.replaceChildren(...ordem.map(([, { el }]) => el));
  lista.scrollTop = noFim ? lista.scrollHeight : scrollTop;
}

function publicar(registro, secreta = false) {
  let id = crypto.randomUUID();
  if (nomes && !secreta) {
    const publicado = publicarNoChat(registro);
    id = publicado.id;
    tentar(() => publicado.pronto, registro.titulo ? 'A mesa não viu esta rolagem.' : 'A mensagem não foi enviada.');
  }
  guardar([{ ...registro, id, secreta, quando: Date.now() }], true);
  lista.scrollTop = lista.scrollHeight;
  if (!aberto) anunciar(registro);
}

/** Põe uma rolagem no chat. Secreta = só quem rolou vê. */
export const publicarRolagem = (titulo, { total, detalhe }, destaque, secreta) =>
  publicar({ quem: nomes?.rola().slice(0, 200) ?? '', titulo: titulo.slice(0, 200), total, detalhe: detalhe.slice(0, 1000), destaque }, secreta);

/** Liga o chat à mesa e devolve a função que desliga. */
export function conectar(quem, falhar) {
  nomes = quem;
  abrir(largo.matches && localStorage.getItem('chat') !== 'fechado');
  const parar = observarChat((recebidos, aoVivo) => {
    const novos = recebidos.filter((r) => !vistos.has(r.id));
    guardar(recebidos, aoVivo);
    if (!aoVivo || aberto || !novos.length) return;
    novos.slice(0, 4).reverse().forEach(anunciar);
    naoLidas += novos.length;
    mostrarBotao();
  }, falhar);
  return () => {
    parar();
    nomes = null;
    naoLidas = 0;
    abrir(false);
    registros.clear();
    vistos.clear();
    lista.replaceChildren();
    passando.replaceChildren();
  };
}

/** Com o chat fechado, o que chega passa por alguns segundos acima do botão. */
function anunciar(r) {
  const el = h('li', {}, h('span', { class: 'explicacao' }, h('strong', {}, r.quem), h('span', {}, r.titulo ? `${r.titulo}: ${r.detalhe}` : r.detalhe)));
  if (r.titulo) {
    const total = h('output', {});
    el.prepend(total);
    animar(total, r);
  }
  passando.append(el);
  while (passando.children.length > 4) passando.firstChild.remove();
  setTimeout(() => el.remove(), 7000);
}

function mostrarBotao() {
  botao.hidden = aberto || !nomes;
  naoVistas.textContent = naoLidas || '';
  botao.setAttribute('aria-label', naoLidas ? `Abrir o chat, ${naoLidas} não lidas` : 'Abrir o chat');
}

function abrir(sim, escolhaDaPessoa = false) {
  aberto = sim;
  painel.hidden = !aberto;
  if (escolhaDaPessoa && largo.matches) localStorage.setItem('chat', aberto ? 'aberto' : 'fechado');
  if (aberto) {
    naoLidas = 0;
    passando.replaceChildren();
    lista.scrollTop = lista.scrollHeight;
  }
  mostrarBotao();
}

/** rolar(titulo, expressao) devolve null se não entender a expressão. bandeja é o elemento com os dados. */
export function criarChat(rolar, bandeja) {
  const campo = h('input', { type: 'text', maxLength: 1000, placeholder: 'Mensagem, ou /r 2d6+3', 'aria-label': 'Mensagem', autocomplete: 'off' });
  const enviar = (e) => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    const [, expressao] = /^\/(?:r|rolar|roll)\b\s*(.*)$/i.exec(texto) ?? [];
    if (expressao === undefined) publicar({ quem: nomes.fala().slice(0, 200), titulo: '', total: 0, detalhe: texto, destaque: '' });
    else if (!rolar(expressao, expressao)) return aviso('Não entendi os dados. Use algo como /r 2d6+3.', true);
    campo.value = '';
  };
  painel = h(
    'aside',
    { class: 'chat', hidden: true, 'aria-label': 'Chat da mesa' },
    h('header', {}, h('h2', {}, 'Chat'), h('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar o chat', onclick: () => abrir(false, true) }, '×')),
    lista,
    h('form', { onsubmit: enviar }, campo, h('button', { class: 'principal' }, 'Enviar')),
    bandeja,
  );
  largo.addEventListener('change', () => nomes && abrir(largo.matches && localStorage.getItem('chat') !== 'fechado'));
  return [painel, passando, botao];
}
