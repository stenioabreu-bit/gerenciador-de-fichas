// Traz artes do aparelho do mestre: coleção pronta (.json), ZIP, pasta, imagens soltas ou PDF. Nada sai daqui para a
// internet; quem grava no banco da mesa é colecoes.js.
import { abrirImagem, exportar } from './imagem.js';
import { PDFJS } from './janela-pdf.js';
import { casarArquivo } from './visual.js';

const LADO = 460; // o maior lado da figura guardada
const IMAGEM = /\.(?:png|webp|jpe?g|gif)$/i;

/** Arquivos de um ZIP: [{nome, blob()}]. Lê só o índice; cada arquivo é aberto na hora de usar. */
export async function abrirZip(arquivo) {
  const ver = async (de, ate) => new DataView(await arquivo.slice(de, ate).arrayBuffer());
  const fim = await ver(Math.max(0, arquivo.size - 66000), arquivo.size);
  let i = fim.byteLength - 22;
  while (i >= 0 && fim.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error('Este arquivo ZIP está com defeito ou não é um ZIP.');
  const quantos = fim.getUint16(i + 10, true);
  const inicio = fim.getUint32(i + 16, true);
  const indice = await ver(inicio, inicio + fim.getUint32(i + 12, true));
  const lista = [];
  for (let n = 0, p = 0; n < quantos && p + 46 <= indice.byteLength; n++) {
    const [metodo, guardado, nomeTam, extra, nota, lugar] = [indice.getUint16(p + 10, true), indice.getUint32(p + 20, true), indice.getUint16(p + 28, true), indice.getUint16(p + 30, true), indice.getUint16(p + 32, true), indice.getUint32(p + 42, true)];
    const nome = new TextDecoder().decode(new Uint8Array(indice.buffer, p + 46, nomeTam));
    p += 46 + nomeTam + extra + nota;
    if (nome.endsWith('/') || nome.includes('__MACOSX')) continue;
    lista.push({ nome, blob: async () => {
      const cabeca = await ver(lugar, lugar + 30);
      const de = lugar + 30 + cabeca.getUint16(26, true) + cabeca.getUint16(28, true);
      const dados = arquivo.slice(de, de + guardado);
      return metodo === 0 ? dados : new Response(dados.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    } });
  }
  return lista;
}

/** Imagens guardadas dentro de um PDF que o mestre tem o direito de usar. */
async function imagensDoPdf(arquivo) {
  const pdfjs = await import(`${PDFJS}pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), isEvalSupported: false, verbosity: 0 });
  const pdf = await tarefa.promise;
  const achadas = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 400); n++) {
    const pagina = await pdf.getPage(n);
    const { fnArray, argsArray } = await pagina.getOperatorList();
    for (const [i, fn] of fnArray.entries()) {
      if (fn !== pdfjs.OPS.paintImageXObject) continue;
      const img = await new Promise((pronto) => pagina.objs.get(argsArray[i][0], pronto));
      if (!img || img.width < 120 || img.height < 120) continue;
      const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const c = canvas.getContext('2d');
      if (img.bitmap) c.drawImage(img.bitmap, 0, 0);
      else {
        const pontos = c.createImageData(img.width, img.height);
        const passo = img.data.length / (img.width * img.height);
        if (passo !== 3 && passo !== 4) continue;
        for (let p = 0, q = 0; q < pontos.data.length; p += passo, q += 4) pontos.data.set([img.data[p], img.data[p + 1], img.data[p + 2], passo === 4 ? img.data[p + 3] : 255], q);
        c.putImageData(pontos, 0, 0);
      }
      achadas.push({ nome: `${arquivo.name.replace(/\.pdf$/i, '')} página ${n}${achadas.length ? ` ${achadas.length + 1}` : ''}.png`, blob: () => new Promise((pronto) => canvas.toBlob(pronto)) });
    }
    pagina.cleanup();
  }
  tarefa.destroy();
  return achadas;
}

/** Tira o fundo liso ligado às bordas, quando a cor dos quatro cantos é parecida. Devolve se tirou. */
function tirarFundo({ data, width: w, height: a }) {
  const cor = (i) => [data[i], data[i + 1], data[i + 2]];
  const cantos = [0, w - 1, (a - 1) * w, a * w - 1].map((i) => i * 4);
  if (cantos.some((i) => data[i + 3] < 250)) return false; // já é transparente
  const fundo = cor(0);
  const longe = (i) => Math.abs(data[i] - fundo[0]) + Math.abs(data[i + 1] - fundo[1]) + Math.abs(data[i + 2] - fundo[2]);
  if (cantos.some((i) => longe(i) > 40)) return false;
  const visto = new Uint8Array(w * a);
  const fila = [];
  const por = (x, y) => { const k = y * w + x; if (x >= 0 && y >= 0 && x < w && y < a && !visto[k] && longe(k * 4) < 48) { visto[k] = 1; fila.push(k); } };
  for (let x = 0; x < w; x++) { por(x, 0); por(x, a - 1); }
  for (let y = 0; y < a; y++) { por(0, y); por(w - 1, y); }
  while (fila.length) { const k = fila.pop(); const [x, y] = [k % w, Math.floor(k / w)]; por(x + 1, y); por(x - 1, y); por(x, y + 1); por(x, y - 1); }
  visto.forEach((sim, k) => { if (sim) data[k * 4 + 3] = 0; });
  return true;
}
/** Deixa a figura pronta: sem margem vazia, no tamanho guardado. Devolve {imagem, w, h} ou null se está vazia. */
export async function prepararFigura(blob, { semFundo = true } = {}) {
  const original = await abrirImagem(blob);
  const escala = Math.min(1, 1000 / Math.max(original.width, original.height));
  const rascunho = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(original.width * escala)), height: Math.max(1, Math.round(original.height * escala)) });
  const c = rascunho.getContext('2d', { willReadFrequently: true });
  c.drawImage(original, 0, 0, rascunho.width, rascunho.height);
  const pontos = c.getImageData(0, 0, rascunho.width, rascunho.height);
  if (semFundo && tirarFundo(pontos)) c.putImageData(pontos, 0, 0);
  let [x1, y1, x2, y2] = [rascunho.width, rascunho.height, -1, -1];
  for (let i = 3, k = 0; i < pontos.data.length; i += 4, k++) {
    if (pontos.data[i] < 40) continue;
    const [x, y] = [k % rascunho.width, Math.floor(k / rascunho.width)];
    [x1, y1, x2, y2] = [Math.min(x1, x), Math.min(y1, y), Math.max(x2, x), Math.max(y2, y)];
  }
  if (x2 < 0) return null;
  const [w, a] = [x2 - x1 + 1, y2 - y1 + 1];
  const fator = Math.min(1, LADO / Math.max(w, a));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * fator)), height: Math.max(1, Math.round(a * fator)) });
  const d = canvas.getContext('2d');
  d.imageSmoothingQuality = 'high';
  d.drawImage(rascunho, x1, y1, w, a, 0, 0, canvas.width, canvas.height);
  return { imagem: await exportar(canvas, 'image/png'), w: canvas.width, h: canvas.height };
}

const daBase64 = (texto) => new Blob([Uint8Array.from(atob(texto), (l) => l.charCodeAt(0))], { type: 'image/webp' });
/** Coleção pronta: separa as imagens dos dados. */
function abrirColecao(dados) {
  if (dados.formato !== 'colecao-2.5d' || !dados.figuras || !/^[\w-]{1,60}$/.test(dados.id)) throw new Error('Este arquivo não é uma coleção de arte.');
  const imagens = [];
  const figuras = Object.fromEntries(Object.entries(dados.figuras).map(([f, { frente, costas, retrato, ...resto }]) => {
    imagens.push([`${dados.id}~${f}`, daBase64(frente)]);
    if (costas) imagens.push([`${dados.id}~${f}~c`, daBase64(costas)]);
    if (retrato) imagens.push([`${dados.id}~${f}~r`, daBase64(retrato)]);
    return [f, { ...resto, costas: Boolean(costas), retrato: Boolean(retrato) }];
  }));
  return { colecao: { ...dados, figuras }, imagens };
}

/**
 * Lê os arquivos escolhidos e devolve {colecao, imagens}. Imagem solta vira uma coleção nova, com cada arquivo ligado ao
 * monstro de mesmo nome, em inglês ou português; nome parecido fica para o mestre revisar.
 */
export async function lerArtes(arquivos, { monstros, nome, avisar }) {
  const soltas = [];
  for (const a of arquivos) {
    const caminho = a.webkitRelativePath || a.name;
    if (/\.json$/i.test(a.name)) return abrirColecao(JSON.parse(await a.text()));
    if (/\.zip$/i.test(a.name)) {
      const dentro = await abrirZip(a);
      const pronta = dentro.find((d) => /\.json$/i.test(d.nome));
      if (pronta) return abrirColecao(JSON.parse(await (await pronta.blob()).text()));
      soltas.push(...dentro.filter((d) => IMAGEM.test(d.nome)));
    } else if (/\.pdf$/i.test(a.name)) soltas.push(...(await imagensDoPdf(a)));
    else if (IMAGEM.test(a.name)) soltas.push({ nome: caminho, blob: async () => a });
  }
  if (!soltas.length) throw new Error('Não achei nenhuma imagem nestes arquivos.');
  const id = `minha-${crypto.randomUUID().slice(0, 8)}`;
  const colecao = { id, nome, artista: '', fonte: 'Importada pelo mestre', licenca: 'Informada por quem importou', figuras: {}, monstros: {} };
  const imagens = [];
  for (const [i, s] of soltas.slice(0, 2000).entries()) {
    avisar(`Preparando ${i + 1} de ${soltas.length}…`);
    const pronta = await prepararFigura(await s.blob()).catch(() => null);
    if (!pronta) continue;
    const f = `f${i}`;
    colecao.figuras[f] = { nome: s.nome.split('/').pop().replace(/\.\w+$/, ''), w: pronta.w, h: pronta.h };
    imagens.push([`${id}~${f}`, pronta.imagem]);
    const achado = casarArquivo(s.nome, monstros);
    if (!achado) continue;
    const m = (colecao.monstros[achado.id] ??= { figuras: [], tipo: achado.certeza });
    if (achado.certeza === 'exata' && m.tipo === 'revisar') Object.assign(m, { figuras: [], tipo: 'exata' });
    if (m.tipo === achado.certeza) m.figuras.push(f);
  }
  return { colecao, imagens };
}
