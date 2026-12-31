// Tela da ficha. Recebe ctx = {ficha, calc, livro, homebrew, mudar(caminho, valor), aplicar(mudancas), ...}.
import { mandarDescricao, rolarExpressao, rolarTeste } from './chat.js';
import { escolher } from './escolher.js';
import { gerarPdf } from './impressao.js';
import { ATRIBUTOS, PERICIAS, calcularAtaque, comBonus, comSinal, descansoLongo, emMetros } from './regras.js';
import { aviso, bloco, campo, h, janela } from './tela.js';

export const paragrafos = (texto) => (texto ?? '').split('\n').filter(Boolean).map((t) => h('p', {}, t));
export const circulo = (n) => (n ? `${n}º círculo` : 'Truques');
const lerCaminho = (objeto, caminho) => caminho.split('.').reduce((o, k) => o?.[k], objeto);

export function telaFicha(ctx) {
  const entrada = (caminho, rotulo, extra = {}) => campo({ rotulo, ler: () => lerCaminho(ctx.ficha, caminho), gravar: (v) => ctx.mudar(caminho, v), ...extra });
  const longo = (caminho, rotulo, rows = 4) => entrada(caminho, rotulo, { tipo: 'textarea', rows });
  // vazio = valor calculado, que aparece como sugestão no próprio campo
  const automatico = (caminho, rotulo, calculado, extra = {}) => entrada(caminho, rotulo, { tipo: 'number', placeholder: () => String(calculado()), title: 'Deixe vazio para usar o valor calculado', ...extra });
  const partes = { ctx, entrada, longo, automatico };

  const abas = [
    ['combate', 'Ficha', abaCombate],
    ['habilidades', 'Habilidades', abaHabilidades],
    ['magias', 'Magias', abaMagias],
    ['itens', 'Itens', abaItens],
    ['historia', 'História', abaHistoria],
  ];
  return [
    cabecalho(partes),
    h('nav', { class: 'abas', 'aria-label': 'Partes da ficha' }, abas.map(([id, nome]) => h('button', { type: 'button', 'aria-current': () => (ctx.aba === id ? 'page' : null), onclick: () => ctx.trocarAba(id) }, nome))),
    bloco(() => ctx.aba, () => abas.find(([id]) => id === ctx.aba)[2](partes), { class: 'conteudo' }),
  ];
}

function cabecalho({ ctx, entrada }) {
  const trocar = (tipo, sub) => () => escolher(tipo, ctx, (nova) => ctx.aplicar({ [tipo]: nova, [sub]: '' }));
  const subopcoes = (rotulo, chave, lista) =>
    bloco(
      () => lista()?.map((s) => s.id) ?? [],
      () => (lista()?.length ? entrada(chave, rotulo, { tipo: 'select', opcoes: [['', 'Escolher'], ...lista().map((s) => [s.id, s.nome])] }) : null),
      { class: 'opcional' },
    );
  const trocarAntecedente = () =>
    escolher('antecedente', ctx, (nova) => {
      const pericias = { ...ctx.ficha.pericias };
      (nova.homebrew ?? ctx.livro.antecedentes.find((a) => a.nome === nova.id)).pericias.forEach((p) => (pericias[p] ||= 1));
      ctx.aplicar({ antecedente: nova, pericias });
    });
  return h(
    'header',
    { class: 'cabecalho' },
    entrada('nome', '', { class: 'nome', placeholder: 'Nome do personagem', 'aria-label': 'Nome do personagem' }),
    h(
      'div',
      { class: 'identidade' },
      h('div', { class: 'campo' }, h('span', {}, 'Raça'), h('button', { type: 'button', class: 'escolha', onclick: trocar('raca', 'subraca') }, () => ctx.calc.raca?.nome || 'Escolher')),
      subopcoes('Sub-raça', 'subraca', () => ctx.calc.raca?.subracas),
      h('div', { class: 'campo' }, h('span', {}, 'Classe'), h('button', { type: 'button', class: 'escolha', onclick: trocar('classe', 'subclasse') }, () => ctx.calc.classe?.nome || 'Escolher')),
      subopcoes('Subclasse', 'subclasse', () => ctx.calc.classe?.subclasses),
      entrada('nivel', 'Nível', { tipo: 'number', min: 1, max: 20 }),
      h('div', { class: 'campo' }, h('span', {}, 'Antecedente'), h('button', { type: 'button', class: 'escolha', onclick: trocarAntecedente }, () => ctx.calc.antecedente?.nome || ctx.ficha.antecedente.id || 'Escolher')),
    ),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'secundario', onclick: () => gerarPdf(ctx) }, 'Gerar PDF'), h('button', { type: 'button', class: 'secundario', onclick: ctx.apagar }, 'Apagar ficha'), h('span', { class: 'salvo', role: 'status' }, () => ctx.situacao)),
  );
}

