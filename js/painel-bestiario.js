// Painel do mestre com os monstros do livro: procurar, pôr no mapa e ver a ficha de cada um.
import { acaoDoTexto, buscarMonstros, niveis, salvaguardaDoMonstro } from './bestiario.js';
import { criarColecoes } from './colecoes.js';
import * as nuvem from './nuvem.js';
import { ATRIBUTOS, comSinal, modificador } from './regras.js';
import { tokenDeIniciais } from './token.js';
import { atualizarTela, aviso, bloco, campo, h, tentar } from './tela.js';

const base64 = (texto) => new Blob([Uint8Array.from(atob(texto), (c) => c.charCodeAt(0))], { type: 'image/webp' });

/**
 * invocar(monstro, token, ponto, visual) põe a peça no mapa. colecaoAtiva() é a coleção de arte da campanha;
 * quantosNoMapa(id) reveza as variações e enderecoDaFigura(f) devolve a URL de uma figura. usar(acao) começa a mira da peça escolhida.
 * rolar(nome, bonus) rola um d20 por ela. escolhido() devolve a peça de monstro escolhida, se houver.
 */
export function criarBestiario({ imagemDe, tokens, invocar, usar, rolar, escolhido, alternarOculto, colecaoAtiva, quantosNoMapa, enderecoDaFigura }) {
  let monstros = null; // null enquanto carrega
  let porId = new Map();
  let texto = '';
  let nd = '';
  let quantos = 1;
  let enviando = '';
  let vendo = null; // id do monstro com a ficha aberta
  const fazendo = new Map(); // id -> token que está sendo criado, para dois cliques não criarem dois

  const receber = (lista) => { monstros = lista; porId = new Map(lista.map((m) => [m.id, m])); atualizarTela(); };
  const carregar = () => nuvem.lerBestiario().then(receber, (erro) => { monstros = []; tentar(() => Promise.reject(erro), 'O bestiário não carregou. Confira se as regras novas do Firestore foram publicadas.'); atualizarTela(); });
  carregar();

  /** Troca a imagem dos tokens de monstro já criados e passa as peças para eles. */
  async function renovarTokens() {
    fazendo.clear();
    for (const t of (tokens() ?? []).filter((x) => porId.has(x.monstro))) await nuvem.trocarToken(t.id, dadosDoToken(porId.get(t.monstro)), await figuraDe(porId.get(t.monstro)));
  }
  const colecoes = criarColecoes({ ativa: colecaoAtiva, monstros: () => monstros ?? [], aoTrocar: renovarTokens });
  /** [figura, tem retrato] do monstro na coleção da campanha, ou null. */
  const naColecao = (m) => { const c = colecoes.atual(); const f = c?.monstros[m.id]?.figuras[0]; return c?.figuras[f] ? [`${c.id}~${f}`, c.figuras[f].retrato && c.monstros[m.id].tipo === 'exata'] : null; };
  const arte = (m) => { const daqui = naColecao(m); return daqui ? enderecoDaFigura(daqui[1] ? `${daqui[0]}~r` : daqui[0]) : m.arte ? imagemDe(`arte ${m.arte}`, () => nuvem.lerArte(m.arte)) : Promise.resolve(null); };
  const figuraDe = async (m) => { const daqui = naColecao(m); return (daqui && (await nuvem.lerFigura(daqui[0]))) || (m.arte && (await nuvem.lerArte(m.arte))) || tokenDeIniciais(m.nome); };
  const dadosDoToken = (m) => ({ nome: m.nome.slice(0, 100), tamanho: m.tamanho, monstro: m.id });
  async function tokenDe(m) {
    const pronto = tokens()?.find((t) => t.monstro === m.id);
    if (pronto) return pronto;
    if (!fazendo.has(m.id)) {
      fazendo.set(m.id, (async () => {
        const { id } = await nuvem.criarToken(dadosDoToken(m), await figuraDe(m));
        return { id, nome: m.nome, tamanho: m.tamanho, monstro: m.id };
      })().catch((erro) => { fazendo.delete(m.id); throw erro; }));
    }
    return fazendo.get(m.id);
  }
  const porNoMapa = (m, ponto, vezes = quantos) => tentar(async () => { const token = await tokenDe(m); for (let i = 0; i < vezes; i++) await invocar(m, token, ponto, colecoes.visualDe(m, quantosNoMapa(m.id))); }, `${m.nome} não entrou no mapa.`);

  async function enviar(e) {
    const [arquivo] = e.target.files;
    e.target.value = '';
    if (!arquivo) return;
    const contar = (parte) => { enviando = `Enviando… ${Math.round(parte * 100)}%`; atualizarTela(); };
    contar(0);
    await tentar(async () => {
      const lido = JSON.parse(await arquivo.text());
      if (!Array.isArray(lido.monstros) || !lido.monstros.length) throw new Error('Este arquivo não é o bestiário.');
      await nuvem.enviarBestiario(lido.monstros, Object.entries(lido.artes ?? {}).map(([id, t]) => [id, base64(t)]), contar);
      const velhas = (monstros ?? []).map((m) => m.arte).filter((id) => id && !Object.hasOwn(lido.artes ?? {}, id));
      receber(lido.monstros);
      await renovarTokens(); // os que já estão nos mapas também ganham a figura nova
      await nuvem.apagarArtes([...new Set(velhas)]);
      aviso(`${lido.monstros.length} monstros prontos para usar.`);
    }, 'O bestiário não foi enviado por inteiro. Envie de novo.');
    enviando = '';
    atualizarTela();
  }

  // as ilustrações só são lidas quando a linha aparece
  const olheiro = new IntersectionObserver((vistos) => vistos.filter((v) => v.isIntersecting).forEach(({ target }) => {
    olheiro.unobserve(target);
    const m = porId.get(target.dataset.monstro);
    arte(m).then((url) => url && (target.src = url), () => {});
  }), { rootMargin: '200px' });
  function linha(m) {
    const figura = m.arte || naColecao(m) ? h('img', { alt: '', draggable: false, 'data-monstro': m.id }) : h('span', { class: 'sem-arte' }, m.nome[0]);
    if (figura.tagName === 'IMG') olheiro.observe(figura);
    return h(
      'li',
      {},
      h('button', { type: 'button', class: 'monstro', draggable: true, title: 'Pôr no mapa; também dá para arrastar', onclick: () => porNoMapa(m), ondragstart: (e) => e.dataTransfer.setData('text/monstro', m.id) }, figura, h('span', {}, h('strong', {}, m.nome), h('small', {}, `ND ${m.nd}, CA ${m.ca}, ${m.pv} PV`))),
      h('button', { type: 'button', class: 'link', 'aria-label': `Ver a ficha de ${m.nome}`, onclick: () => { vendo = m.id; atualizarTela(); } }, 'Ficha'),
    );
  }
  const botaoEnviar = (texto, classe) => h('label', { class: `${classe} arquivo` }, () => enviando || texto, h('input', { type: 'file', accept: '.json,application/json', disabled: () => Boolean(enviando), onchange: enviar }));
  const lista = () =>
    h(
      'section',
      { hidden: () => Boolean(vendo) },
      h('h3', {}, 'Bestiário'),
      h('p', { class: 'dica', hidden: () => monstros !== null }, 'Carregando os monstros…'),
      h('div', { class: 'enviar-bestiario', hidden: () => monstros?.length !== 0 }, h('p', { class: 'dica' }, 'Envie uma vez o arquivo bestiario.json. Ele fica no banco da mesa, fora do site, e só o mestre lê.'), botaoEnviar('Enviar bestiário', 'principal')),
      h(
        'div',
        { hidden: () => !monstros?.length },
        campo({ rotulo: 'Procurar por nome ou tipo', tipo: 'search', placeholder: 'goblin, morto-vivo…', autocomplete: 'off', ler: () => texto, gravar: (v) => { texto = v; atualizarTela(); } }),
        h('div', { class: 'linha' }, bloco(() => monstros?.length, () => campo({ rotulo: 'Desafio', tipo: 'select', opcoes: [['', 'Todos'], ...niveis(monstros ?? []).map((n) => [n, `ND ${n}`])], ler: () => nd, gravar: (v) => { nd = v; atualizarTela(); } })), campo({ rotulo: 'Quantos', tipo: 'number', min: 1, max: 20, ler: () => quantos, gravar: (v) => (quantos = Math.min(20, Math.max(1, Math.trunc(Number(v)) || 1))) })),
        alternarOculto(),
        colecoes.painel(),
        botaoEnviar('Trocar bestiário', 'secundario'),
        bloco(() => [colecoes.atual()?.id, buscarMonstros(monstros ?? [], texto, nd).map((m) => m.id)], () => {
          const achados = buscarMonstros(monstros ?? [], texto, nd);
          return achados.length ? h('ul', { class: 'monstros' }, achados.map(linha)) : h('p', { class: 'dica' }, 'Nenhum monstro com esse nome.');
        }),
      ),
    );

  function ficha(m) {
    const peca = () => { const p = escolhido(); return p?.monstro === m.id ? p : null; };
    const rolarPor = (nome, bonus) => () => rolar(peca() ?? { nome: m.nome, oculta: true }, nome, bonus);
    const textos = (titulo, itens) => itens.length > 0 && [h('h4', {}, titulo), itens.map((item) => {
      const acao = titulo === 'Ações' && acaoDoTexto(item);
      return h('p', {}, item.nome && h('strong', {}, `${item.nome}. `), item.texto, acao && h('button', { type: 'button', class: 'rolar', hidden: () => !peca(), onclick: () => peca() && usar(peca(), acao) }, `Usar ${acao.nome.replace(/\s*\(.*/, '')}`));
    })];
    return [
      h('header', {}, h('h3', {}, m.nome), h('button', { type: 'button', class: 'secundario', onclick: () => { vendo = null; atualizarTela(); } }, 'Voltar')),
      h('p', { class: 'dica' }, m.tipo),
      h('dl', { class: 'dados-monstro' }, [['CA', m.caTexto], ['PV', `${m.pv}${m.pvDados ? ` (${m.pvDados})` : ''}`], ['Deslocamento', m.deslocamentoTexto], ...m.detalhes].map(([rotulo, valor]) => h('div', {}, h('dt', {}, rotulo), h('dd', {}, valor)))),
      h('div', { class: 'atributos-monstro' }, Object.entries(ATRIBUTOS).map(([id, nome]) => {
        const [teste, resistencia] = [modificador(m.atributos[id]), salvaguardaDoMonstro(m, id)];
        return h('div', {}, h('span', {}, `${nome.slice(0, 3)} ${m.atributos[id]}`), h('button', { type: 'button', class: 'rolar', title: `Teste de ${nome}`, onclick: rolarPor(nome, teste) }, comSinal(teste)), h('button', { type: 'button', class: 'rolar', title: `Resistência de ${nome}`, onclick: rolarPor(`Resistência de ${nome}`, resistencia) }, `R ${comSinal(resistencia)}`));
      })),
      textos('Características', m.tracos),
      textos('Ações', m.acoes),
      textos('Reações', m.reacoes),
      textos('Ações lendárias', m.lendarias),
      h('button', { type: 'button', class: 'principal', onclick: () => porNoMapa(m, undefined, 1) }, `Pôr ${m.nome} no mapa`),
    ];
  }

  return {
    painel: () => [lista(), bloco(() => [vendo, porId.size], () => porId.has(vendo) && h('section', { class: 'ficha-monstro' }, ficha(porId.get(vendo))))],
    monstro: (id) => porId.get(id),
    colecoes,
    abrir: (id) => { vendo = id; },
    soltar: (id, ponto) => porId.has(id) && porNoMapa(porId.get(id), ponto),
    fechar: () => olheiro.disconnect(),
  };
}
