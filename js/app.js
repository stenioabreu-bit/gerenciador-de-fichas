// Ponto de entrada: login, lista de fichas, mesa e gravação automática.
import { acoesDaFicha } from './acoes.js';
import { conectar, criarChat, rolarD20, rolarExpressao, rolarTeste } from './chat.js';
import { importarPdf } from './janela-pdf.js';
import { resumo, rolagensDosTextos, telaFicha, textosDaFicha } from './ficha.js';
import * as nuvem from './nuvem.js';
import { abertas, quantos } from './pendencias.js';
import { alterarPv, calcular, normalizarFicha, rolagensDaFicha } from './regras.js';
import { abrirTabletop } from './tabletop.js';
import { atualizarTela, aviso, bloco, h, janela, montar, tentar } from './tela.js';

const LIVRO_VAZIO = { classes: [], racas: [], magias: [], antecedentes: [], talentos: [], armas: [] };
const app = document.getElementById('app');
const topo = document.getElementById('topo');

let sessao = { estado: 'carregando' };
let livro = LIVRO_VAZIO;
let fichas = null;
let homebrew = [];
let aberta = null; // ficha na tela, sozinha ou por cima do tabletop
let tabletop = null;
let parar = [];

document.body.append(...criarChat());

// ---------- sessão
const verificar = nuvem.observarSessao(async (nova) => {
  sessao = nova;
  parar.forEach((f) => f());
  parar = [];
  fichas = null;
  aberta = null;
  fecharTabletop();
  livro = LIVRO_VAZIO;
  if (sessao.estado === 'dentro') {
    const semChat = (erro) => tentar(() => Promise.reject(erro), 'O chat não carregou.');
    parar.push(conectar({ fala: quemFala, rola: () => abertaMinha()?.ficha.nome || quemFala(), rolagens: rolagensPorNome }, semChat));
    navegar();
    const lido = await tentar(nuvem.lerLivro, 'O conteúdo do livro não carregou.');
    if (sessao !== nova) return; // saiu ou trocou de conta enquanto carregava
    livro = lido ?? LIVRO_VAZIO;
    const falhou = (erro) => tentar(() => Promise.reject(erro), 'As fichas não carregaram.');
    parar.push(nuvem.observarFichas(receberFichas, falhou), nuvem.observarHomebrew((h) => (homebrew = h), falhou));
    if (tabletop) return;
  }
  desenhar();
});

// ---------- quem aparece no chat
/** Ficha da pessoa: a que está aberta ou, para o jogador, a única que ela tem. */
function minhaFicha() {
  const minhas = (fichas ?? []).filter((f) => f.dono === sessao.usuario.uid);
  return minhas.find((f) => f.id === aberta?.id) ?? (!sessao.mestre && minhas.length === 1 ? minhas[0] : null);
}
const podeEditar = ({ dono }) => sessao.mestre || dono === sessao.usuario.uid;
/** Ficha aberta, se for da pessoa: a de outro jogador é só leitura e não rola por ela. */
const abertaMinha = () => (aberta?.podeEditar ? aberta : null);
const quemFala = () => minhaFicha()?.dados.nome || sessao.usuario.nome.split(' ')[0];
/** {ficha, calc} pelo id, já com o que ainda não foi salvo; null se a pessoa não pode ver a ficha. */
function lerFicha(id) {
  if (aberta && aberta.id === id) return aberta;
  const registro = fichas?.find((f) => f.id === id);
  if (!registro) return null;
  const ficha = normalizarFicha(registro.dados);
  return { ficha, calc: calcular(ficha, livro) };
}
function rolagensPorNome() {
  const lida = abertaMinha() ?? lerFicha(minhaFicha()?.id);
  return lida ? [...rolagensDaFicha(lida.ficha, lida.calc), ...rolagensDosTextos({ ...lida, livro })] : [];
}