// ---------- Ficha
function abaCombate(partes) {
  return h('div', { class: 'colunas' }, atributos(partes), pericias(partes), h('div', { class: 'combate' }, vida(partes), ataques(partes), recursos(partes)));
}

function atributos({ ctx, entrada }) {
  return h(
    'section',
    { class: 'atributos' },
    Object.entries(ATRIBUTOS).map(([a, nome]) =>
      h(
        'div',
        { class: 'atributo' },
        h('button', { type: 'button', class: 'rolar grande', 'aria-label': `Testar ${nome}`, onclick: () => rolarTeste(nome, ctx.calc.mods[a]) }, () => comSinal(ctx.calc.mods[a])),
        h('div', {}, h('h3', {}, nome, h('b', {}, () => ctx.calc.totais[a])), h('div', { class: 'soma' }, entrada(`atributos.${a}`, 'Base', { tipo: 'number', min: 1, max: 30 }), h('span', { class: 'campo' }, h('span', {}, 'Raça'), h('output', {}, () => comSinal(ctx.calc.bonusRacial[a]))), entrada(`ajustes.${a}`, 'Outros', { tipo: 'number', min: -10, max: 10 }))),
      ),
    ),
  );
}

function pericias({ ctx }) {
  const GRAUS = ['sem proficiência', 'proficiente', 'especialização'];
  const alternarSalvaguarda = (a) => {
    const atuais = ctx.calc.proficientes;
    ctx.mudar('salvaguardas', atuais.includes(a) ? atuais.filter((x) => x !== a) : [...atuais, a]);
  };
  const linha = (nome, valor, grau, alternar, extra = '', titulo = nome) =>
    h(
      'li',
      { class: extra },
      h('button', { type: 'button', class: 'grau', 'data-grau': grau, 'aria-label': () => `${nome}: ${GRAUS[grau()]}. Mudar`, onclick: alternar }),
      h('button', { type: 'button', class: 'rolar', onclick: () => rolarTeste(titulo, valor()) }, h('span', {}, nome), h('b', {}, () => comSinal(valor()))),
    );
  return h(
    'section',
    { class: 'pericias' },
    h('h3', {}, 'Testes de resistência'),
    h('ul', {}, Object.entries(ATRIBUTOS).map(([a, nome]) => linha(nome, () => ctx.calc.salvaguardas[a], () => (ctx.calc.proficientes.includes(a) ? 1 : 0), () => alternarSalvaguarda(a), '', `Resistência de ${nome}`))),
    h('h3', {}, 'Perícias'),
    bloco(
      () => ctx.calc.classe?.pericias,
      () => {
        const { escolher: quantas, de = [] } = ctx.calc.classe?.pericias ?? {};
        return [
          quantas ? h('p', { class: 'dica' }, `${ctx.calc.classe.nome}: escolha ${quantas} entre as sublinhadas.`) : null,
          h('ul', {}, Object.entries(PERICIAS).map(([id, [nome]]) => linha(nome, () => ctx.calc.pericias[id], () => ctx.ficha.pericias[id], () => ctx.mudar(`pericias.${id}`, (ctx.ficha.pericias[id] + 1) % 3), de.includes(id) ? 'da-classe' : ''))),
        ];
      },
    ),
  );
}

