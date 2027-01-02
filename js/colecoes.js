// Coleções de arte do bestiário. A campanha usa uma de cada vez, para o traço não se misturar; trocar veste de novo todos
// os monstros que já estão nos mapas. Sem coleção, valem os tokens antigos.
import * as nuvem from './nuvem.js';
import { lerArtes } from './importar-arte.js';
import { deOutraColecao, relatorio, visualDoMonstro } from './visual.js';
import { atualizarTela, aviso, bloco, campo, h, tentar } from './tela.js';

/** ativa() devolve o id da coleção da campanha; monstros(), o bestiário. aoTrocar(colecao) atualiza os tokens já criados. */
export function criarColecoes({ ativa, monstros, aoTrocar }) {
  let lista = null; // null enquanto carrega
  let fazendo = '';
  let nome = 'Minha coleção';
  const carregar = () => nuvem.lerColecoes().then((l) => { lista = l; atualizarTela(); }, (erro) => { lista = []; console.error(erro); atualizarTela(); });
  carregar();
  // nomes em inglês que as coleções prontas trazem ajudam a reconhecer os arquivos importados
  const comIngles = () => monstros().map((m) => ({ ...m, ingles: lista.map((c) => c.monstros[m.id]?.ingles).find(Boolean) }));
  const atual = () => lista?.find((c) => c.id === ativa()) ?? null;
  const avisar = (texto) => { fazendo = texto; atualizarTela(); };

  async function escolher(id) {
    const colecao = lista.find((c) => c.id === id) ?? null;
    avisar('Trocando a arte dos mapas…');
    await tentar(async () => {
      const vezes = {};
      await nuvem.escolherColecao(id);
      await nuvem.vestirPecas((p) => { if (!p.monstro) return deOutraColecao(p.visual, colecao ?? undefined); const m = monstros().find((x) => x.id === p.monstro); return m && colecao ? visualDoMonstro(colecao, m, (vezes[m.id] = (vezes[m.id] ?? -1) + 1)) : null; });
      await aoTrocar(colecao);
    }, 'A coleção não foi trocada por inteiro. Confira se as regras novas do Firestore foram publicadas.');
    avisar('');
  }
  async function importar(e) {
    const arquivos = [...e.target.files];
    e.target.value = '';
    if (!arquivos.length) return;
    avisar('Lendo os arquivos…');
    await tentar(async () => {
      const { colecao, imagens } = await lerArtes(arquivos, { monstros: comIngles(), nome: nome.trim() || 'Minha coleção', avisar });
      lista = await nuvem.lerColecoes(); // os ajustes podem ter mudado em outra aba
      const antiga = lista.find((c) => c.id === colecao.id) ?? lista.findLast((c) => colecao.substitui?.includes(c.id));
      const ajustes = Object.fromEntries(Object.entries(antiga?.ajustes ?? colecao.ajustes ?? {}).map(([id, visual]) => [id, deOutraColecao(visual, colecao)]));
      await nuvem.enviarColecao({ ...colecao, ajustes }, imagens, (parte) => avisar(`Enviando… ${Math.round(parte * 100)}%`));
      lista = await nuvem.lerColecoes();
      aviso(`${colecao.nome}: ${Object.keys(colecao.figuras).length} figuras prontas.`);
      if (!ativa() || [colecao.id, ...(colecao.substitui ?? [])].includes(ativa())) await escolher(colecao.id);
    }, 'A coleção não foi importada por inteiro. Confira se as regras novas do Firestore foram publicadas.');
    avisar('');
  }
  const ids = (c) => Object.entries(c.figuras).flatMap(([f, { costas, retrato }]) => [`${c.id}~${f}`, ...(costas ? [`${c.id}~${f}~c`] : []), ...(retrato ? [`${c.id}~${f}~r`] : [])]);
  const apagar = (c) => confirm(`Apagar a coleção ${c.nome} do banco da mesa? O arquivo no seu computador continua.`) && tentar(async () => { if (ativa() === c.id) await escolher(''); await nuvem.apagarColecao(c.id, ids(c)); lista = lista.filter((x) => x !== c); atualizarTela(); }, 'A coleção não foi apagada.');
  const mudarMonstro = (c, id, mudanca) => tentar(async () => {
    if (mudanca) Object.assign(c.monstros[id], mudanca); else delete c.monstros[id];
    await nuvem.enviarColecao(c, [], () => {});
    atualizarTela();
  }, 'A revisão não foi salva.');

  const contador = (rotulo, valor) => h('div', {}, h('dt', {}, rotulo), h('dd', {}, valor));
  function numeros() {
    const c = atual();
    if (!c || !monstros().length) return null;
    const r = relatorio(monstros(), c.monstros);
    return [
      h('dl', { class: 'dados-monstro' }, contador('Criaturas', r.total), contador('Com arte própria', r.exatas), contador('Com arte da família', r.familia), contador('Para revisar', r.revisar.length), contador('Em silhueta ou sem arte', r.sem.length), contador('Cobertura', `${String(r.cobertura).replace('.', ',')}%`)),
      r.revisar.length > 0 && h('details', {}, h('summary', {}, `Revisar ${r.revisar.length}`), h('ul', { class: 'lista-camadas' }, r.revisar.map((m) => h('li', {}, `${m.nome}: ${c.figuras[c.monstros[m.id].figuras[0]]?.nome}`, h('span', { class: 'acoes' }, h('button', { type: 'button', class: 'link', onclick: () => mudarMonstro(c, m.id, { tipo: 'exata' }) }, 'Certo'), h('button', { type: 'button', class: 'link', onclick: () => mudarMonstro(c, m.id, null) }, 'Errado')))))),
      r.sem.length > 0 && h('details', {}, h('summary', {}, `Sem arte própria: ${r.sem.length}`), h('p', { class: 'dica' }, r.sem.map((m) => m.nome).join(', '))),
      h('p', { class: 'dica' }, `Arte: ${c.artista || c.nome}. ${c.licenca}`),
    ];
  }
  const entrada = (rotulo, atributos) => h('label', { class: 'secundario arquivo' }, rotulo, h('input', { type: 'file', disabled: () => Boolean(fazendo), onchange: importar, ...atributos }));

  return {
    atual,
    /** Visual de uma nova peça, com a variação da vez, ou null sem coleção. */
    visualDe: (m, vez) => visualDoMonstro(atual(), m, vez),
    /** Guarda o visual como padrão da criatura nesta coleção. */
    async salvarPadrao(id, visual) {
      const c = atual();
      const { f, w, h: alto, a, ...resto } = visual;
      const dela = c.monstros[id]?.figuras.some((x) => `${c.id}~${x}` === f); // arte de fora das variações dela vai junto
      c.ajustes = { ...c.ajustes, [id]: dela ? resto : visual };
      await nuvem.salvarAjustes(c.id, c.ajustes);
    },
    painel: () =>
      h(
        'details',
        { class: 'colecoes' },
        h('summary', {}, () => `Arte dos tokens: ${atual()?.nome ?? 'antiga'}`),
        bloco(() => [lista?.map((c) => [c.id, c.nome]), ativa()], () => lista && campo({ rotulo: 'Coleção da campanha', tipo: 'select', opcoes: [['', 'Tokens antigos'], ...lista.map((c) => [c.id, c.nome])], ler: ativa, gravar: escolher })),
        h('p', { class: 'dica', role: 'status', hidden: () => !fazendo }, () => fazendo),
        bloco(() => [ativa(), monstros().length, lista?.length, atual() && Object.values(atual().monstros).map((m) => m.tipo).join()], numeros),
        h('h4', {}, 'Importar arte'),
        h('p', { class: 'dica' }, 'Coleção pronta (.json), ZIP, pasta, imagens ou PDF que você pode usar. O nome de cada arquivo diz qual é o monstro. Tudo fica no banco da mesa, atrás do login.'),
        campo({ rotulo: 'Nome, se for uma coleção nova', maxLength: 60, ler: () => nome, gravar: (v) => (nome = v) }),
        h('div', { class: 'acoes' }, entrada('Arquivos', { multiple: true, accept: '.json,.zip,.pdf,image/*' }), entrada('Pasta', { webkitdirectory: true })),
        bloco(() => lista?.map((c) => c.id), () => lista?.length > 0 && h('ul', { class: 'lista-camadas' }, lista.map((c) => h('li', {}, c.nome, h('button', { type: 'button', class: 'apagar', 'aria-label': `Apagar a coleção ${c.nome}`, onclick: () => apagar(c) }, '×'))))),
      ),
  };
}
