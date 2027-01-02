// O que o pé levanta do chão. Cada terreno tem uma animação desenhada quadro a quadro, como em desenho animado: nuvem com
// contorno, luz e sombra chapadas, que sobe, se abre e se desfaz em fiapos. As folhas de quadros são pintadas uma vez só.
import { h } from './tela.js';

const LADO = 192; // pixels de cada quadro
const QUADROS = 15;
const CHAO = 0.84; // altura do chão no quadro
const TAU = Math.PI * 2;
/** terreno -> nome, marca (cor do bloco no mapa do mestre), cores da nuvem (traço, sombra, meio, luz) e o que voa junto. nuvem é o tamanho dela. */
export const TERRENOS = {
  '': { nome: 'Sem poeira' },
  terra: { nome: 'Terra', marca: '#a5693a', cores: ['#86633f', '#b5946a', '#d4b78e', '#eddbb9'], nuvem: 1, solto: 'torrao', cor: '#7d5836' },
  pedra: { nome: 'Pedra', marca: '#8d9299', cores: ['#737478', '#9b9c9e', '#c3c4c4', '#e4e5e3'], nuvem: 0.8, solto: 'torrao', cor: '#77787b' },
  grama: { nome: 'Grama', marca: '#5fae3c', cores: ['#7a7044', '#aa9f6e', '#cbc192', '#e6dfba'], nuvem: 0.7, solto: 'folha', cor: '#5f8f3a' },
  madeira: { nome: 'Madeira', marca: '#c9853f', cores: ['#8a6f52', '#b9a083', '#d6c3a8', '#eee1cc'], nuvem: 0.55, solto: 'lasca', cor: '#a8703c' },
  areia: { nome: 'Areia', marca: '#f0cf63', cores: ['#b08a47', '#d9b872', '#efd79b', '#fbeec4'], nuvem: 0.9, solto: 'floco', cor: '#f3dca0' },
  neve: { nome: 'Neve', marca: '#e6f1fb', cores: ['#8ba3bf', '#c6d6e8', '#eaf2fa', '#ffffff'], nuvem: 1.05, solto: 'floco', cor: '#ffffff' },
  agua: { nome: 'Água', marca: '#3aa0e0', cores: ['#4b8fb3', '#93cfea', '#cdeefa', '#ffffff'] },
  cinza: { nome: 'Cinzas', marca: '#4a4446', cores: ['#332e2f', '#5b5556', '#7d7677', '#a19a99'], nuvem: 1.1, solto: 'floco', cor: '#3b3637' },
};
const limitar = (v) => Math.max(0, Math.min(1, v));
const solta = (t) => 1 - (1 - t) ** 3; // sai rápido e freia
const sorte = (s) => { const n = Math.sin(s * 127.1 + 11.3) * 43758.5453; return n - Math.floor(n); };
/** Mancha de contorno irregular: um círculo amassado, sempre igual para a mesma semente. */
function tufo(c, x, y, r, semente) {
  if (r < 0.5) return;
  const [a, b, d] = [1, 2, 3].map((k) => sorte(semente + k * 3.1) * TAU);
  c.beginPath();
  for (let i = 0; i <= 28; i++) {
    const g = (i / 28) * TAU;
    const raio = r * (1 + 0.085 * Math.sin(g * 2 + a) + 0.06 * Math.sin(g * 3 + b) + 0.045 * Math.sin(g * 5 + d));
    c.lineTo(x + Math.cos(g) * raio * 1.1, y + Math.sin(g) * raio * 0.92);
  }
  c.fill();
}

