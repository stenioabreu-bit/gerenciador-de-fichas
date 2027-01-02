// Substitui js/nuvem.js nos testes de tela: mesmas funções, sem login nem rede.
// ?papel=jogador|fora|sem-mesa|sem-acesso muda quem está usando; ?vazio começa sem fichas nem livro.
// ?sala=x liga as abas abertas com a mesma sala, para testar mestre e jogador ao mesmo tempo.
const parametros = new URLSearchParams(location.search);
const papel = parametros.get('papel') ?? 'mestre';
const sala = parametros.get('sala');
const usuario = { uid: papel, nome: papel === 'jogador' ? 'Jogador de Teste' : 'Pessoa de Teste', email: 'teste@example.com' };
const mestre = papel === 'mestre';
const ESTADOS = { mestre: 'dentro', jogador: 'dentro' };

const copia = structuredClone;
const colecao = (inicial, nome) => {
  let itens = inicial;
  const ouvintes = new Set();
  const avisar = () => ouvintes.forEach((f) => f(copia(itens)));
  const canal = sala && nome && new BroadcastChannel(`${sala} ${nome}`);
  if (canal) {
    canal.onmessage = ({ data }) => {
      if (data === 'cheguei') return itens.length && canal.postMessage(itens);
      itens = data;
      avisar();
    };
    canal.postMessage('cheguei');
  }
  return {
    observar(f) {
      ouvintes.add(f);
      queueMicrotask(() => f(copia(itens)));
      return () => ouvintes.delete(f);
    },
    mudar(f) {
      itens = f(itens) ?? itens;
      canal?.postMessage(itens);
      setTimeout(avisar);
      return Promise.resolve();
    },
    ver: () => copia(itens),
  };
};
const fichas = colecao([], 'fichas');
const homebrew = colecao([], 'homebrew');
const membros = colecao(['jogador@example.com']);
const rolagens = colecao([], 'rolagens');
const vidas = colecao([], 'vidas');
const atual = colecao([], 'atual');
const cenas = colecao([], 'cenas');
const pecas = colecao([], 'pecas');
const jogadas = colecao([], 'jogadas');
const tokens = colecao([], 'tokens');
const gifs = colecao([], 'gifs');
let livro = null;

window.nuvemFalsa = { fichas, vidas, homebrew, membros, rolagens, atual, cenas, pecas, jogadas, tokens, gifs }; // o teste usa isto para simular outra pessoa mudando algo

export function observarSessao(avisar) {
  const verificar = () => Promise.resolve(avisar({ estado: ESTADOS[papel] ?? papel, usuario: papel === 'fora' ? undefined : usuario, mestre }));
  queueMicrotask(verificar);
  return verificar;
}
export const entrar = () => Promise.reject(Object.assign(new Error(), { code: 'auth/popup-blocked' }));
export const sair = () => Promise.resolve();
export const criarMesa = () => Promise.resolve();

export const observarMembros = membros.observar;
export const liberarMembro = (email) => membros.mudar((l) => [...l, email.trim().toLowerCase()]);
export const removerMembro = (email) => membros.mudar((l) => l.filter((m) => m !== email));

const minhas = (l) => l.filter((x) => mestre || x.dono === usuario.uid);
export const observarFichas = (f) => fichas.observar((l) => f(l.filter((x) => mestre || x.dono === usuario.uid || x.visivel === 'todos').map((x) => ({ visivel: 'dono', ...x }))));
export const mudarVisivel = (id, visivel) => fichas.mudar((l) => l.map((f) => (f.id === id ? { ...f, visivel } : f)));
export const criarFicha = (ficha) => {
  const id = crypto.randomUUID();
  return { id, pronto: fichas.mudar((l) => [...l, { id, dono: usuario.uid, donoNome: usuario.nome, dados: copia(ficha) }]) };
};
export const salvarFicha = (id, mudancas) => fichas.mudar((l) => l.map((f) => (f.id === id ? { ...f, dados: { ...f.dados, ...copia(mudancas) } } : f)));
export const apagarFicha = (id) => {
  vidas.mudar((l) => l.filter((v) => v.id !== id));
  return fichas.mudar((l) => l.filter((f) => f.id !== id));
};
export const observarVidas = (avisar) => vidas.observar((l) => avisar(Object.fromEntries(l.map(({ id, ...v }) => [id, v]))));
export const publicarVida = (id, vida) => vidas.mudar((l) => [...l.filter((v) => v.id !== id), { ...vida, id }]);

