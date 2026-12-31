// Tradutor do Firefox (Bergamot, da Mozilla) rodando na própria página, em qualquer navegador. Os arquivos ficam em
// tradutor/ e são baixados na primeira tradução. Origem e licença em tradutor/LEIA-ME.txt.
const PASTA = new URL('../tradutor/', import.meta.url);
const ARQUIVOS = ['model.enpt.intgemm.alphas.bin', 'lex.50.50.enpt.s2t.bin', 'vocab.enpt.spm'];
const TOTAL = 36_348_853; // bytes dos três arquivos
const MODELO = { from: 'en', to: 'pt' };

async function baixar(nome, aoReceber, signal) {
  const resposta = await fetch(new URL(nome, PASTA), { cache: 'force-cache', signal });
  if (!resposta.ok) throw new Error('Não consegui baixar o tradutor. Confira a conexão e tente de novo.');
  const partes = [];
  const leitor = resposta.body.getReader();
  for (let { done, value } = await leitor.read(); !done; { done, value } = await leitor.read()) {
    partes.push(value);
    aoReceber(value.length);
  }
  return new Blob(partes).arrayBuffer();
}

/** Devolve {traduzir(textos), fechar()}. */
export async function abrirTradutor(avisar, signal) {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') throw new Error('Este navegador é antigo demais para traduzir.');
  let recebido = 0;
  const contar = (n) => {
    recebido += n;
    avisar(`Baixando o tradutor, só na primeira vez (36 MB): ${Math.min(100, Math.round((recebido / TOTAL) * 100))}%`);
  };
  contar(0);
  const [model, shortlist, vocabulario] = await Promise.all(ARQUIVOS.map((nome) => baixar(nome, contar, signal)));
  avisar('Preparando o tradutor…');

  const motor = new Worker(new URL('translator-worker.js', PASTA));
  const pedidos = new Map();
  let ultimo = 0;
  const encerrar = (erro) => {
    motor.terminate();
    pedidos.forEach(({ rejeitar }) => rejeitar(erro));
    pedidos.clear();
  };
  motor.onmessage = ({ data: { id, result, error } }) => {
    const { aceitar, rejeitar } = pedidos.get(id);
    pedidos.delete(id);
    if (error) rejeitar(new Error(error.message));
    else aceitar(result);
  };
  motor.onerror = () => encerrar(new Error('O tradutor não funcionou neste navegador.'));
  signal?.addEventListener('abort', () => encerrar(signal.reason));
  const pedir = (name, ...args) =>
    new Promise((aceitar, rejeitar) => {
      pedidos.set(++ultimo, { aceitar, rejeitar });
      motor.postMessage({ id: ultimo, name, args });
    });

  await pedir('initialize', {});
  await pedir('loadTranslationModel', MODELO, { model, shortlist, vocabs: [vocabulario] });
  return {
    traduzir: async (textos) => (await pedir('translate', { models: [MODELO], texts: textos.map((text) => ({ text, html: false })) })).map((r) => r.target.text),
    fechar: () => encerrar(new Error('O tradutor foi fechado.')),
  };
}
