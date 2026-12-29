// Substitui js/nuvem.js nos testes de tela: mesmas funções, sem login nem rede.
// ?papel=jogador|fora|sem-mesa|sem-acesso muda quem está usando; ?vazio começa sem fichas nem livro.
const parametros = new URLSearchParams(location.search);
const papel = parametros.get('papel') ?? 'mestre';
const usuario = { uid: papel, nome: 'Pessoa de Teste', email: 'teste@example.com' };
const mestre = papel === 'mestre';
const ESTADOS = { mestre: 'dentro', jogador: 'dentro' };

const copia = (x) => JSON.parse(JSON.stringify(x));
const colecao = (inicial) => {
  let itens = inicial;
  const ouvintes = new Set();
  const avisar = () => ouvintes.forEach((f) => f(copia(itens)));
  return {
    observar(f) {
      ouvintes.add(f);
      queueMicrotask(() => f(copia(itens)));
      return () => ouvintes.delete(f);
    },
    mudar(f) {
      itens = f(itens) ?? itens;
      setTimeout(avisar);
      return Promise.resolve();
    },
    ver: () => copia(itens),
  };
};
const fichas = colecao([]);
const homebrew = colecao([]);
const membros = colecao(['jogador@example.com']);
let livro = null;

window.nuvemFalsa = { fichas, homebrew, membros }; // o teste usa isto para simular outra pessoa mudando algo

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

export const observarFichas = fichas.observar;
export const criarFicha = (ficha) => {
  const id = crypto.randomUUID();
  return { id, pronto: fichas.mudar((l) => [...l, { id, dono: usuario.uid, donoNome: usuario.nome, dados: copia(ficha) }]) };
};
export const salvarFicha = (id, mudancas) => fichas.mudar((l) => l.map((f) => (f.id === id ? { ...f, dados: { ...f.dados, ...copia(mudancas) } } : f)));
export const apagarFicha = (id) => fichas.mudar((l) => l.filter((f) => f.id !== id));

export const observarHomebrew = homebrew.observar;
export const salvarHomebrew = (tipo, conteudo) => homebrew.mudar((l) => [...l, { id: crypto.randomUUID(), tipo, meu: true, conteudo: copia(conteudo) }]);
export const apagarHomebrew = (id) => homebrew.mudar((l) => l.filter((h) => h.id !== id));

export async function lerLivro() {
  if (!livro && !parametros.has('vazio')) livro = await fetch('/privado/livro.json').then((r) => (r.ok ? r.json() : null));
  return livro;
}
export async function enviarLivro(novo) {
  livro = novo;
}
