// Silhuetas provisórias, uma por categoria, para criatura que a coleção da campanha não tem. Formas simples, todas com a
// mesma altura de traço, para ficar claro no mapa que ali ainda falta a arte.
const FORMAS = {
  humanoide: [100, 200, 'M50 6a19 19 0 0 1 12 34q20 5 22 30l6 48-12 3-9-38v38l8 74H56l-5-58h-2l-5 58H23l8-74V83l-9 38-12-3 6-48q2-25 22-30A19 19 0 0 1 50 6z'],
  besta: [200, 130, 'M14 42 30 24l8-16 8 15q16 4 26 14h70q26 0 36 20l18 22-8 6-16-16-4 20 6 38h-16l-8-34H82l-6 34H60l2-40Q50 76 46 58l-24-2z'],
  dragao: [220, 180, 'M104 62 84 10l-40 26L6 88l36-10 22 20 16-8q-4 30-24 40l-30 6 34 12q34 4 50-10l6 36h18l2-34 30 2 8 32h18l-8-46q20-18 46-16l-2-10q-36-8-56 8l10-22 38-14-30-58-34 34-8-24 16-16-26-12z'],
  voador: [220, 110, 'M110 30 96 16 84 30Q50 4 6 14q22 8 30 24 18-4 28 10 14-6 24 6l16 40h12l16-40q10-12 24-6 10-14 28-10 8-16 30-24-44-10-78 16l-12-14z'],
  amorfo: [180, 130, 'M16 124Q2 96 28 80q-4-34 28-38Q66 8 98 20q30-10 40 22 30 6 26 38 20 22 4 44z'],
};
const TIPOS = [['dragao', /^drag/i], ['amorfo', /^(?:limo|planta|elemental|aberra)/i], ['besta', /^(?:besta|monstruosidade|enxame)/i]];

/** Visual provisório da criatura, pela categoria e pelo voo escritos na ficha dela. */
export function silhuetaDe({ tipo = '', deslocamentoTexto = '' }) {
  const categoria = TIPOS.find(([, padrao]) => padrao.test(tipo))?.[0] ?? 'humanoide';
  const forma = categoria === 'besta' && /voo/i.test(deslocamentoTexto) ? 'voador' : categoria;
  const [w, h] = FORMAS[forma];
  return { f: `silhueta~${forma}`, w, h, silhueta: true, ...(forma === 'voador' && { voa: true }) };
}
/** Imagem de uma silhueta, ou null se f não é uma. */
export function enderecoDaSilhueta(f) {
  const [, nome] = /^silhueta~(\w+)$/.exec(f) ?? [];
  if (!FORMAS[nome]) return null;
  const [w, h, d] = FORMAS[nome];
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path d="${d}"/></svg>`)}`;
}
