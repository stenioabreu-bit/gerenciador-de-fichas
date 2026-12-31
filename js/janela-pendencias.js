// Aviso do que falta na ficha, com uma janela para resolver cada item com calma.
import { ATRIBUTOS, PERICIAS, comSinal } from './regras.js';
import { buscarMagia, circulo, paragrafos, trocarParte } from './ficha.js';
import { abertas, circuloMaximo, novidades, opcoesDe, pendencias, periciasDevidas, quantos } from './pendencias.js';
import { bloco, campo, h, janela } from './tela.js';

const botao = (rotulo, onclick, classe = 'secundario') => h('button', { type: 'button', class: classe, onclick }, rotulo);
const pronto = (fechar) => h('div', { class: 'acoes' }, botao('Pronto', fechar, 'principal'));
/** Linha viva com o que ainda falta de um tipo. */
const contador = (ctx, id) => h('p', { class: 'conta', role: 'status' }, () => pendencias(ctx.ficha, ctx.calc).find((p) => (p.nome ?? p.tipo) === id)?.texto ?? 'Tudo certo aqui.');
const completo = (ctx, id) => !pendencias(ctx.ficha, ctx.calc).some((p) => (p.nome ?? p.tipo) === id);
const marcar = (rotulo, extra) => campo({ rotulo, tipo: 'checkbox', ...extra });

/** Sub-raça ou subclasse, com o texto de cada uma para comparar. */
function escolherSub(ctx, tipo) {
  const lista = tipo === 'subraca' ? ctx.calc.raca.subracas : ctx.calc.classe.subclasses;
  janela(tipo === 'subraca' ? 'Escolher sub-raça' : 'Escolher subclasse', (fechar) =>
    h('ul', { class: 'opcoes magias' }, lista.map((s) => h('li', {}, h('details', { class: 'habilidade' }, h('summary', {}, s.nome), (s.habilidades ?? s.tracos).map((x) => [h('h4', {}, x.nivel ? `${x.nome} (nível ${x.nivel})` : x.nome), paragrafos(x.texto)])), botao('Escolher', () => { ctx.mudar(tipo, s.id); fechar(); })))), 'larga');
}

function distribuir(ctx, caminho, titulo, dica, id) {
  janela(titulo, (fechar) => [
    h('p', { class: 'dica' }, dica),
    id && contador(ctx, id),
    h('div', { class: 'numeros' }, Object.entries(ATRIBUTOS).map(([a, nome]) => campo({ rotulo: nome, tipo: 'number', min: caminho === 'atributos' ? 1 : -10, max: caminho === 'atributos' ? 30 : 10, ler: () => ctx.ficha[caminho][a], gravar: (v) => ctx.mudar(`${caminho}.${a}`, v) }))),
    h('p', { class: 'dica' }, () => `Total: ${Object.entries(ATRIBUTOS).map(([a, nome]) => `${nome} ${ctx.calc.totais[a]} (${comSinal(ctx.calc.mods[a])})`).join(', ')}`),
    pronto(fechar),
  ]);
}

function escolherPericias(ctx, especializar) {
  const { daClasse, doAntecedente } = periciasDevidas(ctx.calc);
  const origem = (id) => [doAntecedente.includes(id) && 'antecedente', daClasse.includes(id) && 'classe'].filter(Boolean).join(', ');
  const ids = Object.keys(PERICIAS).filter((id) => !especializar || ctx.ficha.pericias[id]);
  if (!especializar) ids.sort((a, b) => Boolean(origem(b)) - Boolean(origem(a)));
  janela(especializar ? 'Escolher especializações' : 'Escolher perícias', (fechar) => [
    h('p', { class: 'dica' }, especializar ? 'Escolha entre as perícias em que o personagem já é proficiente.' : `Ao lado está de onde cada uma pode vir. ${ctx.calc.classe?.pericias.escolher ? `${ctx.calc.classe.nome} escolhe ${ctx.calc.classe.pericias.escolher}.` : ''} A raça pode dar outras.`),
    contador(ctx, especializar ? 'especializacao' : 'pericias'),
    ids.length ? null : h('p', { class: 'vazio' }, 'Escolha primeiro as perícias.'),
    h('div', { class: 'marcados' }, ids.map((id) => marcar(origem(id) && !especializar ? `${PERICIAS[id][0]} (${origem(id)})` : PERICIAS[id][0], { disabled: () => !(ctx.ficha.pericias[id] > (especializar ? 1 : 0)) && completo(ctx, especializar ? 'especializacao' : 'pericias'), ler: () => ctx.ficha.pericias[id] > (especializar ? 1 : 0), gravar: (sim) => ctx.mudar(`pericias.${id}`, especializar ? (sim ? 2 : 1) : sim ? 1 : 0) }))),
    pronto(fechar),
  ]);
}

