// Tabletop: o mestre põe um mapa na mesa e todos veem as peças se moverem ao vivo.
import { CENARIOS, CLIMAS, MEIO_DIA, ateHora, brilhoDosTokens, corDoCeu, corDoMapa, criarClima, formatarHora, horaCerta, lerHora } from './ambiente.js';
import { criarBlocos } from './blocos.js';
import { criarCamadas } from './camadas.js';
import { abrirEditor } from './editor-token.js';
import { emCombate, lerPv, naOrdem, novoPv, passarVez } from './combate.js';
import { desenharAura } from './aura.js';
import { andar, criarFigura } from './figura.js';
import { EFEITOS, desenhosDe, efeitosDe, iconeEfeito } from './efeitos.js';
import { ajustarTamanho, casaLivre, distancia, encaixar, gradeInicial, iniciais, limitar, nomeLivre } from './grade.js';
import { prepararMapa } from './imagem.js';
import { acoesDoMonstro, salvaguardaDoMonstro } from './bestiario.js';
import { criarJogadas } from './jogadas.js';
import * as nuvem from './nuvem.js';
import { criarBestiario } from './painel-bestiario.js';
import { ATRIBUTOS, modificador } from './regras.js';
import { enderecoDaSilhueta } from './silhuetas.js';
import { abrirCriador } from './token.js';
import { atualizarTela, aviso, bloco, campo, h, tentar, vivo } from './tela.js';
import { TERRENOS, levantarPo } from './poeira.js';
import { lerVisual, lugarDe, medidas, olharDe, profundidade, sombraDaLuz, sombraDoSol, tempoDeAndar } from './visual.js';

const LINHAS = [['claras', 'Claras'], ['escuras', 'Escuras'], ['nenhuma', 'Escondidas']];
const SETAS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FOLGA = 60; // pixels do mapa que sempre ficam à vista
const PASSOS = [[-60, '−1 h'], [10, '+10 min'], [60, '+1 h'], [480, '+8 h']];
const TOQUE_DUPLO = 400; // ms
const decimal = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/**
 * fichas() devolve [{id, nome, dono, donoNome}] das que a pessoa pode abrir. abrirFicha(id), publicarVida(id),
 * mudarPv(id, mudanca), rolarIniciativa(peca, secreta, modificador), acoesDe(peca), rolarAcao(peca, acao), rolarDano(peca, acao, critico), defesaDe(id),
 * salvaguardaDe(id, atributo), deslocamentoDe(id) e rolarTeste(nome, bonus, opcoes) ficam com quem conhece as fichas.
 * Devolve {tela, fechar, rolarPelaFicha}.
 */
