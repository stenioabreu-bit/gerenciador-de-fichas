// Condições e efeitos que uma peça do mapa pode ter, com ícones desenhados aqui (traço num quadro de 24 por 24).
const RUIM = '#ff9d8a';
const BOM = '#ffd479';
const ROSTO = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z';
/** id -> [nome, traço, cor] */
export const EFEITOS = {
  morto: ['Morto', 'M12 3a8 8 0 0 0-5 14v4h10v-4a8 8 0 0 0-5-14zM9 11.5h.01M15 11.5h.01M10.5 21v-3M13.5 21v-3', '#ffffff'],
  inconsciente: ['Inconsciente', 'M4 5h9l-9 9h9M15 13h5l-5 6h5', '#b9c8ff'],
  agarrado: ['Agarrado', 'M10 13a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7M14 11a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7', RUIM],
  amedrontado: ['Amedrontado', `${ROSTO}M8.5 10V9M15.5 10V9M12 13a2 2.2 0 1 0 0 4.4 2 2.2 0 0 0 0-4.4z`, '#d9b8ff'],
  atordoado: ['Atordoado', 'M12 3l2.6 5.8 6.4.7-4.8 4.2 1.4 6.3-5.6-3.2L6.4 20l1.4-6.3L3 9.5l6.4-.7z', BOM],
  caido: ['Caído', 'M12 3v12M6 10l6 6 6-6M4 21h16', RUIM],
  cego: ['Cego', 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM4 4l16 16', '#d5dedb'],
  enfeiticado: ['Enfeitiçado', 'M12 20S3 14.5 3 8.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.8C21 14.5 12 20 12 20z', '#ff9ae6'],
  envenenado: ['Envenenado', 'M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.4 2h12.2a1.5 1.5 0 0 0 1.4-2L14 9V3M7 15h10', '#9be36f'],
  exausto: ['Exausto', 'M3 8h15v8H3zM21 11v2M6 11v2', RUIM],
  impedido: ['Impedido', 'M12 3v18M4 7.5l16 9M20 7.5l-16 9M12 8l3.5 2v4L12 16l-3.5-2v-4z', '#d5dedb'],
  incapacitado: ['Incapacitado', `${ROSTO}M5.6 5.6l12.8 12.8`, RUIM],
  invisivel: ['Invisível', 'M5 21V11a7 7 0 0 1 14 0v10l-2.5-2-2.2 2-2.3-2-2.3 2-2.2-2zM9.5 11h.01M14.5 11h.01', '#b9e6ff'],
  paralisado: ['Paralisado', 'M13 2L5 13h6l-1 9 9-12h-6z', '#ffe66b'],
  petrificado: ['Petrificado', 'M3 19l5-11 4 3 3-6 6 14zM8 8l2 6M15 5l-1 8', '#c9c2b4'],
  surdo: ['Surdo', 'M7.5 9a4.5 4.5 0 0 1 9 0c0 4-4 4-4 8a2.5 2.5 0 0 1-5 0M4 4l16 16', '#d5dedb'],
  queimando: ['Queimando', 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.5-7 1.5 1 2 2 2 3.5C12 9 12.5 5 12 2z', '#ff9a3c'],
  congelado: ['Congelado', 'M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 4l3 3 3-3M9 20l3-3 3 3', '#8edcff'],
  sangrando: ['Sangrando', 'M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z', '#ff6b6b'],
  lento: ['Lento', 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9', RUIM],
  amaldicoado: ['Amaldiçoado', 'M5 3c0 5 2 6 7 6s7-1 7-6M6 8v6a6 6 0 0 0 12 0V8M9.5 13h.01M14.5 13h.01', '#d9a0ff'],
  marcado: ['Marcado', `${ROSTO}M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01`, RUIM],
  concentrando: ['Concentrando', 'M12 12a1.5 1.5 0 0 1 3 0 4 4 0 0 1-8 0 6 6 0 0 1 12 0 8 8 0 0 1-16 0', '#93b7ff'],
  abencoado: ['Abençoado', 'M12 3v18M6 9h12', BOM],
  inspirado: ['Inspirado', 'M9 18V5l10-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', BOM],
  protegido: ['Protegido', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', '#93b7ff'],
  furia: ['Em fúria', `${ROSTO}M7.5 8.5l3 2M16.5 8.5l-3 2M8.5 17a4.5 4.5 0 0 1 7 0`, '#ff6b6b'],
  acelerado: ['Acelerado', 'M4 5l7 7-7 7M12 5l7 7-7 7', BOM],
  voando: ['Voando', 'M3 14c5 1 6-9 18-10-1 4-3 5-5 5 1 0 2 0 3 .5-1 3-4 3.5-6 3.5 1 0 2 .3 2.5 1-2 4-9 5-12.5 0z', '#b9e6ff'],
};
/** Efeitos conhecidos da peça, na ordem da lista: [[id, nome]]. */
export const efeitosDe = ({ efeitos }) => (Array.isArray(efeitos) ? Object.entries(EFEITOS).filter(([id]) => efeitos.includes(id)).map(([id, [nome]]) => [id, nome]) : []);

// Como o token se mexe, do efeito que mais aparece para o que menos aparece. Os animados estão no CSS, em .aura e .figura.
const MOVIMENTOS = {
  morto: '', queimando: 'chama', congelado: 'parado', petrificado: 'parado', envenenado: 'sobe', sangrando: 'desce', paralisado: 'treme', invisivel: 'some', furia: 'treme', amedrontado: 'treme', voando: 'flutua', acelerado: 'treme',
  atordoado: 'gira', enfeiticado: 'pulsa', amaldicoado: 'sobe', inconsciente: 'pulsa', abencoado: 'pulsa', protegido: 'gira', inspirado: 'pulsa', concentrando: 'gira', marcado: 'gira',
};
/** Aparência do token: {cores, movimento}. As cores são as dos dois efeitos mais visíveis; null sem efeito ou morto, que tem visual próprio. */
export function auraDe(peca) {
  const ids = Object.keys(MOVIMENTOS);
  const lugar = (id) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
  const [primeiro, segundo = primeiro] = efeitosDe(peca).map(([id]) => id).sort((a, b) => lugar(a) - lugar(b));
  return primeiro && primeiro !== 'morto' ? { cores: [EFEITOS[primeiro][2], EFEITOS[segundo][2]], movimento: MOVIMENTOS[primeiro] ?? 'pulsa' } : null;
}

const SVG = 'http://www.w3.org/2000/svg';
export function iconeEfeito(id) {
  const [, traco, cor] = EFEITOS[id];
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icone-efeito');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.stroke = cor;
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', traco);
  svg.append(path);
  return svg;
}