/** Opções de uma habilidade: estilo de luta, invocações, metamágica... */
export function escolherOpcoes(ctx, nome) {
  const { opcoes } = [...ctx.calc.daClasse, ...ctx.calc.daSubclasse].find((x) => x.nome === nome);
  const total = opcoesDe(nome, ctx.calc, ctx.ficha.nivel);
  const atuais = () => ctx.ficha.escolhas[nome] ?? [];
  const trocar = (opcao, sim) => {
    const outras = atuais().filter((x) => x !== opcao);
    // com uma escolha só, marcar outra troca
    ctx.mudar('escolhas', { ...ctx.ficha.escolhas, [nome]: sim ? [...(total === 1 ? [] : outras), opcao] : outras });
  };
  janela(nome, (fechar) => [
    h('p', { class: 'dica' }, `Neste nível você fica com ${quantos(total, 'opção', 'opções')}. Abra cada uma para ler.`),
    contador(ctx, nome),
    h('div', {}, opcoes.map((o) => h('div', { class: 'magia' }, campo({ tipo: 'checkbox', 'aria-label': `Escolher ${o.nome}`, disabled: () => total > 1 && !atuais().includes(o.nome) && atuais().length >= total, ler: () => atuais().includes(o.nome), gravar: (sim) => trocar(o.nome, sim) }), h('div', { class: 'rolavel' }, h('details', { class: 'habilidade' }, h('summary', {}, o.nome), paragrafos(o.texto)))))),
    pronto(fechar),
  ], 'larga');
}

function prepararMagias(ctx) {
  const doGrimorio = ctx.calc.classe.id === 'wizard';
  janela('Preparar magias', (fechar) => [
    contador(ctx, 'preparar'),
    bloco(
      () => ctx.ficha.magias.map((m) => m.nome),
      () => {
        const magias = ctx.ficha.magias.map((m, i) => ({ ...m, i })).filter((m) => m.nivel > 0).sort((a, b) => a.nivel - b.nivel || a.nome.localeCompare(b.nome));
        if (!magias.length) return h('p', { class: 'vazio' }, 'Nenhuma magia de círculo na ficha ainda.');
        return h('div', { class: 'marcados' }, magias.map(({ i, nome, nivel }) => marcar(`${nome} (${nivel}º)`, { ler: () => ctx.ficha.magias[i]?.preparada, gravar: (sim) => ctx.mudar(`magias.${i}.preparada`, sim) })));
      },
    ),
    h('div', { class: 'acoes' }, botao('Pronto', fechar, 'principal'), botao('Adicionar magias', () => buscarMagia(ctx, { ate: circuloMaximo(ctx.calc, ctx.ficha.nivel), preparada: !doGrimorio, conta: contador(ctx, doGrimorio ? 'magias' : 'preparar') }))),
  ]);
}

function anotar(ctx, chave, titulo) {
  const { classe, raca, antecedente } = ctx.calc;
  const ajuda = chave === 'equipamento' ? [classe?.equipamento, antecedente?.equipamento] : [raca?.idiomas, antecedente?.idiomas && `Idiomas do antecedente: ${antecedente.idiomas}`, classe?.armaduras && `Armaduras: ${classe.armaduras}`, classe?.armas && `Armas: ${classe.armas}`, classe?.ferramentas && `Ferramentas: ${classe.ferramentas}`, antecedente?.ferramentas && `Ferramentas do antecedente: ${antecedente.ferramentas}`];
  janela(titulo, (fechar) => [h('div', { class: 'dica' }, ajuda.filter(Boolean).map(paragrafos)), campo({ rotulo: titulo, tipo: 'textarea', rows: 6, ler: () => ctx.ficha[chave], gravar: (v) => ctx.mudar(chave, v) }), pronto(fechar)]);
}