function vida({ ctx, entrada, automatico }) {
  const quanto = h('input', { type: 'number', min: 0, 'aria-label': 'Quantidade de dano ou cura', placeholder: '0' });
  const alterar = (sinal) => {
    const n = Math.abs(Math.trunc(Number(quanto.value))) || 0;
    if (!n) return quanto.focus();
    const { ficha, calc } = ctx;
    const absorvido = sinal < 0 ? Math.min(ficha.pvTemporario, n) : 0;
    const pv = Math.max(0, Math.min(calc.pvMaximo, ficha.pv + sinal * (n - absorvido)));
    ctx.aplicar({ pv, pvTemporario: ficha.pvTemporario - absorvido, ...(pv > 0 && { mortes: { sucessos: 0, falhas: 0 } }) });
    quanto.value = '';
  };
  const usarDadoVida = () => {
    const { ficha, calc } = ctx;
    if (ficha.dadosVidaGastos >= ficha.nivel) return aviso('Você já usou todos os dados de vida. Um descanso longo recupera metade.');
    const r = rolarExpressao('Dado de vida', comBonus(`1d${calc.dadoVida}`, calc.mods.con));
    ctx.aplicar({ dadosVidaGastos: ficha.dadosVidaGastos + 1, pv: Math.min(calc.pvMaximo, ficha.pv + Math.max(0, r.total)) });
  };
  const morte = (tipo, rotulo) =>
    h('div', { class: 'morte' }, h('span', {}, rotulo), [1, 2, 3].map((n) => h('button', { type: 'button', class: 'marca', 'aria-label': `${rotulo} ${n}`, 'aria-pressed': () => String(ctx.ficha.mortes[tipo] >= n), onclick: () => ctx.mudar(`mortes.${tipo}`, ctx.ficha.mortes[tipo] === n ? n - 1 : n) })));
  return h(
    'section',
    { class: 'vida' },
    h('div', { class: 'pv' }, h('h3', {}, 'Pontos de vida'), h('p', { class: 'pv-atual' }, entrada('pv', '', { tipo: 'number', min: 0, 'aria-label': 'Pontos de vida atuais' }), h('span', {}, () => `de ${ctx.calc.pvMaximo}`)), h('div', { class: 'barra', 'aria-hidden': 'true' }, h('i', { style: () => `width:${Math.min(100, (ctx.ficha.pv / ctx.calc.pvMaximo) * 100)}%` }))),
    h('div', { class: 'linha' }, quanto, h('button', { type: 'button', class: 'secundario', onclick: () => alterar(-1) }, 'Dano'), h('button', { type: 'button', class: 'secundario', onclick: () => alterar(1) }, 'Cura'), entrada('pvTemporario', 'Temporários', { tipo: 'number', min: 0 }), automatico('pvMaximo', 'Máximo', () => ctx.calc.pvCalculado, { min: 1 })),
    bloco(() => ctx.ficha.pv === 0, () => (ctx.ficha.pv === 0 ? h('div', { class: 'mortes' }, morte('sucessos', 'Sucessos contra a morte'), morte('falhas', 'Falhas contra a morte')) : null)),
    h(
      'div',
      { class: 'numeros' },
      automatico('ca', 'Classe de armadura', () => ctx.calc.caCalculada, { min: 0 }),
      h('div', { class: 'campo' }, h('span', {}, 'Iniciativa'), h('button', { type: 'button', class: 'rolar', onclick: () => rolarTeste('Iniciativa', ctx.calc.mods.dex) }, () => comSinal(ctx.calc.mods.dex))),
      automatico('deslocamento', 'Deslocamento (m)', () => String(ctx.calc.deslocamentoCalculado).replace('.', ','), { min: 0, step: 0.5 }),
      h('div', { class: 'campo' }, h('span', {}, 'Proficiência'), h('output', {}, () => comSinal(ctx.calc.prof))),
      h('div', { class: 'campo' }, h('span', {}, 'Percepção passiva'), h('output', {}, () => ctx.calc.percepcaoPassiva)),
      h('div', { class: 'campo' }, h('span', {}, 'Dados de vida'), h('button', { type: 'button', class: 'rolar', title: 'Gastar um e recuperar PV', onclick: usarDadoVida }, () => `${ctx.ficha.nivel - ctx.ficha.dadosVidaGastos}/${ctx.ficha.nivel} d${ctx.calc.dadoVida}`)),
    ),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'secundario', onclick: () => { ctx.aplicar(descansoLongo(ctx.ficha, ctx.calc)); aviso('Descanso longo: PV, espaços de magia e metade dos dados de vida recuperados.'); } }, 'Descanso longo'), entrada('inspiracao', 'Inspiração', { tipo: 'checkbox' })),
  );
}

