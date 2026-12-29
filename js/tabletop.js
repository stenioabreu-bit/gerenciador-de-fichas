// Tabletop: o mestre põe um mapa na mesa e todos veem as peças se moverem ao vivo.
import { TAMANHOS, casaLivre, distancia, encaixar, gradeInicial, iniciais, limitar, nomeLivre } from './grade.js';
import { prepararMapa } from './imagem.js';
import * as nuvem from './nuvem.js';
import { abrirCriador } from './token.js';
import { atualizarTela, aviso, bloco, campo, h, tentar, vivo } from './tela.js';

const LINHAS = [['claras', 'Claras'], ['escuras', 'Escuras'], ['nenhuma', 'Escondidas']];
const SETAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FOLGA = 60; // pixels do mapa que sempre ficam à vista
const decimal = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/** jogadores() devolve [[uid, nome]] de quem tem ficha. Devolve {tela, fechar}. */
export function abrirTabletop({ mestre, usuario, jogadores }) {
  const falhou = (erro) => tentar(() => Promise.reject(erro), 'O tabletop não carregou.');
  let cenas = null; // o jogador só tem a que está na mesa
  let naMesa; // id do mapa que os jogadores veem; undefined enquanto carrega
  let vendo; // id do mapa aberto; undefined até saber qual é
  let pecas = [];
  let tokens = null;
  let escolhida = null;
  let enviando = false;
  let entrarOculta = false;
  let fechado = false;
  let painelAberto = matchMedia('(min-width: 60rem)').matches;
  let pararCena = [];

  const cena = () => cenas?.find((c) => c.id === vendo) ?? null;
  const peca = (id) => pecas.find((p) => p.id === id);
  const podeMover = (p) => mestre || p.dono === usuario.uid;

  // ---------- dados
  const imagens = new Map(); // endereço local de cada imagem já lida
  const imagemDe = (chave, ler) => {
    if (!imagens.has(chave)) {
      imagens.set(chave, ler().then((blob) => blob && URL.createObjectURL(blob)).catch((erro) => {
        imagens.delete(chave);
        throw erro;
      }));
    }
    return imagens.get(chave);
  };
  const imagemToken = (id) => imagemDe(`token ${id}`, () => nuvem.lerImagemToken(id));

  function ver(id) {
    if (fechado || id === vendo) return;
    gravarAjustes();
    arrasto = null;
    destino.hidden = true;
    pararCena.forEach((f) => f());
    pararCena = [];
    vendo = id;
    pecas = [];
    escolhida = null;
    if (!mestre) cenas = id ? null : [];
    if (id) {
      pararCena.push(nuvem.observarPecas(id, (lista) => { pecas = lista; atualizarTela(); }, falhou));
      if (!mestre) pararCena.push(nuvem.observarCena(id, (c) => { cenas = c ? [c] : []; atualizarTela(); }, falhou));
    }
    atualizarTela();
  }
  const escolherInicial = () => {
    if (mestre && cenas && naMesa !== undefined && !cena()) ver((cenas.find((c) => c.id === naMesa) ?? cenas[0])?.id ?? null);
  };

  const paradas = [
    nuvem.observarCenaAtual((id) => {
      naMesa = id;
      if (mestre) escolherInicial();
      else ver(id);
      atualizarTela();
    }, falhou),
    nuvem.observarTokens((lista) => {
      lista.forEach((t) => imagemDe(`token ${t.id}`, () => Promise.resolve(t.imagem)));
      tokens = lista.sort((a, b) => a.nome.localeCompare(b.nome));
      atualizarTela();
    }, falhou),
    mestre && nuvem.observarCenas((lista) => {
      cenas = lista.map((c) => (c.id === vendo ? { ...c, ...ajustes } : c)).sort((a, b) => a.nome.localeCompare(b.nome));
      escolherInicial();
      atualizarTela();
    }, falhou),
  ].filter(Boolean);

  // ---------- ajustes do mapa: aparecem na hora e são gravados depois de uma pausa
  let ajustes = {};
  let espera;
  function ajustar(mudancas) {
    Object.assign(cena(), mudancas);
    Object.assign(ajustes, mudancas);
    atualizarTela();
    clearTimeout(espera);
    espera = setTimeout(gravarAjustes, 400);
  }
  function gravarAjustes() {
    clearTimeout(espera);
    if (!Object.keys(ajustes).length) return;
    const mudancas = ajustes;
    ajustes = {};
    tentar(() => nuvem.mudarCena(vendo, mudancas), 'O ajuste do mapa não foi salvo.');
  }

  async function enviarMapa(e) {
    const [arquivo] = e.target.files;
    e.target.value = '';
    if (!arquivo) return;
    enviando = true;
    atualizarTela();
    await tentar(async () => {
      const { imagem, largura, altura } = await prepararMapa(arquivo);
      const nome = arquivo.name.replace(/\.[^.]+$/, '').slice(0, 80);
      ver(await nuvem.criarCena({ nome, largura, altura, grade: gradeInicial(arquivo.name, largura, altura) }, imagem));
      painelAberto = true;
    }, 'O mapa não foi enviado.');
    enviando = false;
    atualizarTela();
  }
  const botaoMapa = (classe) =>
    h('label', { class: `${classe} arquivo` }, () => (enviando ? 'Enviando o mapa…' : 'Novo mapa'), h('input', { type: 'file', accept: 'image/*', disabled: () => enviando, onchange: enviarMapa }));

  function apagarMapa() {
    const alvo = cena();
    if (!confirm(`Apagar o mapa ${alvo.nome} e as peças que estão nele? Não dá para desfazer.`)) return;
    clearTimeout(espera);
    ajustes = {};
    tentar(async () => {
      if (naMesa === alvo.id) await nuvem.mostrarCena(null);
      await nuvem.apagarCena(alvo);
    }, 'O mapa não foi apagado por inteiro. Tente de novo.');
  }

  // ---------- câmera
  const camera = { x: 0, y: 0, zoom: 1, mexida: false };
  let enquadrada = null;
  const imagem = h('img', { alt: '', draggable: false });
  const linhas = h('div', { class: 'linhas-grade' });
  const destino = h('div', { class: 'destino', hidden: true }, h('span', {}));
  const camada = h('div', { class: 'pecas' });
  const plano = h('div', { class: 'plano' }, imagem, linhas, destino, camada);
  const palco = h('div', { class: 'palco', 'aria-label': 'Mapa' }, plano);

  function aplicarCamera() {
    const c = cena();
    if (!c) return;
    camera.x = limitar(camera.x, FOLGA - c.largura * camera.zoom, palco.clientWidth - FOLGA);
    camera.y = limitar(camera.y, FOLGA - c.altura * camera.zoom, palco.clientHeight - FOLGA);
    plano.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`;
    plano.style.setProperty('--zoom', camera.zoom);
    plano.classList.toggle('longe', c.grade.tamanho * camera.zoom < 24);
  }
  function aproximar(fator, x = palco.clientWidth / 2, y = palco.clientHeight / 2) {
    const novo = limitar(camera.zoom * fator, 0.03, 8);
    camera.x = x - ((x - camera.x) * novo) / camera.zoom;
    camera.y = y - ((y - camera.y) * novo) / camera.zoom;
    camera.zoom = novo;
    camera.mexida = true;
    aplicarCamera();
  }
  function enquadrar() {
    const c = cena();
    if (!c || !palco.clientWidth) return;
    camera.zoom = Math.min(palco.clientWidth / c.largura, palco.clientHeight / c.altura);
    camera.x = (palco.clientWidth - c.largura * camera.zoom) / 2;
    camera.y = (palco.clientHeight - c.altura * camera.zoom) / 2;
    camera.mexida = false;
    enquadrada = c.id;
    aplicarCamera();
  }
  const tamanhoDoPalco = new ResizeObserver(() => (enquadrada === vendo && camera.mexida ? aplicarCamera() : enquadrar()));
  tamanhoDoPalco.observe(palco);
  const noPalco = (e) => {
    const { left, top } = palco.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  };
  const noMapa = ({ x, y }) => ({ x: (x - camera.x) / camera.zoom, y: (y - camera.y) / camera.zoom });

  // ---------- peças
  const nos = new Map();
  /** Casa da peça deslocada; se a grade mudou e a casa saiu do mapa, vale a mais próxima. */
  const casaDe = ({ x, y, tamanho }, dx = 0, dy = 0) => {
    const { grade } = cena();
    return encaixar(cena(), grade.x + (x + dx) * grade.tamanho, grade.y + (y + dy) * grade.tamanho, tamanho);
  };
  const emPixels = ({ x, y }) => {
    const { grade } = cena();
    return { x: grade.x + x * grade.tamanho, y: grade.y + y * grade.tamanho };
  };
  const situar = (el, p) => {
    const { x, y } = emPixels(casaDe(p));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = el.style.height = `${p.tamanho * cena().grade.tamanho}px`;
  };
  function criarNo(id) {
    const figura = h('span', { class: 'figura' });
    const nome = h('span', { class: 'nome-peca' });
    const el = h('button', { type: 'button', class: 'peca', onkeydown: (e) => tecla(e, peca(id)) }, figura, nome);
    el.dataset.id = id;
    camada.append(el);
    return { el, figura, nome };
  }
  function desenharPecas() {
    const lista = cena() ? pecas : [];
    for (const [id, { el }] of nos) {
      if (lista.some((p) => p.id === id)) continue;
      el.remove();
      nos.delete(id);
    }
    for (const p of lista) {
      if (!nos.has(p.id)) nos.set(p.id, criarNo(p.id));
      const no = nos.get(p.id);
      if (no.token !== p.token) {
        no.token = p.token;
        no.figura.replaceChildren(h('span', {}, iniciais(p.nome)));
        imagemToken(p.token).then(
          (url) => url && no.figura.replaceChildren(h('img', { src: url, alt: '', draggable: false })),
          () => delete no.token, // sem conexão: tenta de novo no próximo desenho
        );
      }
      no.nome.textContent = p.nome;
      no.el.setAttribute('aria-label', `${p.nome}, coluna ${Math.floor(p.x) + 1}, linha ${Math.floor(p.y) + 1}${p.oculta ? ', oculta' : ''}`);
      no.el.classList.toggle('minha', podeMover(p));
      no.el.classList.toggle('oculta', p.oculta);
      no.el.classList.toggle('escolhida', p.id === escolhida);
      no.el.style.zIndex = 10 - p.tamanho * 2; // as grandes ficam embaixo
      const noAr = Boolean(arrasto?.moveu && arrasto.peca?.id === p.id);
      no.el.classList.toggle('no-ar', noAr);
      if (!noAr) situar(no.el, p);
    }
  }
  const escolher = (id) => {
    const p = peca(id);
    escolhida = p && podeMover(p) ? id : null;
    atualizarTela();
  };
  const mudarPeca = (p, mudancas) => {
    Object.assign(p, mudancas);
    atualizarTela();
    tentar(() => nuvem.mudarPeca(vendo, p.id, mudancas), 'A peça não foi alterada.');
  };
  const tirar = (p) => {
    escolhida = null;
    tentar(() => nuvem.apagarPeca(vendo, p.id), 'A peça não foi tirada.');
    atualizarTela();
  };
  function mover(p, alvo) {
    if (alvo.x !== p.x || alvo.y !== p.y) mudarPeca(p, alvo);
  }
  function tecla(e, p) {
    if (e.key === 'Enter' || e.key === ' ') escolher(p.id);
    else if (e.key === 'Escape') escolher(null);
    else if (!podeMover(p)) return;
    else if (e.key === 'Delete') tirar(p);
    else if (SETAS[e.key]) {
      const passo = Math.min(p.tamanho, 1);
      const [dx, dy] = SETAS[e.key];
      mover(p, casaDe({ ...casaDe(p), tamanho: p.tamanho }, dx * passo, dy * passo));
    } else return;
    e.preventDefault();
  }
  /** ponto é uma posição do palco; sem ele, a peça entra no centro do que está à vista. */
  function colocar(token, ponto = { x: palco.clientWidth / 2, y: palco.clientHeight / 2 }) {
    const c = cena();
    if (!c) return aviso(mestre ? 'Envie um mapa antes de pôr tokens.' : 'O mestre ainda não pôs um mapa na mesa.');
    const { x, y } = noMapa(ponto);
    const meia = (token.tamanho * c.grade.tamanho) / 2;
    const casa = casaLivre(c, pecas, encaixar(c, x - meia, y - meia, token.tamanho), token.tamanho);
    const nova = { ...casa, token: token.id, dono: token.dono, nome: nomeLivre(token.nome, pecas.map((p) => p.nome)), tamanho: token.tamanho, oculta: entrarOculta };
    tentar(() => nuvem.criarPeca(c.id, nova), 'A peça não entrou no mapa.');
  }

  // ---------- arrastar peças, mover o mapa e pinça
  const dedos = new Map();
  let arrasto = null;
  palco.addEventListener('pointerdown', (e) => {
    if (!cena() || e.button > 1 || e.target.closest('.flutuante')) return;
    palco.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, noPalco(e));
    const p = peca(e.target.closest('.peca')?.dataset.id);
    // o segundo dedo começa uma pinça e cancela o que o primeiro fazia
    arrasto = dedos.size === 1 ? { inicio: noPalco(e), moveu: false, peca: e.button === 0 && p && podeMover(p) ? p : null } : null;
    destino.hidden = true;
    desenharPecas();
  });
  palco.addEventListener('pointermove', (e) => {
    const antes = dedos.get(e.pointerId);
    if (!antes) return;
    const agora = noPalco(e);
    if (dedos.size === 2) {
      const [, outro] = [...dedos].find(([id]) => id !== e.pointerId);
      const abertura = (d) => Math.hypot(d.x - outro.x, d.y - outro.y) || 1;
      camera.x += (agora.x - antes.x) / 2;
      camera.y += (agora.y - antes.y) / 2;
      aproximar(abertura(agora) / abertura(antes), (agora.x + outro.x) / 2, (agora.y + outro.y) / 2);
    } else if (arrasto) {
      const { inicio, peca: p } = arrasto;
      if (!arrasto.moveu && Math.hypot(agora.x - inicio.x, agora.y - inicio.y) < 5) return;
      arrasto.moveu = true;
      if (p) arrastarPeca(p, (agora.x - inicio.x) / camera.zoom, (agora.y - inicio.y) / camera.zoom);
      else {
        camera.x += agora.x - antes.x;
        camera.y += agora.y - antes.y;
        camera.mexida = true;
        aplicarCamera();
      }
    }
    dedos.set(e.pointerId, agora);
  });
  function arrastarPeca(p, dx, dy) {
    const { el } = nos.get(p.id) ?? {};
    if (!el) return;
    const origem = casaDe(p);
    const x = emPixels(origem).x + dx;
    const y = emPixels(origem).y + dy;
    el.classList.add('no-ar');
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    arrasto.alvo = encaixar(cena(), x, y, p.tamanho);
    destino.hidden = false;
    situar(destino, { ...arrasto.alvo, tamanho: p.tamanho });
    destino.firstChild.textContent = `${decimal(distancia(origem, arrasto.alvo))} m`;
  }
  const soltar = (e) => {
    if (!dedos.delete(e.pointerId) || dedos.size) return;
    const fim = arrasto;
    arrasto = null;
    destino.hidden = true;
    const p = peca(fim?.peca?.id); // a peça pode ter mudado ou saído do mapa durante o arrasto
    if (p && fim.alvo && e.type === 'pointerup') mover(p, fim.alvo);
    else if (fim && !fim.moveu) escolher(p?.id);
    desenharPecas();
  };
  palco.addEventListener('pointerup', soltar);
  palco.addEventListener('pointercancel', soltar);
  palco.addEventListener('wheel', (e) => {
    if (!cena()) return;
    e.preventDefault();
    const { x, y } = noPalco(e);
    aproximar(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), x, y);
  }, { passive: false });
  palco.addEventListener('dragover', (e) => e.dataTransfer.types.includes('text/token') && e.preventDefault());
  palco.addEventListener('drop', (e) => {
    const token = tokens?.find((t) => t.id === e.dataTransfer.getData('text/token'));
    if (!token) return;
    e.preventDefault();
    colocar(token, noPalco(e));
  });

  // ---------- tela
  let mostrada = null;
  function desenharMapa() {
    const c = cena();
    plano.hidden = !c;
    if (c) {
      plano.style.width = `${c.largura}px`;
      plano.style.height = `${c.altura}px`;
      linhas.dataset.linhas = c.grade.linhas;
      linhas.style.setProperty('--casa', `${c.grade.tamanho}px`);
      linhas.style.setProperty('--inicio', `${c.grade.x}px ${c.grade.y}px`);
      if (enquadrada !== c.id) enquadrar();
      else aplicarCamera();
    }
    if (mostrada === (c?.id ?? null)) return;
    mostrada = c?.id ?? null;
    imagem.removeAttribute('src');
    if (c) tentar(async () => {
      try {
        const url = await imagemDe(`mapa ${c.id}`, () => nuvem.lerImagemCena(c));
        if (mostrada === c.id) imagem.src = url;
      } catch (erro) {
        if (erro.code && mostrada === c.id) mostrada = null; // falha de conexão: tenta de novo no próximo desenho
        throw erro;
      }
    }, 'A imagem do mapa não carregou.');
  }

  const situacao = () => {
    if (cenas === null || naMesa === undefined) return 'Carregando…';
    if (cena()) return '';
    return mestre ? 'Nenhum mapa ainda. Envie a imagem do primeiro para começar.' : 'O mestre ainda não pôs um mapa na mesa.';
  };

  const barra = () =>
    h(
      'div',
      { class: 'barra-tabletop' },
      mestre
        ? [
            bloco(() => [cenas?.map((c) => [c.id, c.nome]), naMesa], () => cenas?.length ? campo({ tipo: 'select', 'aria-label': 'Mapa', opcoes: cenas.map((c) => [c.id, c.id === naMesa ? `${c.nome} (na mesa)` : c.nome]), ler: () => vendo, gravar: ver }) : null),
            h('button', { type: 'button', class: 'principal', hidden: () => !cena(), onclick: () => tentar(() => nuvem.mostrarCena(naMesa === vendo ? null : vendo), 'Não deu para trocar o mapa da mesa.') }, () => (naMesa === vendo ? 'Tirar da mesa' : 'Mostrar à mesa')),
            botaoMapa('secundario'),
          ]
        : h('strong', {}, () => cena()?.nome),
      h('button', { type: 'button', class: 'secundario', 'aria-expanded': () => String(painelAberto), onclick: () => { painelAberto = !painelAberto; atualizarTela(); } }, mestre ? 'Tokens e grade' : 'Tokens'),
    );

  const zoom = () =>
    h(
      'div',
      { class: 'zoom flutuante', hidden: () => !cena() },
      h('button', { type: 'button', 'aria-label': 'Aproximar', onclick: () => aproximar(1.25) }, '+'),
      h('button', { type: 'button', 'aria-label': 'Afastar', onclick: () => aproximar(0.8) }, '−'),
      h('button', { type: 'button', onclick: enquadrar }, 'Ver tudo'),
    );

  const barraPeca = () =>
    bloco(
      () => {
        const p = peca(escolhida);
        return p ? [p.id, p.nome, p.tamanho, p.dono, p.oculta, mestre && jogadores()] : null;
      },
      () => {
        const p = peca(escolhida);
        if (!p) return null;
        const mudar = (mudancas) => mudarPeca(peca(p.id), mudancas);
        const donos = new Map([[usuario.uid, 'Só o mestre'], ...jogadores().filter(([uid]) => uid !== usuario.uid)]);
        if (!donos.has(p.dono)) donos.set(p.dono, 'Outro jogador');
        return [
          h('label', { class: 'campo' }, h('span', {}, 'Nome'), h('input', { value: p.nome, maxLength: 60, onchange: (e) => mudar({ nome: e.target.value.trim() || p.nome }) })),
          campo({ rotulo: 'Tamanho', tipo: 'select', opcoes: TAMANHOS, ler: () => p.tamanho, gravar: (v) => {
            const tamanho = Number(v);
            mudar({ tamanho, ...casaDe({ ...peca(p.id), tamanho }) });
          } }),
          mestre && campo({ rotulo: 'Quem move', tipo: 'select', opcoes: [...donos], ler: () => p.dono, gravar: (dono) => mudar({ dono }) }),
          mestre && campo({ rotulo: 'Oculta', tipo: 'checkbox', ler: () => p.oculta, gravar: (oculta) => mudar({ oculta }) }),
          h('button', { type: 'button', class: 'secundario', onclick: () => tirar(p) }, 'Tirar do mapa'),
        ];
      },
      { class: 'barra-peca flutuante' },
    );

  const colecao = () =>
    h(
      'section',
      {},
      h('header', {}, h('h3', {}, 'Tokens'), h('button', { type: 'button', class: 'principal', onclick: abrirCriador }, 'Criar token')),
      bloco(
        () => tokens?.map((t) => t.id),
        () => {
          if (!tokens) return null;
          if (!tokens.length) return h('p', { class: 'dica' }, 'Nenhum token ainda. Crie um com a imagem do personagem ou do monstro.');
          return [
            h('p', { class: 'dica' }, 'Toque para pôr no mapa ou arraste até a casa.'),
            mestre && campo({ rotulo: 'Pôr escondido dos jogadores', tipo: 'checkbox', ler: () => entrarOculta, gravar: (v) => (entrarOculta = v) }),
            h('ul', { class: 'tokens' }, tokens.map((t) => {
              const figura = h('img', { alt: '', draggable: false });
              imagemToken(t.id).then((url) => (figura.src = url), () => {});
              const apagar = () => confirm(`Apagar o token ${t.nome}? As peças dele no mapa ficam só com as iniciais.`) && tentar(() => nuvem.apagarToken(t.id), 'O token não foi apagado.');
              return h(
                'li',
                {},
                h('button', { type: 'button', class: 'token', draggable: true, onclick: () => colocar(t), ondragstart: (e) => e.dataTransfer.setData('text/token', t.id) }, figura, h('span', {}, t.nome)),
                h('button', { type: 'button', class: 'apagar', 'aria-label': `Apagar o token ${t.nome}`, onclick: apagar }, '×'),
              );
            })),
          ];
        },
      ),
    );

  const ajustesDoMapa = () =>
    bloco(
      () => cena()?.id,
      () => {
        if (!cena()) return null;
        const grade = (mudancas) => ajustar({ grade: { ...cena().grade, ...mudancas } });
        // o deslocamento é guardado em pixels, mas escolhido como fração de uma casa
        const deslocar = (eixo, rotulo) => campo({ rotulo, tipo: 'range', min: 0, max: 0.99, step: 0.01, ler: () => (cena() ? cena().grade[eixo] / cena().grade.tamanho : 0), gravar: (v) => grade({ [eixo]: Number(v) * cena().grade.tamanho }) });
        const colunas = (v) => {
          const n = Number(v);
          if (n < 2 || n > 200) return;
          const { grade: g, largura } = cena();
          const tamanho = largura / n;
          grade({ tamanho, x: (g.x / g.tamanho) * tamanho, y: (g.y / g.tamanho) * tamanho });
        };
        return h(
          'section',
          {},
          h('h3', {}, 'Mapa e grade'),
          campo({ rotulo: 'Nome do mapa', maxLength: 80, ler: () => cena()?.nome, gravar: (nome) => ajustar({ nome }) }),
          campo({ rotulo: 'Casas na largura', tipo: 'number', min: 2, max: 200, step: 'any', ler: () => cena() && Math.round((cena().largura / cena().grade.tamanho) * 100) / 100, gravar: colunas }),
          deslocar('x', 'Empurrar a grade para a direita'),
          deslocar('y', 'Empurrar a grade para baixo'),
          campo({ rotulo: 'Linhas', tipo: 'select', opcoes: LINHAS, ler: () => cena()?.grade.linhas, gravar: (l) => grade({ linhas: l }) }),
          h('button', { type: 'button', class: 'secundario', onclick: apagarMapa }, 'Apagar mapa'),
        );
      },
    );

  return {
    tela: () => {
      vivo(desenharMapa);
      vivo(desenharPecas);
      palco.replaceChildren(plano, h('p', { class: 'situacao', hidden: () => !situacao() }, situacao), zoom(), barraPeca());
      return [barra(), h('div', { class: 'mesa-tabletop' }, palco, h('aside', { class: 'painel', hidden: () => !painelAberto }, colecao(), mestre && ajustesDoMapa()))];
    },
    fechar: () => {
      gravarAjustes();
      fechado = true;
      [...paradas, ...pararCena].forEach((f) => f());
      tamanhoDoPalco.disconnect();
      imagens.forEach((espera) => espera.then((url) => url && URL.revokeObjectURL(url), () => {}));
    },
  };
}
