// Ações no mapa: a mira, o pedido do jogador, a resolução do mestre e a camada que anima os golpes.
// O jogador declara e rola o ataque. O navegador do mestre compara com a CA, rola o dano se acertou e muda os PV, ou rola
// a resistência; só quando falta
// um desses números aparece um cartão para o mestre decidir.
import { GOLPES, RESULTADOS, SEM_DANO, criarMemoria, metrosAte, naArea, numeroDo, paraMesa, resultadoDoTeste, resultadoProvavel } from './acoes.js';
import { contornarArea, desenharJogada } from './golpes.js';
import { METROS_POR_CASA } from './grade.js';
import * as nuvem from './nuvem.js';
import { atualizarTela, aviso, bloco, h, tentar } from './tela.js';

const ESQUECIDO = 300000; // ms: pedido mais antigo que isso espera o mestre olhar
const DESFAZER = 12000; // ms
const VELHA = 60000; // ms: jogada mais antiga que isso não é mais animada
const decimal = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/**
 * mapa = {cena(), pecas() que a pessoa vê, camera, noMapa(ponto), centro(peca) em pixels, corpo(peca), figura(id), lado(peca) em pixels}.
 * mesa = {acoesDe(peca), rolarAcao(peca, acao), rolarDano(peca, acao, critico), defesaDe(peca), resistir(peca, atributo) que rola e devolve o total ou null,
 * vidaDe(peca), vidaPublica(peca), aplicarPv(peca, quanto)}.
 */
