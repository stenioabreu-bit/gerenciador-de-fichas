// O que o mestre monta sobre o mapa: lampiões, telhados, paredes, portas, visão dos jogadores e eventos.
// Os objetos ficam no documento do mapa, que a mesa lê; os eventos, num lugar que só o mestre lê (ver roteiro.js).
// A visão esconde na tela o que o personagem não vê. Quem abre as ferramentas do navegador ainda acha as peças não ocultas:
// segredo de verdade é peça marcada como oculta.
import { CLIMAS, lerHora } from './ambiente.js';
import * as nuvem from './nuvem.js';
import { PASSOS, eventosQueDisparam, executar, mudaMapa, passosValidos, sinoDoCais } from './roteiro.js';
import { abafar, tocarSino } from './som.js';
import { atualizarTela, aviso, bloco, campo, h, tentar } from './tela.js';
import { ateParede, bloqueiaLuz, bloqueiaPasso, atravessa, dentroDoPoligono, noRetangulo, pecaAVista, poligonoDeVisao, retangulo, segmento } from './visao.js';

const FERRAMENTAS = { lampiao: ['Lampião', 'toque onde ele fica'], telhado: ['Telhado', 'arraste para cobrir uma área da chuva'], parede: ['Parede', 'arraste de ponta a ponta'], porta: ['Porta', 'arraste de ponta a ponta'], janela: ['Janela', 'arraste de ponta a ponta'], apagar: ['Apagar', 'toque num objeto'] };
const DE_LINHA = ['parede', 'porta', 'janela'];
const RAIO_LAMPIAO = 4; // casas
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, atributos, ...filhos) => { const el = document.createElementNS(SVG, tag); Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v)); el.append(...filhos); return el; };
const centroDe = (p) => ({ x: p.x + p.tamanho / 2, y: p.y + p.tamanho / 2 });
export const semFlashes = () => localStorage.getItem('flashes') === 'nao';