function ataques({ ctx, entrada }) {
  const adicionar = (nome) => {
    const arma = ctx.livro.armas.find((a) => a.nome === nome);
    const { mods } = ctx.calc;
    const atributo = arma?.distancia || (arma?.acuidade && mods.dex > mods.str) ? 'dex' : 'str';
    ctx.mudar('ataques', [...ctx.ficha.ataques, { nome: arma?.nome ?? '', atributo, proficiente: true, bonus: 0, dano: arma?.dano ?? '1d6', tipo: arma?.tipo ?? '' }]);
  };
  const seletor = h('select', { 'aria-label': 'Adicionar ataque', onchange: () => { adicionar(seletor.value); seletor.value = ''; } }, h('option', { value: '' }, 'Adicionar ataque'), h('option', { value: '-' }, 'Ataque próprio'), ctx.livro.armas.map((a) => h('option', { value: a.nome }, `${a.nome} (${a.dano || 'sem dano'})`)));
  return h(
    'section',
    { class: 'ataques' },
    h('h3', {}, 'Ataques'),
    bloco(
      () => ctx.ficha.ataques.length,
      () =>
        ctx.ficha.ataques.map((_, i) => {
          const atual = () => ctx.ficha.ataques[i];
          const nome = () => atual().nome || 'Ataque';
          const valores = () => calcularAtaque(atual(), ctx.calc);
          const dano = (critico) => () => {
            if (!rolarExpressao(`Dano de ${nome()}`, comBonus(atual().dano, valores().dano), critico)) aviso(`Não entendi o dano "${atual().dano}". Use algo como 1d8.`, true);
          };
          return h(
            'div',
            { class: 'ataque' },
            h('div', { class: 'ataque-rolar' }, h('strong', {}, nome), h('button', { type: 'button', class: 'rolar', onclick: () => rolarTeste(`Ataque com ${nome()}`, valores().acerto) }, () => `Atacar ${comSinal(valores().acerto)}`), h('button', { type: 'button', class: 'rolar', onclick: dano(false) }, () => `Dano ${atual().dano}${valores().dano ? comSinal(valores().dano) : ''}`), h('button', { type: 'button', class: 'rolar', onclick: dano(true) }, 'Crítico')),
            h('details', {}, h('summary', {}, () => `Editar${atual().tipo ? ` (${atual().tipo})` : ''}`), h('div', { class: 'linha' }, entrada(`ataques.${i}.nome`, 'Nome'), entrada(`ataques.${i}.atributo`, 'Atributo', { tipo: 'select', opcoes: Object.entries(ATRIBUTOS) }), entrada(`ataques.${i}.dano`, 'Dano'), entrada(`ataques.${i}.tipo`, 'Tipo'), entrada(`ataques.${i}.bonus`, 'Bônus', { tipo: 'number' }), entrada(`ataques.${i}.proficiente`, 'Proficiente', { tipo: 'checkbox' }), entrada(`ataques.${i}.danoSemAtributo`, 'Dano sem atributo (magia)', { tipo: 'checkbox' })), h('button', { type: 'button', class: 'secundario', onclick: () => ctx.mudar('ataques', ctx.ficha.ataques.filter((_, j) => j !== i)) }, 'Remover')),
          );
        }),
    ),
    seletor,
  );
}

