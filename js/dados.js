// Rolagem de dados com a notação do Mini Kraken (https://erpg.app/docs/dice/), só com o que serve ao D&D.

/** Gerador seguro do navegador, sem viés de módulo. */
export function sortear(faces) {
  const limite = Math.floor(2 ** 32 / faces) * faces;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limite);
  return (buffer[0] % faces) + 1;
}

const MAXIMO = 100; // dados num mesmo termo
const COMPARACAO = '(?:<=|>=|<|>|=)\\d+';
const MODIFICADOR = `\\s*(?:adv|dis)|kl\\d*|km|kh?\\d*|d[lh]\\d*|d\\d+|!(?:${COMPARACAO})?|ro?(?:${COMPARACAO})?`;
const DADO = new RegExp(`(\\d*)d(%|\\d+)?((?:${MODIFICADOR})*)`, 'y');
const CONTAS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };
const SINAIS = { '+': '+', '-': '−', '*': '×', '/': '÷' };

const comparar = (texto, padrao) => {
  const [, sinal, numero] = /(<=|>=|<|>|=)(\d+)/.exec(texto) ?? [null, '=', padrao];
  const n = Number(numero);
  return { '<=': (v) => v <= n, '>=': (v) => v >= n, '<': (v) => v < n, '>': (v) => v > n, '=': (v) => v === n }[sinal];
};
const invalida = () => {
  throw new SyntaxError('notação inválida');
};

function rolarTermo([, quantos, lados, sufixos], critico, sorteio) {
  const faces = lados === '%' ? 100 : Number(lados || 20);
  const modificadores = (sufixos.match(new RegExp(MODIFICADOR, 'g')) ?? []).map((m) => m.trim());
  const vantagem = modificadores.reduce((n, m) => n + (m === 'adv') - (m === 'dis'), 0);
  const quantidade = Number(quantos || 1) * (critico ? 2 : 1) + Math.abs(vantagem);
  if (!Number(quantos || 1) || quantidade > MAXIMO || faces < 2 || faces > 1000) invalida();

  const dados = Array.from({ length: quantidade }, () => ({ valor: sorteio(faces) }));
  const valendo = () => dados.filter((d) => !d.fora);
  const manter = (n, maiores) => {
    if (n < 0) invalida();
    const ordem = valendo().sort((a, b) => (maiores ? b.valor - a.valor : a.valor - b.valor));
    ordem.slice(n).forEach((d) => (d.fora = true));
  };
  const explode = modificadores.find((m) => m[0] === '!');
  if (explode) {
    const dispara = comparar(explode, faces);
    for (let i = 0; i < dados.length && dados.length < MAXIMO; i++) if (dispara(dados[i].valor)) dados.splice(i + 1, 0, { valor: sorteio(faces) });
  }
  const refaz = modificadores.find((m) => m[0] === 'r');
  if (refaz) {
    const dispara = comparar(refaz, 1);
    for (let i = 0; i < dados.length && dados.length < MAXIMO; i++) {
      if (!dispara(dados[i].valor)) continue;
      dados[i].fora = true;
      dados.splice(i + 1, 0, { valor: sorteio(faces) });
      if (refaz[1] === 'o') i++; // "ro" refaz uma vez só
    }
  }
  if (vantagem) manter(1, vantagem > 0);
  for (const m of modificadores) {
    const [, tipo, n] = /^(kl|km|kh?|d[lh]?)(\d*)$/.exec(m) ?? [];
    if (!tipo) continue;
    const numero = n === '' ? 1 : Number(n);
    if (!numero) invalida();
    if (tipo[0] === 'k') manter(numero, tipo === 'k' || tipo === 'kh');
    else manter(Math.max(0, valendo().length - numero), tipo !== 'dh');
  }
  return {
    valor: valendo().reduce((soma, d) => soma + d.valor, 0),
    texto: `[${dados.map((d) => (d.fora ? `~${d.valor}~` : d.valor)).join(', ')}]`,
    d20: faces === 20 ? valendo().map((d) => d.valor) : [],
  };
}

/**
 * Devolve {total, detalhe, natural} ou null se não entender. Em detalhe, ~n~ é um dado descartado;
 * natural é o valor do d20 quando só um conta. Divisão arredonda para baixo.
 */
export function rolar(expressao, { critico = false, sorteio = sortear } = {}) {
  const texto = expressao.toLowerCase().replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/').replace(/\s+/g, ' ').trim();
  const d20 = [];
  let i = 0;
  const ler = (padrao) => {
    while (texto[i] === ' ') i++;
    padrao.lastIndex = i;
    const achado = padrao.exec(texto);
    if (achado) i = padrao.lastIndex;
    return achado;
  };
  const fator = () => {
    const [sinal] = ler(/[+-]/y) ?? [];
    if (sinal) {
      const f = fator();
      return sinal === '-' ? { valor: -f.valor, texto: `−${f.texto}` } : f;
    }
    if (ler(/\(/y)) {
      const dentro = soma();
      if (!ler(/\)/y)) invalida();
      return { valor: dentro.valor, texto: `(${dentro.texto})` };
    }
    const dado = ler(DADO);
    if (dado) {
      const r = rolarTermo(dado, critico, sorteio);
      d20.push(...r.d20);
      return r;
    }
    const [numero] = ler(/\d{1,6}/y) ?? invalida();
    return { valor: Number(numero), texto: numero };
  };
  const conta = (proximo, operadores) => () => {
    let a = proximo();
    for (let op = ler(operadores); op; op = ler(operadores)) {
      const b = proximo();
      a = { valor: CONTAS[op[0]](a.valor, b.valor), texto: `${a.texto} ${SINAIS[op[0]]} ${b.texto}` };
    }
    return a;
  };
  const produto = conta(fator, /[*/]/y);
  const soma = conta(produto, /[+-]/y);
  try {
    const { valor, texto: detalhe } = soma();
    if (i < texto.length || !Number.isFinite(valor)) return null;
    return { total: Math.floor(valor), detalhe, natural: d20.length === 1 ? d20[0] : null };
  } catch (erro) {
    if (erro instanceof SyntaxError) return null;
    throw erro;
  }
}
