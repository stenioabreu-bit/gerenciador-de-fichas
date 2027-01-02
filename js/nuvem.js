// Login e dados no Firebase. Quem pode ler ou gravar o quê está em firestore.rules.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  Bytes, addDoc, collection, deleteDoc, doc, getDoc, getDocFromCache, getDocs, initializeFirestore, limit, onSnapshot, orderBy, persistentLocalCache,
  persistentMultipleTabManager, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const TAMANHO_PARTE = 900_000; // um documento do Firestore aceita até 1 MiB
const PARTES_LIVRO = ['classes', 'racas', 'magias', 'antecedentes', 'talentos', 'armas'];

// O Firestore não aceita listas dentro de listas, então cada campo da ficha é gravado como JSON.
const empacotar = (objeto) => Object.fromEntries(Object.entries(objeto).map(([k, v]) => [k, JSON.stringify(v)]));
const desempacotar = (dados = {}) =>
  Object.fromEntries(
    Object.entries(dados).flatMap(([k, v]) => {
      try {
        return [[k, JSON.parse(v)]];
      } catch {
        return [];
      }
    }),
  );

const documento = async (...caminho) => {
  const d = await getDoc(doc(db, ...caminho));
  return d.exists() ? d.data() : null;
};

let usuario = null;
let mestre = false;

/** Avisa a cada mudança de login: {estado: 'fora' | 'sem-mesa' | 'sem-acesso' | 'dentro' | 'erro', usuario, mestre}. */
export function observarSessao(avisar) {
  const verificar = async () => {
    if (!usuario) return avisar({ estado: 'fora' });
    try {
      const mesa = await documento('mesa', 'principal');
      mestre = mesa?.dono === usuario.uid;
      const estado = !mesa ? 'sem-mesa' : mestre || (await documento('membros', usuario.email)) ? 'dentro' : 'sem-acesso';
      avisar({ estado, usuario, mestre });
    } catch (erro) {
      avisar({ estado: 'erro', usuario, erro });
    }
  };
  onAuthStateChanged(auth, (u) => {
    usuario = u && { uid: u.uid, nome: u.displayName ?? u.email, email: u.email.toLowerCase() };
    verificar();
  });
  return verificar;
}

export const entrar = () => signInWithPopup(auth, new GoogleAuthProvider());
export const sair = () => signOut(auth);
export const criarMesa = () => setDoc(doc(db, 'mesa', 'principal'), { dono: usuario.uid });

export const observarMembros = (avisar) => onSnapshot(collection(db, 'membros'), (s) => avisar(s.docs.map((d) => d.id)));
export const liberarMembro = (email) => setDoc(doc(db, 'membros', email.trim().toLowerCase()), { liberado: serverTimestamp() });
export const removerMembro = (email) => deleteDoc(doc(db, 'membros', email));

/** Fichas da pessoa e as que os outros deixaram visíveis; o mestre recebe as da mesa inteira. */
export const observarFichas = (avisar, falhar) => {
  const todas = collection(db, 'fichas');
  const ler = (s) => s.docs.map((d) => ({ id: d.id, dono: d.data().dono, donoNome: d.data().donoNome, visivel: d.data().visivel ?? 'dono', dados: desempacotar(d.data().dados) }));
  if (mestre) return onSnapshot(todas, (s) => avisar(ler(s)), falhar);
  const { uid } = usuario;
  let minhas = null;
  let dosOutros = [];
  const juntar = () => minhas && avisar([...minhas, ...dosOutros]);
  const paradas = [
    onSnapshot(query(todas, where('dono', '==', uid)), (s) => { minhas = ler(s); juntar(); }, falhar),
    // se só esta falhar, a pessoa continua com as próprias
    onSnapshot(query(todas, where('visivel', '==', 'todos')), (s) => { dosOutros = ler(s).filter((f) => f.dono !== uid); juntar(); }, console.error),
  ];
  return () => paradas.forEach((parar) => parar());
};
/** visivel = 'dono' ou 'todos'. O mestre vê sempre. */
export const mudarVisivel = (id, visivel) => updateDoc(doc(db, 'fichas', id), { visivel });
export const criarFicha = (ficha) => {
  const nova = doc(collection(db, 'fichas'));
  return { id: nova.id, pronto: setDoc(nova, { dono: usuario.uid, donoNome: usuario.nome, dados: empacotar(ficha) }) };
};
/** Grava só os campos que mudaram, para mestre e jogador não se sobrescreverem. */
export const salvarFicha = (id, mudancas) =>
  updateDoc(doc(db, 'fichas', id), Object.fromEntries(Object.entries(empacotar(mudancas)).map(([k, v]) => [`dados.${k}`, v])));