const RESOLVER = {
  raca: (ctx) => trocarParte(ctx, 'raca'),
  classe: (ctx) => trocarParte(ctx, 'classe'),
  antecedente: (ctx) => trocarParte(ctx, 'antecedente'),
  subraca: (ctx) => escolherSub(ctx, 'subraca'),
  subclasse: (ctx) => escolherSub(ctx, 'subclasse'),
  atributos: (ctx) => distribuir(ctx, 'atributos', 'Valores de atributo', 'Escreva os valores antes dos bônus da raça. O conjunto padrão é 15, 14, 13, 12, 10 e 8.', 'atributos'),
  aumento: (ctx) => distribuir(ctx, 'ajustes', 'Aumentos de atributo', 'Escreva aqui o que somar a cada atributo. Se preferir um talento, adicione-o na aba Habilidades: ele vale 2 pontos.', 'aumento'),
  pericias: (ctx) => escolherPericias(ctx, false),
  especializacao: (ctx) => escolherPericias(ctx, true),
  opcoes: (ctx, { nome }) => escolherOpcoes(ctx, nome),
  truques: (ctx) => buscarMagia(ctx, { nivel: '0', conta: contador(ctx, 'truques') }),
  magias: (ctx) => buscarMagia(ctx, { ate: circuloMaximo(ctx.calc, ctx.ficha.nivel), conta: contador(ctx, 'magias') }),
  preparar: prepararMagias,
  equipamento: (ctx) => anotar(ctx, 'equipamento', 'Equipamento'),
  proficiencias: (ctx) => anotar(ctx, 'proficiencias', 'Idiomas e outras proficiências'),
};

const temNovidade = ({ ficha, calc }) => Boolean(calc.classe && ficha.nivelVisto !== null && ficha.nivelVisto < ficha.nivel);

export function abrirPendencias(ctx) {
  const { nivel } = ctx.ficha;
  const novas = temNovidade(ctx) ? novidades(ctx.ficha, ctx.ficha.nivelVisto, ctx.livro) : [];
  const conteudo = h('div', { class: 'pendencias' });
  janela(novas.length ? `Nível ${nivel}` : 'Escolhas da ficha', (fechar) => {
    conteudo.append(
      ...[
        novas.length && h('section', {}, h('p', {}, `No nível ${nivel} você tem acesso a:`), h('ul', { class: 'novidades' }, novas.map((n) => h('li', {}, n)))),
        bloco(
          () => [abertas(ctx.ficha, ctx.calc), ctx.ficha.dispensadas],
          () => {
            const lista = abertas(ctx.ficha, ctx.calc);
            const escondidas = pendencias(ctx.ficha, ctx.calc).length - lista.length;
            return [
              lista.length
                ? h('ul', {}, lista.map((p) => h('li', {}, h('div', {}, h('strong', {}, p.texto), p.dica && h('small', {}, p.dica)), botao(['equipamento', 'proficiencias'].includes(p.tipo) ? 'Anotar' : 'Escolher', () => RESOLVER[p.tipo](ctx, p), 'principal'), h('button', { type: 'button', class: 'link', title: 'Some da lista; volta se um nível novo pedir mais', onclick: () => ctx.mudar('dispensadas', [...ctx.ficha.dispensadas, p.id]) }, 'Dispensar'))))
                : h('p', {}, 'Tudo escolhido. Sua ficha está em dia.'),
              escondidas > 0 && h('p', { class: 'dica' }, `${quantos(escondidas, 'item dispensado', 'itens dispensados')}. `, h('button', { type: 'button', class: 'link', onclick: () => ctx.mudar('dispensadas', []) }, 'Mostrar de novo')),
            ];
          },
        ),
        h('div', { class: 'acoes' }, botao('Fechar', fechar)),
      ].filter(Boolean),
    );
    return conteudo;
  }, 'larga');
  conteudo.closest('dialog').addEventListener('close', () => temNovidade(ctx) && ctx.aplicar({ nivelVisto: ctx.ficha.nivel }));
}

/** Faixa no topo da ficha; some quando não falta nada. */
export const avisoPendencias = (ctx) =>
  bloco(
    () => [abertas(ctx.ficha, ctx.calc).map((p) => p.texto), temNovidade(ctx) && ctx.ficha.nivel],
    () => {
      const lista = abertas(ctx.ficha, ctx.calc);
      const novo = temNovidade(ctx);
      if (!lista.length && !novo) return null;
      const resto = lista.length - 2;
      return h('div', { class: 'conferir acoes' }, h('span', {}, novo && h('strong', {}, `Você chegou ao nível ${ctx.ficha.nivel}. `), lista.slice(0, 2).map((p) => `${p.texto}${p.tipo === 'opcoes' ? ` (${p.nome})` : ''}. `), resto > 0 && `E mais ${quantos(resto, 'item', 'itens')}.`), botao(lista.length ? 'Escolher com calma' : 'Ver o que mudou', () => abrirPendencias(ctx)));
    },
    { class: 'opcional', role: 'status' },
  );
/** Depois de mudar o nível: mostra o que chegou, se subiu. */
export const mostrarNivelNovo = (ctx) => temNovidade(ctx) && abrirPendencias(ctx);
