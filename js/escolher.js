// Janela de escolha de classe ou raça: livro, homebrew da mesa, D&D Wiki ou criação manual.
import { importar } from './importador.js';
import { apagarHomebrew, salvarHomebrew } from './nuvem.js';
import { ATRIBUTOS, PERICIAS, URL_WIKI, normalizarClasse, normalizarRaca } from './regras.js';
import { atualizarTela, aviso, bloco, campo, h, janela, tentar } from './tela.js';

const NOMES = { classe: { um: 'classe', plural: 'classes', sufixo: '_(5e_Class)' }, raca: { um: 'raça', plural: 'racas', sufixo: '_(5e_Race)' } };
const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const normalizar = (tipo, dados) => (tipo === 'classe' ? normalizarClasse : normalizarRaca)(dados);

let titulosWiki;
const carregarTitulos = () => (titulosWiki ??= fetch('data/dndwiki.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('Lista do D&D Wiki indisponível.')))));

/** Abre a janela e chama aoEscolher({id} ou {homebrew}). */
export function escolher(tipo, { livro, homebrew }, aoEscolher) {
  const nomes = NOMES[tipo];
  const usar = (escolha, fechar) => {
    aoEscolher(escolha);
    fechar();
  };
  janela(`Escolher ${nomes.um}`, (fechar) => {
    let filtro = '';
    let wiki = [];
    const resultado = h('div', { class: 'resultados' });
    const busca = h('input', { type: 'search', placeholder: 'Buscar por nome ou colar o endereço do D&D Wiki', 'aria-label': 'Buscar', oninput: () => { filtro = busca.value.trim(); desenhar(); } });

    const importarPagina = (nome, url) => {
      fechar();
      colarPagina(tipo, nome, url, aoEscolher);
    };
    const grupo = (titulo, itens, vazio) => [h('h3', {}, titulo), itens.length ? h('ul', { class: 'opcoes' }, itens) : h('p', { class: 'vazio' }, vazio)];

    function desenhar() {
      const daUrl = filtro.startsWith(URL_WIKI) ? decodeURIComponent(filtro.slice(URL_WIKI.length).split(/[?#]/)[0]) : '';
      if (daUrl) {
        const nome = daUrl.replace(nomes.sufixo, '').replaceAll('_', ' ');
        resultado.replaceChildren(...grupo('D&D Wiki', [h('li', {}, h('button', { type: 'button', onclick: () => importarPagina(nome, URL_WIKI + encodeURI(daUrl)) }, `Importar ${nome}`))]));
        return;
      }
      const termo = semAcento(filtro);
      const combina = (nome) => semAcento(nome).includes(termo);
      const achadosWiki = termo.length > 1 ? wiki.filter(combina) : [];
      achadosWiki.sort((a, b) => semAcento(b).startsWith(termo) - semAcento(a).startsWith(termo) || a.length - b.length);
      resultado.replaceChildren(
        ...grupo(
          'Livro do Jogador',
          livro[nomes.plural].filter((x) => combina(x.nome)).map((x) => h('li', {}, h('button', { type: 'button', onclick: () => usar({ id: x.id, homebrew: null }, fechar) }, x.nome))),
          livro[nomes.plural].length ? 'Nada com esse nome no livro.' : 'O mestre ainda não enviou o conteúdo do livro.',
        ),
        ...grupo(
          'Homebrew da mesa',
          homebrew
            .filter((x) => x.tipo === tipo && combina(x.conteudo?.nome ?? ''))
            .map((x) =>
              h(
                'li',
                {},
                h('button', { type: 'button', onclick: () => usar({ id: '', homebrew: normalizar(tipo, x.conteudo) }, fechar) }, x.conteudo.nome),
                x.meu &&
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'apagar',
                      'aria-label': `Apagar ${x.conteudo.nome}`,
                      onclick: async (e) => {
                        const item = e.currentTarget.closest('li');
                        if (!confirm(`Apagar "${x.conteudo.nome}" da mesa? As fichas que já usam continuam funcionando.`)) return;
                        await tentar(() => apagarHomebrew(x.id).then(() => item.remove()), 'Não deu para apagar.');
                      },
                    },
                    '×',
                  ),
              ),
            ),
          'O que a mesa importar ou criar aparece aqui.',
        ),
        ...grupo(
          'D&D Wiki',
          achadosWiki.slice(0, 40).map((nome) => h('li', {}, h('button', { type: 'button', onclick: () => importarPagina(nome, URL_WIKI + encodeURIComponent((nome + nomes.sufixo).replaceAll(' ', '_'))) }, nome))),
          termo.length > 1 ? 'Nada com esse nome no D&D Wiki.' : `Digite para buscar entre ${wiki.length || 'as'} ${tipo === 'classe' ? 'classes' : 'raças'} do site.`,
        ),
      );
    }
    desenhar();
    tentar(async () => {
      wiki = (await carregarTitulos())[nomes.plural];
      desenhar();
    }, 'A busca no D&D Wiki não carregou.');

    return [
      busca,
      resultado,
      h('button', { type: 'button', class: 'secundario', onclick: () => { fechar(); revisar(tipo, normalizar(tipo, {}), [], aoEscolher); } }, `Criar ${nomes.um} do zero`),
    ];
  });
}

function colarPagina(tipo, nome, url, aoEscolher) {
  janela(`Importar ${nome}`, (fechar) => {
    const receber = (html, texto) => {
      if (!html && !texto.trim()) return;
      const { avisos, ...lido } = importar(tipo, { html, texto }, nome);
      const conteudo = normalizar(tipo, { ...(lido.classe ?? lido.raca), url });
      if (!(conteudo.habilidades ?? conteudo.tracos).length && !(conteudo.subracas ?? []).length) {
        aviso(`Não achei ${tipo === 'classe' ? 'habilidades de classe' : 'traços raciais'} no que você colou. Copie a página inteira.`, true);
        return;
      }
      fechar();
      revisar(tipo, conteudo, avisos, aoEscolher);
    };
    return [
      h('p', {}, 'O D&D Wiki não deixa outro site ler as páginas direto, então a cópia passa por você:'),
      h('ol', { class: 'passos' }, h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, `Abra a página de ${nome}`), '.'), h('li', {}, 'Selecione tudo (Ctrl+A) e copie (Ctrl+C).'), h('li', {}, 'Volte e cole no quadro abaixo (Ctrl+V).')),
      h('textarea', {
        class: 'colar',
        rows: 5,
        placeholder: 'Cole a página aqui',
        'aria-label': 'Conteúdo da página',
        autofocus: true,
        onpaste: (e) => {
          e.preventDefault();
          receber(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain'));
        },
        onchange: (e) => receber('', e.target.value),
      }),
    ];
  });
}

/** Formulário de conferência, usado na importação e na criação manual. */
function revisar(tipo, item, avisos, aoEscolher) {
  const nomes = NOMES[tipo];
  janela(
    item.nome ? `Conferir ${item.nome}` : `Criar ${nomes.um}`,
    (fechar) => {
      let versao = 0;
      const area = bloco(() => versao, () => (tipo === 'classe' ? formularioClasse(item, refazer) : formularioRaca(item, refazer)), { class: 'revisao' });
      function refazer() {
        versao++;
        atualizarTela();
      }
      return [
        avisos.length ? h('ul', { class: 'conferir' }, avisos.map((a) => h('li', {}, a))) : null,
        area,
        h(
          'div',
          { class: 'acoes' },
          h(
            'button',
            {
              type: 'button',
              class: 'principal',
              onclick: async () => {
                const pronto = normalizar(tipo, item);
                if (!pronto.nome.trim()) return aviso(`Dê um nome para a ${nomes.um}.`, true);
                aoEscolher({ id: '', homebrew: pronto });
                fechar();
                await tentar(() => salvarHomebrew(tipo, pronto).then(() => aviso(`${pronto.nome} salva para a mesa.`)), 'A ficha ficou com a cópia, mas não deu para compartilhar com a mesa.');
              },
            },
            'Salvar e usar',
          ),
          h('button', { type: 'button', class: 'secundario', onclick: fechar }, 'Cancelar'),
        ),
      ];
    },
    'larga',
  );
}

const ligado = (objeto, chave, rotulo, extra = {}) =>
  campo({
    rotulo,
    ler: () => objeto[chave],
    gravar: (v) => {
      objeto[chave] = extra.tipo === 'number' ? Number(v) : v;
      atualizarTela();
    },
    ...extra,
  });
const marcados = (titulo, opcoes, lista) =>
  h(
    'fieldset',
    { class: 'marcados' },
    h('legend', {}, titulo),
    opcoes.map(([id, nome]) =>
      campo({
        rotulo: nome,
        tipo: 'checkbox',
        ler: () => lista.includes(id),
        gravar: (sim) => (sim ? lista.push(id) : lista.splice(lista.indexOf(id), 1)),
      }),
    ),
  );

function listaEditavel(titulo, lista, comNivel, refazer, acoes = () => null) {
  return h(
    'section',
    {},
    h('h3', {}, titulo),
    lista.map((x, i) =>
      h(
        'details',
        { open: !x.nome },
        h('summary', {}, () => `${comNivel ? `Nível ${x.nivel}: ` : ''}${x.nome || 'Sem nome'}`),
        h('div', { class: 'linha' }, ligado(x, 'nome', 'Nome'), comNivel && ligado(x, 'nivel', 'Nível', { tipo: 'number', min: 1, max: 20 })),
        ligado(x, 'texto', 'Texto', { tipo: 'textarea', rows: 6 }),
        h('button', { type: 'button', class: 'secundario', onclick: () => { lista.splice(i, 1); refazer(); } }, 'Remover'),
        acoes(x, i),
      ),
    ),
    h('button', { type: 'button', class: 'secundario', onclick: () => { lista.push({ nivel: 1, nome: '', texto: '' }); refazer(); } }, 'Adicionar'),
  );
}

const PROGRESSOES = {
  completa: [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]],
  pacto: Array.from({ length: 20 }, (_, i) => {
    const espacos = Array(9).fill(0);
    espacos[Math.min(5, Math.ceil((i + 1) / 2)) - 1] = i === 0 ? 1 : i < 10 ? 2 : i < 16 ? 3 : 4;
    return espacos;
  }),
};
PROGRESSOES.metade = PROGRESSOES.completa.map((_, i) => (i === 0 ? [] : PROGRESSOES.completa[Math.ceil((i + 1) / 2) - 1]));

function formularioClasse(c, refazer) {
  const daPagina = c.espacos;
  const temEspacos = daPagina.some((l) => l.some(Boolean));
  return [
    h(
      'div',
      { class: 'linha' },
      ligado(c, 'nome', 'Nome'),
      ligado(c, 'dadoVida', 'Dado de vida', { tipo: 'select', opcoes: [4, 6, 8, 10, 12, 20].map((n) => [n, `d${n}`]) }),
      ligado(c, 'conjuracao', 'Atributo de conjuração', { tipo: 'select', opcoes: [['', 'Não conjura'], ...Object.entries(ATRIBUTOS)] }),
      campo({
        rotulo: 'Espaços de magia',
        tipo: 'select',
        opcoes: [...(temEspacos ? [['pagina', 'Os desta classe']] : [['', 'Nenhum']]), ['completa', 'Como o mago'], ['metade', 'Como o paladino'], ['pacto', 'Como o bruxo']],
        ler: () => Object.keys(PROGRESSOES).find((k) => c.espacos === PROGRESSOES[k]) ?? (temEspacos ? 'pagina' : ''),
        gravar: (v) => (c.espacos = PROGRESSOES[v] ?? daPagina),
      }),
    ),
    marcados('Testes de resistência', Object.entries(ATRIBUTOS), c.salvaguardas),
    h('details', {}, h('summary', {}, 'Perícias e proficiências'), ligado(c.pericias, 'escolher', 'Quantas perícias escolhe', { tipo: 'number', min: 0, max: 18 }), marcados('Lista de perícias', Object.entries(PERICIAS).map(([id, [nome]]) => [id, nome]), c.pericias.de), ligado(c, 'armaduras', 'Armaduras'), ligado(c, 'armas', 'Armas'), ligado(c, 'ferramentas', 'Ferramentas'), ligado(c, 'equipamento', 'Equipamento inicial', { tipo: 'textarea' })),
    listaEditavel('Habilidades', c.habilidades, true, refazer),
    c.subclasses.map((s, i) => [
      listaEditavel(`Subclasse: ${s.nome}`, s.habilidades, true, refazer),
      h(
        'div',
        { class: 'acoes' },
        h('button', { type: 'button', class: 'secundario', onclick: () => { c.subclasses.splice(i, 1); c.habilidades.push({ nivel: s.habilidades[0]?.nivel ?? 1, nome: s.nome, texto: s.habilidades.map((x) => (x.nome === s.nome ? x.texto : `${x.nome}\n${x.texto}`)).join('\n') }); refazer(); } }, 'Não é subclasse: virar habilidade'),
        h('button', { type: 'button', class: 'secundario', onclick: () => { c.subclasses.splice(i, 1); refazer(); } }, 'Remover subclasse'),
      ),
    ]),
    novaParte('Adicionar subclasse', (nome) => { c.subclasses.push({ id: crypto.randomUUID(), nome, habilidades: [] }); refazer(); }),
  ];
}

function formularioRaca(r, refazer) {
  const bonus = (alvo) => h('div', { class: 'linha' }, Object.entries(ATRIBUTOS).map(([a, nome]) => ligado(alvo.bonus, a, nome, { tipo: 'number', min: -10, max: 10 })));
  return [
    h('div', { class: 'linha' }, ligado(r, 'nome', 'Nome'), ligado(r, 'tamanho', 'Tamanho'), ligado(r, 'deslocamento', 'Deslocamento (m)', { tipo: 'number', min: 0, step: 0.5 })),
    h('h3', {}, 'Bônus de atributo'),
    bonus(r),
    ligado(r, 'bonusLivre', 'Bônus à escolha do jogador'),
    ligado(r, 'idiomas', 'Idiomas'),
    listaEditavel('Traços raciais', r.tracos, false, refazer),
    r.subracas.map((s, i) => [h('h3', {}, `Sub-raça: ${s.nome}`), bonus(s), listaEditavel('Traços da sub-raça', s.tracos, false, refazer), h('button', { type: 'button', class: 'secundario', onclick: () => { r.subracas.splice(i, 1); refazer(); } }, 'Remover sub-raça')]),
    novaParte('Adicionar sub-raça', (nome) => { r.subracas.push(normalizarRaca({ subracas: [{ id: crypto.randomUUID(), nome }] }).subracas[0]); refazer(); }),
  ];
}

const novaParte = (rotulo, criar) => {
  const nome = h('input', { type: 'text', placeholder: 'Nome', 'aria-label': rotulo });
  return h('div', { class: 'linha nova' }, nome, h('button', { type: 'button', class: 'secundario', onclick: () => nome.value.trim() && criar(nome.value.trim()) }, rotulo));
};