export const apagarFicha = (id) => {
  deleteDoc(doc(db, 'vidas', id)).catch(console.error); // antes da ficha: a regra confere de quem ela é
  return deleteDoc(doc(db, 'fichas', id));
};

/** PV das fichas para mostrar nos tokens, {id da ficha: {pv, maximo, temporario, deJogador}}. A mesa inteira lê. */
export const observarVidas = (avisar, falhar) => onSnapshot(collection(db, 'vidas'), (s) => avisar(Object.fromEntries(s.docs.map((d) => [d.id, d.data()]))), falhar);
export const publicarVida = (id, vida) => setDoc(doc(db, 'vidas', id), vida);

/** Classes e raças de homebrew compartilhadas com a mesa. */
export const observarHomebrew = (avisar, falhar) =>
  onSnapshot(
    collection(db, 'homebrew'),
    (s) => avisar(s.docs.map((d) => ({ id: d.id, tipo: d.data().tipo, meu: mestre || d.data().dono === usuario.uid, conteudo: desempacotar(d.data()).conteudo }))),
    falhar,
  );
export const salvarHomebrew = (tipo, conteudo) => addDoc(collection(db, 'homebrew'), { tipo, dono: usuario.uid, conteudo: JSON.stringify(conteudo) });
export const apagarHomebrew = (id) => deleteDoc(doc(db, 'homebrew', id));

/** Devolve o conteúdo do livro ou null, se o mestre ainda não enviou. */
export async function lerLivro() {
  const { docs } = await getDocs(collection(db, 'livro'));
  const partes = Object.fromEntries(docs.map((d) => [d.id, JSON.parse(d.data().json)]));
  return PARTES_LIVRO.every((p) => Array.isArray(partes[p])) ? partes : null;
}
export async function enviarLivro(livro) {
  if (!PARTES_LIVRO.every((p) => Array.isArray(livro?.[p]) && livro[p].length)) throw new Error('Este arquivo não é o conteúdo do livro.');
  await Promise.all(PARTES_LIVRO.map((p) => setDoc(doc(db, 'livro', p), { json: JSON.stringify(livro[p]) })));
}

/** Últimas mensagens e rolagens da mesa, da mais nova para a mais antiga. aoVivo é false enquanto a lista ainda está sendo carregada. */
export const observarChat = (avisar, falhar) => {
  let aoVivo = false;
  return onSnapshot(
    query(collection(db, 'rolagens'), orderBy('quando', 'desc'), limit(100)),
    { includeMetadataChanges: true },
    (s) => {
      avisar(
        s.docs.map((d) => {
          const { quando, ...registro } = d.data({ serverTimestamps: 'estimate' });
          return { ...registro, id: d.id, quando: quando.toMillis() };
        }),
        aoVivo,
      );
      aoVivo ||= !s.metadata.fromCache;
    },
    falhar,
  );
};
export const publicarNoChat = (registro) => {
  const nova = doc(collection(db, 'rolagens'));
  return { id: nova.id, pronto: setDoc(nova, { ...registro, dono: usuario.uid, quando: serverTimestamp() }) };
};

