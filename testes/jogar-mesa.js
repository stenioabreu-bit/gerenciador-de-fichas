// Ajuda para testar testes/mesa.html pelo console: import('/testes/jogar-mesa.js').then((m) => m.jogadaCompleta())
// Os eventos são sintéticos, então a captura do ponteiro é desligada nas duas telas.
export const [mestre, jogador] = [window[0], window[1]];
export const esperar = (ms) => new Promise((pronto) => setTimeout(pronto, ms));
const telas = [mestre, jogador].filter(Boolean);
export const erros = [];
for (const w of telas) {
  w.Element.prototype.setPointerCapture = () => {};
  w.addEventListener('error', (e) => erros.push(e.message));
  w.addEventListener('unhandledrejection', (e) => erros.push(String(e.reason)));
  w.document.querySelector('details.relogio')?.removeAttribute('open');
}
export const peca = (w, id) => w.document.querySelector(`.peca[data-id="${id}"]`);
export const centro = (w, id) => { const b = peca(w, id).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
export const ponteiro = (w, tipo, x, y, alvo = w.document.elementFromPoint(x, y)) => alvo.dispatchEvent(new w.PointerEvent(tipo, { clientX: x, clientY: y, pointerId: 1, button: 0, bubbles: true, cancelable: true }));
export const clicar = (w, x, y) => { ponteiro(w, 'pointerdown', x, y); ponteiro(w, 'pointerup', x, y); };
export const tecla = (w, key) => (w.document.activeElement ?? w.document.body).dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
export const botao = (w, texto) => [...w.document.querySelectorAll('button')].find((b) => b.textContent.includes(texto) && b.offsetParent);
export const dado = (colecao, id) => mestre.nuvemFalsa[colecao].ver().find((x) => x.id === id);
export const textos = (w, seletor) => [...w.document.querySelectorAll(seletor)].filter((el) => el.offsetParent).map((el) => el.textContent);
/** Arrasta uma peça por casas; soltar = false deixa no ar. */
export function arrastar(w, id, dx, dy, soltar = true) {
  const [x, y] = centro(w, id);
  const casa = peca(w, id).getBoundingClientRect().width;
  const palco = w.document.querySelector('.palco');
  ponteiro(w, 'pointerdown', x, y);
  ponteiro(w, 'pointermove', x + dx * casa * 0.5, y + dy * casa * 0.5, palco);
  ponteiro(w, 'pointermove', x + dx * casa, y + dy * casa, palco);
  if (soltar) ponteiro(w, 'pointerup', x + dx * casa, y + dy * casa, palco);
}
/** Conta pixels pintados na camada de golpes: diz se a pessoa está vendo uma animação. */
export function pintados(w) {
  const tela = w.document.querySelector('.golpes');
  const { data } = tela.getContext('2d').getImageData(0, 0, tela.width || 1, tela.height || 1);
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) n++;
  return n;
}
export async function usar(w, id, acao, alvo) {
  if (!peca(w, id).classList.contains('escolhida')) clicar(w, ...centro(w, id)); // dois toques seguidos abrem a ficha
  await esperar(100);
  botao(w, acao).click();
  clicar(w, ...centro(w, alvo));
  await esperar(150);
}
/** O mestre escolhe o resultado e resolve. Devolve o máximo de pixels animados em cada tela. */
export async function resolver(resultado, dano, rotulo = 'Resolver') {
  if (resultado) botao(mestre, resultado).click();
  const campo = mestre.document.querySelector('.cartao-jogada input[type=number]');
  if (campo && dano !== undefined) { campo.value = dano; campo.dispatchEvent(new mestre.Event('input', { bubbles: true })); }
  botao(mestre, rotulo).click();
  const visto = telas.map(() => 0);
  for (let i = 0; i < 12; i++) {
    await esperar(70);
    telas.forEach((w, k) => (visto[k] = Math.max(visto[k], pintados(w))));
  }
  await esperar(500);
  return { visto, sobrou: telas.map(pintados) };
}
/** Troca a coleção da campanha e cria peças em pé: [[id do monstro, x, y, extras]]. */
export async function emPe(lista, colecao = 'bestiario-completo', cena = 'porto') {
  const nuvem = await mestre.eval('import("/js/nuvem.js")');
  const { visualDoMonstro } = await mestre.eval('import("/js/visual.js")');
  const c = (await nuvem.lerColecoes()).find((x) => x.id === colecao);
  const monstros = await nuvem.lerBestiario();
  await nuvem.escolherColecao(colecao);
  await mestre.nuvemFalsa.pecas.mudar((l) => [...l, ...lista.map(([id, x, y, extras], i) => { const m = monstros.find((k) => k.id === id); return { id: `m${i}-${id}`, cena, token: 't-guarda', dono: 'mestre', nome: m.nome, monstro: id, tamanho: m.tamanho, pv: m.pv, pvMaximo: m.pv, oculta: false, x, y, visual: visualDoMonstro(c, m, i), ...extras }; })]);
}