export const observarHomebrew = homebrew.observar;
export const salvarHomebrew = (tipo, conteudo) => homebrew.mudar((l) => [...l, { id: crypto.randomUUID(), tipo, meu: true, conteudo: copia(conteudo) }]);
export const apagarHomebrew = (id) => homebrew.mudar((l) => l.filter((h) => h.id !== id));

export const observarChat = (avisar) => {
  let aoVivo = false;
  return rolagens.observar((l) => {
    avisar(l.slice(-100).reverse(), aoVivo);
    aoVivo = true;
  });
};
export const publicarNoChat = (registro) => {
  const id = crypto.randomUUID();
  return { id, pronto: rolagens.mudar((l) => [...l, { ...registro, id, dono: usuario.uid, quando: Date.now() }]) };
};

export const observarMesa = (avisar) => atual.observar(([mesa]) => avisar({ cena: null, hora: null, ...mesa }));
export const mostrarCena = (cena) => atual.mudar(([mesa]) => [{ ...mesa, cena }]);
export const mudarHora = (hora) => atual.mudar(([mesa]) => [{ ...mesa, hora }]);
export const observarCenas = cenas.observar;
export const observarCena = (id, avisar) => cenas.observar((l) => avisar(l.find((c) => c.id === id) ?? null));
export const criarCena = async (cena, imagem) => {
  const id = crypto.randomUUID();
  await cenas.mudar((l) => [...l, { ...cena, id, imagem }]);
  return id;
};
export const mudarCena = (id, mudancas) => cenas.mudar((l) => l.map((c) => (c.id === id ? { ...c, ...copia(mudancas) } : c)));
export const apagarCena = ({ id }) => cenas.mudar((l) => l.filter((c) => c.id !== id));
export const lerImagemCena = async ({ id }) => cenas.ver().find((c) => c.id === id).imagem;

export const observarPecas = (cena, avisar) => pecas.observar((l) => avisar(l.filter((p) => p.cena === cena && (mestre || !p.oculta)).map(({ cena: _, ...p }) => p)));
export const criarPeca = (cena, peca) => pecas.mudar((l) => [...l, { ...peca, id: crypto.randomUUID(), cena }]);
export const mudarPeca = (cena, id, mudancas) => pecas.mudar((l) => l.map((p) => (p.id === id ? { ...p, ...mudancas } : p)));
export const apagarPeca = (cena, id) => pecas.mudar((l) => l.filter((p) => p.id !== id));

export const observarJogadas = (cena, avisar) => jogadas.observar((l) => avisar(l.filter((j) => j.cena === cena).map(({ cena: _, ...j }) => j)));
export const publicarJogada = (cena, jogada) => jogadas.mudar((l) => [...l.filter((j) => j.cena !== cena || j.dono !== usuario.uid), { ...copia(jogada), cena, dono: usuario.uid, quando: Date.now() }]);
export const apagarJogada = (cena, dono) => jogadas.mudar((l) => l.filter((j) => j.cena !== cena || j.dono !== dono));

export const tomarJogada = async (cena, dono, id) => {
  const existe = jogadas.ver().some((j) => j.cena === cena && j.dono === dono && j.id === id);
  if (existe) await apagarJogada(cena, dono);
  return existe;
};
// ?vazio começa sem bestiário, para testar o envio
let bestiario = null;
const lerPrivado = async () => (bestiario ??= parametros.has('vazio') ? { monstros: [], artes: {} } : await fetch('/privado/bestiario.json').then((r) => (r.ok ? r.json() : { monstros: [], artes: {} })));
export const lerBestiario = async () => (await lerPrivado()).monstros;
export const lerArte = async (id) => { const t = (await lerPrivado()).artes[id]; return t instanceof Blob ? t : t ? (await fetch(`data:image/webp;base64,${t}`)).blob() : null; };
export const enviarBestiario = async (monstros, artes, contar) => { bestiario = { monstros, artes: Object.fromEntries(artes) }; contar(1); };

