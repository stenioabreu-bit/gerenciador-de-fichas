// Criador de tokens: enquadra uma imagem dentro de uma moldura e salva na coleção da mesa.
import { iniciais, limitar } from './grade.js';
import { abrirImagem, exportar } from './imagem.js';
import { criarToken } from './nuvem.js';
import { aviso, campo, h, janela, tentar } from './tela.js';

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

/** Token só com as iniciais, para monstro sem ilustração. */
export async function tokenDeIniciais(nome) {
  const canvas = Object.assign(document.createElement('canvas'), { width: LADO, height: LADO });
  await document.fonts?.load("700 40px 'Grenze Gotisch'").catch(() => {});
  pintar(canvas.getContext('2d'), { imagem: null, nome, moldura: 'dupla', cor: LATAO, fundo: '#3a0f1c', x: 0, y: 0, zoom: 1 });
  return exportar(canvas, 'image/png');
}

/** fichas = [{id, nome}] a que o token pode ser ligado. */
export function abrirCriador(fichas) {
  const token = { imagem: null, ficha: '', nome: '', moldura: 'dupla', cor: CORES[0][0], fundo: '#dde4e1', x: 0, y: 0, zoom: 1 };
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
      const usar = (arquivo) => arquivo && tentar(async () => mudar({ imagem: await abrirImagem(arquivo), x: 0, y: 0 }), '').then(() => aproximar(1));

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
          await criarToken({ nome, tamanho: 1, ...(token.ficha && { ficha: token.ficha }) }, await exportar(canvas, 'image/png'));
          aviso(`Token ${nome} salvo.`);
          fechar();
        }, 'O token não foi salvo.');
        botao.disabled = false;
      };
      const baixar = () => h('a', { href: canvas.toDataURL('image/png'), download: `${token.nome.trim() || 'token'}.png` }).click();

      const ligar = (id) => {
        const nome = token.nome.trim() || fichas.find((f) => f.id === id)?.nome.slice(0, 60) || '';
        mudar({ ficha: id, nome });
        campoNome.querySelector('input').value = nome;
      };
      const campoNome = campo({ rotulo: 'Nome', required: true, maxLength: 60, autocomplete: 'off', placeholder: 'Goblin', ler: () => token.nome, gravar: (nome) => mudar({ nome }) });

      const forma = h(
        'form',
        { class: 'criador', onsubmit: salvar },
        h('div', { class: 'previa' }, canvas, h('label', { class: 'campo' }, h('span', {}, 'Aproximar'), controleZoom)),
        h(
          'div',
          { class: 'opcoes-token' },
          h('label', { class: 'campo' }, h('span', {}, 'Imagem (ou cole com Ctrl+V)'), h('input', { type: 'file', accept: 'image/*', onchange: (e) => usar(e.target.files[0]) })),
          fichas.length > 0 && campo({ rotulo: 'Ligar à ficha', tipo: 'select', opcoes: [['', 'Nenhuma'], ...fichas.map((f) => [f.id, f.nome])], ler: () => token.ficha, gravar: ligar }),
          campoNome,
          campo({ rotulo: 'Moldura', tipo: 'select', opcoes: MOLDURAS, ler: () => token.moldura, gravar: (moldura) => mudar({ moldura }) }),
          h('div', { class: 'campo' }, h('span', {}, 'Cor da moldura'), amostras),
          campo({ rotulo: 'Cor do fundo', tipo: 'color', ler: () => token.fundo, gravar: (fundo) => mudar({ fundo }) }),
          h('p', { class: 'dica' }, 'Sem imagem, o token mostra as iniciais do nome.'),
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
