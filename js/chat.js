// Chat da mesa: mensagens e rolagens de todos, ao vivo.
// Tudo é o mesmo registro. A mensagem não tem título e guarda o texto em "detalhe"; a descrição de magia ou
// habilidade tem título, texto em "detalhe" e destaque "descricao".
import { interpretar, sugerir, tituloTeste } from './comandos.js';
import { rolar, sortear } from './dados.js';
import { contaDesenhada, desenharDado, facesDe } from './desenho-dados.js';
import { gifDaMensagem } from './gifs.js';
import { imagemGif } from './janela-gif.js';
import { observarChat, publicarNoChat } from './nuvem.js';
import { comBonus } from './regras.js';
import { aviso, h, tentar } from './tela.js';

const LIMITE = 100;
const largo = matchMedia('(min-width: 64rem)'); // aqui o chat fica ao lado; em telas menores, por cima

let pessoa = null; // quem está na mesa: {fala(), rola(), rolagens()}: nome nas mensagens, nome nas rolagens e o que a ficha rola
let aberto = false;
let naoLidas = 0;
const registros = new Map(); // id -> {quando, el}
const vistos = new Set(); // ids que já passaram por aqui, para não anunciar duas vezes

const lista = h('ol', { class: 'conversa', role: 'log', 'aria-label': 'Mensagens e rolagens', tabIndex: 0 });
const passando = h('ol', { class: 'passando', 'aria-live': 'polite' });
const naoVistas = h('b', {});
const botao = h('button', { type: 'button', class: 'abrir-chat', hidden: true, onclick: () => abrir(true, true) }, 'Chat', naoVistas);
let painel;

/** Total no formato do dado rolado; nova = embaralha números antes de parar no valor. */
function criarTotal({ titulo, detalhe, total, destaque }, nova) {
  const [faces] = facesDe(titulo, detalhe);
  const { el, escrever } = desenharDado(faces, total, 'output');
  el.className = `dado total ${destaque}`;
  if (!nova) return el;
  let passos = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 7;
  el.className = 'dado total rolando';
  const passo = () => {
    escrever(passos ? sortear(faces ?? 20) : total);
    if (passos--) setTimeout(passo, 45);
    else el.className = `dado total ${destaque}`;
  };
  passo();
  return el;
}