// ---------- fichas no tabletop
/** Rola pela ficha da peça e devolve o total. Sem ficha, o jogador usa a única que tem e o mestre rola um d20 puro. */
function rolarIniciativa(peca, secreta = peca.oculta, doMonstro = 0) {
  const lida = lerFicha(peca.ficha) ?? (sessao.mestre ? null : lerFicha(minhaFicha()?.id));
  return rolarTeste('Iniciativa', lida?.calc.mods.dex ?? doMonstro, { quem: lida?.ficha.nome || peca.nome, secreta });
}
/** O que a peça pode fazer no mapa, pela ficha dela. */
function acoesDe({ ficha: id }) {
  const lida = lerFicha(id);
  return lida ? acoesDaFicha(lida, textosDaFicha({ ...lida, livro })) : [];
}
const quemRola = (peca) => ({ quem: lerFicha(peca.ficha)?.ficha.nome || peca.nome, secreta: peca.oculta }); // de peça oculta, só quem rolou vê
/** Rola o ataque de uma ação ou, se ela não tem ataque, o dano ou a cura. Devolve {total, natural} ou {dano}. */
function rolarAcao(peca, acao) {
  const { nome, bonus, gif, desvantagem } = acao;
  return bonus === null ? { dano: rolarDano(peca, acao) } : rolarD20(`Ataque com ${nome}`, bonus, { ...quemRola(peca), gif, desvantagem });
}
/** Rola o dano ou a cura de uma ação e devolve o total, ou null se ela não tem dados. */
function rolarDano(peca, { nome, bonus, expressao, golpe, gif }, critico = false) {
  const dano = expressao && rolarExpressao(`${golpe === 'cura' ? 'Cura' : 'Dano'} de ${nome}`, expressao, { ...quemRola(peca), critico, ...(bonus === null && { gif }) });
  if (expressao && !dano) aviso(`Não entendi o dano "${expressao}" de ${nome}.`, true);
  return dano ? dano.total : null;
}
/** mudanca vem de lerPv(): dano, cura ou valor novo escrito na lista de combate. */
function mudarPv(id, { quanto, pv }) {
  const { ficha, calc } = lerFicha(id);
  const mudancas = quanto === undefined ? { pv: Math.min(pv, calc.pvMaximo) } : alterarPv(ficha, calc, quanto);
  if (aberta?.id === id) return aberta.aplicar(mudancas);
  tentar(() => Promise.all([nuvem.salvarFicha(id, mudancas), publicarVida(id, { ficha: { ...ficha, ...mudancas }, calc })]), 'Os PV não foram salvos.');
}
/** Deixa a mesa ver no mapa os PV desta ficha. */
function publicarVida(id, { ficha, calc } = lerFicha(id)) {
  const doMestre = sessao.mestre && fichas.find((f) => f.id === id)?.dono === sessao.usuario.uid;
  return nuvem.publicarVida(id, { pv: ficha.pv, maximo: calc.pvMaximo, temporario: ficha.pvTemporario, deJogador: !doMestre });
}
function abrirPorCima(id) {
  if (!fichas?.some((f) => f.id === id)) return aviso('O dono desta ficha não a deixou visível.');
  if (aberta?.id === id) return;
  gravarAgora();
  aberta = abrir(id);
  atualizarTela();
}
function fecharPorCima() {
  gravarAgora();
  aberta = null;
  atualizarTela();
}
const fichaPorCima = () =>
  bloco(
    () => aberta?.id ?? '',
    () => {
      if (!aberta) return null;
      const el = h(
        'aside',
        { class: 'ficha-por-cima', tabIndex: -1, 'aria-label': 'Ficha', onkeydown: (e) => e.key === 'Escape' && fecharPorCima() },
        h('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar a ficha', onclick: fecharPorCima }, '×'),
        telaFicha(aberta),
      );
      queueMicrotask(() => el.focus({ preventScroll: true }));
      return el;
    },
  );

const entrar = () => tentar(nuvem.entrar, 'Não deu para entrar.');
const TELAS = {
  carregando: () => h('p', { class: 'vazio' }, 'Carregando…'),
  fora: () => porta('Fichas da mesa', 'Entre com a conta Google que o mestre liberou.', ['Entrar com Google', entrar]),
  'sem-mesa': () => porta('Criar a mesa', 'Ninguém criou a mesa ainda. Quem criar vira o mestre e libera os jogadores.', ['Criar mesa como mestre', () => tentar(async () => { await nuvem.criarMesa(); await verificar(); }, 'Não deu para criar a mesa.')]),
  'sem-acesso': () => porta('Falta liberar seu acesso', `Peça ao mestre para liberar ${sessao.usuario.email} e tente de novo.`, ['Tentar de novo', verificar]),
  erro: () => porta('Não deu para abrir a mesa', sessao.erro?.code === 'permission-denied' ? 'O banco recusou o acesso. O mestre precisa publicar as regras do Firestore.' : 'Confira sua conexão e tente de novo.', ['Tentar de novo', verificar]),
  dentro: () => (tabletop ? [tabletop.tela(), fichaPorCima()] : aberta ? telaFicha(aberta) : telaInicial()),
};
const porta = (titulo, texto, [rotulo, acao]) => h('section', { class: 'porta' }, h('h1', {}, titulo), h('p', {}, texto), h('button', { type: 'button', class: 'principal', onclick: acao }, rotulo));

