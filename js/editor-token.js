// Editor da aparência de um token em pé, com prévia sobre a grade. Muda só o desenho: a casa ocupada continua a mesma.
import { criarFigura } from './figura.js';
import { prepararFigura } from './importar-arte.js';
import * as nuvem from './nuvem.js';
import { TONS } from './recolorir.js';
import { aviso, campo, h, janela, tentar } from './tela.js';
import { EFEITOS_DA_FIGURA, guardarVisual, lerVisual, sombraDoSol } from './visual.js';

const CASA = 74; // pixels da prévia
const REGUAS = [['escala', 'Escala', 0.3, 4], ['altura', 'Altura', 0.4, 2.5], ['largura', 'Largura', 0.4, 2.5], ['x', 'Pés: para o lado', -1, 1], ['y', 'Pés: para baixo', -1, 1], ['sombra', 'Sombra', 0, 2]];

/**
 * peca é a que está no mapa; colecao, a da campanha (ou null). enderecoDaFigura(f, doToken) devolve a URL da arte.
 * salvar(visual) grava na peça e salvarPadrao(visual), na criatura (null quando a peça não é do bestiário).
 */
export function abrirEditor({ peca, colecao, enderecoDaFigura, salvar, salvarPadrao }) {
  let v = lerVisual(peca.visual) ?? lerVisual({ f: '' });
  let olhar = 'd';
  janela(
    `Aparência de ${peca.nome}`,
    (fechar) => {
      const figura = criarFigura(peca.id, enderecoDaFigura);
      const lugar = h('span', { class: 'figura' }, figura.corpos);
      const tamanho = Math.min(peca.tamanho, 4);
      const lado = (CASA * 2.4) / Math.max(tamanho, 1.4);
      const el = h('span', { class: 'peca em-pe', style: `left:calc(50% - ${(tamanho * lado) / 2}px);bottom:${lado * 0.35}px;width:${tamanho * lado}px;height:${tamanho * lado}px` }, figura.partes, h('span', { class: 'alca' }), lugar);
      const previa = h('div', { class: 'previa-em-pe', style: `--casa:${lado}px;--zoom:1` }, h('div', { class: 'pecas' }, el));
      const mostrar = () => figura.atualizar(el, lugar, { ...peca, tamanho, olhar }, v, { casa: lado, luz: sombraDoSol(900), lugar: {}, proprio: peca.token });
      const mudar = (mudancas) => { v = lerVisual({ ...v, ...mudancas }); mostrar(); };

      const daColecao = Object.entries(colecao?.figuras ?? {}).sort(([, a], [, b]) => a.nome.localeCompare(b.nome));
      const usarFigura = (f) => { const a = colecao.figuras[f]; if (a) mudar({ f: `${colecao.id}~${f}`, w: a.w, h: a.h, a: a.pe, costas: a.costas, olha: a.olha, voa: a.voa === true, silhueta: false }); };
      const resultados = h('ul', { class: 'figuras-achadas' });
      const procurar = (texto) => {
        const termo = texto.trim().toLowerCase();
        const doMonstro = (colecao?.monstros[peca.monstro]?.figuras ?? []).map((f) => [f, colecao.figuras[f]]);
        const achadas = termo ? daColecao.filter(([, a]) => a.nome.toLowerCase().includes(termo)).slice(0, 24) : doMonstro;
        resultados.replaceChildren(...achadas.map(([f, a]) => {
          const img = h('img', { alt: '', draggable: false });
          enderecoDaFigura(`${colecao.id}~${f}`).then((url) => url && (img.src = url), () => {});
          return h('li', {}, h('button', { type: 'button', title: a.nome, onclick: () => usarFigura(f) }, img, h('span', {}, a.nome)));
        }));
      };
      const enviar = (arquivo) => arquivo && tentar(async () => {
        const pronta = await prepararFigura(arquivo);
        if (!pronta) return aviso('Esta imagem está vazia.', true);
        const f = `mesa~${crypto.randomUUID()}`;
        await nuvem.guardarFigura(f, pronta.imagem);
        mudar({ f, w: pronta.w, h: pronta.h, a: 0.5, costas: false, tom: '', silhueta: false });
      }, 'A imagem não foi enviada.');
      const gravar = (acao, texto) => () => tentar(async () => { await acao(guardarVisual(v)); aviso(texto); fechar(); }, 'A aparência não foi salva.');
      mostrar();
      if (colecao) procurar('');
      const regua = ([id, rotulo, min, max]) => campo({ rotulo, tipo: 'range', min, max, step: 0.01, ler: () => v[id], gravar: (n) => mudar({ [id]: Number(n) }) });
      return h(
        'div',
        { class: 'editor-token' },
        h('div', {}, previa, h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'secundario', onclick: () => { olhar = olhar === 'd' ? 'e' : 'd'; mostrar(); } }, 'Virar'), h('button', { type: 'button', class: 'secundario', onclick: () => el.classList.toggle('morto') }, 'Ver a queda')), h('div', { class: 'reguas' }, REGUAS.map(regua))),
        h(
          'div',
          {},
          colecao && [campo({ rotulo: `Procurar em ${colecao.nome}`, tipo: 'search', placeholder: 'nome em inglês: knight, elf…', ler: () => '', gravar: procurar }), resultados],
          h('label', { class: 'campo' }, h('span', {}, 'Ou enviar uma imagem de corpo inteiro'), h('input', { type: 'file', accept: 'image/*', onchange: (e) => enviar(e.target.files[0]) })),
          h('p', { class: 'dica' }, 'Fundo liso sai sozinho. Se a imagem já é transparente, entra como está.'),
          h('div', { class: 'linha' }, campo({ rotulo: 'Cor', tipo: 'select', opcoes: [['', 'Original'], ...Object.entries(TONS).map(([id, [nome]]) => [id, nome])], ler: () => v.tom, gravar: (tom) => mudar({ tom }) }), campo({ rotulo: 'Efeito', tipo: 'select', opcoes: [['', 'Nenhum'], ...Object.entries(EFEITOS_DA_FIGURA)], ler: () => v.efeito, gravar: (efeito) => mudar({ efeito }) }), campo({ rotulo: 'Na arte, olha para a', tipo: 'select', opcoes: [['direita', 'Direita'], ['esquerda', 'Esquerda']], ler: () => v.olha, gravar: (olha) => mudar({ olha }) })),
          campo({ rotulo: 'Flutua', tipo: 'checkbox', ler: () => v.voa, gravar: (voa) => mudar({ voa }) }),
          campo({ rotulo: 'Sem animação parada', tipo: 'checkbox', ler: () => v.quieta, gravar: (quieta) => mudar({ quieta }) }),
          h(
            'div',
            { class: 'acoes' },
            h('button', { type: 'button', class: 'principal', onclick: gravar(salvar, 'Aparência salva neste token.') }, 'Salvar neste token'),
            salvarPadrao && h('button', { type: 'button', class: 'secundario', onclick: gravar(async (visual) => { await salvar(visual); await salvarPadrao(visual); }, 'Os próximos desta criatura entram assim.') }, 'Salvar como padrão da criatura'),
            peca.visual && h('button', { type: 'button', class: 'secundario', onclick: () => { salvar(null); fechar(); } }, 'Voltar ao token antigo'),
          ),
        ),
      );
    },
    'larga',
  );
}
