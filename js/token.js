// Criador de tokens: enquadra uma imagem dentro de uma moldura, ou a põe em pé, e salva na coleção da mesa.
import { criarFigura } from './figura.js';
import { iniciais, limitar } from './grade.js';
import { abrirImagem, exportar } from './imagem.js';
import { prepararFigura } from './importar-arte.js';
import { criarToken } from './nuvem.js';
import { atualizarTela, aviso, campo, h, janela, tentar } from './tela.js';
import { guardarVisual, lerVisual, sombraDoSol } from './visual.js';

const LADO = 384;
const LATAO = '#d9a441';
const CORES = [['#6b1830', 'Vinho'], ['#12352e', 'Verde'], ['#1f3fa8', 'Azul'], ['#5b2a86', 'Roxo'], ['#a3161f', 'Vermelho'], ['#b4702a', 'Cobre'], ['#8b949e', 'Prata'], ['#1d1d1f', 'Preto']];
const MOLDURAS = [['dupla', 'Dupla'], ['lisa', 'Lisa'], ['rebites', 'Rebites'], ['espinhos', 'Espinhos'], ['nenhuma', 'Sem moldura']];

const circulo = (c, raio) => {
  c.beginPath();
  c.arc(LADO / 2, LADO / 2, raio, 0, Math.PI * 2);
};
const noAro = (quantos, desenhar) => {
  for (let i = 0; i < quantos; i++) desenhar((i / quantos) * Math.PI * 2);
};