export function criarJogadas({ mestre, usuario, semMovimento, mapa, mesa }) {
  const canvas = h('canvas', { class: 'golpes', 'aria-hidden': 'true' });
  const c = canvas.getContext('2d');
  const nova = criarMemoria();
  let entrou = Date.now();
  let mira = null; // {acao, origem, ponto, alvo}; ponto em pixels do mapa
  let rota = null; // centros das casas por onde a peça arrastada passa, em pixels
  let recebidas = [];
  let minhas = []; // declaradas pelo mestre, ainda sem resolver; não saem daqui
  let ativas = []; // [{jogada, inicio}]
  let quadro = 0;
  let avisouFalha = false;

  const peca = (id) => mapa.pecas().find((p) => p.id === id);
  const falhou = (erro) => {
    console.error(erro);
    if (!avisouFalha) aviso('As ações no mapa não chegam à mesa. O mestre precisa publicar as regras novas do Firestore.', true);
    avisouFalha = true;
  };

  // ---------- desenho
  const pedirQuadro = () => (quadro ||= requestAnimationFrame(pintar));
  const lugar = (id) => { const p = peca(id); return p ? mapa.corpo(p) : null; };
  const emPixels = ({ x, y, raio, largura, ...forma }) => { const { grade } = mapa.cena(); return { ...forma, largura: largura * grade.tamanho, x: grade.x + x * grade.tamanho, y: grade.y + y * grade.tamanho, raio: raio * grade.tamanho }; };
  function pintar() {
    quadro = 0;
    const cena = mapa.cena();
    const { clientWidth: largura, clientHeight: altura } = canvas;
    const nitidez = Math.min(devicePixelRatio, 2);
    const [w, a] = [Math.round(largura * nitidez), Math.round(altura * nitidez)];
    if (canvas.width !== w || canvas.height !== a) Object.assign(canvas, { width: w, height: a });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, a);
    if (!cena) return void (ativas = []);
    const { x, y, zoom } = mapa.camera;
    c.setTransform(zoom * nitidez, 0, 0, zoom * nitidez, x * nitidez, y * nitidez);
    if (rota) desenharRota(zoom);
    if (mira) desenharMira(zoom);
    const inclinacoes = new Map(ativas.flatMap(({ jogada }) => [jogada.origem, ...jogada.impactos.map((i) => i.alvo)]).map((id) => [id, [0, 0]]));
    const claroes = new Map();
    const clarear = (id, forca) => claroes.set(id, Math.max(forca, claroes.get(id) ?? 0));
    const inclinar = (id, dx, dy) => { const s = inclinacoes.get(id); s[0] += dx; s[1] += dy; };
    const agora = performance.now();
    ativas = ativas.filter(({ jogada, inicio }) => {
      c.save();
      const segue = desenharJogada(c, jogada, agora - inicio, { lugar, ponto: jogada.ponto && emPixels(jogada.ponto), casa: cena.grade.tamanho, zoom, inclinar, clarear, parado: semMovimento.matches });
      c.restore();
      return segue;
    });
    inclinacoes.forEach(([dx, dy], id) => { const f = mapa.figura(id); if (!f) return; const lado = mapa.lado(id); f.style.translate = dx || dy ? `${dx * lado}px ${dy * lado}px` : ''; f.parentNode.style.setProperty('--clarao', claroes.get(id) ?? 0); });
    if (ativas.length) pedirQuadro();
  }
  function tracar(pontos, cor, zoom, tracejado) {
    c.setLineDash(tracejado ? [8 / zoom, 6 / zoom] : []);
    [['rgb(11 21 18 / 0.7)', 5], [cor, 2.5]].forEach(([tinta, grossura]) => {
      c.strokeStyle = tinta;
      c.lineWidth = grossura / zoom;
      c.beginPath();
      pontos.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.stroke();
    });
    c.setLineDash([]);
  }
  function desenharRota(zoom) {
    tracar(rota, '#d9a441', zoom);
    c.fillStyle = '#d9a441';
    rota.forEach((p) => { c.beginPath(); c.arc(p.x, p.y, 5 / zoom, 0, Math.PI * 2); c.fill(); });
  }
  function circular(x, y, raio, zoom, cor, tracejado) {
    c.setLineDash(tracejado ? [8 / zoom, 6 / zoom] : []);
    c.strokeStyle = cor;
    c.lineWidth = 3 / zoom;
    c.beginPath();
    c.arc(x, y, raio, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  function desenharMira(zoom) {
    const origem = peca(mira.origem);
    if (!origem) return;
    const de = mapa.centro(origem);
    const alcance = mira.acao.longo || mira.acao.alcance;
    const lado = mapa.cena().grade.tamanho;
    if (alcance) {
      // a distância conta a diagonal como uma casa, então o alcance é um quadrado
      const meio = de.d / 2 + (alcance / METROS_POR_CASA) * lado;
      c.setLineDash([8 / zoom, 6 / zoom]);
      c.strokeStyle = 'rgb(255 243 206 / 0.75)';
      c.lineWidth = 2 / zoom;
      c.fillStyle = 'rgb(255 243 206 / 0.07)';
      c.beginPath();
      c.roundRect(de.x - meio, de.y - meio, meio * 2, meio * 2, lado * 0.3);
      c.fill();
      c.stroke();
      c.setLineDash([]);
    }
    const s = situacao();
    if (!s) return;
    const cor = s.problema ? '#ff9d8a' : '#fff3ce';
    const ate = s.area ? emPixels(s.area) : s.alvos[0] ? mapa.centro(s.alvos[0]) : mira.ponto;
    tracar([de, ate], cor, zoom, Boolean(s.problema));
    if (s.area) {
      c.fillStyle = s.problema ? 'rgb(255 157 138 / 0.15)' : 'rgb(255 138 42 / 0.22)';
      contornarArea(c, ate);
      c.fill();
      c.setLineDash(s.problema ? [8 / zoom, 6 / zoom] : []);
      c.strokeStyle = cor;
      c.lineWidth = 3 / zoom;
      c.stroke();
      c.setLineDash([]);
    }
    s.alvos.forEach((p) => { const { x, y, d } = mapa.centro(p); circular(x, y, d * 0.56, zoom, cor, Boolean(s.problema)); });
  }

  // ---------- mira
  /** {alvos, area, metros, problema} do que está sob o cursor; null antes de ele entrar no mapa. */
  function situacao() {
    const origem = mira && peca(mira.origem);
    if (!origem || !mira.ponto) return null;
    const { grade } = mapa.cena();
    const { acao } = mira;
    const ponto = { x: (mira.ponto.x - grade.x) / grade.tamanho, y: (mira.ponto.y - grade.y) / grade.tamanho };
    const centro = { x: origem.x + origem.tamanho / 2, y: origem.y + origem.tamanho / 2 };
    // cone e linha saem de quem usa, na direção do cursor; as outras áreas ficam onde o cursor está
    const area = !acao.raio ? null : acao.forma
      ? { ...centro, raio: acao.raio / METROS_POR_CASA + origem.tamanho / 2, forma: acao.forma, largura: acao.largura / METROS_POR_CASA, angulo: Math.atan2(ponto.y - centro.y, ponto.x - centro.x) }
      : { ...ponto, raio: acao.raio / METROS_POR_CASA };
    const alvo = peca(mira.alvo);
    const alvos = area ? naArea(mapa.pecas(), area).filter((p) => !acao.forma || p.id !== origem.id) : alvo ? [alvo] : [];
    const metros = acao.forma ? acao.raio : !area && alvo?.id === origem.id ? 0 : metrosAte(origem, area || !alvo ? ponto : alvo);
    const maximo = acao.longo || acao.alcance;
    const problema = !acao.forma && maximo && metros > maximo ? `fora do alcance de ${decimal(maximo)} m` : !area && !alvo ? 'aponte uma peça' : '';
    return { alvos, area, metros, problema, desvantagem: Boolean(acao.longo) && metros > acao.alcance };
  }
  function mirar(origem, acao) {
    mira = { acao, origem: origem.id, ponto: null, alvo: null };
    pedirQuadro();
    atualizarTela();
  }
  function cancelar() {
    if (!mira) return false;
    mira = null;
    pedirQuadro();
    atualizarTela();
    return true;
  }
  let textoVisto = '';
  function apontar(ponto, alvo) {
    if (!mira) return;
    Object.assign(mira, { ponto, alvo });
    pedirQuadro();
    const texto = textoDaMira();
    if (texto !== textoVisto) { textoVisto = texto; atualizarTela(); }
  }
  const textoDaMira = () => {
    if (!mira) return '';
    const s = situacao();
    const { nome, raio, forma, cd } = mira.acao;
    if (!s) return `${nome}: ${forma ? 'escolha a direção' : raio ? 'escolha o centro da área' : 'aponte o alvo'}.`;
    return `${nome}${cd ? ` (CD ${cd})` : ''}: ${decimal(s.metros)} m${s.alvos.length ? `, ${s.alvos.map((p) => p.nome).join(', ')}` : ''}${s.desvantagem && !s.problema ? '. Longe: ataque com desvantagem' : ''}${s.problema && `. ${s.problema[0].toUpperCase()}${s.problema.slice(1)}`}.`;
  };
  /** Declara a ação no alvo apontado. Fora do alcance não vale, e a mira continua. */
  function confirmar(ponto, alvo) {
    apontar(ponto, alvo);
    const s = situacao();
    const origem = peca(mira.origem);
    if (!origem) return cancelar();
    if (!s.area && !s.alvos.length) return;
    if (s.problema) return aviso(`${mira.acao.nome}: ${s.problema}.`, true);
    const { acao } = mira;
    const rolada = mesa.rolarAcao(origem, { ...acao, desvantagem: s.desvantagem });
    const jogada = {
      id: crypto.randomUUID(),
      estado: 'pedido',
      origem: origem.id,
      nome: acao.nome,
      golpe: acao.golpe,
      ponto: s.area,
      semente: Math.floor(Math.random() * 1000),
      impactos: s.alvos.map((p) => ({ alvo: p.id })),
      total: rolada.total ?? null,
      natural: rolada.natural ?? null,
      dano: rolada.dano ?? null,
      cd: acao.cd ?? null,
      atributo: acao.atributo ?? '',
      metade: Boolean(acao.metade),
    };
    mira = null;
    if (mestre) { minhas = [...minhas, jogada]; processar(); }
    else tentar(() => nuvem.publicarJogada(mapa.cena().id, jogada), 'O pedido não chegou ao mestre.');
    pedirQuadro();
    atualizarTela();
  }

  // ---------- resolução
  const tentadas = new Set(); // já passaram pela resolução automática
  let ultima = null; // {texto, desfazer}: a última ação resolvida sozinha
  const todosPedidos = () => (mestre ? [...minhas, ...recebidas.filter((j) => j.estado === 'pedido')] : []);
  const falta = (j) => {
    const alvos = j.impactos.map((i) => peca(i.alvo)).filter(Boolean);
    if (j.quando && Date.now() - j.quando > ESQUECIDO) return 'Pedido antigo';
    if (j.dano === null && j.total === null) return 'Escreva o resultado';
    if (j.golpe === 'cura' || !alvos.length) return '';
    if (j.total !== null) { const sem = alvos.find((p) => !Number.isFinite(mesa.defesaDe(p))); return sem ? `${sem.nome} está sem CA` : ''; }
    return Number.isFinite(j.cd) && j.atributo ? '' : 'Sem CD para o teste';
  };
  /** Ação do pedido, lida de quem atacou: o dano dos ataques só é rolado depois do acerto. */
  const acaoDoAtaque = (j) => { const origem = j.total !== null && peca(j.origem); return origem && mesa.acoesDe(origem).find((a) => a.nome === j.nome && a.bonus !== null); };
  /** O número já apareceu no chat quando quem rolou não está oculto. */
  const numeroPublico = (j) => { const origem = peca(j.origem); return Boolean(((j.dano !== null || acaoDoAtaque(j)?.expressao) && origem && !origem.oculta) || (j.impactos.length && j.impactos.every((i) => peca(i.alvo) && mesa.vidaPublica(peca(i.alvo))))); };
  /** Resolve tudo que dá para decidir pelos números; o resto vira cartão. */
  function processar() {
    todosPedidos().filter((j) => !tentadas.has(j.id) && !falta(j)).forEach((j) => {
      tentadas.add(j.id);
      const resultados = {};
      for (const { alvo } of j.impactos) {
        const p = peca(alvo);
        if (!p || j.golpe === 'cura') continue;
        if (j.total !== null) resultados[alvo] = resultadoProvavel(j, mesa.defesaDe(p));
        else {
          const total = mesa.resistir(p, j.atributo);
          if (total === null) return atualizarTela(); // sem ficha nem monstro: fica para o mestre
          resultados[alvo] = resultadoDoTeste(total, j.cd, j.metade);
        }
      }
      resolver(j, { resultados, quanto: j.dano, mostrar: numeroPublico(j) }, true, true);
    });
  }
  const pedidos = () => todosPedidos().filter((j) => tentadas.has(j.id) ? !resolvendo.has(j.id) : falta(j));
  const resolvendo = new Set();
  const esperando = () => !mestre && recebidas.find((j) => j.estado === 'pedido' && j.dono === usuario.uid);
  /** Tira o pedido da lista. Devolve se era desta tela: outra aba do mestre pode ter resolvido antes. */
  async function tomar(j) {
    if (!j.dono) { largar(j); return true; }
    const meu = await tentar(() => nuvem.tomarJogada(mapa.cena().id, j.dono, j.id), 'A ação não foi resolvida.');
    if (meu) recebidas = recebidas.filter((r) => r.id !== j.id);
    return Boolean(meu);
  }
  function largar(j) {
    minhas = minhas.filter((m) => m !== j);
    recebidas = recebidas.filter((r) => r.id !== j.id);
    if (j.dono) tentar(() => nuvem.apagarJogada(mapa.cena().id, j.dono), 'O pedido não saiu da lista.');
    atualizarTela();
  }
  function animar(jogada) {
    if (!nova(jogada.id) || !mapa.cena()) return;
    const alvo = (jogada.ponto && emPixels(jogada.ponto)) ?? jogada.impactos.map((i) => lugar(i.alvo)).find(Boolean);
    if (!alvo) return; // nada disto aparece para esta pessoa
    ativas.push({ jogada, inicio: performance.now() });
    pedirQuadro();
  }
  /** quanto null manda rolar o dano, se algum alvo foi atingido. */
  async function resolver(j, { resultados, quanto, mostrar }, mudarVida, sozinha = false) {
    resolvendo.add(j.id);
    const cena = mapa.cena().id;
    const meu = await tomar(j);
    resolvendo.delete(j.id);
    if (!meu || mapa.cena()?.id !== cena) return atualizarTela();
    const cura = j.golpe === 'cura';
    const atingidos = j.impactos.filter((i) => peca(i.alvo)).map((i) => resultados[i.alvo]).filter((r) => r && !SEM_DANO.includes(r));
    const acao = mudarVida && quanto === null && atingidos.length && acaoDoAtaque(j);
    const total = (acao ? mesa.rolarDano(peca(j.origem), acao, atingidos.includes('critico')) : quanto) ?? 0;
    const impactos = j.impactos.filter((i) => peca(i.alvo)).map(({ alvo }) => {
      const resultado = cura ? 'acerto' : resultados[alvo];
      const numero = mudarVida ? numeroDo(resultado, total, cura, mesa.vidaDe(peca(alvo))) : 0;
      return { alvo, resultado, ...(numero && { numero }) };
    });
    const feita = { id: j.id, estado: 'feita', origem: j.origem, nome: j.nome, golpe: j.golpe, ponto: j.ponto, semente: j.semente, impactos };
    const publica = paraMesa(feita, mapa.pecas(), () => mostrar);
    animar(feita);
    const voltas = impactos.filter((i) => i.numero).map((i) => {
      const p = peca(i.alvo);
      const antes = mesa.vidaDe(p)?.pv;
      mesa.aplicarPv(p, i.numero);
      return () => { const atual = peca(i.alvo); const agora = atual && mesa.vidaDe(atual)?.pv; if (Number.isFinite(antes) && Number.isFinite(agora) && antes !== agora) mesa.aplicarPv(atual, antes - agora); };
    });
    if (sozinha) contar(feita, voltas, j.total === null);
    atualizarTela();
    if (publica) tentar(() => nuvem.publicarJogada(mapa.cena().id, publica), 'A mesa não viu esta ação.');
  }
  /** Diz ao mestre o que aconteceu e deixa desfazer os PV por alguns segundos. */
  function contar({ origem, nome, golpe, impactos }, voltas, teste) {
    const partes = impactos.map(({ alvo, resultado, numero }) => `${peca(alvo)?.nome}: ${golpe === 'cura' ? `+${numero ?? 0} PV` : `${teste && resultado === 'acerto' ? 'falhou na resistência' : RESULTADOS[resultado].replace(' (metade)', '').toLowerCase()}${numero ? `, −${-numero} PV` : ''}`}`);
    const esta = { texto: `${peca(origem)?.nome ?? 'Alguém'}, ${nome}. ${partes.join('; ') || 'Ninguém na área'}.`, desfazer: voltas.length ? () => voltas.forEach((v) => v()) : null };
    ultima = esta;
    setTimeout(() => { if (ultima === esta) { ultima = null; atualizarTela(); } }, DESFAZER);
  }
  function cartao(j) {
    const cura = j.golpe === 'cura';
    const alvos = j.impactos.map((i) => peca(i.alvo)).filter(Boolean);
    const escolha = {
      resultados: Object.fromEntries(alvos.map((p) => [p.id, resultadoProvavel(j, mesa.defesaDe(p))])),
      quanto: j.dano,
      mostrar: numeroPublico(j),
    };
    const origem = peca(j.origem);
    const linha = (p) => {
      const ca = mesa.defesaDe(p);
      const nome = h('strong', {}, p.nome, p.oculta && h('small', {}, ' oculta'), !cura && Number.isFinite(ca) && h('small', {}, ` CA ${ca}`));
      if (cura) return h('li', {}, nome);
      return h('li', {}, nome, h('div', { class: 'resultados', role: 'group', 'aria-label': `Resultado em ${p.nome}` }, Object.entries(RESULTADOS).filter(([id]) => !['resistiu', 'ileso'].includes(id) || j.total === null).map(([id, rotulo]) =>
        h('button', { type: 'button', 'aria-pressed': () => String(escolha.resultados[p.id] === id), onclick: () => { escolha.resultados[p.id] = id; atualizarTela(); } }, rotulo))));
    };
    return h(
      'li',
      { class: 'cartao-jogada' },
      h('header', {}, h('strong', {}, `${origem?.nome ?? 'Alguém'}: ${j.nome}`), h('button', { type: 'button', class: 'apagar', 'aria-label': `Dispensar ${j.nome}`, onclick: () => largar(j) }, '×')),
      h('p', { class: 'dica' }, () => [falta(j), j.total !== null && `${j.total} para acertar${j.natural === 20 ? ' (20 natural)' : j.natural === 1 ? ' (1 natural)' : ''}`].filter(Boolean).join('. ')),
      alvos.length ? h('ul', {}, alvos.map(linha)) : h('p', { class: 'dica' }, 'Ninguém na área.'),
      h(
        'div',
        { class: 'linha' },
        alvos.length > 0 && h('label', { class: 'campo' }, h('span', {}, cura ? 'Cura' : 'Dano'), h('input', { type: 'number', min: 0, max: 9999, value: escolha.quanto ?? '', placeholder: acaoDoAtaque(j)?.expressao || '0', title: 'Vazio, o dano é rolado quando você aplicar um acerto', oninput: (e) => (escolha.quanto = e.target.value === '' ? null : Math.max(0, Math.trunc(Number(e.target.value) || 0))) })),
        alvos.length > 0 && h('label', { class: 'marcar' }, h('span', {}, 'Número visível à mesa'), h('input', { type: 'checkbox', checked: escolha.mostrar, onchange: (e) => (escolha.mostrar = e.target.checked) })),
      ),
      h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', onclick: () => resolver(j, escolha, true) }, 'Aplicar'), h('button', { type: 'button', class: 'secundario', title: 'Mostra o golpe sem mudar os PV', onclick: () => resolver(j, escolha, false) }, 'Só animar')),
    );
  }

  // ---------- tela
  const painel = () => [
    h(
      'div',
      { class: 'mira flutuante', role: 'status', hidden: () => !mira && !esperando() },
      h('span', {}, () => (mira ? textoDaMira() : esperando() ? `Esperando o mestre resolver ${esperando().nome}.` : '')),
      h('button', { type: 'button', class: 'secundario', onclick: () => (mira ? cancelar() : largar(esperando())) }, 'Cancelar'),
    ),
    mestre && h('div', { class: 'mira flutuante', role: 'status', hidden: () => !ultima || Boolean(mira) }, h('span', {}, () => ultima?.texto), h('button', { type: 'button', class: 'secundario', hidden: () => !ultima?.desfazer, onclick: () => { const { desfazer } = ultima; ultima = null; desfazer(); atualizarTela(); } }, 'Desfazer')),
    mestre && bloco(() => pedidos().map((j) => j.id), () => pedidos().length > 0 && h('ul', { 'aria-label': 'Ações para resolver' }, pedidos().map(cartao)), { class: 'pedidos flutuante' }),
  ];
  /** Botões do que a peça pode fazer; os nove primeiros atendem às teclas de 1 a 9. */
  const botoes = (p) => {
    const acoes = mesa.acoesDe(p);
    return h('div', { class: 'acoes-peca', role: 'group', 'aria-label': `Ações de ${p.nome}` }, acoes.map((a, i) =>
      h('button', { type: 'button', class: 'rolar', 'aria-pressed': () => String(mira?.acao.nome === a.nome && mira.origem === p.id), onclick: () => mirar(peca(p.id), a) }, i < 9 && h('kbd', { 'aria-hidden': 'true' }, String(i + 1)), a.nome, a.expressao && h('small', {}, a.expressao))));
  };

  return {
    canvas,
    painel,
    botoes,
    pedirQuadro,
    processar,
    mirar,
    apontar,
    confirmar,
    cancelar,
    mirando: () => Boolean(mira),
    tracarRota: (pontos) => { rota = pontos; pedirQuadro(); },
    /** Começa a acompanhar um mapa; devolve a função que para. */
    acompanhar(cena) {
      entrou = Date.now();
      recebidas = [];
      minhas = [];
      ativas = [];
      mira = rota = null;
      let primeira = true;
      pedirQuadro();
      return nuvem.observarJogadas(cena, (lista) => {
        recebidas = lista.filter((j) => Object.hasOwn(GOLPES, j.golpe) && Array.isArray(j.impactos));
        recebidas.filter((j) => j.estado === 'feita').forEach((j) => {
          // o que aconteceu antes de a pessoa chegar já está nos PV e nas posições
          if (primeira || j.quando < entrou - 3000 || Date.now() - j.quando > VELHA) nova(j.id);
          else animar(j);
        });
        primeira = false;
        processar();
        atualizarTela();
      }, falhou);
    },
    fechar: () => cancelAnimationFrame(quadro),
  };
}
