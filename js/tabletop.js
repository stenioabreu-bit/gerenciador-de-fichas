// Tabletop: o mestre põe um mapa na mesa e todos veem as peças se moverem ao vivo.
import { CLIMAS, MEIO_DIA, ateHora, brilhoDosTokens, corDoCeu, corDoMapa, criarClima, formatarHora, horaCerta, lerHora } from './ambiente.js';
import { emCombate, lerPv, naOrdem, novoPv, passarVez } from './combate.js';
import { desenharAura } from './aura.js';
import { EFEITOS, desenhosDe, efeitosDe, iconeEfeito } from './efeitos.js';
import { ajustarTamanho, casaLivre, distancia, encaixar, gradeInicial, iniciais, limitar, nomeLivre } from './grade.js';
import { prepararMapa } from './imagem.js';
import * as nuvem from './nuvem.js';
import { abrirCriador } from './token.js';
import { atualizarTela, aviso, bloco, campo, h, tentar, vivo } from './tela.js';

const LINHAS = [['claras', 'Claras'], ['escuras', 'Escuras'], ['nenhuma', 'Escondidas']];
const SETAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FOLGA = 60; // pixels do mapa que sempre ficam à vista
const PASSOS = [[-60, '−1 h'], [10, '+10 min'], [60, '+1 h'], [480, '+8 h']];
const TOQUE_DUPLO = 400; // ms
const decimal = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/**
 * fichas() devolve [{id, nome, dono, donoNome}] das que a pessoa pode abrir. abrirFicha(id), publicarVida(id),
 * mudarPv(id, mudanca) e rolarIniciativa(peca, secreta) ficam com quem conhece as fichas.
 * Devolve {tela, fechar, rolarPelaFicha}.
 */