function recursos({ ctx }) {
  return bloco(
    () => ctx.calc.recursos,
    () => (ctx.calc.recursos.length ? h('section', { class: 'recursos' }, h('h3', {}, `Recursos de ${ctx.calc.classe.nome}`), h('dl', {}, ctx.calc.recursos.map(([nome, valor]) => h('div', {}, h('dt', {}, nome), h('dd', {}, valor))))) : null),
  );
}

// ---------- Habilidades
/** Botão na linha da habilidade ou magia. ler() devolve [nome, texto] na hora do clique. */
const paraChat = (ler) =>
  h('button', {
    type: 'button',
    class: 'para-chat',
    title: 'Mandar a descrição no chat',
    'aria-label': () => `Mandar a descrição de ${ler()[0]} no chat`,
    onclick: (e) => {
      e.preventDefault(); // o clique não abre nem fecha a linha
      const [nome, texto] = ler();
      if (texto.trim()) mandarDescricao(nome, texto);
      else aviso(`Escreva o texto de ${nome} para mandar no chat.`);
    },
  }, 'Descrição');
const textoMagia = (m) => [detalhesMagia(m).join('. '), m.texto].filter(Boolean).join('\n');

const expandir = (item, titulo = item.nome) =>
  h(
    'details',
    { class: 'habilidade' },
    h('summary', {}, titulo, item.nivel ? h('small', {}, `nível ${item.nivel}`) : null, item.texto && paraChat(() => [titulo, item.texto])),
    paragrafos(item.texto),
    item.opcoes?.map((o) => expandir(o)),
  );

function abaHabilidades({ ctx, entrada }) {
  const grupo = (titulo, itens, extra) => (itens.length || extra ? h('section', {}, h('h3', {}, titulo), extra, itens.map((i) => expandir(i))) : null);
  const origem = (item) => (item?.url ? h('p', { class: 'dica' }, 'Fonte: ', h('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer' }, 'D&D Wiki'), ', licença GFDL 1.3.') : null);
  return bloco(
    () => [ctx.ficha.classe, ctx.ficha.raca, ctx.ficha.subclasse, ctx.ficha.subraca, ctx.ficha.nivel, ctx.ficha.antecedente, ctx.ficha.talentos.length],
    () => {
      const { classe, subclasse, raca, subraca, antecedente, daClasse, daSubclasse, tracos, doAntecedente } = ctx.calc;
      const livre = [raca?.bonusLivre, raca?.idiomas].filter(Boolean).map((t) => h('p', { class: 'dica' }, t));
      return [
        !classe && !raca ? h('p', { class: 'vazio' }, 'Escolha raça e classe no topo da ficha para ver as habilidades aqui.') : null,
        classe && grupo(`${classe.nome}`, daClasse, [origem(classe), !subclasse && classe.subclasses.length ? h('p', { class: 'dica' }, 'A subclasse é escolhida no topo da ficha.') : null]),
        subclasse && grupo(subclasse.nome, daSubclasse, daSubclasse.length ? null : h('p', { class: 'dica' }, 'As habilidades desta subclasse aparecem nos próximos níveis.')),
        raca && grupo([raca.nome, subraca?.nome].filter(Boolean).join(', '), tracos, [origem(raca), livre]),
        antecedente && grupo(antecedente.nome, doAntecedente, [origem(antecedente), [['Perícias à escolha', antecedente.periciasLivre], ['Ferramentas', antecedente.ferramentas], ['Idiomas', antecedente.idiomas]].filter(([, t]) => t).map(([nome, t]) => h('p', { class: 'dica' }, `${nome}: ${t}`))]),
        talentos({ ctx, entrada }),
      ];
    },
    { class: 'habilidades' },
  );
}