function pintar(c, { imagem, nome, moldura, cor, fundo, x, y, zoom }) {
  const meio = LADO / 2;
  const semMoldura = moldura === 'nenhuma';
  const espessura = LADO * (moldura === 'rebites' ? 0.1 : 0.07);
  const externo = moldura === 'espinhos' ? meio * 0.86 : meio - 2;
  c.clearRect(0, 0, LADO, LADO);
  c.save();
  // com moldura a imagem é cortada em círculo; sem moldura, um PNG transparente fica inteiro
  if (!semMoldura || !imagem) {
    circulo(c, externo - 2);
    c.clip();
    c.fillStyle = fundo;
    c.fillRect(0, 0, LADO, LADO);
  }
  if (imagem) {
    const escala = (semMoldura ? Math.min : Math.max)(LADO / imagem.width, LADO / imagem.height) * zoom;
    const [largura, altura] = [imagem.width * escala, imagem.height * escala];
    c.imageSmoothingQuality = 'high';
    c.drawImage(imagem, meio + x * LADO - largura / 2, meio + y * LADO - altura / 2, largura, altura);
  } else {
    const letras = iniciais(nome);
    c.fillStyle = cor;
    c.font = `700 ${LADO * (letras.length > 2 ? 0.36 : 0.5)}px 'Grenze Gotisch', serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(letras, meio, meio * 1.04);
  }
  c.restore();
  if (semMoldura) return;

  const centroDoAro = externo - espessura / 2;
  c.fillStyle = cor;
  if (moldura === 'espinhos') {
    noAro(16, (angulo) => {
      const ponto = (raio, desvio) => [meio + Math.cos(angulo + desvio) * raio, meio + Math.sin(angulo + desvio) * raio];
      c.beginPath();
      c.moveTo(...ponto(meio - 1, 0));
      c.lineTo(...ponto(externo - 3, 0.11));
      c.lineTo(...ponto(externo - 3, -0.11));
      c.fill();
    });
  }
  // luz de cima para o aro parecer metal
  const luz = c.createLinearGradient(0, 0, 0, LADO);
  luz.addColorStop(0, 'rgb(255 255 255 / 0.4)');
  luz.addColorStop(0.5, 'rgb(255 255 255 / 0)');
  luz.addColorStop(1, 'rgb(0 0 0 / 0.4)');
  c.lineWidth = espessura;
  for (const tinta of [cor, luz]) {
    c.strokeStyle = tinta;
    circulo(c, centroDoAro);
    c.stroke();
  }
  c.lineWidth = LADO * 0.014;
  c.strokeStyle = moldura === 'dupla' ? LATAO : 'rgb(0 0 0 / 0.45)';
  circulo(c, externo - espessura);
  c.stroke();
  if (moldura === 'rebites') {
    c.fillStyle = LATAO;
    noAro(12, (angulo) => {
      c.beginPath();
      c.arc(meio + Math.cos(angulo) * centroDoAro, meio + Math.sin(angulo) * centroDoAro, espessura * 0.24, 0, Math.PI * 2);
      c.fill();
    });
  }
}

const N = 48;
/** Transparência de cada ponto da imagem, encolhida para N x N. */
function transparencia(imagem) {
  const c = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d');
  c.drawImage(imagem, 0, 0, N, N);
  return c.getImageData(0, 0, N, N).data.filter((_, i) => i % 4 === 3);
}
/** Se a pessoa mandou uma figura recortada: a imagem já vem sem fundo e, sem as margens, sobra vazio dentro do oval. Token redondo enche o oval. */
async function figuraRecortada(original, figura) {
  const [alfa, recorte] = await Promise.all([transparencia(original), createImageBitmap(figura).then(transparencia)]);
  const oval = [...recorte].filter((_, i) => Math.hypot((i % N) - N / 2 + 0.5, Math.floor(i / N) - N / 2 + 0.5) < N * 0.46);
  return [0, N - 1, N * (N - 1), N * N - 1].some((i) => alfa[i] < 20) && oval.filter((v) => v < 40).length > oval.length * 0.08;
}

/** Token só com as iniciais, para monstro sem ilustração. */
export async function tokenDeIniciais(nome) {
  const canvas = Object.assign(document.createElement('canvas'), { width: LADO, height: LADO });
  await document.fonts?.load("700 40px 'Grenze Gotisch'").catch(() => {});
  pintar(canvas.getContext('2d'), { imagem: null, nome, moldura: 'dupla', cor: LATAO, fundo: '#3a0f1c', x: 0, y: 0, zoom: 1 });
  return exportar(canvas, 'image/png');
}

/** fichas = [{id, nome}] a que o token pode ser ligado. */
export function abrirCriador(fichas) {
  const token = { imagem: null, ficha: '', nome: '', moldura: 'dupla', cor: CORES[0][0], fundo: '#dde4e1', x: 0, y: 0, zoom: 1, emPe: false, olha: 'direita', figura: null };
  janela(
    'Criar token',
    (fechar) => {
      const canvas = h('canvas', { width: LADO, height: LADO, tabIndex: 0, role: 'img', 'aria-label': 'Prévia do token. Arraste ou use as setas para posicionar a imagem.' });
      const c = canvas.getContext('2d');
      const mudar = (mudancas) => {
        Object.assign(token, mudancas);
        pintar(c, token);
      };
      const mover = (dx, dy) => token.imagem && mudar({ x: limitar(token.x + dx, -1.5, 1.5), y: limitar(token.y + dy, -1.5, 1.5) });
      const aproximar = (zoom) => {
        mudar({ zoom: limitar(zoom, 0.3, 5) });
        controleZoom.value = token.zoom;
      };
      const usar = (arquivo) => arquivo && tentar(async () => {
        const [imagem, pronta] = await Promise.all([abrirImagem(arquivo), prepararFigura(arquivo)]);
        if (token.figura) URL.revokeObjectURL(token.figura.url);
        mudar({ imagem, x: 0, y: 0, figura: pronta && { ...pronta, url: URL.createObjectURL(pronta.imagem) } });
        mudar({ emPe: Boolean(pronta) && (await figuraRecortada(imagem, pronta.imagem)) }); // dá para trocar no campo Formato
        aproximar(1);
        mostrarEmPe();
      }, '');

      const figura = criarFigura('previa', (url) => Promise.resolve(url));
      const lugar = h('span', { class: 'figura' }, figura.corpos);
      const casa = 104;
      const peca = h('span', { class: 'peca em-pe', style: `left:calc(50% - ${casa / 2}px);bottom:${casa * 0.35}px;width:${casa}px;height:${casa}px` }, figura.partes, h('span', { class: 'alca' }), lugar);
      const visual = () => lerVisual({ f: '', w: token.figura.w, h: token.figura.h, olha: token.olha });
      const mostrarEmPe = () => {
        if (token.emPe && token.figura) figura.atualizar(peca, lugar, { tamanho: 1, olhar: 'd', ficha: token.ficha }, visual(), { casa, luz: sombraDoSol(900), lugar: {}, proprio: token.figura.url });
        peca.hidden = !token.figura;
        atualizarTela();
      };

      // um dedo move a imagem; dois aproximam
      const dedos = new Map();
      canvas.addEventListener('pointerdown', (e) => {
        canvas.setPointerCapture(e.pointerId);
        dedos.set(e.pointerId, e);
      });
      canvas.addEventListener('pointermove', (e) => {
        const antes = dedos.get(e.pointerId);
        if (!antes) return;
        const outro = [...dedos.values()].find((d) => d.pointerId !== e.pointerId);
        const abertura = (d) => Math.hypot(d.clientX - outro.clientX, d.clientY - outro.clientY) || 1;
        if (outro) aproximar((token.zoom * abertura(e)) / abertura(antes));
        else mover((e.clientX - antes.clientX) / canvas.clientWidth, (e.clientY - antes.clientY) / canvas.clientWidth);
        dedos.set(e.pointerId, e);
      });
      for (const fim of ['pointerup', 'pointercancel']) canvas.addEventListener(fim, (e) => dedos.delete(e.pointerId));
      canvas.addEventListener('wheel', (e) => { e.preventDefault(); aproximar(token.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); }, { passive: false });
      canvas.addEventListener('keydown', (e) => {
        const passo = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
        if (!passo) return;
        e.preventDefault();
        mover(...passo);
      });

      const controleZoom = h('input', { type: 'range', min: 0.3, max: 5, step: 0.01, value: 1, oninput: (e) => aproximar(Number(e.target.value)) });
      const amostras = h('div', { class: 'amostras', role: 'group', 'aria-label': 'Cor da moldura' });
      const pintarAmostras = () => [...amostras.querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-pressed', CORES[i][0] === token.cor));
      const trocarCor = (cor) => { mudar({ cor }); pintarAmostras(); };
      amostras.append(
        ...CORES.map(([cor, nome]) => h('button', { type: 'button', title: nome, 'aria-label': nome, style: `--cor:${cor}`, onclick: () => trocarCor(cor) })),
        h('input', { type: 'color', value: token.cor, title: 'Outra cor', 'aria-label': 'Outra cor', oninput: (e) => trocarCor(e.target.value) }),
      );
      pintarAmostras();

      const salvar = async (e) => {
        e.preventDefault();
        const botao = e.submitter;
        botao.disabled = true;
        const nome = token.nome.trim();
        await tentar(async () => {
          if (token.emPe && !token.figura) throw new Error('Escolha a imagem de corpo inteiro.');
          await criarToken({ nome, tamanho: 1, ...(token.ficha && { ficha: token.ficha }), ...(token.emPe && { visual: guardarVisual(visual()) }) }, token.emPe ? token.figura.imagem : await exportar(canvas, 'image/png'));
          aviso(`Token ${nome} salvo.`);
          fechar();
        }, 'O token não foi salvo.');
        botao.disabled = false;
      };
      const baixar = () => h('a', { href: token.emPe && token.figura ? token.figura.url : canvas.toDataURL('image/png'), download: `${token.nome.trim() || 'token'}.png` }).click();

      const ligar = (id) => {
        const nome = token.nome.trim() || fichas.find((f) => f.id === id)?.nome.slice(0, 60) || '';
        mudar({ ficha: id, nome });
        mostrarEmPe();
        campoNome.querySelector('input').value = nome;
      };
      const campoNome = campo({ rotulo: 'Nome', required: true, maxLength: 60, autocomplete: 'off', placeholder: 'Goblin', ler: () => token.nome, gravar: (nome) => mudar({ nome }) });

      const forma = h(
        'form',
        { class: 'criador', onsubmit: salvar },
        h('div', { class: 'previa', hidden: () => token.emPe }, canvas, h('label', { class: 'campo' }, h('span', {}, 'Aproximar'), controleZoom)),
        h('div', { class: 'previa', hidden: () => !token.emPe }, h('div', { class: 'previa-em-pe', style: `--casa:${casa}px;--zoom:1` }, h('div', { class: 'pecas' }, peca)), h('p', { class: 'dica' }, 'O tamanho muda no mapa, puxando o canto do token.')),
        h(
          'div',
          { class: 'opcoes-token' },
          h('label', { class: 'campo' }, h('span', {}, 'Imagem (ou cole com Ctrl+V)'), h('input', { type: 'file', accept: 'image/*', onchange: (e) => usar(e.target.files[0]) })),
          fichas.length > 0 && campo({ rotulo: 'Ligar à ficha', tipo: 'select', opcoes: [['', 'Nenhuma'], ...fichas.map((f) => [f.id, f.nome])], ler: () => token.ficha, gravar: ligar }),
          campoNome,
          campo({ rotulo: 'Formato', tipo: 'select', opcoes: [['', 'Redondo, deitado no mapa'], ['em-pe', 'Corpo inteiro, em pé']], ler: () => (token.emPe ? 'em-pe' : ''), gravar: (v) => { token.emPe = v === 'em-pe'; mostrarEmPe(); } }),
          h('div', { class: 'opcoes-token', hidden: () => !token.emPe }, campo({ rotulo: 'Na arte, olha para a', tipo: 'select', opcoes: [['direita', 'Direita'], ['esquerda', 'Esquerda']], ler: () => token.olha, gravar: (olha) => { token.olha = olha; mostrarEmPe(); } }), h('p', { class: 'dica' }, 'Use um PNG sem fundo. Fundo liso sai sozinho.')),
          h('div', { class: 'opcoes-token', hidden: () => token.emPe },
          campo({ rotulo: 'Moldura', tipo: 'select', opcoes: MOLDURAS, ler: () => token.moldura, gravar: (moldura) => mudar({ moldura }) }),
          h('div', { class: 'campo' }, h('span', {}, 'Cor da moldura'), amostras),
          campo({ rotulo: 'Cor do fundo', tipo: 'color', ler: () => token.fundo, gravar: (fundo) => mudar({ fundo }) }),
          h('p', { class: 'dica' }, 'Sem imagem, o token mostra as iniciais do nome.')),
          h('div', { class: 'acoes' }, h('button', { class: 'principal' }, 'Salvar token'), h('button', { type: 'button', class: 'secundario', onclick: baixar }, 'Baixar PNG')),
        ),
      );
      const soltar = (e) => {
        const [arquivo] = (e.clipboardData ?? e.dataTransfer).files;
        if (!arquivo) return;
        e.preventDefault();
        usar(arquivo);
      };
      forma.addEventListener('paste', soltar);
      forma.addEventListener('drop', soltar);
      forma.addEventListener('dragover', (e) => e.preventDefault());
      pintar(c, token);
      document.fonts?.load("700 40px 'Grenze Gotisch'").then(() => pintar(c, token));
      return forma;
    },
    'larga',
  );
}
