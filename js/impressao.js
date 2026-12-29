// Versão da ficha para papel: montada na hora e impressa pelo navegador ("Salvar como PDF").
import { circulo, detalhesMagia, magiasDaFicha, paragrafos } from './ficha.js';
import { ATRIBUTOS, PERICIAS, calcularAtaque, comSinal, emMetros } from './regras.js';
import { campo, h, janela } from './tela.js';

export function gerarPdf(ctx) {
  const opcoes = { habilidades: true, magias: true };
  janela('Gerar PDF', (fechar) => [
    h('p', {}, 'O navegador abre a impressão. Em Destino, escolha "Salvar como PDF".'),
    campo({ rotulo: 'Incluir o texto das habilidades', tipo: 'checkbox', ler: () => opcoes.habilidades, gravar: (v) => (opcoes.habilidades = v) }),
    campo({ rotulo: 'Incluir o texto das magias', tipo: 'checkbox', ler: () => opcoes.magias, gravar: (v) => (opcoes.magias = v) }),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', onclick: () => { fechar(); imprimir(ctx, opcoes); } }, 'Gerar PDF')),
  ]);
}

async function imprimir(ctx, opcoes) {
  document.getElementById('impressao').replaceChildren(...folha(ctx, opcoes));
  const titulo = document.title;
  document.title = ctx.ficha.nome || 'Ficha'; // vira o nome do arquivo
  await document.fonts.ready;
  window.print();
  document.title = titulo;
}

export function folha({ ficha, calc, livro }, opcoes) {
  const numero = (nome, valor) => h('div', { class: 'p-numero' }, h('b', {}, valor), h('span', {}, nome));
  const item = (x, comTexto) => h('article', { class: 'p-item' }, h('h4', {}, x.nome, x.nivel ? h('small', {}, `nível ${x.nivel}`) : null), comTexto && [paragrafos(x.texto), x.opcoes?.map((o) => h('div', { class: 'p-opcao' }, h('h5', {}, o.nome), paragrafos(o.texto)))]);
  const secao = (titulo, conteudo, classe = '') => (conteudo?.length ? h('section', { class: `p-secao ${classe}` }, h('h2', {}, titulo), conteudo) : null);
  const antecedente = livro.antecedentes.find((a) => a.nome === ficha.antecedente);
  const talentos = ficha.talentos.map((t) => livro.talentos.find((x) => x.nome === t.nome) ?? t);
  const magias = magiasDaFicha({ ficha, livro });
  const grau = (n) => h('i', { class: `p-grau g${n}` });

  return [
    h(
      'header',
      { class: 'p-topo' },
      h('h1', {}, ficha.nome || 'Sem nome'),
      h('p', {}, [[calc.raca?.nome, calc.subraca?.nome].filter(Boolean).join(', '), [calc.classe?.nome, calc.subclasse?.nome].filter(Boolean).join(', '), `Nível ${ficha.nivel}`, ficha.antecedente, ficha.tendencia, ficha.jogador && `Jogador: ${ficha.jogador}`].filter(Boolean).map((t) => h('span', {}, t))),
    ),
    h(
      'div',
      { class: 'p-frente' },
      h('div', { class: 'p-atributos' }, Object.entries(ATRIBUTOS).map(([a, nome]) => h('div', {}, h('span', {}, nome), h('b', {}, comSinal(calc.mods[a])), h('small', {}, calc.totais[a])))),
      h(
        'div',
        { class: 'p-pericias' },
        h('h3', {}, 'Testes de resistência'),
        h('ul', {}, Object.entries(ATRIBUTOS).map(([a, nome]) => h('li', {}, grau(calc.proficientes.includes(a) ? 1 : 0), nome, h('b', {}, comSinal(calc.salvaguardas[a]))))),
        h('h3', {}, 'Perícias'),
        h('ul', {}, Object.entries(PERICIAS).map(([id, [nome]]) => h('li', {}, grau(ficha.pericias[id]), nome, h('b', {}, comSinal(calc.pericias[id]))))),
      ),
      h(
        'div',
        { class: 'p-combate' },
        h('div', { class: 'p-numeros' }, numero('Classe de armadura', calc.ca), numero('Iniciativa', comSinal(calc.mods.dex)), numero('Deslocamento', emMetros(calc.deslocamento)), numero('Proficiência', comSinal(calc.prof)), numero('Percepção passiva', calc.percepcaoPassiva), numero('Dados de vida', `${ficha.nivel}d${calc.dadoVida}`)),
        h('div', { class: 'p-pv' }, h('span', {}, 'Pontos de vida'), h('b', {}, `máximo ${calc.pvMaximo}`)),
        ficha.ataques.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Ataque'), h('th', {}, 'Acerto'), h('th', {}, 'Dano'))), h('tbody', {}, ficha.ataques.map((a) => { const v = calcularAtaque(a, calc); return h('tr', {}, h('td', {}, a.nome || 'Ataque'), h('td', {}, comSinal(v.acerto)), h('td', {}, `${a.dano}${v.dano ? comSinal(v.dano) : ''} ${a.tipo}`)); }))) : null,
        calc.recursos.length ? h('dl', {}, calc.recursos.map(([n, v]) => h('div', {}, h('dt', {}, n), h('dd', {}, v)))) : null,
        ficha.equipamento && [h('h3', {}, 'Equipamento'), paragrafos(ficha.equipamento)],
        ficha.dinheiro && [h('h3', {}, 'Dinheiro'), paragrafos(ficha.dinheiro)],
        ficha.proficiencias && [h('h3', {}, 'Idiomas e proficiências'), paragrafos(ficha.proficiencias)],
      ),
    ),
    secao('Habilidades', [...calc.daClasse, ...calc.daSubclasse, ...calc.tracos, ...(antecedente?.caracteristica ? [antecedente.caracteristica] : []), ...talentos].map((x) => item(x, opcoes.habilidades)), opcoes.habilidades ? 'p-colunas' : 'p-lista'),
    magias.length
      ? h(
          'section',
          { class: 'p-secao' },
          h('h2', {}, 'Magias'),
          calc.conjuracao && h('p', { class: 'p-linha' }, `${ATRIBUTOS[calc.conjuracao]}, CD ${calc.cdMagia}, ataque ${comSinal(calc.ataqueMagia)}`),
          calc.espacos.some(Boolean) && h('p', { class: 'p-linha' }, calc.espacos.map((n, i) => n > 0 && h('span', { class: 'p-espaco' }, circulo(i + 1), Array.from({ length: n }, () => h('i', {}))))),
          h('div', { class: opcoes.magias ? 'p-colunas' : 'p-lista' }, magias.map((m) => h('article', { class: 'p-item' }, h('h4', {}, m.nome, h('small', {}, `${circulo(m.nivel).replace('Truques', 'truque')}${m.preparada ? ', preparada' : ''}`)), opcoes.magias && [m.escola && h('p', { class: 'p-detalhe' }, detalhesMagia(m).slice(1).join('. ')), paragrafos(m.texto)]))),
        )
      : null,
    secao('História', [['Personalidade', ficha.personalidade], ['Aparência', ficha.aparencia], ['História', ficha.historia], ['Anotações', ficha.notas]].filter(([, t]) => t).map(([nome, t]) => item({ nome, texto: t }, true))),
  ].filter(Boolean);
}
