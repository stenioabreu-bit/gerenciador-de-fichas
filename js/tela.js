// Montagem de telas: elementos criados por código (texto nunca vira HTML) e partes que se atualizam sozinhas.

let efeitos = [];
let raiz = [];

/** Roda agora e de novo a cada atualizarTela(). */
export function vivo(funcao) {
  funcao();
  efeitos.push(funcao);
}

const colocar = (el, filho) => {
  if (Array.isArray(filho)) filho.forEach((f) => colocar(el, f));
  else if (typeof filho === 'function') {
    const no = document.createTextNode('');
    vivo(() => (no.data = filho() ?? ''));
    el.append(no);
  } else if (filho !== null && filho !== undefined && filho !== false) el.append(filho);
};

const definir = (el, nome, valor) => {
  if (nome in el && !nome.startsWith('aria') && nome !== 'list') el[nome] = valor;
  else if (valor === false || valor === null || valor === undefined) el.removeAttribute(nome);
  else el.setAttribute(nome, valor === true ? '' : valor);
};

/** h('button', {onclick, class, disabled: () => ...}, filhos). Atributos e filhos em função ficam vivos. */
export function h(tag, atributos = {}, ...filhos) {
  const el = document.createElement(tag);
  // os filhos vêm antes para o value de um <select> encontrar suas opções
  colocar(el, filhos);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (nome === 'class') el.className = valor;
    else if (nome.startsWith('on')) el.addEventListener(nome.slice(2), valor);
    else if (typeof valor === 'function') vivo(() => definir(el, nome, valor()));
    else definir(el, nome, valor);
  }
  return el;
}

/** Trecho redesenhado por inteiro só quando chave() muda. */
export function bloco(chave, desenhar, atributos = {}) {
  const el = h('div', atributos);
  let anterior = null; // diferente de qualquer chave, até de undefined: a primeira vez sempre desenha
  let filhos = [];
  vivo(() => {
    const atual = JSON.stringify(chave());
    if (atual === anterior) return filhos.forEach((f) => f());
    anterior = atual;
    const fora = efeitos;
    efeitos = filhos = [];
    try {
      el.replaceChildren();
      colocar(el, desenhar());
    } finally {
      efeitos = fora;
    }
  });
  return el;
}

export function montar(el, desenhar) {
  efeitos = raiz = [];
  el.replaceChildren();
  colocar(el, desenhar());
}

export const atualizarTela = () => {
  const lista = raiz;
  for (const f of lista) f();
};

/** Campo que mostra ler() e guarda com gravar(valor): a cada letra ou, com aoSair, só com Enter ou ao sair dele. */
export function campo({ rotulo, ler, gravar, tipo = 'text', opcoes, aoSair = false, ...atributos }) {
  const valor = () => ler() ?? '';
  let el;
  if (tipo === 'select') {
    el = h('select', atributos, opcoes.map(([v, nome]) => h('option', { value: v }, nome)));
  } else if (tipo === 'textarea') {
    el = h('textarea', { rows: 3, ...atributos });
  } else {
    el = h('input', { type: tipo, ...(tipo === 'number' && { inputMode: 'numeric' }), ...atributos });
  }
  const marca = tipo === 'checkbox';
  vivo(() => {
    if (marca) el.checked = Boolean(ler());
    else if (document.activeElement !== el && el.value !== String(valor())) el.value = valor();
  });
  el.addEventListener(marca || tipo === 'select' || aoSair ? 'change' : 'input', () => {
    gravar(marca ? el.checked : el.value);
    if (aoSair) el.value = valor();
  });
  if (tipo === 'number') el.addEventListener('blur', () => (el.value = valor()));
  return rotulo ? h('label', { class: marca ? 'marcar' : 'campo' }, h('span', {}, rotulo), el) : el;
}

/** Abre uma janela modal. desenhar(fechar) devolve o conteúdo. */
export function janela(titulo, desenhar, classe = '') {
  const fora = efeitos;
  efeitos = [];
  const fechar = () => el.close();
  const el = h('dialog', { class: `janela ${classe}` });
  colocar(el, [h('header', {}, h('h2', {}, titulo), h('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar', onclick: fechar }, '×')), desenhar(fechar)]);
  const proprios = () => proprios.lista.forEach((f) => f());
  proprios.lista = efeitos;
  efeitos = fora;
  raiz.push(proprios);
  el.addEventListener('close', () => {
    const i = raiz.indexOf(proprios);
    if (i >= 0) raiz.splice(i, 1);
    el.remove();
  });
  document.body.append(el);
  el.showModal();
  return fechar;
}

export function aviso(texto, erro = false) {
  const el = h('p', { class: erro ? 'aviso erro' : 'aviso', role: 'status' }, texto);
  document.getElementById('avisos').append(el);
  setTimeout(() => el.remove(), erro ? 9000 : 4000);
}

/** Roda uma ação assíncrona e mostra o erro em vez de sumir com ele. */
export async function tentar(acao, falha) {
  try {
    return await acao();
  } catch (erro) {
    console.error(erro);
    aviso(`${falha} ${explicar(erro)}`, true);
  }
}

const explicar = (erro) =>
  ({
    'permission-denied': 'O banco recusou o acesso: confira se as regras foram publicadas e se seu e-mail está liberado.',
    unavailable: 'Sem conexão com o servidor.',
    'auth/unauthorized-domain': 'Este endereço não está nos domínios autorizados do Firebase Authentication.',
    'auth/operation-not-allowed': 'O login com Google não está ativado no Firebase Authentication.',
    'auth/configuration-not-found': 'O Authentication ainda não foi ativado no Firebase.',
    'auth/popup-blocked': 'O navegador bloqueou a janela de login: libere pop-ups para este site.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada.',
    'auth/cancelled-popup-request': 'A janela de login foi fechada.',
  })[erro?.code] ?? erro?.message ?? '';