function desenhar() {
  topo.replaceChildren(
    ...[
      h('a', { href: '#', class: 'marca-app' }, 'Fichas da mesa'),
      sessao.estado === 'dentro' && h('a', { href: '#tabletop', class: 'secundario', 'aria-current': tabletop ? 'page' : null }, 'Tabletop'),
      sessao.mestre && h('button', { type: 'button', class: 'secundario', onclick: abrirMesa }, 'Mesa'),
      sessao.usuario && h('button', { type: 'button', class: 'secundario', onclick: () => { gravarAgora(); nuvem.sair(); } }, 'Sair', h('span', { class: 'quem' }, ` (${sessao.usuario.nome.split(' ')[0]})`)),
    ].filter(Boolean),
  );
  document.body.classList.toggle('no-tabletop', Boolean(tabletop));
  montar(app, TELAS[sessao.estado]);
}

function fecharTabletop() {
  tabletop?.fechar();
  tabletop = null;
}

// ---------- lista
function telaInicial() {
  const criar = (mudancas) => {
    const dados = normalizarFicha({ jogador: sessao.usuario.nome, pv: 8, ...mudancas });
    const { id, pronto } = nuvem.criarFicha(dados);
    fichas = [...(fichas ?? []), { id, dono: sessao.usuario.uid, donoNome: sessao.usuario.nome, dados }];
    tentar(() => pronto, 'A ficha não foi salva.');
    location.hash = id;
  };
  return [
    h('header', { class: 'lista-topo' }, h('h1', {}, sessao.mestre ? 'Fichas da mesa' : 'Suas fichas'), h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'secundario', onclick: () => importarPdf({ livro, homebrew, usar: criar }) }, 'Importar PDF'), h('button', { type: 'button', class: 'principal', onclick: () => criar() }, 'Nova ficha'))),
    sessao.mestre && livro === LIVRO_VAZIO && fichas ? h('p', { class: 'conferir' }, 'O conteúdo do livro ainda não foi enviado. Abra ', h('button', { type: 'button', class: 'link', onclick: abrirMesa }, 'Mesa'), ' e envie o arquivo livro.json.') : null,
    !fichas
      ? h('p', { class: 'vazio' }, 'Carregando as fichas…')
      : fichas.length
        ? h('ul', { class: 'fichas' }, fichas.map(({ id, dono, donoNome }) => {
            const { ficha, calc } = lerFicha(id);
            const faltam = livro === LIVRO_VAZIO || !podeEditar({ dono }) ? 0 : abertas(ficha, calc).length;
            return h('li', {}, h('a', { href: `#${id}` }, h('strong', {}, ficha.nome || 'Sem nome', faltam > 0 && h('small', { class: 'faltam' }, quantos(faltam, 'pendência', 'pendências'))), h('span', {}, resumo(calc, ficha)), h('span', {}, `${ficha.pv} de ${calc.pvMaximo} PV`), dono !== sessao.usuario.uid && h('span', { class: 'dono' }, donoNome)));
          }))
        : h('p', { class: 'vazio' }, 'Nenhuma ficha ainda. Crie a primeira para começar.'),
  ];
}

