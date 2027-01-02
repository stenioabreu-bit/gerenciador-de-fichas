// Cena de demonstração dos tokens em pé, para abrir em testes/mesa.html:
// import('/testes/cena-2-5d.js').then((m) => m.demonstracao())
// O mapa é pintado aqui mesmo: clareira, rio, árvores, casa e fogueira, com as camadas de profundidade já marcadas.
import { emPe, mestre } from './jogar-mesa.js';

const CASA = 80;
const [COLUNAS, LINHAS] = [20, 12];
const sorte = (n) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
const ARVORES = [[2.2, 4.2, 1.5], [5.2, 2.4, 1.3], [16.9, 9.9, 1.6], [18.6, 4.6, 1.4]]; // x, pé, raio da copa

function pintar(c) {
  const mancha = (x, y, r, cor) => { c.fillStyle = cor; c.beginPath(); c.ellipse(x * CASA, y * CASA, r * CASA, r * CASA * 0.8, 0, 0, 7); c.fill(); };
  c.fillStyle = '#5d7a45';
  c.fillRect(0, 0, COLUNAS * CASA, LINHAS * CASA);
  for (let i = 0; i < 900; i++) mancha(sorte(i) * COLUNAS, sorte(i + 0.5) * LINHAS, 0.05 + sorte(i + 0.3) * 0.28, `rgb(${80 + sorte(i + 0.7) * 30} ${112 + sorte(i + 0.1) * 30} ${60 + sorte(i) * 16} / 0.35)`);
  c.strokeStyle = '#a98c62';
  c.lineWidth = CASA * 1.7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-50, 8 * CASA);
  c.bezierCurveTo(6 * CASA, 6 * CASA, 9 * CASA, 9 * CASA, 21 * CASA, 6.8 * CASA);
  c.stroke();
  for (let i = 0; i < 260; i++) mancha(sorte(i * 3) * COLUNAS, 7.4 + (sorte(i * 7) - 0.5) * 1.6, 0.03 + sorte(i) * 0.07, 'rgb(90 72 48 / 0.3)');
  c.strokeStyle = '#3f7f99';
  c.lineWidth = CASA * 2;
  c.beginPath();
  c.moveTo(6 * CASA, 13 * CASA);
  c.bezierCurveTo(7 * CASA, 10 * CASA, 2 * CASA, 11 * CASA, -CASA, 10.3 * CASA);
  c.stroke();
  // casa vista de frente, com o pé em y = 5
  c.fillStyle = '#8f8877';
  c.fillRect(10.5 * CASA, 2.6 * CASA, 5 * CASA, 2.4 * CASA);
  c.fillStyle = '#5b3a24';
  [[12.4, 3.5, 1.1, 1.5], [10.5, 2.6, 0.18, 2.4], [15.32, 2.6, 0.18, 2.4], [10.5, 3.3, 5, 0.12]].forEach(([x, y, l, a]) => c.fillRect(x * CASA, y * CASA, l * CASA, a * CASA));
  c.fillStyle = '#ffd98a';
  [[11.1, 3.7], [14.1, 3.7]].forEach(([x, y]) => c.fillRect(x * CASA, y * CASA, 0.6 * CASA, 0.6 * CASA));
  c.fillStyle = '#7b3b2c';
  c.beginPath();
  [[10, 2.8], [11.2, 0.6], [14.8, 0.6], [16, 2.8]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * CASA, y * CASA));
  c.fill();
  c.strokeStyle = 'rgb(0 0 0 / 0.22)';
  c.lineWidth = 3;
  for (let y = 0.9; y < 2.8; y += 0.32) { c.beginPath(); c.moveTo((10 + (2.8 - y) * 0.54) * CASA, y * CASA); c.lineTo((16 - (2.8 - y) * 0.54) * CASA, y * CASA); c.stroke(); }
  for (const [x, pe, r] of ARVORES) {
    mancha(x, pe, r * 0.8, 'rgb(0 0 0 / 0.25)');
    c.fillStyle = '#4b3422';
    c.fillRect((x - 0.16) * CASA, (pe - 1.1) * CASA, 0.32 * CASA, 1.1 * CASA);
    for (let i = 0; i < 46; i++) { const a = sorte(i + x) * 6.3, l = sorte(i * 2 + x) * r * 0.75; mancha(x + Math.cos(a) * l, pe - 1.5 - r * 0.4 + Math.sin(a) * l * 0.8, r * (0.22 + sorte(i * 5) * 0.2), `rgb(${36 + sorte(i) * 30} ${74 + sorte(i + 9) * 42} ${34 + sorte(i + 4) * 18})`); }
  }
  for (let i = 0; i < 9; i++) mancha(8.6 + Math.cos(i * 0.7) * 0.42, 9.9 + Math.sin(i * 0.7) * 0.3, 0.13, '#77736b');
  [['#a8330f', 0.3], ['#ff8a2a', 0.2], ['#ffe08a', 0.1]].forEach(([cor, r]) => mancha(8.6, 9.8, r, cor));
}
/** Contorno da copa e do tronco. */
const copa = ([x, pe, r]) => [[x - 0.18, pe], ...Array.from({ length: 19 }, (_, i) => { const a = 1.9 + (i / 18) * 5.6; return [x + Math.cos(a) * r * 1.02, pe - 1.5 - r * 0.4 + Math.sin(a) * r * 0.86]; }), [x + 0.18, pe]];

/** Troca o mapa da mesa de teste pela clareira e põe as criaturas. */
export async function demonstracao(hora = 960) {
  const tela = Object.assign(document.createElement('canvas'), { width: COLUNAS * CASA, height: LINHAS * CASA });
  pintar(tela.getContext('2d'));
  const imagem = await new Promise((pronto) => tela.toBlob(pronto, 'image/webp', 0.9));
  const camadas = [
    ...ARVORES.map((a, i) => ({ id: `arvore${i}`, tipo: 'frente', pontos: copa(a) })),
    { id: 'casa', tipo: 'frente', pontos: [[10.5, 5], [10.5, 2.8], [10, 2.8], [11.2, 0.6], [14.8, 0.6], [16, 2.8], [15.5, 2.8], [15.5, 5]] },
    { id: 'rio', tipo: 'agua', pontos: [[0, 9.3], [3, 10], [5.4, 10.2], [7, 12], [0, 12]] },
    { id: 'fogueira', tipo: 'clara', pontos: [[6.4, 8.6], [10.8, 8.6], [10.8, 11.6], [6.4, 11.6]] },
  ];
  const n = mestre.nuvemFalsa;
  await n.cenas.mudar((l) => [...l.filter((c) => c.id !== 'clareira'), { id: 'clareira', nome: 'Clareira', largura: tela.width, altura: tela.height, grade: { tamanho: CASA, x: 0, y: 0, linhas: 'escuras' }, terreno: 'grama', camadas, imagem }]);
  await n.pecas.mudar((l) => l.filter((p) => p.cena !== 'clareira'));
  await emPe([['veterano', 4, 6], ['goblin', 7, 7], ['esqueleto', 9, 6], ['lobo', 6, 9], ['ogro', 11, 7], ['dragao-vermelho-adulto', 15, 5], ['enxame-de-morcegos', 13, 5], ['fantasma', 1, 5], ['sapo-gigante', 3, 10], ['goblin', 14, 4, { nome: 'Goblin atrás da casa' }]], 'bestiario-completo', 'clareira');
  await n.atual.mudar((l) => [{ ...l[0], cena: 'clareira', hora }]);
}