export function abrirTabletop({ mestre, usuario, fichas, abrirFicha, publicarVida, mudarPv, rolarIniciativa }) {
  const falhou = (erro) => tentar(() => Promise.reject(erro), 'O tabletop não carregou.');
  let cenas = null; // o jogador só tem a que está na mesa
  let naMesa; // id do mapa que os jogadores veem; undefined enquanto carrega
  let vendo; // id do mapa aberto; undefined até saber qual é
  let pecas = [];
  let tokens = null;
  let vidas = null; // PV das fichas ligadas a peças
  let hora = MEIO_DIA;
  let escolhida = null;
  let enviando = false;
  let entrarOculta = false;
  let fechado = false;
  const telaLarga = matchMedia('(min-width: 60rem)').matches;
  let painel = telaLarga ? 'tokens' : ''; // 'tokens', 'combate' ou '' (fechado)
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
      pararCena.push(nuvem.observarPecas(id, (lista) => { pecas = lista; lerVidas(); atualizarTela(); }, falhou));
      if (!mestre) pararCena.push(nuvem.observarCena(id, (c) => { cenas = c ? [c] : []; atualizarTela(); }, falhou));
    }
    atualizarTela();
  }
  const escolherInicial = () => {
    if (mestre && cenas && naMesa !== undefined && !cena()) ver((cenas.find((c) => c.id === naMesa) ?? cenas[0])?.id ?? null);
  };

  /** Começa a acompanhar os PV quando aparece a primeira peça ligada a uma ficha. */
  function lerVidas() {
    if (vidas || fechado || !pecas.some((p) => p.ficha)) return;
    vidas = {};
    paradas.push(nuvem.observarVidas((novas) => { vidas = novas; atualizarTela(); }, falhou));
  }

  const paradas = [
    nuvem.observarMesa((mesa) => {
      hora = mesa.hora ?? MEIO_DIA;
      if (naMesa === undefined) horaVista = hora; // a primeira hora já entra pronta, sem passar o tempo
      naMesa = mesa.cena;
      if (mestre) escolherInicial();
      else ver(naMesa);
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
      painel = 'tokens';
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
  const luz = h('div', { class: 'luz' });
  const destino = h('div', { class: 'destino', hidden: true }, h('span', {}));
  const camada = h('div', { class: 'pecas' });
  const puxador = h('span', { class: 'puxador', title: 'Puxe para mudar o tamanho' }); // fica na peça escolhida
  const plano = h('div', { class: 'plano' }, imagem, linhas, luz, destino, camada);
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

  // ---------- hora e clima
  const telaClima = h('canvas', { class: 'clima', 'aria-hidden': 'true' });
  const mudarClima = criarClima(telaClima, () => ({ x: camera.x, y: camera.y, largura: cena().largura * camera.zoom, altura: cena().altura * camera.zoom }));
  const astros = h('span', { class: 'astros' });
  const ceu = h('span', { class: 'ceu', 'aria-hidden': 'true' }, astros);
  const horario = h('b', {});
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  let horaVista = hora; // a hora na tela: quando a da mesa muda, ela anda até lá
  let passagem = null; // {de, falta, ate, inicio}

  function pintarHora() {
    const c = cena();
    const cor = corDoMapa(c?.luz === false ? null : horaVista, c?.clima);
    luz.style.background = `rgb(${cor})`;
    camada.style.setProperty('--brilho', brilhoDosTokens(cor));
    ceu.style.background = `rgb(${corDoCeu(horaVista)})`;
    astros.style.transform = `rotate(${horaVista / 4 - 180}deg)`; // ao meio-dia o sol está no alto; à meia-noite, a lua
    horario.textContent = formatarHora(horaVista);
  }
  function andarHora(agora) {
    if (!passagem || fechado) return;
    const parte = limitar((agora - passagem.inicio) / 1600, 0, 1);
    horaVista = parte === 1 ? passagem.ate : horaCerta(passagem.de + passagem.falta * (1 - (1 - parte) ** 3));
    if (parte === 1) passagem = null;
    pintarHora();
    if (passagem) requestAnimationFrame(andarHora);
  }
  function desenharHora() {
    if (semMovimento.matches) horaVista = hora;
    else if ((passagem?.ate ?? horaVista) !== hora) {
      if (!passagem) requestAnimationFrame(andarHora);
      passagem = { de: horaVista, falta: ateHora(horaVista, hora), ate: hora, inicio: performance.now() };
    }
    pintarHora();
    mudarClima(cena()?.clima);
  }
  function mudarHora(nova) {
    hora = horaCerta(nova);
    atualizarTela();
    tentar(() => nuvem.mudarHora(hora), 'A hora não mudou para a mesa.');
  }

  function relogio() {
    const mostrador = [ceu, horario];
    if (!mestre) return h('div', { class: 'relogio flutuante', hidden: () => !cena() }, mostrador);
    const digitar = (texto) => {
      const nova = lerHora(texto);
      if (nova === null) aviso('Escreva a hora assim: 18:30.', true);
      else mudarHora(nova);
    };
    return h(
      'details',
      { class: 'relogio flutuante', open: telaLarga, hidden: () => !cena() },
      h('summary', { 'aria-label': 'Hora e clima' }, mostrador),
      h('div', { class: 'passar' }, PASSOS.map(([minutos, nome]) => h('button', { type: 'button', onclick: () => mudarHora(hora + minutos) }, nome))),
      h('div', { class: 'linha' }, campo({ rotulo: 'Hora', maxLength: 5, autocomplete: 'off', aoSair: true, ler: () => formatarHora(hora), gravar: digitar }), campo({ rotulo: 'Clima deste mapa', tipo: 'select', opcoes: [['', 'Tempo aberto'], ...Object.entries(CLIMAS).map(([id, { nome }]) => [id, nome])], ler: () => cena()?.clima ?? '', gravar: (clima) => ajustar({ clima }) })),
      campo({ rotulo: 'A luz deste mapa segue a hora', tipo: 'checkbox', ler: () => cena()?.luz !== false, gravar: (sim) => ajustar({ luz: sim }) }),
    );
  }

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
  /** Imagem do token na figura; até ela chegar, ou sem ela, as iniciais. */
  function porImagem(figura, p, falhou) {
    figura.replaceChildren(h('span', {}, iniciais(p.nome)));
    imagemToken(p.token).then((url) => url && figura.replaceChildren(h('img', { src: url, alt: '', draggable: false })), falhou);
  }
  /** Barra com os PV; mostrar(null) a esconde. */
  function barraPv() {
    const cheio = h('i', {});
    const numeros = h('b', {});
    const el = h('span', { class: 'pv-peca' }, cheio, numeros);
    const mostrar = (vida) => {
      el.hidden = !vida;
      if (!vida) return;
      const parte = limitar(vida.pv / vida.maximo, 0, 1);
      el.dataset.estado = parte > 0.5 ? 'bem' : parte > 0.25 ? 'ferido' : 'grave';
      cheio.style.width = `${parte * 100}%`;
      numeros.textContent = `${vida.pv}/${vida.maximo}${vida.temporario ? ` +${vida.temporario}` : ''}`;
    };
    return { el, mostrar };
  }
  let quadroDaAura = 0;
  /** Um quadro de todos os tokens com efeito; para sozinho quando não há nenhum. */
  function animarAuras() {
    const comEfeito = fechado ? [] : [...nos.values()].filter((no) => no.desenhos?.length);
    const parado = semMovimento.matches;
    comEfeito.forEach((no) => desenharAura(no.aura, no.desenhos, parado ? 1.3 : performance.now() / 1000));
    quadroDaAura = comEfeito.length && !parado ? requestAnimationFrame(animarAuras) : 0;
  }
  function criarNo(id) {
    const figura = h('span', { class: 'figura' });
    const nome = h('span', { class: 'nome-peca' });
    const pv = barraPv();
    const efeitos = h('span', { class: 'efeitos' });
    const aura = h('canvas', { class: 'aura', width: 200, height: 200, hidden: true });
    const el = h('button', { type: 'button', class: 'peca', onkeydown: (e) => tecla(e, peca(id)) }, figura, aura, efeitos, h('span', { class: 'etiquetas' }, pv.el, nome));
    el.dataset.id = id;
    camada.append(el);
    return { el, figura, nome, pv, efeitos, aura };
  }
  function desenharPecas() {
    const lista = cena() ? pecas : [];
    if (!escolhida) puxador.remove();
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
        porImagem(no.figura, p, () => delete no.token); // sem conexão: tenta de novo no próximo desenho
      }
      no.nome.textContent = p.nome;
      const vida = vidaDe(p);
      no.pv.mostrar(vida);
      const efeitos = efeitosDe(p);
      const nomesEfeitos = efeitos.map(([, nome]) => nome).join(', ');
      if (no.el.title !== nomesEfeitos) {
        no.el.title = nomesEfeitos;
        no.desenhos = desenhosDe(p);
        no.aura.hidden = !no.desenhos.length;
        no.el.dataset.efeitos = no.desenhos.join(' ');
        if (!quadroDaAura) animarAuras();
        // no token cabem quatro; o resto vira um número
        const cabem = efeitos.length > 4 ? 3 : 4;
        no.efeitos.replaceChildren(...efeitos.slice(0, cabem).map(([id]) => h('i', {}, iconeEfeito(id))), ...(efeitos.length > cabem ? [h('i', {}, `+${efeitos.length - cabem}`)] : []));
      }
      no.el.classList.toggle('morto', efeitos.some(([id]) => id === 'morto'));
      no.el.setAttribute('aria-label', `${p.nome}${vida ? `, ${vida.pv} de ${vida.maximo} PV` : ''}${nomesEfeitos && `, ${nomesEfeitos}`}, coluna ${Math.floor(p.x) + 1}, linha ${Math.floor(p.y) + 1}${p.oculta ? ', oculta' : ''}`);
      no.el.classList.toggle('minha', podeMover(p));
      no.el.classList.toggle('oculta', p.oculta);
      no.el.classList.toggle('escolhida', p.id === escolhida);
      no.el.classList.toggle('na-vez', p.id === combate()?.vez);
      no.el.style.zIndex = p.id === escolhida ? 25 : Math.round(20 - p.tamanho * 2); // as grandes ficam embaixo
      if (p.id === escolhida && puxador.parentNode !== no.el) no.el.append(puxador);
      const noAr = Boolean(arrasto?.moveu && arrasto.peca?.id === p.id);
      no.el.classList.toggle('no-ar', noAr);
      if (!noAr) situar(no.el, p);
    }
  }
  /** PV a mostrar. Os das fichas do mestre só aparecem para ele; os de peça sem ficha, para quem a move. */
  const vidaDe = (p) => {
    if (!p.ficha) return podeMover(p) && p.pvMaximo ? { pv: p.pv, maximo: p.pvMaximo, temporario: 0 } : null;
    const vida = vidas?.[p.ficha];
    return vida && (mestre || vida.deJogador) ? vida : null;
  };
  const abrirFichaDe = (p) => {
    if (p.ficha) abrirFicha(p.ficha);
    else if (podeMover(p)) aviso('Este token não está ligado a uma ficha. Escolha a ficha na barra dele.');
  };
  /** O token da coleção também fica ligado, para entrar assim nos próximos mapas. */
  function ligarFicha(p, id) {
    const dona = fichas().find((f) => f.id === id);
    mudarPeca(p, { ficha: id, ...(mestre && dona && { dono: dona.dono }) });
    if (dona) publicarVida(id);
    if (tokens?.some((t) => t.id === p.token)) tentar(() => nuvem.mudarToken(p.token, { ficha: id }), 'O token da coleção não foi ligado à ficha.');
  }
  let ultimoToque = {};
  function tocar(id) {
    escolher(id);
    const quando = performance.now();
    const duplo = id && ultimoToque.id === id && quando - ultimoToque.quando < TOQUE_DUPLO;
    ultimoToque = duplo ? {} : { id, quando };
    if (duplo) abrirFichaDe(peca(id));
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
    largarVez(p);
    tentar(() => nuvem.apagarPeca(vendo, p.id), 'A peça não foi tirada.');
    atualizarTela();
  };
  function mover(p, alvo) {
    if (Object.keys(alvo).some((k) => alvo[k] !== p[k])) mudarPeca(p, alvo);
  }
  function tecla(e, p) {
    if (e.key === 'Enter' || e.key === ' ') escolher(p.id);
    else if (e.key === 'Escape') escolher(null);
    else if (!podeMover(p)) return;
    else if (e.key === 'Delete') tirar(p);
    else if (/^[+=-]$/.test(e.key)) {
      const tamanho = ajustarTamanho(p.tamanho + (e.key === '-' ? -0.5 : 0.5));
      mover(p, { tamanho, ...casaDe({ ...p, tamanho }) });
    }
    else if (SETAS[e.key]) {
      const passo = Number.isInteger(p.tamanho) ? 1 : 0.5;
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
    // outra cópia do mesmo token entra com o tamanho e o total de PV das que já estão no mapa
    const { tamanho, pvMaximo } = pecas.find((p) => p.token === token.id) ?? token;
    const meia = (tamanho * c.grade.tamanho) / 2;
    const casa = casaLivre(c, pecas, encaixar(c, x - meia, y - meia, tamanho), tamanho);
    const dona = fichas().find((f) => f.id === token.ficha);
    if (dona) publicarVida(dona.id);
    const nova = { ...casa, token: token.id, dono: dona?.dono ?? token.dono, ...(dona && { ficha: dona.id }), ...(pvMaximo && { pv: pvMaximo, pvMaximo }), nome: nomeLivre(token.nome, pecas.map((p) => p.nome)), tamanho, oculta: entrarOculta };
    tentar(() => nuvem.criarPeca(c.id, nova), 'A peça não entrou no mapa.');
  }

  // ---------- combate
  // a iniciativa fica em cada peça; a rodada e a vez, no mapa
  const combate = () => cena()?.combate ?? null;
  const ordem = () => naOrdem(pecas);
  function mudarCombate(novo) {
    const alvo = cena();
    alvo.combate = novo;
    atualizarTela();
    tentar(() => nuvem.mudarCena(alvo.id, { combate: novo }), 'O turno não mudou para a mesa.');
  }
  const passar = (passo) => mudarCombate(passarVez(ordem(), combate(), passo));
  /** Quem sai do combate na própria vez deixa a vez com o próximo. */
  function largarVez(p) {
    if (!mestre || combate()?.vez !== p.id) return;
    if (ordem().length > 1) passar(1);
    else mudarCombate(null);
  }
  function sairDoCombate(p) {
    largarVez(p);
    mudarPeca(p, { iniciativa: null });
  }
  function encerrar() {
    if (!confirm('Encerrar o combate e limpar a iniciativa de todos?')) return;
    mudarCombate(null);
    ordem().forEach((p) => mudarPeca(p, { iniciativa: null }));
  }
  const rolarPor = (p, secreta) => mudarPeca(p, { iniciativa: rolarIniciativa(p, secreta) });
  /** Iniciativa clicada na ficha: vale para a peça ligada a ela. Devolve se havia uma. */
  function rolarPelaFicha(id) {
    const ligadas = pecas.filter((p) => p.ficha === id && podeMover(p));
    const p = ligadas.find((l) => l.id === escolhida) ?? ligadas[0];
    if (p) rolarPor(p);
    return Boolean(p);
  }
  const temFicha = (p) => fichas().some((f) => f.id === p.ficha);
  const podeMudarPv = (p) => (p.ficha ? temFicha(p) : podeMover(p));
  function digitarPv(p, texto) {
    if (!texto.trim()) return;
    const mudanca = lerPv(texto);
    if (!mudanca) return aviso('Escreva -5 para dano, +5 para cura ou 12 para trocar os PV.', true);
    if (p.ficha) return mudarPv(p.ficha, mudanca);
    const novos = novoPv(p, mudanca);
    if (novos) mudarPeca(p, novos);
    else aviso(`Escreva primeiro o total de PV de ${p.nome}, como 20.`, true);
  }
  function mostrarNoMapa(p) {
    const { tamanho } = cena().grade;
    const { x, y } = emPixels(casaDe(p));
    camera.x = palco.clientWidth / 2 - (x + (p.tamanho * tamanho) / 2) * camera.zoom;
    camera.y = palco.clientHeight / 2 - (y + (p.tamanho * tamanho) / 2) * camera.zoom;
    camera.mexida = true;
    aplicarCamera();
    tocar(p.id);
  }

  let turnoVisto = null;
  /** Abre a lista quando o combate começa e avisa o jogador na vez dele. */
  function acompanharTurno() {
    const atual = combate();
    const turno = atual && `${vendo} ${atual.rodada} ${atual.vez}`;
    if (turno === turnoVisto) return;
    if (!turnoVisto && telaLarga) painel = 'combate';
    turnoVisto = turno;
    const p = peca(atual?.vez);
    if (p && !mestre && podeMover(p)) aviso(`É a sua vez: ${p.nome}.`);
  }
  const textoTurno = () => {
    if (!combate()) return '';
    const p = peca(combate().vez);
    // o jogador não recebe as peças ocultas
    return `Rodada ${combate().rodada}${p || !mestre ? `: vez de ${p?.nome ?? 'alguém do mestre'}` : ''}`;
  };

  // ---------- arrastar e redimensionar peças, mover o mapa e pinça
  // arrasto: {inicio, moveu, tocada, peca, alvo}; tocada é o id da peça sob o dedo, mesmo que não seja da pessoa; com "tamanho" (o inicial), a peça muda de tamanho em vez de lugar
  const dedos = new Map();
  let arrasto = null;
  palco.addEventListener('pointerdown', (e) => {
    if (!cena() || e.button > 1 || e.target.closest('.flutuante')) return;
    if (arrasto?.pausa) concluir(true);
    palco.setPointerCapture(e.pointerId);
    const p = peca(e.target.closest('.peca')?.dataset.id);
    dedos.set(e.pointerId, { ...noPalco(e), peca: p?.id });
    if (dedos.size === 1) {
      arrasto = { inicio: noPalco(e), moveu: false, tocada: e.button === 0 ? p?.id : null, peca: e.button === 0 && p && podeMover(p) ? p : null };
      if (arrasto.peca && e.target === puxador) arrasto.tamanho = p.tamanho;
    } else {
      // o segundo dedo começa uma pinça: na peça escolhida muda o tamanho dela, fora dela aproxima o mapa
      const [a, b] = dedos.values();
      const alvo = dedos.size === 2 && [a, b].some((d) => d.peca && d.peca === escolhida) && peca(escolhida);
      arrasto = alvo ? { moveu: true, peca: alvo, tamanho: alvo.tamanho, abertura: Math.hypot(a.x - b.x, a.y - b.y) || 1 } : null;
    }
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
      if (arrasto?.abertura) redimensionar((arrasto.tamanho * abertura(agora)) / arrasto.abertura, true);
      else {
        camera.x += (agora.x - antes.x) / 2;
        camera.y += (agora.y - antes.y) / 2;
        aproximar(abertura(agora) / abertura(antes), (agora.x + outro.x) / 2, (agora.y + outro.y) / 2);
      }
    } else if (arrasto) {
      const { inicio, peca: p } = arrasto;
      if (!arrasto.moveu && Math.hypot(agora.x - inicio.x, agora.y - inicio.y) < 5) return;
      arrasto.moveu = true;
      if (arrasto.tamanho) redimensionar(arrasto.tamanho + (agora.x - inicio.x + agora.y - inicio.y) / 2 / camera.zoom / cena().grade.tamanho);
      else if (p) arrastarPeca(p, (agora.x - inicio.x) / camera.zoom, (agora.y - inicio.y) / camera.zoom);
      else {
        camera.x += agora.x - antes.x;
        camera.y += agora.y - antes.y;
        camera.mexida = true;
        aplicarCamera();
      }
    }
    dedos.set(e.pointerId, { ...antes, ...agora });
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
  /** Mostra a peça do arrasto no tamanho pedido, em casas. Cresce a partir do canto de cima ou do centro. */
  function redimensionar(pedido, doCentro = false) {
    const p = arrasto.peca;
    const { el } = nos.get(p.id) ?? {};
    if (!el) return;
    const lado = cena().grade.tamanho;
    const livre = limitar(pedido, 0.5, 10); // acompanha o dedo; ao soltar, vale o arredondado
    const tamanho = ajustarTamanho(pedido);
    const canto = emPixels(casaDe(p));
    const recuo = (t) => (doCentro ? ((p.tamanho - t) * lado) / 2 : 0);
    el.classList.add('no-ar');
    el.style.left = `${canto.x + recuo(livre)}px`;
    el.style.top = `${canto.y + recuo(livre)}px`;
    el.style.width = el.style.height = `${livre * lado}px`;
    arrasto.alvo = { tamanho, ...encaixar(cena(), canto.x + recuo(tamanho), canto.y + recuo(tamanho), tamanho) };
    destino.hidden = false;
    situar(destino, arrasto.alvo);
    destino.firstChild.textContent = `${decimal(tamanho)} ${tamanho > 1 ? 'casas' : 'casa'}`;
  }
  function concluir(vale) {
    const fim = arrasto;
    arrasto = null;
    destino.hidden = true;
    clearTimeout(fim?.pausa);
    const p = peca(fim?.peca?.id); // a peça pode ter mudado ou saído do mapa durante o arrasto
    if (p && fim.alvo && vale) mover(p, fim.alvo);
    else if (fim && !fim.moveu) tocar(fim.tocada);
    desenharPecas();
  }
  const soltar = (e) => {
    // na pinça da peça, levantar um dos dedos já termina
    if (dedos.delete(e.pointerId) && (!dedos.size || arrasto?.abertura)) concluir(e.type === 'pointerup');
  };
  palco.addEventListener('pointerup', soltar);
  palco.addEventListener('pointercancel', soltar);
  palco.addEventListener('wheel', (e) => {
    if (!cena() || e.target.closest('.escolher-efeitos')) return;
    e.preventDefault();
    const { x, y } = noPalco(e);
    // pinça no touchpad chega como rolagem com Ctrl; não tem fim, então vale depois de uma pausa
    const id = e.ctrlKey && e.target.closest('.peca')?.dataset.id;
    if (arrasto?.pausa || (id && id === escolhida && !arrasto)) {
      arrasto ??= { moveu: true, peca: peca(id), tamanho: peca(id).tamanho };
      arrasto.tamanho = limitar(arrasto.tamanho * Math.exp(-e.deltaY * 0.01), 0.5, 10);
      redimensionar(arrasto.tamanho, true);
      clearTimeout(arrasto.pausa);
      arrasto.pausa = setTimeout(() => concluir(true), 350);
      return;
    }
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

  const alternarPainel = (qual) => () => {
    painel = painel === qual ? '' : qual;
    atualizarTela();
  };
  const espadas = () => h('span', { class: 'espadas', 'aria-hidden': 'true' });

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
      h('button', { type: 'button', class: 'rolar iniciativa', 'aria-expanded': () => String(painel === 'combate'), onclick: alternarPainel('combate') }, espadas(), 'Iniciativa'),
      h('strong', { class: 'turno', role: 'status' }, textoTurno),
      h('button', { type: 'button', class: 'secundario', 'aria-expanded': () => String(painel === 'tokens'), onclick: alternarPainel('tokens') }, mestre ? 'Tokens e grade' : 'Tokens'),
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
        return p ? [p.id, p.nome, p.dono, p.oculta, p.ficha, fichas()] : null;
      },
      () => {
        const p = peca(escolhida);
        if (!p) return null;
        const mudar = (mudancas) => mudarPeca(peca(p.id), mudancas);
        const donos = new Map([[usuario.uid, 'Só o mestre'], ...fichas().filter((f) => f.dono !== usuario.uid).map((f) => [f.dono, f.donoNome])]);
        if (!donos.has(p.dono)) donos.set(p.dono, 'Outro jogador');
        const ligaveis = new Map([['', 'Nenhuma'], ...fichas().map((f) => [f.id, f.nome])]);
        const podeAbrir = p.ficha && ligaveis.has(p.ficha);
        if (p.ficha && !podeAbrir) ligaveis.set(p.ficha, 'Ficha apagada ou de outra pessoa');
        return [
          h('label', { class: 'campo' }, h('span', {}, 'Nome'), h('input', { value: p.nome, maxLength: 60, onchange: (e) => mudar({ nome: e.target.value.trim() || p.nome }) })),
          mestre && campo({ rotulo: 'Quem move', tipo: 'select', opcoes: [...donos], ler: () => p.dono, gravar: (dono) => mudar({ dono }) }),
          mestre && campo({ rotulo: 'Oculta', tipo: 'checkbox', ler: () => p.oculta, gravar: (oculta) => mudar({ oculta }) }),
          ligaveis.size > 1 && campo({ rotulo: 'Ficha', tipo: 'select', opcoes: [...ligaveis], ler: () => p.ficha ?? '', gravar: (id) => ligarFicha(peca(p.id), id) }),
          h(
            'details',
            { class: 'escolher-efeitos' },
            h('summary', {}, () => { const n = efeitosDe(peca(p.id) ?? p).length; return n ? `Efeitos (${n})` : 'Efeitos'; }),
            h('div', {}, Object.entries(EFEITOS).map(([id, [nome]]) =>
              campo({ rotulo: [iconeEfeito(id), nome], tipo: 'checkbox', ler: () => peca(p.id)?.efeitos?.includes(id), gravar: (sim) => { const outros = (peca(p.id).efeitos ?? []).filter((x) => x !== id); mudar({ efeitos: sim ? [...outros, id] : outros }); } }))),
          ),
          podeAbrir && h('button', { type: 'button', class: 'secundario', onclick: () => abrirFicha(p.ficha) }, 'Abrir ficha'),
          h('button', { type: 'button', class: 'secundario', onclick: () => tirar(p) }, 'Tirar do mapa'),
        ];
      },
      { class: 'barra-peca flutuante' },
    );

  const retrato = (p) => {
    const figura = h('span', { class: 'figura' });
    porImagem(figura, p, () => {});
    const efeitos = h('small', { class: 'efeitos-na-lista' });
    vivo(() => {
      const atuais = efeitosDe(peca(p.id) ?? p);
      const nomes = atuais.map(([, nome]) => nome).join(', ');
      if (efeitos.title === nomes) return;
      efeitos.title = nomes;
      efeitos.replaceChildren(...atuais.map(([id]) => iconeEfeito(id)));
    });
    return h('button', { type: 'button', class: 'retrato', title: 'Mostrar no mapa; dois cliques abrem a ficha', onclick: () => mostrarNoMapa(peca(p.id)) }, figura, h('span', {}, p.nome, p.oculta && h('small', {}, ' oculta'), efeitos));
  };
  function linhaDaOrdem({ id, ...inicial }) {
    const p = () => peca(id) ?? { id, ...inicial }; // a peça pode sair do mapa antes de a lista ser refeita
    const { nome } = inicial;
    const pv = barraPv();
    vivo(() => pv.mostrar(vidaDe(p())));
    const mudarIniciativa = (v) => (v === '' ? sairDoCombate(p()) : mudarPeca(p(), { iniciativa: Number(v) }));
    return h(
      'li',
      { 'aria-current': () => (combate()?.vez === id ? 'step' : null), 'data-caido': () => vidaDe(p())?.pv === 0 },
      podeMover(p())
        ? campo({ tipo: 'number', step: 'any', 'aria-label': `Iniciativa de ${nome}`, aoSair: true, ler: () => p().iniciativa, gravar: mudarIniciativa })
        : h('output', { 'aria-label': `Iniciativa de ${nome}` }, () => p().iniciativa),
      retrato(p()),
      podeMover(p()) && h('button', { type: 'button', class: 'apagar', 'aria-label': `Tirar ${nome} do combate`, onclick: () => sairDoCombate(p()) }, '×'),
      pv.el,
      podeMudarPv(p()) && campo({ class: 'mudar-pv', placeholder: () => (vidaDe(p()) ? '± PV' : 'PV'), title: '-5 é dano, +5 é cura, 12 troca o valor', 'aria-label': `Dano ou cura em ${nome}`, autocomplete: 'off', aoSair: true, ler: () => '', gravar: (texto) => digitarPv(p(), texto) }),
    );
  }
  const chaveDaLinha = (p) => [p.id, p.nome, p.token, p.oculta, podeMover(p), podeMudarPv(p)];
  const listaDeCombate = () => {
    const fora = () => pecas.filter((p) => !emCombate(p) && podeMover(p)).sort((a, b) => a.nome.localeCompare(b.nome));
    const monstros = () => (mestre ? fora().filter((p) => p.dono === usuario.uid) : []);
    return h(
      'section',
      { class: 'turnos' },
      h('header', {}, h('h3', {}, () => (combate() ? `Rodada ${combate().rodada}` : 'Iniciativa')), mestre && h('button', { type: 'button', class: 'secundario', hidden: () => !ordem().length, onclick: encerrar }, 'Encerrar')),
      h('p', { class: 'dica', hidden: () => ordem().length > 0 }, () => (fora().length ? 'Ninguém rolou ainda.' : 'A lista usa as peças do mapa. Ponha um token para rolar.')),
      bloco(() => ordem().map(chaveDaLinha), () => h('ol', {}, ordem().map(linhaDaOrdem))),
      mestre &&
        h(
          'div',
          { class: 'acoes' },
          h('button', { type: 'button', class: 'principal', hidden: () => Boolean(combate()) || !ordem().length, onclick: () => mudarCombate({ rodada: 1, vez: ordem()[0].id }) }, 'Começar combate'),
          h('button', { type: 'button', class: 'secundario', hidden: () => !combate(), onclick: () => passar(-1) }, 'Anterior'),
          h('button', { type: 'button', class: 'principal', hidden: () => !combate(), onclick: () => passar(1) }, 'Próximo turno'),
        ),
      bloco(
        () => fora().map(chaveDaLinha),
        () =>
          fora().length > 0 && [
            h('header', {}, h('h4', {}, 'Ainda não rolaram'), monstros().length > 1 && h('button', { type: 'button', class: 'secundario', title: 'As rolagens aparecem só para você', onclick: () => monstros().forEach((p) => rolarPor(p, true)) }, 'Rolar monstros')),
            h('ul', {}, fora().map((p) => h('li', {}, retrato(p), h('button', { type: 'button', class: 'rolar iniciativa', 'aria-label': `Rolar iniciativa de ${p.nome}`, onclick: () => rolarPor(peca(p.id)) }, espadas(), 'Rolar')))),
          ],
        { class: 'fora' },
      ),
    );
  };

  const colecao = () =>
    h(
      'section',
      {},
      h('header', {}, h('h3', {}, 'Tokens'), h('button', { type: 'button', class: 'principal', onclick: () => abrirCriador(fichas()) }, 'Criar token')),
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
      vivo(acompanharTurno);
      vivo(desenharMapa);
      vivo(desenharPecas);
      vivo(desenharHora);
      palco.replaceChildren(plano, telaClima, h('p', { class: 'situacao', hidden: () => !situacao() }, situacao), relogio(), zoom(), barraPeca());
      return [barra(), h('div', { class: 'mesa-tabletop' }, palco, h('aside', { class: 'painel', hidden: () => !painel }, h('div', { hidden: () => painel !== 'combate' }, listaDeCombate()), h('div', { hidden: () => painel !== 'tokens' }, colecao(), mestre && ajustesDoMapa())))];
    },
    rolarPelaFicha,
    fechar: () => {
      gravarAjustes();
      fechado = true;
      mudarClima(null);
      [...paradas, ...pararCena].forEach((f) => f());
      tamanhoDoPalco.disconnect();
      imagens.forEach((espera) => espera.then((url) => url && URL.revokeObjectURL(url), () => {}));
    },
  };
}