// ---------- mesa (só o mestre)
function abrirMesa() {
  janela('Mesa', () => {
    const membros = h('ul', { class: 'membros' });
    const email = h('input', { type: 'email', required: true, placeholder: 'jogador@gmail.com', 'aria-label': 'E-mail do jogador' });
    const parou = nuvem.observarMembros((lista) =>
      membros.replaceChildren(...(lista.length ? lista.map((m) => h('li', {}, m, h('button', { type: 'button', class: 'secundario', onclick: () => tentar(() => nuvem.removerMembro(m), 'Não deu para remover.') }, 'Remover'))) : [h('li', { class: 'vazio' }, 'Só você tem acesso por enquanto.')])),
    );
    parar.push(parou);
    setTimeout(() => membros.closest('dialog')?.addEventListener('close', parou));
    const enviar = async (e) => {
      const [arquivo] = e.target.files;
      if (!arquivo) return;
      await tentar(async () => {
        aviso('Enviando o livro…');
        await nuvem.enviarLivro(JSON.parse(await arquivo.text()));
        livro = await nuvem.lerLivro();
        aviso('Livro enviado. A mesa inteira já pode usar.');
        if (aberta) aberta.livro = livro;
        recalcular();
        if (!tabletop) desenhar();
      }, 'O livro não foi enviado.');
      e.target.value = '';
    };
    return [
      h('h3', {}, 'Jogadores'),
      h('p', { class: 'dica' }, 'Só estes e-mails do Google entram no app.'),
      membros,
      h('form', { class: 'linha', onsubmit: (e) => { e.preventDefault(); tentar(() => nuvem.liberarMembro(email.value).then(() => (email.value = '')), 'Não deu para liberar.'); } }, email, h('button', { class: 'principal' }, 'Liberar')),
      h('h3', {}, 'Conteúdo do livro'),
      h('p', { class: 'dica' }, livro === LIVRO_VAZIO ? 'Envie o arquivo livro.json uma vez. Ele fica no banco da mesa, fora do site.' : `Enviado: ${livro.classes.length} classes, ${livro.racas.length} raças e ${livro.magias.length} magias.`),
      h('label', { class: 'campo' }, h('span', {}, 'Arquivo livro.json'), h('input', { type: 'file', accept: '.json,application/json', onchange: enviar })),
    ];
  });
}

// ---------- ficha aberta e gravação
// base guarda, campo a campo, o que está na nuvem. Só o que difere dela é gravado.
const textos = (ficha) => Object.fromEntries(Object.entries(ficha).map(([k, v]) => [k, JSON.stringify(v)]));
let espera;

function abrir(id) {
  const registro = fichas?.find((f) => f.id === id);
  if (!registro) return null;
  const ficha = normalizarFicha(registro.dados);
  const ctx = {
    id,
    ficha,
    livro,
    donoNome: registro.donoNome,
    podeEditar: podeEditar(registro),
    get visivel() {
      return fichas?.find((f) => f.id === id)?.visivel ?? 'dono';
    },
    mudarVisivel: (visivel) => tentar(() => nuvem.mudarVisivel(id, visivel), 'A visibilidade não mudou.'),
    get homebrew() {
      return homebrew;
    },
    calc: calcular(ficha, livro),
    base: textos(ficha),
    aba: 'combate',
    situacao: 'Salvo',
    trocarAba: (aba) => {
      ctx.aba = aba;
      atualizarTela();
    },
    mudar: (caminho, valor) => {
      const [chave, ...resto] = caminho.split('.');
      let novo = valor;
      if (resto.length) {
        novo = structuredClone(ficha[chave]);
        const ultimo = resto.pop();
        resto.reduce((o, k) => o[k], novo)[ultimo] = valor;
      }
      ctx.aplicar({ [chave]: novo });
    },
    aplicar: (mudancas) => {
      if (!ctx.podeEditar) return;
      const limpas = normalizarFicha(mudancas);
      const eraCheio = ficha.pv === ctx.calc.pvMaximo;
      const nivelAntes = ficha.nivel;
      for (const k of Object.keys(mudancas)) ficha[k] = limpas[k];
      // de onde contar as novidades de nível; ver janela-pendencias.js
      if (ficha.nivel > nivelAntes) ficha.nivelVisto ??= nivelAntes;
      else if (ficha.nivelVisto > ficha.nivel) ficha.nivelVisto = ficha.nivel;
      recalcular();
      // quem está com a vida cheia continua cheio ao mudar de classe, nível ou Constituição
      if (eraCheio && !('pv' in mudancas)) ficha.pv = ctx.calc.pvMaximo;
      ctx.situacao = 'Salvando…';
      atualizarTela();
      clearTimeout(espera);
      espera = setTimeout(gravarAgora, 700);
    },
    // com o mapa aberto, o resultado entra também na lista de combate
    rolarIniciativa: () => tabletop?.rolarPelaFicha(id) || rolarTeste('Iniciativa', ctx.calc.mods.dex),
    apagar: () => {
      if (!confirm(`Apagar a ficha de ${ficha.nome || 'personagem sem nome'}? Não dá para desfazer.`)) return;
      clearTimeout(espera);
      aberta = null;
      tentar(() => nuvem.apagarFicha(id), 'A ficha não foi apagada.');
      if (tabletop) atualizarTela();
      else location.hash = '';
    },
  };
  return ctx;
}