// gomos da nuvem: [lado, altura, tamanho], do fundo para a frente; os da frente são baixos e largos e fecham o miolo
const GOMOS = [[-0.42, 0.5, 0.86], [0.02, 0.66, 0.98], [0.42, 0.42, 0.84], [-0.86, 0.22, 0.66], [0.84, 0.16, 0.62], [-0.56, 0.16, 0.98], [-0.1, 0.24, 1.14], [0.36, 0.14, 1.02], [-1.2, 0.03, 0.46], [1.22, 0.05, 0.42], [-0.2, 0.9, 0.5], [0.26, 0.8, 0.44]];
function nuvem(c, t, s, [traco, sombra, meio, luz], tamanho) {
  const abre = solta(limitar(t * 1.25));
  const parte = limitar((t - 0.42) / 0.58); // a nuvem se parte em tufos que se afastam e sobem
  const gomos = GOMOS.map(([lado, alto, grande], i) => {
    const acaso = sorte(s * 9 + i * 1.7);
    const r = LADO * tamanho * 0.112 * grande * (0.8 + 0.4 * acaso) * (0.3 + 0.7 * solta(limitar(t * 3))) * (1 - 0.9 * limitar((t - 0.45 - acaso * 0.18) / 0.5) ** 1.4);
    return {
      x: LADO * (0.5 + tamanho * lado * (0.07 + 0.22 * abre + 0.08 * parte) + (acaso - 0.5) * 0.045),
      y: LADO * CHAO - r * 0.6 - LADO * tamanho * (alto * (0.04 + 0.16 * abre) * (0.75 + 0.5 * acaso) + (0.05 + 0.1 * acaso) * parte),
      r,
      vazio: limitar((t - 0.4 - acaso * 0.16) / 0.5),
    };
  });
  const pintar = (cor, fator, dx, dy, extra = 0) => { c.fillStyle = cor; gomos.forEach((g, i) => g.r > 1 && tufo(c, g.x + g.r * dx, g.y + g.r * dy, g.r * fator + extra, i + s)); };
  // cada cor é pintada na nuvem inteira antes da próxima, para os gomos virarem uma massa só
  pintar(traco, 1, 0, 0, LADO * 0.009);
  pintar(sombra, 1, 0, 0);
  pintar(meio, 0.88, -0.07, -0.2);
  pintar(luz, 0.6, -0.14, -0.44); // as manchas de luz se juntam no alto, e não em cada gomo
  pintar(meio, 0.5, 0.2, 0.04);
  // pequenas dobras no miolo, como o artista marcaria com o pincel
  c.strokeStyle = traco;
  c.lineCap = 'round';
  c.lineWidth = LADO * 0.007;
  c.globalAlpha = 0.45 * (1 - limitar(t * 1.9));
  for (const g of gomos.slice(5, 8)) { c.beginPath(); c.arc(g.x, g.y, g.r * 0.74, 0.5, 1.9); c.stroke(); }
  // o vazio come cada tufo por baixo, e sobra só a crista clara
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-out';
  gomos.forEach((g, i) => tufo(c, g.x + g.r * (0.5 - sorte(i + s)), g.y + g.r * 0.55, g.r * 1.25 * g.vazio ** 0.8, i * 2 + s));
  // e tudo perde corpo no fim
  c.fillStyle = `rgb(0 0 0 / ${0.06 + 0.7 * limitar((t - 0.55) / 0.45)})`;
  c.fillRect(0, 0, LADO, LADO);
  c.globalCompositeOperation = 'source-over';
}
/** Pedacinhos lançados do chão, que sobem e caem. */
function soltos(c, t, s, { solto, cor, cores }) {
  const quantos = { torrao: 5, lasca: 6, folha: 7, floco: 9 }[solto];
  for (let i = 0; i < quantos; i++) {
    const [a, b, d] = [sorte(s * 3 + i * 7), sorte(s * 5 + i * 3), sorte(s + i * 11)];
    const vida = t / (0.62 + 0.38 * d);
    if (vida >= 1) continue;
    const leve = solto === 'folha' || solto === 'floco';
    const x = LADO * (0.5 + (a - 0.5) * (leve ? 0.95 : 0.85) * solta(vida));
    const y = LADO * (CHAO - (0.16 + 0.26 * b) * (leve ? Math.sin(vida * 2.1) : 4 * vida * (1 - vida)));
    const r = LADO * (0.012 + 0.014 * d) * (vida > 0.8 ? (1 - vida) * 5 : 1);
    c.save();
    c.translate(x, y);
    c.fillStyle = cor;
    c.strokeStyle = cores[0];
    c.lineWidth = LADO * 0.008;
    c.beginPath();
    if (solto === 'folha') {
      c.rotate(a * 6 + vida * (b > 0.5 ? 5 : -5));
      c.moveTo(-r * 2.6, 0);
      c.quadraticCurveTo(0, -r * 1.3, r * 2.6, 0);
      c.quadraticCurveTo(0, r * 0.9, -r * 2.6, 0);
    } else if (solto === 'lasca') {
      c.rotate(a * 6 + vida * (b > 0.5 ? 8 : -8));
      c.moveTo(-r * 2.4, -r * 0.3);
      c.lineTo(r * 1.9, -r * 0.55);
      c.lineTo(r * 2.5, r * 0.15);
      c.lineTo(-r * 1.8, r * 0.5);
      c.closePath();
    } else if (solto === 'torrao') {
      c.rotate(a * 6 + vida * 7);
      for (let k = 0; k < 5; k++) c.lineTo(Math.cos((k / 5) * TAU) * r * (0.9 + sorte(i + k) * 0.7), Math.sin((k / 5) * TAU) * r * (0.9 + sorte(i * 2 + k) * 0.6));
      c.closePath();
    } else c.arc(0, 0, r * 0.75, 0, TAU);
    c.stroke();
    c.fill();
    c.restore();
  }
}
/** Respingo: uma lâmina de água que abre em coroa, curva e desaba, com gotas que se soltam da borda e ondas no chão. */
function agua(c, t, s, [traco, sombra, meio, luz]) {
  const [cx, cy] = [LADO / 2, LADO * CHAO];
  const volta = (de, ate, f) => Array.from({ length: 73 }, (_, i) => f(de + ((ate - de) * i) / 72));
  const tracar = (pontos) => { c.beginPath(); pontos.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); };
  // ondas: traço que engrossa na frente e some em alguns pedaços, como feito a pincel
  for (const [atraso, cor, k] of [[0.26, sombra, 1], [0, luz, 2]]) {
    const p = limitar((t - atraso) / (1 - atraso));
    if (!p) continue;
    const raio = LADO * (0.1 + 0.33 * solta(p));
    const grosso = (g) => LADO * 0.026 * (1 - p) ** 0.8 * Math.max(0, 0.42 + 0.42 * Math.sin(g) + 0.3 * Math.sin(g * 3 + k * 2 + s) + 0.18 * Math.sin(g * 5 + k));
    const borda = (g, r) => [cx + Math.cos(g) * r, cy + Math.sin(g) * r * 0.34];
    c.globalAlpha = 0.85 * (1 - p) ** 0.5;
    c.fillStyle = cor;
    tracar([...volta(0, TAU, (g) => borda(g, raio)), ...volta(TAU, 0, (g) => borda(g, raio - grosso(g)))]);
    c.fill();
  }
  c.globalAlpha = 1;
  c.lineJoin = 'round';
  c.strokeStyle = traco;
  c.lineWidth = LADO * 0.007;
  // coroa: a parede do fundo aparece por dentro, mais escura, e a da frente é mais baixa e clara
  const p = limitar(t / 0.52);
  const sobe = Math.sin(p * Math.PI) ** 0.75;
  const pontas = 9;
  const ponta = (g) => 0.5 + 0.5 * Math.cos(g * pontas + s * 1.9 + 0.9 * Math.sin(g * 2 + s)); // espaçadas sem regra
  const pe = LADO * (0.055 + 0.15 * solta(p));
  const beira = (g, altura) => {
    const r = pe * (1.3 + 0.3 * p + 0.16 * ponta(g));
    const acaso = 0.72 + 0.28 * Math.sin(g * 2 + s * 2.7) + 0.16 * Math.sin(g * 5 + s);
    return [cx + Math.cos(g) * r, cy + Math.sin(g) * r * 0.34 - LADO * altura * sobe * acaso * (0.5 + 0.5 * ponta(g))];
  };
  const base = (g) => [cx + Math.cos(g) * pe, cy + Math.sin(g) * pe * 0.34];
  const parede = (de, ate, altura, cor) => { tracar([...volta(de, ate, (g) => beira(g, altura)), ...volta(ate, de, base)]); c.fillStyle = cor; c.fill(); c.stroke(); };
  if (p < 1) {
    parede(Math.PI, TAU, 0.25, sombra);
    parede(-0.12, Math.PI + 0.12, 0.17, meio);
    // brilho que acompanha a borda da frente
    c.fillStyle = luz;
    tracar([...volta(0.15, Math.PI - 0.15, (g) => { const [x, y] = beira(g, 0.17); return [x, y + LADO * 0.007]; }), ...volta(Math.PI - 0.15, 0.15, (g) => { const [x, y] = beira(g, 0.17); return [x, y + LADO * (0.016 + 0.022 * ponta(g)) * sobe]; })]);
    c.fill();
  }
  // gotas que saem das pontas, grandes e pequenas, esticadas para onde vão
  for (let i = 0; i < 11; i++) {
    const [a, b, d] = [sorte(s * 3 + i * 1.37), sorte(s * 5 + i * 2.71), sorte(s + i * 3.19)];
    const idade = t - 0.1 - 0.1 * d;
    const lado = (i / 10 - 0.5) * 2 + (a - 0.5) * 0.3;
    const sai = 1.15 + 0.75 * b - Math.abs(lado) * 0.25;
    const y = 0.1 + sai * idade - 2.5 * idade * idade;
    if (idade <= 0 || y < 0) continue;
    c.save();
    c.translate(cx + LADO * lado * (0.11 + 0.36 * idade), cy - LADO * y);
    c.rotate(Math.atan2(-(sai - 5 * idade), lado * 0.36));
    const r = LADO * (0.009 + 0.017 * d * d) * (1 - 0.3 * idade);
    c.beginPath();
    c.ellipse(0, 0, r * (1.15 + 0.35 * Math.abs(sai - 5 * idade)), r, 0, 0, TAU);
    c.fillStyle = meio;
    c.stroke();
    c.fill();
    c.restore();
    c.fillStyle = luz;
    c.beginPath();
    c.arc(cx + LADO * lado * (0.11 + 0.36 * idade) - r * 0.25, cy - LADO * y - r * 0.3, r * 0.45, 0, TAU);
    c.fill();
  }
}