function talentos({ ctx, entrada }) {
  const seletor = h('select', { 'aria-label': 'Adicionar talento', onchange: () => ctx.mudar('talentos', [...ctx.ficha.talentos, { nome: seletor.value === '-' ? '' : seletor.value, texto: '' }]) }, h('option', { value: '' }, 'Adicionar talento'), h('option', { value: '-' }, 'Talento ou anotação própria'), ctx.livro.talentos.map((t) => h('option', { value: t.nome }, t.nome)));
  return h(
    'section',
    {},
    h('h3', {}, 'Talentos e outras habilidades'),
    ctx.ficha.talentos.map((t, i) => {
      const doLivro = ctx.livro.talentos.find((x) => x.nome === t.nome);
      const remover = h('button', { type: 'button', class: 'secundario', onclick: () => ctx.mudar('talentos', ctx.ficha.talentos.filter((_, j) => j !== i)) }, 'Remover');
      if (doLivro) {
        const el = expandir(doLivro);
        el.append(remover);
        return el;
      }
      return h('details', { class: 'habilidade', open: !t.nome }, h('summary', {}, () => ctx.ficha.talentos[i]?.nome || 'Sem nome', paraChat(() => [ctx.ficha.talentos[i]?.nome || 'Sem nome', ctx.ficha.talentos[i]?.texto ?? ''])), entrada(`talentos.${i}.nome`, 'Nome'), entrada(`talentos.${i}.texto`, 'Texto', { tipo: 'textarea' }), remover);
    }),
    seletor,
  );
}

// ---------- Magias
export const detalhesMagia = (m) => [`${circulo(m.nivel).replace('Truques', 'Truque')} de ${m.escola}${m.ritual ? ' (ritual)' : ''}`, `Tempo de conjuração: ${m.tempo}`, `Alcance: ${m.alcance}`, `Componentes: ${m.componentes}`, `Duração: ${m.duracao}`];
export const magiasDaFicha = ({ ficha, livro }) =>
  ficha.magias
    .map((m, i) => ({ ...m, ...(m.id && livro.magias.find((x) => x.id === m.id)), i }))
    .sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome));