function recalcular() {
  if (aberta) aberta.calc = calcular(aberta.ficha, aberta.livro);
}

async function gravarAgora() {
  clearTimeout(espera);
  const ctx = aberta;
  if (!ctx?.podeEditar) return;
  const atuais = textos(ctx.ficha);
  const mudou = Object.keys(atuais).filter((k) => atuais[k] !== ctx.base[k]);
  if (!mudou.length) return;
  Object.assign(ctx.base, Object.fromEntries(mudou.map((k) => [k, atuais[k]])));
  publicarVida(ctx.id, ctx).catch(console.error); // é só a cópia que aparece no mapa: não atrapalha salvar a ficha
  try {
    await nuvem.salvarFicha(ctx.id, Object.fromEntries(mudou.map((k) => [k, ctx.ficha[k]])));
    ctx.situacao = 'Salvo';
  } catch (erro) {
    mudou.forEach((k) => delete ctx.base[k]); // volta a contar como não salvo
    ctx.situacao = 'Não salvou';
    tentar(() => Promise.reject(erro), 'A ficha não foi salva.');
  }
  if (aberta === ctx) atualizarTela();
}

function receberFichas(lista) {
  // as da pessoa primeiro
  const alheia = (f) => !sessao.mestre && f.dono !== sessao.usuario.uid;
  fichas = lista.sort((a, b) => alheia(a) - alheia(b) || String(a.dados.nome).localeCompare(String(b.dados.nome)));
  const semAberta = () => (tabletop ? atualizarTela() : navegar());
  if (!aberta) return semAberta();
  const remota = fichas.find((f) => f.id === aberta.id);
  if (!remota) {
    aberta = null;
    aviso('Esta ficha foi apagada ou deixou de ser visível.');
    return semAberta();
  }
  // traz o que outra pessoa mudou, sem mexer no que ainda não foi salvo aqui
  const novos = normalizarFicha(remota.dados);
  const local = textos(aberta.ficha);
  let mudou = false;
  for (const [k, v] of Object.entries(textos(novos))) {
    if (v === aberta.base[k]) continue;
    if (local[k] === aberta.base[k]) aberta.ficha[k] = novos[k];
    aberta.base[k] = v;
    mudou = true;
  }
  if (mudou) recalcular();
  if (mudou || tabletop) atualizarTela();
}

function navegar() {
  if (sessao.estado !== 'dentro') return;
  const id = location.hash.slice(1);
  gravarAgora();
  fecharTabletop();
  if (id === 'tabletop') {
    aberta = null;
    tabletop = abrirTabletop({
      mestre: sessao.mestre,
      usuario: sessao.usuario,
      fichas: () => (fichas ?? []).filter(podeEditar).map(({ id, dono, donoNome, dados }) => ({ id, dono, donoNome, nome: dados.nome || 'Sem nome' })),
      abrirFicha: abrirPorCima,
      publicarVida: (id) => tentar(() => publicarVida(id), 'Os PV não apareceram no mapa.'),
      rolarIniciativa,
      mudarPv,
      acoesDe,
      rolarAcao,
      rolarDano,
      defesaDe: (id) => lerFicha(id)?.calc.ca,
      salvaguardaDe: (id, atributo) => lerFicha(id)?.calc.salvaguardas[atributo],
      rolarTeste,
      deslocamentoDe: (id) => lerFicha(id)?.calc.deslocamento,
    });
    return desenhar();
  }
  aberta = id ? abrir(id) : null;
  if (id && fichas && !aberta) location.hash = '';
  desenhar();
  scrollTo(0, 0);
  app.scrollTo(0, 0);
}

addEventListener('hashchange', navegar);
document.addEventListener('visibilitychange', () => document.hidden && gravarAgora());