/** ajustar(mudancas) grava no mapa; mudarHora(minutos) e mudarPeca(peca, mudancas), na mesa. */
export function criarCenario({ mestre, usuario, semMovimento, cena, pecas, podeMover, ajustar, mudarHora, mudarPeca }) {
  const luz = h('canvas', { class: 'luz' });
  const nevoa = h('canvas', { class: 'nevoa', hidden: true });
  const desenho = svg('svg', { class: 'objetos', 'aria-hidden': 'true' });
  const clarao = h('div', { class: 'clarao', 'aria-hidden': 'true' });
  const titulo = h('p', { class: 'titulo-cena', role: 'status', hidden: true });
  let ferramenta = null; // {tipo, evento, de, ate}
  let prova = null; // {clima, hora, apagadas}: o que um ensaio mudou só nesta tela
  let eventos = [];
  let antes = new Map(); // onde as peças dos jogadores estavam
  let parar = null; // cancela o evento em andamento
  let espera;

  const objetos = () => ({ luzes: [], telhados: [], paredes: [], ...cena()?.objetos });
  const mudarObjetos = (mudancas) => ajustar({ objetos: { ...objetos(), ...mudancas } });
  const emMapa = (x, y) => { const { grade } = cena(); return [grade.x + x * grade.tamanho, grade.y + y * grade.tamanho]; };
  const limites = () => { const { grade: g, largura, altura } = cena(); return { x1: -g.x / g.tamanho, y1: -g.y / g.tamanho, x2: (largura - g.x) / g.tamanho, y2: (altura - g.y) / g.tamanho }; };

  // ---------- luz
  /** Ajusta a tela ao mapa, menor que ele, e devolve o contexto já em casas da grade. */
  function preparar(canvas, maximo) {
    const { largura, altura, grade } = cena();
    const escala = Math.min(1, maximo / Math.max(largura, altura));
    const [w, a] = [Math.round(largura * escala), Math.round(altura * escala)];
    if (canvas.width !== w || canvas.height !== a) Object.assign(canvas, { width: w, height: a });
    const c = canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, a);
    c.setTransform(grade.tamanho * escala, 0, 0, grade.tamanho * escala, grade.x * escala, grade.y * escala);
    return c;
  }
  const contorno = (c, pontos) => { c.beginPath(); pontos.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); };
  let luzPintada = '';
  function pintarLuz(cor) {
    if (!cena()) return;
    const { luzes, paredes } = objetos();
    const acesas = prova?.apagadas ? [] : luzes.filter((l) => !l.apagada);
    const chave = JSON.stringify([cena().id, cena().grade, cor, acesas, acesas.length && paredes]);
    if (chave === luzPintada) return;
    luzPintada = chave;
    const c = preparar(luz, 900);
    const { x1, y1, x2, y2 } = limites();
    c.fillStyle = `rgb(${cor})`;
    c.fillRect(x1, y1, x2 - x1, y2 - y1);
    const barreiras = paredes.filter(bloqueiaLuz);
    for (const l of acesas) {
      c.save();
      contorno(c, poligonoDeVisao(l, barreiras, limites()));
      c.clip();
      const tinta = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.raio);
      tinta.addColorStop(0, 'rgb(255 236 200)');
      tinta.addColorStop(0.45, 'rgb(255 214 150 / 0.7)');
      tinta.addColorStop(1, 'rgb(255 190 110 / 0)');
      c.fillStyle = tinta;
      c.fillRect(l.x - l.raio, l.y - l.raio, l.raio * 2, l.raio * 2);
      c.restore();
    }
  }

  // ---------- visão dos jogadores
  let poligonos = null; // null = vê tudo
  let visaoPintada = '';
  const lembrado = new Map(); // id do mapa -> {grade, n}: n desenha na tela com o terreno já visto
  function calcularVisao() {
    const c = cena();
    const ligada = !mestre && Boolean(c?.visao);
    nevoa.hidden = !ligada;
    if (!ligada) {
      poligonos = null;
      visaoPintada = '';
      return;
    }
    const olhos = pecas().filter(podeMover).map(centroDe);
    const barreiras = objetos().paredes.filter(bloqueiaLuz);
    const chave = JSON.stringify([c.id, c.grade, olhos, barreiras]);
    if (chave === visaoPintada) return;
    visaoPintada = chave;
    poligonos = olhos.map((o) => poligonoDeVisao(o, barreiras, limites()));
    const gradeAtual = JSON.stringify(c.grade);
    if (lembrado.get(c.id)?.grade !== gradeAtual) lembrado.set(c.id, { grade: gradeAtual, n: preparar(document.createElement('canvas'), 1400) });
    const { n } = lembrado.get(c.id);
    n.fillStyle = '#000';
    poligonos.forEach((p) => { contorno(n, p); n.fill(); });
    const t = preparar(nevoa, 1400);
    t.save();
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.fillStyle = '#050a08';
    t.fillRect(0, 0, nevoa.width, nevoa.height);
    t.globalCompositeOperation = 'destination-out';
    t.globalAlpha = 0.4; // o que já foi visto fica escuro, mas reconhecível
    t.drawImage(n.canvas, 0, 0);
    t.restore();
    t.globalCompositeOperation = 'destination-out';
    poligonos.forEach((p) => { contorno(t, p); t.fill(); });
  }
  const veemPonto = (ponto) => !poligonos || poligonos.some((p) => dentroDoPoligono(ponto, p));
  const veem = (p) => !poligonos || podeMover(p) || pecaAVista(p, poligonos);

  // ---------- objetos no mapa
  const linha = (classe, { x1, y1, x2, y2 }, extra = {}) => { const [a, b] = emMapa(x1, y1); const [c, d] = emMapa(x2, y2); return svg('line', { class: classe, x1: a, y1: b, x2: c, y2: d, ...extra }); };
  const caixa = (classe, r, texto = '') => { const [x, y] = emMapa(r.x, r.y); const t = cena().grade.tamanho; const rotulo = svg('text', { x: x + 6, y: y + t * 0.4, 'font-size': t * 0.32 }); rotulo.textContent = texto; return svg('g', { class: classe }, svg('rect', { x, y, width: r.l * t, height: r.a * t }), rotulo); };
  let objetosDesenhados = '';
  function desenharObjetos() {
    if (!cena()) return;
    const { luzes, telhados, paredes } = objetos();
    const chave = JSON.stringify([cena().id, cena().grade, luzes, telhados, paredes, mestre && eventos.map((e) => [e.nome, e.regiao]), ferramenta]);
    if (chave === objetosDesenhados) return;
    objetosDesenhados = chave;
    const t = cena().grade.tamanho;
    desenho.setAttribute('viewBox', `0 0 ${cena().largura} ${cena().altura}`);
    const portas = paredes.filter((p) => p.tipo === 'porta').map((p) => linha(`porta ${p.aberta ? 'aberta' : ''}`, p, { 'data-id': p.id }));
    const doMestre = mestre ? [
      ...telhados.map((r) => caixa('telhado', r)),
      ...eventos.filter((e) => e.regiao).map((e) => caixa('regiao', e.regiao, e.nome)),
      ...paredes.filter((p) => p.tipo !== 'porta').map((p) => linha(p.tipo, p)),
      ...luzes.map((l) => { const [cx, cy] = emMapa(l.x, l.y); return svg('circle', { class: `lampiao ${l.apagada ? 'apagado' : ''}`, cx, cy, r: t * 0.16 }); }),
    ] : [];
    const novo = formaNova();
    desenho.replaceChildren(...doMestre, ...portas, ...(novo ? [DE_LINHA.includes(ferramenta.tipo) ? linha('nova', novo) : caixa('nova', novo)] : []));
  }
  const formaNova = () => (ferramenta?.de && ferramenta.ate ? (DE_LINHA.includes(ferramenta.tipo) ? segmento : ['telhado', 'regiao'].includes(ferramenta.tipo) ? retangulo : () => null)(ferramenta.de, ferramenta.ate) : null);
  function usar(tipo, evento) {
    ferramenta = ferramenta?.tipo === tipo && !evento ? null : tipo && { tipo, evento };
    atualizarTela();
  }
  function levar(ponto) {
    ferramenta.de ??= ponto;
    ferramenta.ate = ponto;
    desenharObjetos();
  }
  function terminar(vale) {
    const { tipo, evento, ate } = ferramenta;
    const forma = formaNova();
    ferramenta = { tipo, evento };
    const { luzes, telhados, paredes } = objetos();
    const id = crypto.randomUUID();
    if (vale && tipo === 'lampiao') mudarObjetos({ luzes: [...luzes, { id, x: ate.x, y: ate.y, raio: RAIO_LAMPIAO }] });
    else if (vale && tipo === 'apagar') apagarEm(ate);
    else if (vale && forma && tipo === 'telhado') mudarObjetos({ telhados: [...telhados, { id, ...forma }] });
    else if (vale && forma && tipo === 'regiao') {
      ferramenta = null;
      mudarEvento(evento, { regiao: forma });
    } else if (vale && forma) mudarObjetos({ paredes: [...paredes, { id, ...forma, tipo, ...(tipo === 'porta' && { aberta: false }) }] });
    atualizarTela();
  }
  function apagarEm(ponto) {
    const { luzes, telhados, paredes } = objetos();
    const tirar = (lista, alvo) => lista.filter((x) => x !== alvo);
    const lampiao = luzes.find((l) => Math.hypot(l.x - ponto.x, l.y - ponto.y) < 0.5);
    const parede = paredes.find((p) => ateParede(ponto, p) < 0.3);
    const telhado = telhados.find((r) => noRetangulo(ponto, r));
    if (lampiao) mudarObjetos({ luzes: tirar(luzes, lampiao) });
    else if (parede) mudarObjetos({ paredes: tirar(paredes, parede) });
    else if (telhado) mudarObjetos({ telhados: tirar(telhados, telhado) });
  }
  const abrirPorta = (id) => mudarObjetos({ paredes: objetos().paredes.map((p) => (p.id === id ? { ...p, aberta: !p.aberta } : p)) });

  // ---------- eventos
  const falhou = (erro) => { console.error(erro); aviso('Os eventos do mapa não carregaram. O mestre precisa publicar as regras novas do Firestore.', true); };
  function mudarEventos(novos) {
    eventos = novos;
    atualizarTela();
    const { id } = cena();
    clearTimeout(espera);
    espera = setTimeout(() => tentar(() => nuvem.salvarRoteiro(id, novos), 'Os eventos não foram salvos.'), 400);
  }
  const mudarEvento = (id, mudancas) => mudarEventos(eventos.map((e) => (e.id === id ? { ...e, ...mudancas } : e)));

  let sumir;
  function escrever(texto, classe) {
    titulo.textContent = texto;
    titulo.className = `titulo-cena ${classe}`;
    titulo.hidden = false;
    clearTimeout(sumir);
    sumir = setTimeout(() => (titulo.hidden = true), 3500);
  }
  /** Passo que passa e não deixa marca no mapa: roda na tela de cada um. */
  function sentir({ tipo, valor }) {
    if (tipo === 'abafar') abafar('evento', 0.25);
    else if (tipo === 'restaurar') abafar('evento', 1);
    else if (tipo === 'sino') tocarSino();
    else if (tipo === 'clarao' && !semMovimento.matches && !semFlashes()) clarao.animate({ opacity: [0, 0.45, 0.15, 0] }, { duration: 900, easing: 'ease-out' });
    else if (tipo === 'titulo' || tipo === 'legenda') escrever(valor, tipo);
  }
  function provar({ tipo, valor }) {
    prova ??= {};
    if (tipo === 'apagar' || tipo === 'acender') prova.apagadas = tipo === 'apagar';
    else if (tipo === 'clima') prova.clima = valor;
    else if (tipo === 'hora') prova.hora = lerHora(valor);
    else aviso(`Ensaio: ${pecas().find((p) => p.id === valor)?.nome ?? 'a peça'} apareceria agora.`);
    atualizarTela();
  }
  function mudar({ tipo, valor }, emAndamento) {
    if (tipo === 'clima') ajustar({ clima: valor });
    else if (tipo === 'hora') mudarHora(lerHora(valor));
    else if (tipo === 'revelar') { const p = pecas().find((x) => x.id === valor); if (p) mudarPeca(p, { oculta: false }); }
    else objetos().luzes.forEach((l, i) => setTimeout(() => emAndamento() && mudarObjetos({ luzes: objetos().luzes.map((x) => (x.id === l.id ? { ...x, apagada: tipo === 'apagar' } : x)) }), i * 250));
  }
  /** Roda passos nesta tela. Cada vez nova encerra a anterior. */
  function tocar(passos, fazer) {
    parar?.();
    const este = executar(passos, (p) => fazer(p, () => parar === este), () => {
      parar = null;
      prova = null;
      abafar('evento', 1);
      titulo.hidden = true;
      atualizarTela();
    });
    parar = este;
    atualizarTela();
  }
  function disparar(evento, ensaio = false) {
    const passos = passosValidos(evento.passos, pecas());
    if (!passos.length) return aviso('Este evento ainda não tem nenhuma ação completa.', true);
    if (!ensaio) {
      mudarEvento(evento.id, { feito: true });
      const daMesa = evento.para === 'todos' ? passos.filter((p) => !mudaMapa(p)) : [];
      if (daMesa.length) tentar(() => nuvem.publicarAoVivo(cena().id, { id: crypto.randomUUID(), estado: 'tocar', passos: daMesa }), 'A mesa não viu o evento.');
    }
    tocar(passos, (p, emAndamento) => (!mudaMapa(p) ? sentir(p) : ensaio ? provar(p) : mudar(p, emAndamento)));
  }
  function interromper() {
    parar?.();
    tentar(() => nuvem.publicarAoVivo(cena().id, { id: crypto.randomUUID(), estado: 'parar', passos: [] }), 'O evento não parou para a mesa.');
  }
  /** Chame quando as peças mudam: o mestre vê quem entrou nas regiões. */
  function vigiar() {
    if (!mestre || !cena()) return;
    const agora = pecas().filter((p) => p.dono !== usuario.uid).map((p) => ({ id: p.id, centro: centroDe(p) }));
    const [primeiro] = eventosQueDisparam(eventos, antes, agora);
    antes = new Map(agora.map((p) => [p.id, p.centro]));
    if (primeiro) disparar(primeiro);
  }
  function acompanhar(id) {
    antes = new Map();
    eventos = [];
    ferramenta = null;
    luzPintada = visaoPintada = objetosDesenhados = '';
    desenho.replaceChildren();
    let primeira = true;
    let ultimo;
    const paradas = [
      mestre
        ? nuvem.observarRoteiro(id, (lista) => { eventos = lista; atualizarTela(); }, falhou)
        : nuvem.observarAoVivo(id, (e) => {
            // o que já estava acontecendo quando a pessoa chegou não recomeça
            const velho = primeira || !e || e.id === ultimo;
            primeira = false;
            ultimo = e?.id;
            if (velho) return;
            if (e.estado === 'parar') parar?.();
            else tocar(passosValidos(e.passos ?? [], []).filter((p) => !mudaMapa(p)), sentir);
          }, falhou),
    ];
    return () => {
      parar?.();
      paradas.forEach((f) => f());
    };
  }

  // ---------- painel do mestre
  const secaoObjetos = () =>
    h(
      'section',
      {},
      h('h3', {}, 'Luz e paredes'),
      h('div', { class: 'ferramentas' }, Object.entries(FERRAMENTAS).map(([tipo, [nome]]) => h('button', { type: 'button', class: 'secundario', 'aria-pressed': () => String(ferramenta?.tipo === tipo), onclick: () => usar(tipo) }, nome))),
      h('p', { class: 'dica' }, 'Toque numa porta do mapa para abrir ou fechar.'),
      campo({ rotulo: 'Jogadores só veem o que o personagem vê', tipo: 'checkbox', ler: () => cena()?.visao, gravar: (visao) => ajustar({ visao }) }),
    );
  function linhaDoPasso(evento, i) {
    const atual = () => eventos.find((e) => e.id === evento.id)?.passos[i] ?? {};
    const mudarPasso = (m) => mudarEvento(evento.id, { passos: eventos.find((e) => e.id === evento.id).passos.map((p, k) => (k === i ? { ...p, ...m } : p)) });
    const valor = PASSOS[evento.passos[i].tipo]?.[1];
    const ler = () => atual().valor ?? '';
    const gravar = (v) => mudarPasso({ valor: v });
    const nome = `Ação ${i + 1} de ${evento.nome}`;
    return h(
      'li',
      {},
      campo({ tipo: 'number', min: 0, max: 120, step: 'any', title: 'Segundos desde o começo', 'aria-label': `${nome}: segundos`, aoSair: true, ler: () => atual().em, gravar: (v) => mudarPasso({ em: Math.max(0, Number(v) || 0) }) }),
      campo({ tipo: 'select', 'aria-label': nome, opcoes: Object.entries(PASSOS).map(([id, [rotulo]]) => [id, rotulo]), ler: () => atual().tipo, gravar: (tipo) => mudarPasso({ tipo, valor: '' }) }),
      h('button', { type: 'button', class: 'apagar', 'aria-label': `Tirar ${nome}`, onclick: () => mudarEvento(evento.id, { passos: eventos.find((e) => e.id === evento.id).passos.filter((_, k) => k !== i) }) }, '×'),
      valor === 'clima' && campo({ tipo: 'select', 'aria-label': 'Clima', opcoes: [['', 'Tempo aberto'], ...Object.entries(CLIMAS).map(([id, c]) => [id, c.nome])], ler, gravar }),
      valor === 'peca' && campo({ tipo: 'select', 'aria-label': 'Peça', opcoes: [['', 'Escolha a peça'], ...pecas().filter((p) => p.oculta || p.id === ler()).map((p) => [p.id, p.nome])], ler, gravar }),
      valor === 'hora' && campo({ 'aria-label': 'Hora', placeholder: '18:30', maxLength: 5, aoSair: true, ler, gravar }),
      valor === 'texto' && campo({ 'aria-label': 'Texto', placeholder: 'Texto na tela', maxLength: 120, aoSair: true, ler, gravar }),
    );
  }
  const secaoEventos = () =>
    h(
      'section',
      { class: 'eventos' },
      h('header', {}, h('h3', {}, 'Eventos'), h('button', { type: 'button', class: 'principal', hidden: () => !parar, onclick: interromper }, 'Parar')),
      h('p', { class: 'dica' }, 'Começam quando o token de um jogador entra na região, com este mapa aberto aqui, ou pelo botão.'),
      bloco(
        () => eventos.map((e) => [e.id, e.passos.map((p) => p.tipo), pecas().filter((p) => p.oculta).map((p) => p.nome)]),
        () => h('ul', {}, eventos.map((evento) => {
          const atual = () => eventos.find((e) => e.id === evento.id) ?? evento;
          return h(
            'li',
            { class: 'evento' },
            campo({ rotulo: 'Nome', maxLength: 80, ler: () => atual().nome, gravar: (nome) => mudarEvento(evento.id, { nome }) }),
            campo({ rotulo: 'Quem vê', tipo: 'select', opcoes: [['todos', 'A mesa inteira'], ['mestre', 'Só o mestre']], ler: () => atual().para, gravar: (para) => mudarEvento(evento.id, { para }) }),
            h('button', { type: 'button', class: 'secundario', onclick: () => usar('regiao', evento.id) }, () => (atual().regiao ? 'Redesenhar região' : 'Desenhar região')),
            h('ol', {}, evento.passos.map((_, i) => linhaDoPasso(evento, i))),
            h('button', { type: 'button', class: 'link', onclick: () => mudarEvento(evento.id, { passos: [...atual().passos, { tipo: 'legenda', em: (atual().passos.at(-1)?.em ?? -1) + 1, valor: '' }] }) }, 'Adicionar ação'),
            h(
              'div',
              { class: 'acoes' },
              h('button', { type: 'button', class: 'secundario', title: 'Só nesta tela, sem gravar nada', onclick: () => disparar(atual(), true) }, 'Ensaiar'),
              h('button', { type: 'button', class: 'principal', hidden: () => atual().feito, onclick: () => disparar(atual()) }, 'Disparar'),
              h('button', { type: 'button', class: 'principal', hidden: () => !atual().feito, title: 'Já aconteceu. Deixa acontecer de novo', onclick: () => mudarEvento(evento.id, { feito: false }) }, 'Rearmar'),
              h('button', { type: 'button', class: 'secundario', onclick: () => confirm(`Apagar o evento ${atual().nome}?`) && mudarEventos(eventos.filter((e) => e.id !== evento.id)) }, 'Apagar'),
            ),
          );
        })),
      ),
      h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'secundario', onclick: () => mudarEventos([...eventos, { ...sinoDoCais(), nome: 'Novo evento', passos: [] }]) }, 'Novo evento'), h('button', { type: 'button', class: 'secundario', onclick: () => mudarEventos([...eventos, sinoDoCais()]) }, 'Exemplo: O sino do cais')),
    );
  const avisoFerramenta = () =>
    mestre && h('div', { class: 'mira flutuante', role: 'status', hidden: () => !ferramenta }, h('span', {}, () => { const [nome, dica] = FERRAMENTAS[ferramenta?.tipo] ?? ['Região', 'arraste sobre a área do evento']; return `${nome}: ${dica}.`; }), h('button', { type: 'button', class: 'secundario', onclick: () => usar(null) }, 'Concluir'));

  return {
    luz, nevoa, desenho, clarao, titulo,
    pintarLuz, calcularVisao, desenharObjetos, veem, veemPonto, vigiar, acompanhar, abrirPorta,
    climaVisto: () => prova?.clima ?? cena()?.clima,
    horaVista: () => prova?.hora ?? null,
    telhados: () => objetos().telhados,
    /** Se o jogador pode andar por estes pontos, em casas; o mestre anda por onde quiser. */
    caminhoLivre: (pontos) => mestre || !atravessa(pontos, objetos().paredes.filter(bloqueiaPasso)),
    ferramenta: () => ferramenta?.tipo ?? null,
    largarFerramenta: () => { const tinha = Boolean(ferramenta); if (tinha) usar(null); return tinha; },
    levar, terminar, secaoObjetos, secaoEventos, avisoFerramenta,
  };
}
