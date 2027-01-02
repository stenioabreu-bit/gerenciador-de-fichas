// Importar ficha de PDF: abre o arquivo no navegador, mostra o que entendeu e só então preenche. O PDF não sai do aparelho.
import { lerFichaPdf } from './leitor-pdf.js';
import { ATRIBUTOS, calcular, comSinal, normalizarFicha } from './regras.js';
import { h, janela } from './tela.js';

export const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/'; // leitor de PDF da Mozilla, baixado só na primeira vez

async function abrirPdf(arquivo) {
  const pdfjs = await import(`${PDFJS}pdf.min.mjs`).catch(() => { throw new Error('O leitor de PDF não baixou. Confira a conexão e tente de novo.'); });
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), isEvalSupported: false, verbosity: 0 });
  try {
    const pdf = await tarefa.promise;
    return await Promise.all(Array.from({ length: Math.min(pdf.numPages, 10) }, (_, i) => pdf.getPage(i + 1).then(lerPagina)));
  } catch (erro) {
    throw new Error(erro.name === 'PasswordException' ? 'Este PDF tem senha. Salve uma cópia sem senha e tente de novo.' : 'Não consegui abrir este PDF. O arquivo pode estar com defeito.');
  } finally {
    tarefa.destroy();
  }
}
/** Página no formato que leitor-pdf.js entende. */
async function lerPagina(pagina) {
  const [x0, y0, x1, y1] = pagina.view;
  const [notas, { items }] = await Promise.all([pagina.getAnnotations(), pagina.getTextContent()]);
  return {
    largura: x1 - x0,
    altura: y1 - y0,
    campos: notas.filter((a) => a.subtype === 'Widget' && !a.pushButton && ['Tx', 'Ch', 'Btn'].includes(a.fieldType)).map(({ fieldName, fieldType, fieldValue, rect }) => {
      const marca = fieldType === 'Btn';
      return { nome: fieldName ?? '', marca, valor: marca ? Boolean(fieldValue) && fieldValue !== 'Off' : [fieldValue].flat().filter(Boolean).join('\n'), x1: rect[0] - x0, y1: rect[1] - y0, x2: rect[2] - x0, y2: rect[3] - y0 };
    }),
    textos: items.filter((i) => i.str?.trim()).map(({ str, transform }) => ({ texto: str, x: transform[4] - x0, y: transform[5] - y0 })),
  };
}

/** base é a ficha aberta, que será atualizada; sem ela, o PDF vira uma ficha nova. usar(mudancas) grava. */
export function importarPdf({ livro, homebrew, base, usar }) {
  janela(base ? 'Preencher com PDF' : 'Importar ficha de PDF', (fechar) => {
    const resultado = h('div', { class: 'leitura-pdf', role: 'status' });
    const conferir = ({ mudancas, avisos }) => {
      const ficha = normalizarFicha({ ...base, ...mudancas });
      const calc = calcular(ficha, livro);
      const linhas = [
        ['Nome', ficha.nome],
        ['Classe', calc.classe && [calc.classe.nome, calc.subclasse?.nome].filter(Boolean).join(', ')],
        ['Nível', ficha.nivel],
        ['Raça', calc.raca && [calc.raca.nome, calc.subraca?.nome].filter(Boolean).join(', ')],
        ['Antecedente', calc.antecedente?.nome],
        ['Atributos', Object.entries(ATRIBUTOS).map(([a, nome]) => `${nome.slice(0, 3)} ${calc.totais[a]} (${comSinal(calc.mods[a])})`).join(', ')],
        ['PV', `${ficha.pv} de ${calc.pvMaximo}`],
        ['CA', calc.ca],
        ['Ataques', ficha.ataques.map((a) => a.nome).join(', ')],
        ['Magias', ficha.magias.map((m) => m.nome).join(', ')],
        ['Habilidades', ficha.talentos.map((t) => t.nome).join(', ')],
      ];
      resultado.replaceChildren(
        h('dl', { class: 'dados-monstro' }, linhas.map(([rotulo, valor]) => h('div', {}, h('dt', {}, rotulo), h('dd', {}, valor || 'Não achei')))),
        ...(avisos.length ? [h('h3', {}, 'Confira'), h('ul', { class: 'conferir' }, avisos.map((a) => h('li', {}, a)))] : []),
        h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', onclick: () => { fechar(); usar(mudancas); } }, base ? 'Atualizar esta ficha' : 'Criar ficha')),
      );
    };
    const ler = async (arquivo) => {
      if (!arquivo) return;
      resultado.replaceChildren(h('p', { class: 'dica' }, 'Lendo o PDF…'));
      try {
        const lido = lerFichaPdf(await abrirPdf(arquivo), { livro, homebrew, base });
        if (!lido) throw new Error('Não reconheci uma ficha neste PDF. Ele precisa ser a ficha de D&D 5e com texto que dê para selecionar; foto ou digitalização não funciona.');
        conferir(lido);
      } catch (erro) {
        console.error(erro);
        resultado.replaceChildren(h('p', { class: 'conferir' }, erro.message));
      }
    };
    return [
      h('p', { class: 'dica' }, base ? 'O que estiver no PDF substitui o que está nesta ficha. O resto continua como está.' : 'Use a ficha de D&D 5e preenchida no computador. Nada é salvo antes de você conferir.'),
      h('label', { class: 'campo' }, h('span', {}, 'Arquivo PDF'), h('input', { type: 'file', accept: '.pdf,application/pdf', onchange: (e) => ler(e.target.files[0]) })),
      resultado,
    ];
  });
}