// ---------- tabletop
// As imagens ficam no próprio Firestore, em partes: o Storage do Firebase exige plano pago.
// Elas nunca mudam depois de criadas, então o que já está no navegador não é baixado de novo.
const lerFixo = (referencia) => getDocFromCache(referencia).catch(() => getDoc(referencia));
const paraBytes = async (imagem) => new Uint8Array(await imagem.arrayBuffer());
const parteDe = (colecao, id, n) => doc(db, colecao, id, 'partes', String(n));
/** Grava as partes e só depois o documento, para ninguém ver uma imagem pela metade. Devolve o id. */
async function guardarImagem(colecao, dados, imagem) {
  const nova = doc(collection(db, colecao));
  const bytes = await paraBytes(imagem);
  const partes = Math.ceil(bytes.length / TAMANHO_PARTE);
  const numeros = [...Array(partes).keys()];
  try {
    await Promise.all(numeros.map((n) => setDoc(parteDe(colecao, nova.id, n), { dono: usuario.uid, bytes: Bytes.fromUint8Array(bytes.slice(n * TAMANHO_PARTE, (n + 1) * TAMANHO_PARTE)) })));
    await setDoc(nova, { ...dados, tipo: imagem.type, partes });
  } catch (erro) {
    numeros.forEach((n) => deleteDoc(parteDe(colecao, nova.id, n)).catch(() => {}));
    throw erro;
  }
  return nova.id;
}
async function lerImagem(colecao, { id, partes, tipo }) {
  const docs = await Promise.all([...Array(partes).keys()].map((n) => lerFixo(parteDe(colecao, id, n))));
  if (!docs.every((d) => d.exists())) throw new Error('A imagem está incompleta. Envie de novo.');
  return new Blob(docs.map((d) => d.data().bytes.toUint8Array()), { type: tipo });
}
const apagarPartes = (colecao, { id, partes }) => Promise.all([...Array(partes).keys()].map((n) => deleteDoc(parteDe(colecao, id, n))));
const lerCena = (d) => ({ ...d.data(), id: d.id });
const lerToken = (d) => {
  const { imagem, tipo, ...token } = d.data();
  const [formato, visual] = tipo.split(';visual='); // token de corpo inteiro: as medidas dele vão junto do tipo da imagem
  return { ...token, id: d.id, imagem: new Blob([imagem.toUint8Array()], { type: formato }), ...(visual && { visual: JSON.parse(decodeURIComponent(visual)) }) };
};

/** {cena, hora}: id do mapa que os jogadores estão vendo e hora do dia em minutos; null no que ainda não foi escolhido. */
export const observarMesa = (avisar, falhar) => onSnapshot(doc(db, 'mesa', 'atual'), (d) => avisar({ cena: d.data()?.cena ?? null, hora: d.data()?.hora ?? null, colecao: d.data()?.colecao ?? '' }), falhar);
export const mostrarCena = (id) => setDoc(doc(db, 'mesa', 'atual'), { cena: id }, { merge: true });
export const mudarHora = (hora) => setDoc(doc(db, 'mesa', 'atual'), { hora }, { merge: true });

/** Todos os mapas (só o mestre pode listar). */
export const observarCenas = (avisar, falhar) => onSnapshot(collection(db, 'cenas'), (s) => avisar(s.docs.map(lerCena)), falhar);
export const observarCena = (id, avisar, falhar) => onSnapshot(doc(db, 'cenas', id), (d) => avisar(d.exists() ? lerCena(d) : null), falhar);
export const criarCena = (cena, imagem) => guardarImagem('cenas', cena, imagem);
export const mudarCena = (id, mudancas) => updateDoc(doc(db, 'cenas', id), mudancas);
export async function apagarCena(cena) {
  const [pecas, jogadas] = await Promise.all(['pecas', 'jogadas'].map((nome) => getDocs(collection(db, 'cenas', cena.id, nome)).catch(() => ({ docs: [] }))));
  await Promise.all([...[...pecas.docs, ...jogadas.docs].map((d) => deleteDoc(d.ref)), apagarPartes('cenas', cena)]);
  await deleteDoc(doc(db, 'cenas', cena.id));
}
export const lerImagemCena = (cena) => lerImagem('cenas', cena);

/** Peças do mapa. Só o mestre recebe as ocultas. */
export const observarPecas = (cena, avisar, falhar) => {
  const todas = collection(db, 'cenas', cena, 'pecas');
  return onSnapshot(mestre ? todas : query(todas, where('oculta', '==', false)), (s) => avisar(s.docs.map((d) => ({ ...d.data(), id: d.id }))), falhar);
};
export const criarPeca = (cena, peca) => addDoc(collection(db, 'cenas', cena, 'pecas'), peca);
export const mudarPeca = (cena, id, mudancas) => updateDoc(doc(db, 'cenas', cena, 'pecas', id), mudancas);
export const apagarPeca = (cena, id) => deleteDoc(doc(db, 'cenas', cena, 'pecas', id));