const hora = (quando) => {
  const data = new Date(quando);
  const hoje = data.toDateString() === new Date().toDateString();
  return data.toLocaleString('pt-BR', { ...(!hoje && { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' });
};

function criarItem(r, nova) {
  const topo = h('header', {}, h('strong', {}, r.quem || 'Você'), h('time', {}, r.secreta ? 'secreta' : hora(r.quando)));
  if (!r.titulo) return h('li', { class: 'mensagem' }, topo, imagemGif(r.gif) ?? h('p', {}, r.detalhe));
  if (descricao(r)) return h('li', { class: 'descricao' }, topo, h('b', {}, r.titulo), textoLongo(r.detalhe), imagemGif(r.gif));
  const classe = r.secreta ? 'rolagem secreta' : 'rolagem';
  if (repetida(r)) return h('li', { class: `${classe} repetida` }, topo, h('b', {}, r.titulo), h('ol', {}, r.detalhe.split('\n').map((linha) => h('li', { class: 'conta-dados' }, contaDesenhada(linha, facesDe(r.titulo, r.detalhe))))), imagemGif(r.gif));
  return h('li', { class: classe }, topo, criarTotal(r, nova), h('div', {}, h('b', {}, r.titulo), h('small', { class: 'conta-dados' }, contaDesenhada(r.detalhe, facesDe(r.titulo, r.detalhe)))), imagemGif(r.gif));
}

const descricao = (r) => r.destaque === 'descricao';
function textoLongo(texto) {
  const el = h('div', {}, texto.split('\n').filter(Boolean).map((t) => h('p', {}, t)));
  if (texto.length < 450) return el;
  el.className = 'cortado';
  const botao = h('button', { type: 'button', class: 'link', onclick: () => (botao.textContent = el.classList.toggle('cortado') ? 'Ler tudo' : 'Mostrar menos') }, 'Ler tudo');
  return [el, botao];
}

/** Rolagem com "6#": uma linha por vez, "total ⟵ dados". */
const repetida = (r) => !descricao(r) && r.detalhe.includes('\n');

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
  if (pessoa && !secreta) {
    const publicado = publicarNoChat(registro);
    id = publicado.id;
    tentar(() => publicado.pronto, registro.titulo && !descricao(registro) ? 'A mesa não viu esta rolagem.' : 'A mensagem não foi enviada.');
  }
  guardar([{ ...registro, id, secreta, quando: Date.now() }], true);
  lista.scrollTop = lista.scrollHeight;
  if (!aberto) anunciar(registro);
}

const DESTAQUES = { 20: 'critico', 1: 'falha' };
/** Secreta = só quem rolou vê. quem = nome do token, quando não é o da ficha da pessoa. */
const publicarRolagem = (titulo, { total, detalhe, natural }, { secreta, quem = pessoa?.rola() ?? '', gif } = {}) =>
  publicar({ ...(gif && { gif }), quem: quem.slice(0, 200), titulo: titulo.slice(0, 200), total, detalhe: detalhe.slice(0, 1000), destaque: DESTAQUES[natural] ?? '' }, secreta);

/** Teste de d20 clicado na ficha ou no tabletop. opcoes = {secreta, quem, gif, desvantagem}. Devolve {total, natural}. */
export function rolarD20(nome, bonus, { desvantagem = false, ...opcoes } = {}) {
  const r = rolar(comBonus(desvantagem ? '1d20dis' : '1d20', bonus));
  publicarRolagem(tituloTeste(nome, bonus, desvantagem ? 'dis' : ''), r, opcoes);
  return r;
}
export const rolarTeste = (nome, bonus, opcoes) => rolarD20(nome, bonus, opcoes).total;

/** Mostra à mesa o texto de uma habilidade ou magia. */
export const mandarDescricao = (nome, texto, gif) =>
  publicar({ ...(gif && { gif }), quem: pessoa?.rola().slice(0, 200) ?? '', titulo: nome.slice(0, 200), total: 0, detalhe: texto.length > 6000 ? `${texto.slice(0, 5999)}…` : texto, destaque: 'descricao' });

/** Dano e dado de vida clicados na ficha. Devolve null quando a expressão não é válida. */
export function rolarExpressao(nome, expressao, { critico = false, ...opcoes } = {}) {
  const r = rolar(expressao, { critico });
  if (r) publicarRolagem(`${nome} (${expressao})${critico ? ', crítico' : ''}`, r, opcoes);
  return r;
}

/** Comando digitado no chat. Devolve a mensagem de erro, se houver. */
function rolarComando(texto) {
  const { erro, titulo, expressao, vezes, secreta, gif } = interpretar(texto, pessoa.rolagens());
  if (erro) return erro;
  const resultados = Array.from({ length: vezes }, () => rolar(expressao));
  if (resultados.includes(null)) return `Não entendi os dados de ${titulo}.`;
  const unido = { total: resultados.reduce((soma, r) => soma + r.total, 0), detalhe: resultados.map((r) => `${r.total} ⟵ ${r.detalhe}`).join('\n') };
  if (unido.detalhe.length > 1000) return 'São dados demais para uma mensagem só.';
  publicarRolagem(titulo, vezes > 1 ? unido : resultados[0], { secreta, gif });
}

/** Liga o chat à mesa e devolve a função que desliga. */
export function conectar(quem, falhar) {
  pessoa = quem;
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
    pessoa = null;
    naoLidas = 0;
    abrir(false);
    registros.clear();
    vistos.clear();
    lista.replaceChildren();
    passando.replaceChildren();
  };
}

function resumir(r) {
  if (!r.titulo) return r.gif ? '' : r.detalhe;
  if (descricao(r)) return `${r.titulo}: ${r.detalhe.slice(0, 200)}`;
  return repetida(r) ? `${r.titulo}: ${r.detalhe.split('\n').map((linha) => linha.split(' ')[0]).join(', ')}` : r.titulo;
}

/** Com o chat fechado, o que chega passa por alguns segundos acima do botão. */
function anunciar(r) {
  const simples = r.titulo && !repetida(r) && !descricao(r);
  const el = h('li', {}, simples && criarTotal(r, true), h('span', { class: 'explicacao' }, h('strong', {}, r.quem), h('span', {}, resumir(r)), simples && h('small', { class: 'conta-dados' }, contaDesenhada(r.detalhe, facesDe(r.titulo, r.detalhe)))));
  const gif = imagemGif(r.gif);
  if (gif) el.append(gif);
  passando.append(el);
  while (passando.children.length > 4) passando.firstChild.remove();
  setTimeout(() => el.remove(), 7000);
}

function mostrarBotao() {
  botao.hidden = aberto || !pessoa;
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

export function criarChat() {
  const campo = h('input', { type: 'text', maxLength: 1000, placeholder: 'Mensagem ou /1d20', 'aria-label': 'Mensagem ou comando', autocomplete: 'off', oninput: () => mostrarSugestoes(), onkeydown: (e) => tecla(e) });
  const sugestoes = h('ul', { class: 'sugestoes', hidden: true });
  let ultimoComando = '';
  const preencher = (texto) => {
    campo.value = texto;
    campo.focus();
    mostrarSugestoes();
  };
  function mostrarSugestoes() {
    const lista = pessoa ? sugerir(campo.value, pessoa.rolagens()) : [];
    sugestoes.hidden = !lista.length;
    sugestoes.replaceChildren(...lista.map(([comando, explicacao]) => h('li', {}, h('button', { type: 'button', onclick: () => preencher(comando) }, h('b', {}, comando), h('span', {}, explicacao)))));
  }
  // Tab completa a primeira sugestão; seta para cima repete o último comando
  function tecla(e) {
    const primeira = sugestoes.querySelector('b')?.textContent;
    if (e.key === 'Tab' && !e.shiftKey && primeira && primeira !== campo.value && campo.value !== '/') preencher(primeira);
    else if (e.key === 'ArrowUp' && !campo.value && ultimoComando) preencher(ultimoComando);
    else if (e.key === 'Escape' && !sugestoes.hidden) sugestoes.hidden = true;
    else return;
    e.preventDefault();
  }
  const enviar = (e) => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    if (texto.startsWith('/')) {
      const erro = rolarComando(texto);
      if (erro) return aviso(erro, true);
      ultimoComando = texto;
    } else {
      const gif = gifDaMensagem(texto);
      publicar({ ...(gif && { gif }), quem: pessoa.fala().slice(0, 200), titulo: '', total: 0, detalhe: texto, destaque: '' });
    }
    campo.value = '';
    mostrarSugestoes();
  };
  painel = h(
    'aside',
    { class: 'chat', hidden: true, 'aria-label': 'Chat da mesa' },
    h('header', {}, h('h2', {}, 'Chat'), h('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar o chat', onclick: () => abrir(false, true) }, '×')),
    lista,
    sugestoes,
    h('form', { onsubmit: enviar }, campo, h('button', { class: 'principal' }, 'Enviar')),
  );
  largo.addEventListener('change', () => pessoa && abrir(largo.matches && localStorage.getItem('chat') !== 'fechado'));
  return [painel, passando, botao];
}