function abaMagias({ ctx, entrada }) {
  return [
    h(
      'section',
      { class: 'numeros' },
      h('div', { class: 'campo' }, h('span', {}, 'CD das magias'), h('output', {}, () => ctx.calc.cdMagia ?? 'Não conjura')),
      h('div', { class: 'campo' }, h('span', {}, 'Ataque mágico'), h('button', { type: 'button', class: 'rolar', disabled: () => !ctx.calc.conjuracao, onclick: () => rolarTeste('Ataque mágico', ctx.calc.ataqueMagia) }, () => (ctx.calc.conjuracao ? comSinal(ctx.calc.ataqueMagia) : 'Não tem'))),
      h('div', { class: 'campo' }, h('span', {}, 'Atributo'), h('output', {}, () => ATRIBUTOS[ctx.calc.conjuracao] ?? 'Nenhum')),
    ),
    bloco(
      () => ctx.calc.espacos,
      () =>
        ctx.calc.espacos.some(Boolean)
          ? h('section', { class: 'espacos' }, h('h3', {}, 'Espaços de magia'), ctx.calc.espacos.map((total, i) => total > 0 && h('div', { class: 'espaco' }, h('span', {}, circulo(i + 1)), Array.from({ length: total }, (_, n) => h('button', { type: 'button', class: 'marca', 'aria-label': `Espaço ${n + 1} do ${circulo(i + 1)}`, 'aria-pressed': () => String(n < ctx.ficha.espacosGastos[i]), onclick: () => ctx.mudar(`espacosGastos.${i}`, ctx.ficha.espacosGastos[i] === n + 1 ? n : n + 1) })))), h('div', { class: 'acoes' }, h('p', { class: 'dica' }, 'Marcado é gasto. O descanso longo devolve todos.'), h('button', { type: 'button', class: 'secundario', onclick: () => ctx.mudar('espacosGastos', Array(9).fill(0)) }, 'Recuperar espaços')))
          : null,
    ),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', onclick: () => buscarMagia(ctx) }, 'Adicionar magia'), h('button', { type: 'button', class: 'secundario', onclick: () => ctx.mudar('magias', [...ctx.ficha.magias, { id: '', nome: 'Magia nova', nivel: 0, texto: '', preparada: false }]) }, 'Criar magia própria')),
    bloco(
      () => ctx.ficha.magias.map((m) => [m.id, m.id ? 0 : m.nivel]),
      () => {
        const magias = magiasDaFicha(ctx);
        if (!magias.length) return h('p', { class: 'vazio' }, 'Nenhuma magia na ficha. Adicione as que o personagem conhece ou prepara.');
        return [...new Set(magias.map((m) => m.nivel))].map((n) =>
          h(
            'section',
            {},
            h('h3', {}, circulo(n)),
            magias
              .filter((m) => m.nivel === n)
              .map((m) =>
                h(
                  'div',
                  { class: 'magia' },
                  n > 0 && entrada(`magias.${m.i}.preparada`, '', { tipo: 'checkbox', 'aria-label': `${m.nome} preparada`, title: 'Preparada' }),
                  h(
                    'details',
                    { class: 'habilidade' },
                    h('summary', {}, () => (m.id ? m.nome : ctx.ficha.magias[m.i]?.nome || 'Sem nome'), m.escola && h('small', {}, [m.tempo.split(',')[0], m.alcance, m.duracao.startsWith('Concentração') && 'concentração', m.ritual && 'ritual'].filter(Boolean).join(', ')), paraChat(() => (m.escola ? [m.nome, textoMagia(m)] : [ctx.ficha.magias[m.i]?.nome || 'Sem nome', ctx.ficha.magias[m.i]?.texto ?? '']))),
                    m.escola ? [h('p', { class: 'dica' }, detalhesMagia(m).join('. ')), paragrafos(m.texto)] : [entrada(`magias.${m.i}.nome`, 'Nome'), entrada(`magias.${m.i}.nivel`, 'Círculo (0 = truque)', { tipo: 'number', min: 0, max: 9 }), entrada(`magias.${m.i}.texto`, 'Texto', { tipo: 'textarea' })],
                    h('button', { type: 'button', class: 'secundario', onclick: () => ctx.mudar('magias', ctx.ficha.magias.filter((_, j) => j !== m.i)) }, 'Remover da ficha'),
                  ),
                ),
              ),
          ),
        );
      },
      { class: 'habilidades' },
    ),
  ];
}

