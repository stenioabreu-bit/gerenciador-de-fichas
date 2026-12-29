// Login e dados no Firebase. Quem pode ler ou gravar o quê está em firestore.rules.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager,
  query, serverTimestamp, setDoc, updateDoc, where,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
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

/** Fichas da pessoa; o mestre recebe as da mesa inteira. */
export const observarFichas = (avisar, falhar) => {
  const todas = collection(db, 'fichas');
  return onSnapshot(
    mestre ? todas : query(todas, where('dono', '==', usuario.uid)),
    (s) => avisar(s.docs.map((d) => ({ id: d.id, dono: d.data().dono, donoNome: d.data().donoNome, dados: desempacotar(d.data().dados) }))),
    falhar,
  );
};
export const criarFicha = (ficha) => {
  const nova = doc(collection(db, 'fichas'));
  return { id: nova.id, pronto: setDoc(nova, { dono: usuario.uid, donoNome: usuario.nome, dados: empacotar(ficha) }) };
};
/** Grava só os campos que mudaram, para mestre e jogador não se sobrescreverem. */
export const salvarFicha = (id, mudancas) =>
  updateDoc(doc(db, 'fichas', id), Object.fromEntries(Object.entries(empacotar(mudancas)).map(([k, v]) => [`dados.${k}`, v])));
export const apagarFicha = (id) => deleteDoc(doc(db, 'fichas', id));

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