const folhas = new Map(); // "terreno variação" -> endereço da folha de quadros
function folhaDe(terreno, variacao) {
  const chave = `${terreno} ${variacao}`;
  if (!folhas.has(chave)) {
    const t = TERRENOS[terreno];
    const canvas = Object.assign(document.createElement('canvas'), { width: LADO * QUADROS, height: LADO });
    const c = canvas.getContext('2d');
    const quadro = Object.assign(document.createElement('canvas'), { width: LADO, height: LADO });
    const q = quadro.getContext('2d');
    for (let i = 0; i < QUADROS; i++) {
      q.clearRect(0, 0, LADO, LADO);
      const tempo = (i + 0.35) / QUADROS;
      if (terreno === 'agua') agua(q, tempo, variacao, t.cores);
      else {
        nuvem(q, tempo, variacao + 1, t.cores, t.nuvem);
        soltos(q, tempo, variacao + 2, t);
      }
      c.drawImage(quadro, i * LADO, 0);
    }
    folhas.set(chave, canvas.toDataURL());
  }
  return folhas.get(chave);
}

let vez = 0;
/**
 * Solta uma lufada no mapa. x e y são o ponto do chão e largura, o tamanho dela, tudo em pixels do mapa; ordem é o z-index.
 * empurra (-1 a 1) diz para que lado ela desliza.
 */
export function levantarPo(camada, { x, y, largura, terreno, ordem, empurra = 0, dura = 620 }) {
  if (!TERRENOS[terreno]?.cores) return;
  vez = (vez + 1) % 3;
  const el = h('span', { class: 'lufada', 'aria-hidden': 'true' });
  el.style.cssText = `left:${x - largura / 2}px;top:${y - largura * CHAO}px;width:${largura}px;height:${largura}px;z-index:${ordem};--quadros:${QUADROS};--dura:${dura}ms;--empurra:${empurra * largura * 0.3}px;--lado:${empurra < 0 ? -1 : 1};background-image:url("${folhaDe(terreno, vez)}")`;
  camada.append(el);
  setTimeout(() => el.remove(), dura);
}