function buscarMagia(ctx) {
  // cavaleiro e trapaceiro arcanos usam a lista do mago
  const doLivro = ctx.livro.classes.some((c) => c.id === ctx.ficha.classe.id && c.conjuracao);
  const filtros = { nome: '', classe: doLivro ? ctx.ficha.classe.id : ctx.calc.subclasse?.conjuracao ? 'wizard' : '', nivel: '' };
  const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  janela(
    'Adicionar magia',
    () => {
      const lista = h('ul', { class: 'opcoes magias' });
      const desenhar = () => {
        const achadas = ctx.livro.magias.filter((m) => semAcento(m.nome).includes(semAcento(filtros.nome)) && (!filtros.classe || m.classes.includes(filtros.classe)) && (filtros.nivel === '' || m.nivel === Number(filtros.nivel)));
        lista.replaceChildren(
          ...(achadas.length ? [] : [h('li', { class: 'vazio' }, ctx.livro.magias.length ? 'Nenhuma magia com esses filtros.' : 'O mestre ainda não enviou o conteúdo do livro.')]),
          ...achadas.map((m) => {
            const tem = ctx.ficha.magias.some((x) => x.id === m.id);
            const botao = h('button', { type: 'button', class: 'secundario', disabled: tem, onclick: () => { ctx.mudar('magias', [...ctx.ficha.magias, { id: m.id, nome: m.nome, nivel: m.nivel, texto: '', preparada: false }]); botao.disabled = true; botao.textContent = 'Na ficha'; } }, tem ? 'Na ficha' : 'Adicionar');
            return h('li', {}, h('details', { class: 'habilidade' }, h('summary', {}, m.nome, h('small', {}, circulo(m.nivel).replace('Truques', 'truque'))), h('p', { class: 'dica' }, detalhesMagia(m).join('. ')), paragrafos(m.texto)), botao);
          }),
        );
      };
      const filtro = (chave, rotulo, extra) => campo({ rotulo, ler: () => filtros[chave], gravar: (v) => { filtros[chave] = v; desenhar(); }, ...extra });
      desenhar();
      return [
        h(
          'div',
          { class: 'linha' },
          filtro('nome', 'Nome', { tipo: 'search' }),
          filtro('classe', 'Classe', { tipo: 'select', opcoes: [['', 'Todas'], ...ctx.livro.classes.filter((c) => c.conjuracao).map((c) => [c.id, c.nome])] }),
          filtro('nivel', 'Círculo', { tipo: 'select', opcoes: [['', 'Todos'], ...Array.from({ length: 10 }, (_, n) => [n, circulo(n)])] }),
        ),
        lista,
      ];
    },
    'larga',
  );
}

// ---------- Itens e história
function abaItens({ ctx, longo }) {
  return h(
    'div',
    { class: 'textos' },
    bloco(
      () => [ctx.ficha.classe, ctx.ficha.antecedente],
      () => {
        const { classe, antecedente } = ctx.calc;
        if (!classe && !antecedente) return null;
        return h('details', { class: 'habilidade' }, h('summary', {}, 'Equipamento inicial e proficiências'), classe && [h('h4', {}, classe.nome), classe.armaduras && h('p', {}, `Armaduras: ${classe.armaduras}`), classe.armas && h('p', {}, `Armas: ${classe.armas}`), classe.ferramentas && h('p', {}, `Ferramentas: ${classe.ferramentas}`), paragrafos(classe.equipamento)], antecedente && [h('h4', {}, antecedente.nome), paragrafos(antecedente.equipamento)]);
      },
    ),
    longo('equipamento', 'Equipamento', 10),
    longo('dinheiro', 'Dinheiro', 2),
    longo('proficiencias', 'Idiomas e outras proficiências', 4),
  );
}

const abaHistoria = ({ ctx, entrada, longo }) =>
  h('div', { class: 'textos' }, h('div', { class: 'linha' }, entrada('jogador', 'Jogador'), entrada('tendencia', 'Tendência'), entrada('xp', 'Experiência', { tipo: 'number', min: 0 })), longo('personalidade', 'Personalidade, ideais, vínculos e defeitos', 6), bloco(() => ctx.ficha.antecedente, () => ctx.calc.antecedente?.sugestoes?.map((s) => expandir(s, `${ctx.calc.antecedente.nome}: ${s.nome}`))), longo('aparencia', 'Aparência', 4), longo('historia', 'História', 10), longo('notas', 'Anotações', 8));

export const resumo = (calc, ficha) => [calc.raca?.nome, calc.classe?.nome].filter(Boolean).join(' ').concat(`${calc.raca || calc.classe ? ', nível' : 'Nível'} ${ficha.nivel}`);
export { emMetros };