export function abrirTabletop({ mestre, usuario, fichas, abrirFicha, publicarVida, mudarPv, rolarIniciativa, acoesDe: acoesDaFichaDe, rolarAcao, rolarDano, defesaDe, salvaguardaDe, deslocamentoDe, rolarTeste }) {
  const falhou = (erro) => tentar(() => Promise.reject(erro), 'O tabletop não carregou.');
  let cenas = null; // o jogador só tem a que está na mesa
  let naMesa; // id do mapa que os jogadores veem; undefined enquanto carrega
  let vendo; // id do mapa aberto; undefined até saber qual é
  let pecas = [];
  let tokens = null;
  let vidas = null; // PV das fichas ligadas a peças
  let hora = MEIO_DIA;
  let colecaoAtiva = ''; // coleção de arte da campanha; vazio = tokens antigos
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
    largarArrasto();
    menu.hidden = true;
    pararCena.forEach((f) => f());
    pararCena = [];
    vendo = id;
    pecas = [];
    escolhida = null;
    if (!mestre) cenas = id ? null : [];
    if (id) {
      pararCena.push(jogadas.acompanhar(id));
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
      colecaoAtiva = mesa.colecao ?? '';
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
  const destino = h('div', { class: 'destino', hidden: true }, h('span', {}));
  const luz = h('div', { class: 'luz' });
  const camada = h('div', { class: 'pecas' });
  const puxador = h('span', { class: 'puxador', title: 'Puxe para mudar o tamanho' }); // fica na peça escolhida
  const fantasma = h('div', { class: 'fantasma', hidden: true }); // silhueta de onde a peça arrastada saiu
  const menu = h('div', { class: 'menu-peca flutuante', role: 'menu', hidden: true });
  const camadas = criarCamadas({ mestre, camada, luz, cena, enderecoDoMapa: () => imagem.getAttribute('src'), ajustar: (mudancas) => ajustar(mudancas) });
  const blocos = criarBlocos({ mestre, camada, cena, ajustar: (mudancas) => ajustar(mudancas) });
  const plano = h('div', { class: 'plano' }, imagem, linhas, luz, destino, fantasma, camada);
  const palco = h('div', { class: 'palco', 'aria-label': 'Mapa' }, plano);

  function aplicarCamera() {
    const c = cena();
    if (!c) return;
    camera.x = limitar(camera.x, FOLGA - c.largura * camera.zoom, palco.clientWidth - FOLGA);
    camera.y = limitar(camera.y, FOLGA - c.altura * camera.zoom, palco.clientHeight - FOLGA);
    plano.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`;
    plano.style.setProperty('--zoom', camera.zoom);
    plano.classList.toggle('longe', c.grade.tamanho * camera.zoom < 24);
    jogadas.pedirQuadro();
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
    camada.style.setProperty('--cor-luz', `rgb(${cor})`);
    camada.dataset.clima = c?.clima ?? '';
    camada.style.setProperty('--brilho', brilhoDosTokens(cor));
    ceu.style.background = `rgb(${corDoCeu(horaVista)})`;
    astros.style.transform = `rotate(${horaVista / 4 - 180}deg)`; // ao meio-dia o sol está no alto; à meia-noite, a lua
    horario.textContent = formatarHora(horaVista);
  }
  function andarHora(agora) {
    if (!passagem || fechado) return;
    const parte = limitar((agora - passagem.inicio) / passagem.dura, 0, 1);
    horaVista = parte === 1 ? passagem.ate : horaCerta(passagem.de + passagem.falta * (1 - (1 - parte) ** 3));
    if (parte === 1) passagem = null;
    pintarHora();
    if (passagem) requestAnimationFrame(andarHora);
  }
  function desenharHora() {
    if (semMovimento.matches) horaVista = hora;
    else if ((passagem?.ate ?? horaVista) !== hora) {
      if (!passagem) requestAnimationFrame(andarHora);
      const falta = ateHora(horaVista, hora);
      passagem = { de: horaVista, falta, ate: hora, inicio: performance.now(), dura: Math.abs(falta) > 90 ? 4000 : 1600 };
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
      campo({ rotulo: 'Cenário pronto', tipo: 'select', opcoes: [['', 'Escolher hora e clima'], ...Object.entries(CENARIOS).map(([id, [nome]]) => [id, nome])], ler: () => '', gravar: (id) => { if (!id) return; const [, minutos, clima] = CENARIOS[id]; ajustar({ clima }); mudarHora(minutos); } }),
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
    comEfeito.forEach((no) => desenharAura(no.aura, no.desenhos, parado ? 1.3 : performance.now() / 1000, Boolean(no.emPe)));
    quadroDaAura = comEfeito.length && !parado ? requestAnimationFrame(animarAuras) : 0;
  }
  const enderecoDaFigura = (f, doToken) => (doToken ? imagemToken(f) : enderecoDaSilhueta(f) ? Promise.resolve(enderecoDaSilhueta(f)) : imagemDe(`figura ${f}`, () => nuvem.lerFigura(f)));
  /** Centro dos pés da peça em pé, em casas. */
  const peDe = (p, m) => [p.x + m.pe.x, p.y + m.pe.y];
  /** Sombra de cada peça: foge da luz desenhada no mapa ou, sem uma por perto, segue a hora. */
  function luzDe(pe, lugar) {
    if (!lugar.clara) return sombraDoSol(cena().luz === false ? MEIO_DIA : horaVista, Boolean(cena().clima));
    const { pontos } = lugar.clara;
    const [x, y] = [0, 1].map((k) => pontos.reduce((soma, p) => soma + p[k], 0) / pontos.length);
    return sombraDaLuz(pe[0] - x, pe[1] - y);
  }
  function porEmPe(no, p, v) {
    if (!no.emPe) {
      no.emPe = criarFigura(p.id, enderecoDaFigura);
      no.figura.replaceChildren(no.emPe.corpos);
      no.el.prepend(...no.emPe.partes, h('span', { class: 'alca' }));
      no.el.classList.add('em-pe');
      no.token = null;
    }
    const pe = peDe(p, medidas(v, p.tamanho));
    const lugar = lugarDe(pe, camadas.lista(), cena().blocos);
    no.medidas = no.emPe.atualizar(no.el, no.figura, p, v, { casa: cena().grade.tamanho, luz: luzDe(pe, lugar), lugar, proprio: p.token });
    no.el.style.zIndex = profundidade(pe[1]);
  }
  /** Pé no chão: levanta o que houver ali, água ou o chão do mapa. A nuvem fica para trás; na chegada, abre para os dois lados. */
  function pisar(no, v, avanco, chegou) {
    if (semMovimento.matches || v.efeito === 'etereo' || !no.medidas || no.el.classList.contains('voa')) return;
    const { grade } = cena();
    const casa = grade.tamanho;
    const pe = [(no.el.offsetLeft - grade.x) / casa + no.medidas.pe.x, (no.el.offsetTop - grade.y) / casa + no.medidas.pe.y]; // onde ela está agora, no meio do caminho
    const terreno = lugarDe(pe, camadas.lista(), cena().blocos).chao ?? cena().terreno ?? 'terra';
    const pegada = no.medidas.sombra * casa;
    // na água é um respingo só, atrás das pernas; no seco, um tufo atrás do pé ou, ao pousar, um de cada lado
    const lados = terreno === 'agua' ? [0] : chegou ? [-1, 1] : [-Math.sign(avanco)];
    for (const lado of lados) {
      levantarPo(camada, {
        x: grade.x + pe[0] * casa + lado * pegada * (chegou ? 0.5 : 0.25),
        y: grade.y + pe[1] * casa,
        largura: pegada * (terreno === 'agua' ? 1.9 : chegou ? 1.35 : 1.2),
        terreno,
        // o respingo abre atrás da figura; a peça já tem a ordem do destino, que pode ser menor que a daqui
        ordem: terreno === 'agua' ? Math.min(profundidade(pe[1]), Number(no.el.style.zIndex)) - 1 : profundidade(pe[1]) + 1,
        empurra: lado,
        dura: chegou ? 760 : 560,
      });
    }
  }
  /** Volta ao token antigo, deitado no mapa. */
  function deitar(no) {
    no.emPe.partes.forEach((parte) => parte.remove());
    no.el.querySelector('.alca').remove();
    no.el.classList.remove('em-pe', 'voa', 'quieta', 'silhueta', 'na-luz', 'de-jogador');
    no.emPe = no.medidas = no.token = null;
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
  const aVista = () => (cena() ? pecas : []);
  const emCasas = ({ x, y }) => { const { grade } = cena(); return { x: (x - grade.x) / grade.tamanho, y: (y - grade.y) / grade.tamanho }; };

  // ---------- ações no mapa (ver jogadas.js)
  const centroDe = (p) => {
    const lado = cena().grade.tamanho;
    const { x, y } = emPixels(casaDe(p));
    return { x: x + (p.tamanho * lado) / 2, y: y + (p.tamanho * lado) / 2, d: p.tamanho * lado };
  };
  /** Meio do corpo, onde os golpes acertam; na peça antiga é o próprio centro. */
  const corpoDe = (p) => {
    const centro = centroDe(p);
    const v = lerVisual(p.visual);
    if (!v) return centro;
    const m = medidas(v, p.tamanho);
    const lado = cena().grade.tamanho;
    const { x, y } = emPixels(casaDe(p));
    return { x: x + m.pe.x * lado, y: y + (m.pe.y - m.altura * 0.48) * lado, d: centro.d, emPe: true };
  };
  // ---------- bestiário
  const bestiario = mestre ? criarBestiario({
    imagemDe,
    tokens: () => tokens,
    invocar: (m, token, ponto, visual) => colocar(token, ponto, { monstro: m.id, pv: m.pv, pvMaximo: m.pv, tamanho: m.tamanho, dono: usuario.uid, ...(visual && { visual }) }),
    colecaoAtiva: () => colecaoAtiva,
    quantosNoMapa: (id) => new Set([...pecas, ...entrando].filter((p) => p.monstro === id).map((p) => p.nome)).size,
    enderecoDaFigura,
    usar: (p, acao) => jogadas.mirar(p, acao),
    rolar: (p, nome, bonus) => rolarTeste(nome, bonus, { quem: p.nome, secreta: p.oculta }),
    escolhido: () => peca(escolhida),
    alternarOculto: () => campo({ rotulo: 'Pôr escondido dos jogadores', tipo: 'checkbox', ler: () => entrarOculta, gravar: (v) => (entrarOculta = v) }),
  }) : null;
  const monstroDe = (p) => bestiario?.monstro(p?.monstro);
  const acoesDe = (p) => { const m = monstroDe(p); return m ? acoesDoMonstro(m) : acoesDaFichaDe(p); };
  /** Rola a resistência de uma peça. A do monstro só o mestre vê. Devolve o total ou null se não há números para ela. */
  function resistir(p, atributo) {
    const m = monstroDe(p);
    const bonus = m ? salvaguardaDoMonstro(m, atributo) : p.ficha ? salvaguardaDe(p.ficha, atributo) : undefined;
    return Number.isFinite(bonus) ? rolarTeste(`Resistência de ${ATRIBUTOS[atributo]}`, bonus, { quem: p.nome, secreta: Boolean(m) || p.oculta }) : null;
  }

  const jogadas = criarJogadas({
    mestre,
    usuario,
    semMovimento,
    mapa: {
      cena,
      pecas: aVista,
      camera,
      centro: centroDe,
      corpo: corpoDe,
      lado: (id) => (peca(id)?.tamanho ?? 1) * cena().grade.tamanho,
      figura: (id) => nos.get(id)?.figura,
    },
    mesa: {
      acoesDe,
      rolarAcao,
      rolarDano,
      defesaDe: (p) => (p.ficha ? defesaDe(p.ficha) : p.ca ?? monstroDe(p)?.ca),
      resistir,
      vidaDe: (p) => vidaDe(p),
      vidaPublica: (p) => Boolean(vidas?.[p.ficha]?.deJogador),
      aplicarPv: (p, quanto) => {
        if (p.ficha) return temFicha(p) && mudarPv(p.ficha, { quanto });
        const novos = p.pvMaximo && novoPv(p, { quanto });
        if (!novos) return;
        // monstro com 0 PV já fica como morto
        const outros = (p.efeitos ?? []).filter((e) => e !== 'morto');
        mudarPeca(p, { ...novos, ...(p.monstro && (novos.pv === 0 || p.pv === 0) && { efeitos: novos.pv === 0 ? [...outros, 'morto'] : outros }) });
      },
    },
  });

  function desenharPecas() {
    jogadas.processar(); // um pedido pode ter chegado antes das fichas
    const lista = aVista();
    if (!escolhida) puxador.remove();
    for (const [id, { el }] of nos) {
      if (lista.some((p) => p.id === id)) continue;
      el.remove();
      nos.delete(id);
    }
    for (const p of lista) {
      if (!nos.has(p.id)) nos.set(p.id, criarNo(p.id));
      const no = nos.get(p.id);
      const visual = lerVisual(p.visual);
      if (!visual && no.emPe) deitar(no);
      if (!visual && no.token !== p.token) {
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
      if (visual) porEmPe(no, p, visual);
      else no.el.style.zIndex = p.id === escolhida ? 25 : Math.round(20 - p.tamanho * 2); // as grandes ficam embaixo
      if (p.id === escolhida && puxador.parentNode !== no.el) no.el.append(puxador);
      const noAr = Boolean(arrasto?.moveu && arrasto.peca?.id === p.id);
      no.el.classList.toggle('no-ar', noAr);
      if (noAr) continue;
      // quem está em pé anda até lá; a peça de quem arrastou já está quase no lugar e só pousa
      const de = no.lugar;
      no.lugar = { x: p.x, y: p.y, cena: vendo };
      if (visual && de?.cena === vendo && (de.x !== p.x || de.y !== p.y)) andar(no.el, no.solta ? 160 : tempoDeAndar(Math.hypot(p.x - de.x, p.y - de.y)), (chegou) => pisar(no, visual, p.x - de.x, chegou));
      no.solta = false;
      situar(no.el, p);
    }
    const dela = nos.get(escolhida);
    const p = peca(escolhida);
    const m = p && dela?.medidas;
    camadas.desenhar(mestre && painel === 'tokens');
    blocos.desenhar(painel === 'tokens');
    camadas.revelar(m ? { x1: p.x + m.pe.x - m.largura / 2, x2: p.x + m.pe.x + m.largura / 2, y1: p.y + m.pe.y - m.altura, y2: p.y + m.pe.y } : null);
  }
  /** PV a mostrar. Os das fichas do mestre só aparecem para ele; os de peça sem ficha, para quem a move. */
  const vidaDe = (p) => {
    if (!p.ficha) return podeMover(p) && p.pvMaximo ? { pv: p.pv, maximo: p.pvMaximo, temporario: 0 } : null;
    const vida = vidas?.[p.ficha];
    return vida && (mestre || vida.deJogador) ? vida : null;
  };
  const abrirFichaDe = (p) => {
    if (p.ficha) abrirFicha(p.ficha);
    else if (monstroDe(p)) {
      bestiario.abrir(p.monstro);
      painel = 'bestiario';
      atualizarTela();
    }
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
    if (!Object.keys(alvo).some((k) => alvo[k] !== p[k])) return;
    const olhar = p.visual && alvo.x !== undefined ? olharDe(p.olhar, alvo.x - p.x, alvo.y - p.y) : p.olhar;
    mudarPeca(p, { ...alvo, ...(olhar !== p.olhar && { olhar }) });
  }
  function tecla(e, p) {
    if (e.key === 'Enter' || e.key === ' ') {
      if (jogadas.mirando()) jogadas.confirmar(centroDe(p), p.id);
      else escolher(p.id);
    }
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
  let entrando = []; // peças a caminho do banco: a próxima já conta com elas
  /** ponto é uma posição do palco; sem ele, a peça entra no centro do que está à vista. */
  function colocar(token, ponto = { x: palco.clientWidth / 2, y: palco.clientHeight / 2 }, doMonstro = null) {
    const c = cena();
    if (!c) return aviso(mestre ? 'Envie um mapa antes de pôr tokens.' : 'O mestre ainda não pôs um mapa na mesa.');
    const { x, y } = noMapa(ponto);
    // outra cópia do mesmo token entra com o tamanho e o total de PV das que já estão no mapa
    const igual = pecas.find((p) => p.token === token.id);
    const { tamanho, pvMaximo } = doMonstro ?? igual ?? token;
    const visual = igual?.visual ?? token.visual; // e com a aparência delas
    const meia = (tamanho * c.grade.tamanho) / 2;
    const todas = [...pecas, ...entrando];
    const casa = casaLivre(c, todas, encaixar(c, x - meia, y - meia, tamanho), tamanho);
    const dona = fichas().find((f) => f.id === token.ficha);
    if (dona) publicarVida(dona.id);
    const nova = { ...casa, token: token.id, dono: dona?.dono ?? token.dono, ...(dona && { ficha: dona.id }), ...(pvMaximo && { pv: pvMaximo, pvMaximo }), nome: nomeLivre(token.nome, todas.map((p) => p.nome)), tamanho, oculta: entrarOculta, ...(visual && { visual }), ...doMonstro };
    entrando.push(nova);
    setTimeout(() => (entrando = entrando.filter((p) => p !== nova)), 1500);
    return tentar(() => nuvem.criarPeca(c.id, nova), 'A peça não entrou no mapa.');
  }

  // ---------- combate
  // a iniciativa fica em cada peça; a rodada e a vez, no mapa
  const combate = () => cena()?.combate ?? null;
  const ordem = () => naOrdem(aVista());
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
  const rolarPor = (p, secreta) => { const m = monstroDe(p); mudarPeca(p, { iniciativa: rolarIniciativa(p, secreta, m ? modificador(m.atributos.dex) : 0) }); };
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
    const p = aVista().find((x) => x.id === combate().vez);
    // o jogador não recebe as peças ocultas nem vê as que estão atrás de uma parede
    return `Rodada ${combate().rodada}${p || !mestre ? `: vez de ${p?.nome ?? 'alguém do mestre'}` : ''}`;
  };

  // ---------- menu da peça e atalhos
  function abrirMenu(e) {
    const p = peca(e.target.closest('.peca')?.dataset.id);
    if (e.target.closest('.flutuante')) return;
    e.preventDefault();
    if (jogadas.cancelar() || !p || !podeMover(p)) return;
    largarArrasto();
    escolher(p.id);
    const fazer = (acao) => () => { menu.hidden = true; if (peca(p.id)) acao(peca(p.id)); };
    const itens = [...acoesDe(p).slice(0, 4).map((a) => [a.nome, (atual) => jogadas.mirar(atual, a)]), (p.ficha || monstroDe(p)) && ['Abrir ficha', abrirFichaDe], ['Centralizar', mostrarNoMapa]].filter(Boolean);
    menu.replaceChildren(...itens.map(([nome, acao]) => h('button', { type: 'button', role: 'menuitem', onclick: fazer(acao) }, nome)));
    menu.hidden = false;
    // pelo teclado o evento não traz posição: abre ao lado da peça
    const { x, y } = centroDe(p);
    const ponto = e.clientX || e.clientY ? noPalco(e) : { x: camera.x + x * camera.zoom, y: camera.y + y * camera.zoom };
    menu.style.left = `${limitar(ponto.x, 0, palco.clientWidth - menu.offsetWidth)}px`;
    menu.style.top = `${limitar(ponto.y, 0, palco.clientHeight - menu.offsetHeight)}px`;
    menu.firstChild.focus({ preventScroll: true });
  }
  /** Escape desfaz uma coisa por vez: menu, mira, arrasto e, por fim, a seleção. */
  function atalho(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !cena()) return;
    if (e.target.closest?.('input, textarea, select, dialog, .ficha-por-cima, [contenteditable]')) return;
    if (e.key === 'Escape') {
      if (!menu.hidden) {
        menu.hidden = true;
        nos.get(escolhida)?.el.focus({ preventScroll: true });
      } else if (jogadas.cancelar() || camadas.largar() || blocos.largar()) return;
      else if (arrasto?.moveu) largarArrasto();
      else if (escolhida) escolher(null);
    } else if (e.key === 'Shift' && arrasto?.alvo && !arrasto.tamanho && !e.repeat) {
      arrasto.curvas.push(arrasto.alvo);
      mostrarCaminho();
    } else if (/^[1-9]$/.test(e.key) && peca(escolhida)) {
      const acao = acoesDe(peca(escolhida))[e.key - 1];
      if (acao) jogadas.mirar(peca(escolhida), acao);
    } else if (!menu.hidden && SETAS[e.key]?.[1]) {
      const itens = [...menu.children];
      itens.at((itens.indexOf(document.activeElement) + SETAS[e.key][1]) % itens.length).focus();
      e.preventDefault();
    }
  }
  addEventListener('keydown', atalho);

  // ---------- arrastar e redimensionar peças, mover o mapa e pinça
  // arrasto: {inicio, moveu, tocada, peca, alvo}; tocada é o id da peça sob o dedo, mesmo que não seja da pessoa; com "tamanho" (o inicial), a peça muda de tamanho em vez de lugar
  const dedos = new Map();
  let arrasto = null;
  palco.addEventListener('contextmenu', abrirMenu);
  palco.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.menu-peca')) menu.hidden = true;
    if (!cena() || e.button > 1 || e.target.closest('.flutuante')) return;
    if (e.button === 0 && camadas.desenhando()) return camadas.marcar(emCasas(noMapa(noPalco(e))));
    if (e.button === 0 && blocos.pintando() && !dedos.size) {
      palco.setPointerCapture(e.pointerId);
      dedos.set(e.pointerId, { ...noPalco(e), pinta: true });
      return blocos.pintar(emCasas(noMapa(noPalco(e))), true);
    }
    if (arrasto?.pausa) concluir(true);
    palco.setPointerCapture(e.pointerId);
    const p = peca(e.target.closest('.peca')?.dataset.id);
    dedos.set(e.pointerId, { ...noPalco(e), peca: p?.id });
    if (dedos.size === 1) {
      arrasto = { inicio: noPalco(e), moveu: false, tocada: e.button === 0 ? p?.id : null, peca: e.button === 0 && p && podeMover(p) && !jogadas.mirando() ? p : null, curvas: [] };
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
    const agora = noPalco(e);
    if (jogadas.mirando() && dedos.size < 2) jogadas.apontar(noMapa(agora), document.elementFromPoint(e.clientX, e.clientY)?.closest('.peca')?.dataset.id);
    if (!antes) return;
    if (antes.pinta && dedos.size === 1) return blocos.pintar(emCasas(noMapa(agora)));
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
    if (fantasma.hidden) {
      const no = nos.get(p.id);
      fantasma.replaceChildren(no.figura.cloneNode(true));
      fantasma.className = no.emPe ? 'fantasma em-pe quieta' : 'fantasma';
      fantasma.style.cssText = no.emPe ? no.el.style.cssText : '';
      fantasma.hidden = false;
      situar(fantasma, p);
    }
    el.classList.add('no-ar');
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    arrasto.alvo = encaixar(cena(), x, y, p.tamanho);
    destino.hidden = false;
    situar(destino, { ...arrasto.alvo, tamanho: p.tamanho });
    mostrarCaminho();
  }
  /** Rota e distância do arrasto; Shift marca uma curva. Passar do deslocamento só muda a cor: quem manda é a mesa. */
  function mostrarCaminho() {
    const { peca: p, curvas, alvo } = arrasto;
    const casas = [casaDe(p), ...curvas, alvo];
    const total = casas.slice(1).reduce((soma, casa, i) => soma + distancia(casas[i], casa), 0);
    const limite = p.ficha ? deslocamentoDe(p.ficha) : monstroDe(p)?.deslocamento;
    destino.classList.toggle('longe-demais', Boolean(limite) && total > limite);
    destino.firstChild.textContent = `${decimal(total)} m${limite ? ` de ${decimal(limite)} m` : ''}`;
    jogadas.tracarRota(casas.map((casa) => centroDe({ ...casa, tamanho: p.tamanho })));
  }
  /** Desiste do arrasto: a peça volta para onde estava e nada é gravado. */
  function largarArrasto() {
    clearTimeout(arrasto?.pausa);
    arrasto = null;
    limparArrasto();
    desenharPecas();
  }
  function limparArrasto() {
    destino.hidden = fantasma.hidden = true;
    destino.classList.remove('longe-demais');
    jogadas.tracarRota(null);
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
    limparArrasto();
    clearTimeout(fim?.pausa);
    const p = peca(fim?.peca?.id); // a peça pode ter mudado ou saído do mapa durante o arrasto
    if (p && fim.alvo && vale) {
      if (nos.has(p.id)) nos.get(p.id).solta = true;
      mover(p, fim.alvo);
    }
    else if (fim && !fim.moveu && jogadas.mirando()) vale && jogadas.confirmar(noMapa(fim.inicio), fim.tocada);
    else if (fim && !fim.moveu) tocar(fim.tocada);
    desenharPecas();
  }
  const soltar = (e) => {
    if (dedos.get(e.pointerId)?.pinta) { blocos.soltar(); return dedos.delete(e.pointerId); }
    // na pinça da peça, levantar um dos dedos já termina
    if (dedos.delete(e.pointerId) && (!dedos.size || arrasto?.abertura)) concluir(e.type === 'pointerup');
  };
  palco.addEventListener('pointerup', soltar);
  palco.addEventListener('pointercancel', soltar);
  palco.addEventListener('lostpointercapture', soltar);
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
  palco.addEventListener('dragover', (e) => ['text/token', 'text/monstro'].some((t) => e.dataTransfer.types.includes(t)) && e.preventDefault());
  palco.addEventListener('drop', (e) => {
    const monstro = e.dataTransfer.getData('text/monstro');
    if (monstro && bestiario) {
      e.preventDefault();
      return bestiario.soltar(monstro, noPalco(e));
    }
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
        atualizarTela(); // o primeiro plano é recortado desta imagem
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
      mestre && h('button', { type: 'button', class: 'secundario', 'aria-expanded': () => String(painel === 'bestiario'), onclick: alternarPainel('bestiario') }, 'Bestiário'),
    );

  const zoom = () =>
    h(
      'div',
      { class: 'zoom flutuante', hidden: () => !cena() },
      h('button', { type: 'button', 'aria-label': 'Aproximar', onclick: () => aproximar(1.25) }, '+'),
      h('button', { type: 'button', 'aria-label': 'Afastar', onclick: () => aproximar(0.8) }, '−'),
      h('button', { type: 'button', onclick: enquadrar }, 'Ver tudo'),
    );

  const barraAcoes = () =>
    bloco(() => { const p = peca(escolhida); return p ? [p.id, p.nome, acoesDe(p)] : null; }, () => { const p = peca(escolhida); return p && jogadas.botoes(p); }, { class: 'linha-acoes' });

  const barraPeca = () =>
    bloco(
      () => {
        const p = peca(escolhida);
        return p ? [p.id, p.nome, p.dono, p.oculta, p.ficha, Boolean(monstroDe(p)), fichas()] : null;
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
          mestre && !p.ficha && !p.monstro && campo({ rotulo: 'CA', tipo: 'number', min: 0, max: 40, title: 'Com a CA, os ataques se resolvem sozinhos', aoSair: true, ler: () => peca(p.id)?.ca, gravar: (v) => mudar({ ca: v === '' ? null : Number(v) }) }),
          !p.monstro && ligaveis.size > 1 && campo({ rotulo: 'Ficha', tipo: 'select', opcoes: [...ligaveis], ler: () => p.ficha ?? '', gravar: (id) => ligarFicha(peca(p.id), id) }),
          h(
            'details',
            { class: 'escolher-efeitos' },
            h('summary', {}, () => { const n = efeitosDe(peca(p.id) ?? p).length; return n ? `Efeitos (${n})` : 'Efeitos'; }),
            h('div', {}, Object.entries(EFEITOS).map(([id, [nome]]) =>
              campo({ rotulo: [iconeEfeito(id), nome], tipo: 'checkbox', ler: () => peca(p.id)?.efeitos?.includes(id), gravar: (sim) => { const outros = (peca(p.id).efeitos ?? []).filter((x) => x !== id); mudar({ efeitos: sim ? [...outros, id] : outros }); } }))),
          ),
          mestre && h('button', { type: 'button', class: 'secundario', onclick: () => abrirEditor({ peca: peca(p.id), colecao: bestiario.colecoes.atual(), enderecoDaFigura, salvar: (visual) => mudar({ visual }), salvarPadrao: p.monstro && bestiario.colecoes.atual() && ((visual) => bestiario.colecoes.salvarPadrao(p.monstro, visual)) }) }, 'Aparência'),
          monstroDe(p) && h('button', { type: 'button', class: 'secundario', onclick: () => abrirFichaDe(p) }, 'Abrir ficha'),
          podeAbrir && h('button', { type: 'button', class: 'secundario', onclick: () => abrirFicha(p.ficha) }, 'Abrir ficha'),
          h('button', { type: 'button', class: 'secundario', onclick: () => tirar(p) }, 'Tirar do mapa'),
        ];
      },
      { class: 'ajustes-peca' },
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
    return h('button', { type: 'button', class: 'retrato', title: 'Mostrar no mapa; dois cliques abrem a ficha', onpointerenter: () => nos.get(p.id)?.el.classList.add('apontada'), onpointerleave: () => nos.get(p.id)?.el.classList.remove('apontada'), onclick: () => mostrarNoMapa(peca(p.id)) }, figura, h('span', {}, p.nome, p.oculta && h('small', {}, ' oculta'), efeitos));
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
        () => tokens?.filter((t) => !t.monstro).map((t) => t.id),
        () => {
          if (!tokens) return null;
          const meus = tokens.filter((t) => !t.monstro); // os de monstro estão no bestiário
          if (!meus.length) return h('p', { class: 'dica' }, 'Nenhum token ainda. Crie um com a imagem do personagem ou do monstro.');
          return [
            h('p', { class: 'dica' }, 'Toque para pôr no mapa ou arraste até a casa.'),
            mestre && campo({ rotulo: 'Pôr escondido dos jogadores', tipo: 'checkbox', ler: () => entrarOculta, gravar: (v) => (entrarOculta = v) }),
            h('ul', { class: 'tokens' }, meus.map((t) => {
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
          campo({ rotulo: 'Chão geral', tipo: 'select', title: 'O que os tokens levantam ao andar onde não há bloco pintado', opcoes: Object.entries(TERRENOS).map(([id, { nome }]) => [id, nome]), ler: () => cena()?.terreno ?? 'terra', gravar: (terreno) => ajustar({ terreno }) }),
          campo({ rotulo: 'Linhas', tipo: 'select', opcoes: LINHAS, ler: () => cena()?.grade.linhas, gravar: (l) => grade({ linhas: l }) }),
          blocos.painel(),
          camadas.painel(),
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
      palco.replaceChildren(plano, telaClima, h('p', { class: 'situacao', hidden: () => !situacao() }, situacao), jogadas.canvas, relogio(), zoom(), h('div', { class: 'barra-peca flutuante', hidden: () => !peca(escolhida) || jogadas.mirando() }, barraAcoes(), barraPeca()), ...jogadas.painel().filter(Boolean), ...(mestre ? [camadas.aviso(), blocos.aviso()] : []), menu);
      return [barra(), h('div', { class: 'mesa-tabletop' }, palco, h('aside', { class: 'painel', hidden: () => !painel }, h('div', { hidden: () => painel !== 'combate' }, listaDeCombate()), h('div', { hidden: () => painel !== 'tokens' }, colecao(), mestre && ajustesDoMapa()), mestre && h('div', { hidden: () => painel !== 'bestiario' }, bestiario.painel())))];
    },
    rolarPelaFicha,
    fechar: () => {
      gravarAjustes();
      fechado = true;
      removeEventListener('keydown', atalho);
      jogadas.fechar();
      bestiario?.fechar();
      mudarClima(null);
      [...paradas, ...pararCena].forEach((f) => f());
      tamanhoDoPalco.disconnect();
      imagens.forEach((espera) => espera.then((url) => url && URL.revokeObjectURL(url), () => {}));
    },
  };
}
