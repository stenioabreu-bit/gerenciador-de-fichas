// Rolagem de dados com o gerador seguro do navegador (sem viés de módulo).
export function sortear(faces) {
  const limite = Math.floor(2 ** 32 / faces) * faces;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limite);
  return (buffer[0] % faces) + 1;
}

/** Aceita "2d6+3", "d20 - 1", "1d8+1d6+4"... Devolve null se não entender. */
export function rolar(expressao, { critico = false, sorteio = sortear } = {}) {
  const limpa = expressao.toLowerCase().replace(/\s+/g, '').replaceAll('−', '-');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(limpa)) return null;
  const partes = [];
  for (const [, sinal, termo] of limpa.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const fator = sinal === '-' ? -1 : 1;
    if (!termo.includes('d')) {
      partes.push({ fator, soma: Number(termo), rotulo: termo });
      continue;
    }
    const [quantos, faces] = termo.split('d').map((n) => Number(n || 1));
    if (quantos < 1 || quantos > 100 || faces < 2 || faces > 1000) return null;
    const valores = Array.from({ length: critico ? quantos * 2 : quantos }, () => sorteio(faces));
    partes.push({ fator, soma: valores.reduce((a, b) => a + b, 0), rotulo: `${valores.length}d${faces} (${valores.join(', ')})` });
  }
  return {
    total: partes.reduce((t, p) => t + p.fator * p.soma, 0),
    detalhe: partes.map((p, i) => `${p.fator < 0 ? '− ' : i ? '+ ' : ''}${p.rotulo}`).join(' '),
  };
}

/** Teste de d20. modo: 'normal', 'vantagem' ou 'desvantagem'. */
export function testar(bonus, modo = 'normal', sorteio = sortear) {
  const dados = modo === 'normal' ? [sorteio(20)] : [sorteio(20), sorteio(20)];
  const natural = modo === 'desvantagem' ? Math.min(...dados) : Math.max(...dados);
  return {
    natural,
    total: natural + bonus,
    detalhe: `d20 (${dados.join(', ')})${bonus ? ` ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}` : ''}`,
  };
}