/** Ações no mapa: cada pessoa tem um documento só, com a última que declarou ou, se for o mestre, resolveu. Ver acoes.js. */
export const observarJogadas = (cena, avisar, falhar) =>
  onSnapshot(collection(db, 'cenas', cena, 'jogadas'), (s) => avisar(s.docs.map((d) => {
    const { quando, ...jogada } = d.data({ serverTimestamps: 'estimate' });
    return { ...jogada, dono: d.id, quando: quando.toMillis() };
  })), falhar);
export const publicarJogada = (cena, jogada) => setDoc(doc(db, 'cenas', cena, 'jogadas', usuario.uid), { ...jogada, quando: serverTimestamp() });
/** Apaga um pedido e devolve se ele ainda estava lá, para duas abas do mestre não resolverem o mesmo. */
export const tomarJogada = (cena, dono, id) =>
  runTransaction(db, async (t) => {
    const ref = doc(db, 'cenas', cena, 'jogadas', dono);
    const d = await t.get(ref);
    if (d.data()?.id !== id) return false;
    t.delete(ref);
    return true;
  });
export const apagarJogada = (cena, dono) => deleteDoc(doc(db, 'cenas', cena, 'jogadas', dono));

// ---------- bestiário: os monstros em partes de texto e cada ilustração num documento. Só o mestre lê.
const MONSTROS_POR_PARTE = 60;
export const lerBestiario = async () => (await getDocs(collection(db, 'bestiario'))).docs.sort((a, b) => Number(a.id) - Number(b.id)).flatMap((d) => JSON.parse(d.data().json));
export const lerArte = async (id) => {
  const d = await lerFixo(doc(db, 'artes', id));
  return d.exists() ? new Blob([d.data().imagem.toUint8Array()], { type: 'image/webp' }) : null;
};
export const apagarArtes = (ids) => Promise.all(ids.map((id) => deleteDoc(doc(db, 'artes', id))));
/** artes = [[id, blob]]. O texto vai por último: sem ele o bestiário conta como não enviado. */
export async function enviarBestiario(monstros, artes, contar) {
  for (let i = 0; i < artes.length; i += 15) {
    await Promise.all(artes.slice(i, i + 15).map(async ([id, imagem]) => setDoc(doc(db, 'artes', id), { imagem: Bytes.fromUint8Array(await paraBytes(imagem)) })));
    contar(Math.min(0.95, (i + 15) / artes.length));
  }
  const partes = Array.from({ length: Math.ceil(monstros.length / MONSTROS_POR_PARTE) }, (_, i) => monstros.slice(i * MONSTROS_POR_PARTE, (i + 1) * MONSTROS_POR_PARTE));
  const lote = writeBatch(db); // entram todas juntas ou nenhuma
  partes.forEach((parte, i) => lote.set(doc(db, 'bestiario', String(i)), { json: JSON.stringify(parte) }));
  await lote.commit();
}