export const observarTokens = (avisar) => tokens.observar((l) => avisar(minhas(l)));
export const lerImagemToken = async (id) => {
  const achar = () => tokens.ver().find((t) => t.id === id)?.imagem;
  if (!achar()) await new Promise((pronto) => setTimeout(pronto, 500)); // a outra aba ainda pode estar mandando
  return achar() ?? null;
};
export const criarToken = async (token, imagem) => {
  const id = crypto.randomUUID();
  await tokens.mudar((l) => [...l, { ...token, id, dono: usuario.uid, imagem }]);
  return { id };
};
export const mudarToken = (id, mudancas) => tokens.mudar((l) => l.map((t) => (t.id === id ? { ...t, ...mudancas } : t)));
export async function trocarToken(velho, token, imagem) {
  const { id } = await criarToken(token, imagem);
  await pecas.mudar((l) => l.map((p) => (p.token === velho ? { ...p, token: id } : p)));
  await apagarToken(velho);
}
export const apagarArtes = async () => {};
// coleções: a do arquivo em privado/ já vem pronta, com as imagens lidas só quando pedidas
const colecoes = colecao([], 'colecoes');
const figuras = new Map();
let daPasta = null;
const lerPasta = () => (daPasta ??= parametros.has('vazio') ? Promise.resolve(null) : fetch('/privado/colecao-paper-forge.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
const semImagens = ({ figuras: f, ...c }) => ({ ajustes: {}, ...c, figuras: Object.fromEntries(Object.entries(f).map(([k, { frente, costas, retrato, ...d }]) => [k, { ...d, costas: Boolean(costas), retrato: Boolean(retrato) }])) });
export const lerColecoes = async () => { const c = await lerPasta(); return [...(c && !colecoes.ver().some((x) => x.id === c.id) ? [semImagens(c)] : []), ...colecoes.ver()]; };
export const lerFigura = async (id) => {
  if (figuras.has(id)) return figuras.get(id);
  const [c, f, parte] = id.split('~');
  const pasta = await lerPasta();
  const texto = pasta?.id === c && pasta.figuras[f]?.[{ c: 'costas', r: 'retrato' }[parte] ?? 'frente'];
  return texto ? (await fetch(`data:image/webp;base64,${texto}`)).blob() : null;
};
export const guardarFigura = async (id, imagem) => { figuras.set(id, imagem); };
export const enviarColecao = async (c, imagens, contar) => { imagens.forEach(([id, i]) => figuras.set(id, i)); contar(1); await colecoes.mudar((l) => [...l.filter((x) => x.id !== c.id), copia({ ajustes: {}, ...c })]); };
export const salvarAjustes = async (id, ajustes) => { const c = (await lerColecoes()).find((x) => x.id === id); await colecoes.mudar((l) => [...l.filter((x) => x.id !== id), copia({ ...c, ajustes })]); };
export const apagarColecao = async (id) => colecoes.mudar((l) => l.filter((x) => x.id !== id));
export const escolherColecao = (id) => atual.mudar((l) => [{ ...l[0], colecao: id }]);
export const vestirPecas = (visualDe) => pecas.mudar((l) => l.map((p) => (p.monstro || p.visual ? { ...p, visual: visualDe(p) } : p)));
export const apagarToken = (id) => tokens.mudar((l) => l.filter((t) => t.id !== id));

export const lerGifs = async () => gifs.ver().filter((g) => g.dono === usuario.uid);
export const criarGif = async (nome, imagem) => {
  const id = crypto.randomUUID();
  await gifs.mudar((l) => [...l, { id, nome, dono: usuario.uid, imagem }]);
  return id;
};
export const lerImagemGif = async (id) => gifs.ver().find((g) => g.id === id)?.imagem ?? null;
export const apagarGif = ({ id }) => gifs.mudar((l) => l.filter((g) => g.id !== id));

export async function lerLivro() {
  if (!livro && !parametros.has('vazio')) livro = await fetch('/privado/livro.json').then((r) => (r.ok ? r.json() : null));
  return livro;
}
export async function enviarLivro(novo) {
  livro = novo;
}