// ---------- coleções de arte para os tokens em pé. A mesa lê cada figura pelo id; a lista, só o mestre.
/** [{id, nome, artista, fonte, licenca, figuras: {f: {nome, w, h, ...}}, monstros, ajustes}], sem as imagens. */
export const lerColecoes = async () => (await getDocs(collection(db, 'colecoes'))).docs.map((d) => ({ ...JSON.parse(d.data().json), id: d.id, ajustes: JSON.parse(d.data().ajustes ?? '{}') }));
/** id é "colecao~figura", com "~c" no fim para as costas e "~r" para o retrato. */
export const lerFigura = async (id) => {
  const d = await lerFixo(doc(db, 'figuras', id));
  return d.exists() ? new Blob([d.data().imagem.toUint8Array()], { type: 'image/webp' }) : null;
};
export const guardarFigura = async (id, imagem) => setDoc(doc(db, 'figuras', id), { imagem: Bytes.fromUint8Array(await paraBytes(imagem)) });
/** imagens = [[id, blob]]. A lista vai por último: sem ela a coleção não aparece. */
export async function enviarColecao({ id, ajustes = {}, ...dados }, imagens, contar) {
  for (let i = 0; i < imagens.length; i += 15) {
    await Promise.all(imagens.slice(i, i + 15).map(([f, imagem]) => guardarFigura(f, imagem)));
    contar(Math.min(0.97, (i + 15) / imagens.length));
  }
  await setDoc(doc(db, 'colecoes', id), { json: JSON.stringify(dados), ajustes: JSON.stringify(ajustes) });
}
export const salvarAjustes = (id, ajustes) => updateDoc(doc(db, 'colecoes', id), { ajustes: JSON.stringify(ajustes) });
export async function apagarColecao(id, figuras) {
  await deleteDoc(doc(db, 'colecoes', id));
  await Promise.all(figuras.map((f) => deleteDoc(doc(db, 'figuras', f))));
}
export const escolherColecao = (colecao) => setDoc(doc(db, 'mesa', 'atual'), { colecao }, { merge: true });
/** Troca o visual das peças de monstro, e das outras que têm um, em todos os mapas. visualDe(peca) devolve o novo ou null para voltar ao token antigo. */
export async function vestirPecas(visualDe) {
  const mapas = await getDocs(collection(db, 'cenas'));
  const pecas = (await Promise.all(mapas.docs.map((m) => getDocs(collection(m.ref, 'pecas'))))).flatMap((s) => s.docs);
  await Promise.all(pecas.filter((d) => d.data().monstro || d.data().visual).map((d) => updateDoc(d.ref, { visual: visualDe(d.data()) })));
}

/** Tokens da pessoa; o mestre recebe os da mesa inteira. */
export const observarTokens = (avisar, falhar) => {
  const todos = collection(db, 'tokens');
  return onSnapshot(mestre ? todos : query(todos, where('dono', '==', usuario.uid)), (s) => avisar(s.docs.map(lerToken)), falhar);
};
/** Imagem de um token que pode ser de outra pessoa, ou null se foi apagado. */
export const lerImagemToken = async (id) => {
  const d = await lerFixo(doc(db, 'tokens', id));
  return d.exists() ? lerToken(d).imagem : null;
};
export const criarToken = async ({ visual, ...token }, imagem) =>
  addDoc(collection(db, 'tokens'), { ...token, dono: usuario.uid, tipo: imagem.type + (visual ? `;visual=${encodeURIComponent(JSON.stringify(visual))}` : ''), imagem: Bytes.fromUint8Array(await paraBytes(imagem)) });
export const mudarToken = (id, mudancas) => updateDoc(doc(db, 'tokens', id), mudancas);
export const apagarToken = (id) => deleteDoc(doc(db, 'tokens', id));
/** Refaz um token com outra imagem e passa para ele as peças de todos os mapas. Só o mestre. */
export async function trocarToken(velho, token, imagem) {
  const { id } = await criarToken(token, imagem);
  const mapas = await getDocs(collection(db, 'cenas'));
  const pecas = await Promise.all(mapas.docs.map((m) => getDocs(query(collection(m.ref, 'pecas'), where('token', '==', velho)))));
  await Promise.all(pecas.flatMap((s) => s.docs).map((p) => updateDoc(p.ref, { token: id })));
  await apagarToken(velho);
}

// ---------- GIFs enviados pelos jogadores
/** Os da pessoa: [{id, nome, partes, tipo}]. */
export const lerGifs = async () => (await getDocs(query(collection(db, 'gifs'), where('dono', '==', usuario.uid)))).docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.nome.localeCompare(b.nome));
export const criarGif = (nome, arquivo) => guardarImagem('gifs', { nome, dono: usuario.uid }, arquivo);
/** Imagem de um GIF de qualquer pessoa da mesa, ou null se foi apagado. */
export const lerImagemGif = async (id) => {
  const d = await lerFixo(doc(db, 'gifs', id));
  return d.exists() ? lerImagem('gifs', { ...d.data(), id }) : null;
};
export async function apagarGif(gif) {
  await deleteDoc(doc(db, 'gifs', gif.id)); // antes das partes, para ninguém começar a ler um pela metade
  await apagarPartes('gifs', gif);
}
