// Hora do dia e clima do tabletop: a cor da luz no mapa e o que cai ou flutua sobre ele.
import { trovejar } from './som.js';

export const MEIO_DIA = 720;
const DIA = 1440; // as horas são guardadas em minutos desde a meia-noite
const BRANCO = [255, 255, 255];

const resto = (n, total) => ((n % total) + total) % total;
export const horaCerta = (minutos) => resto(minutos, DIA);
/** Minutos de uma hora até a outra pelo caminho mais curto; negativo é para trás. */
export const ateHora = (de, para) => resto(para - de + DIA / 2, DIA) - DIA / 2;
export const formatarHora = (minutos) => {
  const m = horaCerta(Math.round(minutos));
  return [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
/** "7", "7h", "7:30", "7h30" e "0730" viram minutos; null quando não é uma hora. */
export function lerHora(texto) {
  const [, h, m = '0'] = /^\s*(\d{1,2})\s*(?:[:.h]?\s*(\d{2})|h)?\s*$/i.exec(texto) ?? [];
  return h < 24 && m < 60 ? h * 60 + Number(m) : null;
}

// ---------- luz
// [hora, cor]: entre um ponto e outro a cor muda aos poucos
const LUZ = [[0, [98, 114, 178]], [5, [104, 118, 180]], [6, [186, 144, 160]], [7, [255, 206, 170]], [8.5, BRANCO], [16.5, BRANCO], [17.75, [255, 216, 150]], [18.5, [240, 150, 104]], [19.25, [156, 120, 168]], [20.5, [98, 114, 178]], [24, [98, 114, 178]]];
const CEU = [[0, [14, 21, 52]], [5, [30, 38, 84]], [6.25, [206, 128, 122]], [8, [104, 170, 226]], [16.5, [104, 170, 226]], [18.25, [228, 132, 78]], [19.5, [70, 50, 104]], [21, [14, 21, 52]], [24, [14, 21, 52]]];

function corDaHora(pontos, minutos) {
  const hora = minutos / 60;
  const i = pontos.findIndex(([h]) => h > hora);
  const [[h1, a], [h2, b]] = [pontos[i - 1], pontos[i]];
  return a.map((v, k) => Math.round(v + ((b[k] - v) * (hora - h1)) / (h2 - h1)));
}
export const corDoCeu = (minutos) => corDaHora(CEU, minutos);

/** O que o mestre pode escolher. "tom" escurece ou colore o mapa junto com a luz da hora. */
export const CLIMAS = {
  chuva: { nome: 'Chuva', tom: [176, 190, 208] },
  tempestade: { nome: 'Tempestade', tom: [150, 162, 190] },
  neve: { nome: 'Neve', tom: [212, 224, 244] },
  neblina: { nome: 'Neblina', tom: [206, 212, 214] },
  brasas: { nome: 'Cinzas e brasas', tom: [232, 184, 156] },
  vagalumes: { nome: 'Vaga-lumes', tom: BRANCO },
};

/** Cor que multiplica o mapa. minutos null = a luz deste mapa não depende da hora. */
export const corDoMapa = (minutos, clima) => {
  const tom = CLIMAS[clima]?.tom ?? BRANCO;
  return (minutos === null ? BRANCO : corDaHora(LUZ, minutos)).map((v, i) => Math.round((v * tom[i]) / 255));
};
/** Brilho dos tokens sob essa luz: escurecem menos que o mapa, para continuarem legíveis. */
export const brilhoDosTokens = ([r, g, b]) => 0.55 + (0.45 * (r * 0.3 + g * 0.59 + b * 0.11)) / 255;

/** Hora e clima de uma vez: id -> [nome, minutos, clima]. */
export const CENARIOS = {
  amanhecer: ['Amanhecer com neblina', 390, 'neblina'],
  chuva: ['Chuva de dia', 840, 'chuva'],
  vigilia: ['Vigília noturna', 1320, ''],
  tempestade: ['Noite de tempestade', 1410, 'tempestade'],
};

// ---------- clima
// A posição de cada grão sai só do relógio e do seu sorteio, então não há estado para atualizar a cada quadro.
const MAX_GRAOS = 450;
/** Baixa desenha um terço dos grãos; fica guardada neste navegador. */
let qualidade = globalThis.localStorage?.getItem('qualidade') ?? 'alta';
export const lerQualidade = () => qualidade;
export function mudarQualidade(nova) {
  qualidade = nova;
  localStorage.setItem('qualidade', nova);
}
let graos; // [[0..1, 0..1, 0..1, 0..1]]
const sortear = (quantos) => {
  graos ??= Array.from({ length: MAX_GRAOS }, () => Array.from({ length: 4 }, Math.random));
  return graos.slice(0, Math.ceil(quantos * (qualidade === 'baixa' ? 0.33 : 1)));
};

const manchas = new Map();
/** Mancha redonda que some na borda, pintada uma vez só. */
function mancha(cor) {
  if (!manchas.has(cor)) {
    const tela = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const c = tela.getContext('2d');
    const tinta = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    [1, 0.55, 0.2, 0].forEach((forca, i) => tinta.addColorStop(i / 3, `rgb(${cor} / ${forca})`));
    c.fillStyle = tinta;
    c.fillRect(0, 0, 128, 128);
    manchas.set(cor, tela);
  }
  return manchas.get(cor);
}
const luzinha = (c, cor, x, y, raio, forca) => {
  c.globalAlpha = forca;
  c.drawImage(mancha(cor), x - raio, y - raio, raio * 2, raio * 2);
};

// q = {c, largura, altura, dx, dy, t}: a tela, o quanto o mapa foi arrastado e os segundos
const MARGEM = 40;
const emX = ({ largura, dx }, x) => resto(x * (largura + MARGEM * 2) + dx, largura + MARGEM * 2) - MARGEM;
const emY = ({ altura, dy }, y) => resto(y * (altura + MARGEM * 2) + dy, altura + MARGEM * 2) - MARGEM;
const andar = (q, x, y) => ({ ...q, dx: q.dx + x, dy: q.dy + y });

function chover(q, { cada, queda, vento }) {
  const { c, largura, altura, t } = q;
  c.beginPath();
  for (const [a, b, v] of sortear((largura * altura) / cada)) {
    const velocidade = queda * (0.8 + v * 0.4);
    const gota = andar(q, t * velocidade * vento, t * velocidade);
    const [x, y, rabo] = [emX(gota, a), emY(gota, b), 12 + v * 16];
    c.moveTo(x, y);
    c.lineTo(x - rabo * vento, y - rabo);
  }
  c.lineWidth = 1.3;
  c.strokeStyle = 'rgb(206 222 248 / 0.45)';
  c.stroke();
  // pingos no chão, cada vez em outro lugar
  c.lineWidth = 1;
  c.strokeStyle = '#dbe6fa';
  for (const [a, b, v] of sortear((largura * altura) / (cada * 2.5))) {
    const fase = t * 1.7 + v * 9;
    const parte = fase % 1;
    c.globalAlpha = (1 - parte) * 0.45;
    c.beginPath();
    c.ellipse(emX(q, a + Math.floor(fase) * 0.618), emY(q, b + Math.floor(fase) * 0.414), 1 + parte * 6, 0.6 + parte * 4, 0, 0, Math.PI * 2);
    c.stroke();
  }
}

let ultimoTrovao = -1;
/** Como a hora vem do relógio, o relâmpago cai na mesma hora para a mesa inteira. */
function relampejar({ c, largura, altura, t }) {
  const vez = Math.floor(t / 8);
  const sorte = resto(Math.sin(vez * 12.9898) * 43758.5453, 1);
  const desde = t - vez * 8 - sorte * 6;
  if (sorte < 0.25 || desde < 0) return;
  if (vez !== ultimoTrovao) {
    ultimoTrovao = vez;
    if (desde < 1) trovejar();
  }
  if (localStorage.getItem('flashes') === 'nao') return;
  c.globalAlpha = 0.4 * Math.max(0, 1 - desde / 0.12, desde > 0.2 ? 1 - (desde - 0.2) / 0.5 : 0);
  c.fillStyle = '#dfe8ff';
  c.fillRect(0, 0, largura, altura);
}

function nevar(q, { cada, cor, queda = 1 }) {
  const { c, largura, altura, t } = q;
  c.fillStyle = cor;
  c.beginPath();
  for (const [a, b, v, tamanho] of sortear((largura * altura) / cada)) {
    const floco = andar(q, Math.sin(t * (0.4 + v) + a * 9) * 14, t * (22 + tamanho * 45) * queda);
    const [x, y, raio] = [emX(floco, a), emY(floco, b), 0.9 + tamanho * 2.1];
    c.moveTo(x + raio, y);
    c.arc(x, y, raio, 0, Math.PI * 2);
  }
  c.fill();
}

function enevoar({ c, largura, altura, dx, dy, t }) {
  for (const [a, b, v, tamanho] of sortear(24)) {
    const lado = (0.6 + tamanho * 0.5) * Math.max(largura, altura, 500);
    const x = resto(a * (largura + lado) + dx + t * (10 + v * 16), largura + lado) - lado / 2;
    const y = resto(b * (altura + lado) + dy + Math.sin(t * 0.12 + a * 9) * 25, altura + lado) - lado / 2;
    luzinha(c, '222 230 232', x, y, lado / 2, 0.34);
  }
}

function soprarBrasas(q) {
  const { c, largura, altura, t } = q;
  nevar(q, { cada: 9000, cor: 'rgb(150 144 140 / 0.55)', queda: 0.5 });
  c.globalCompositeOperation = 'lighter';
  for (const [a, b, v, tamanho] of sortear((largura * altura) / 6000)) {
    const brasa = andar(q, Math.sin(t * (0.6 + v) + b * 9) * 22, -t * (28 + v * 55));
    luzinha(c, '255 122 40', emX(brasa, a), emY(brasa, b), 3 + tamanho * 6, 0.55 + 0.45 * Math.sin(t * (3 + tamanho * 5) + a * 20));
  }
}

function piscarVagalumes(q) {
  const { c, largura, altura, t } = q;
  c.globalCompositeOperation = 'lighter';
  for (const [a, b, v, tamanho] of sortear((largura * altura) / 9000)) {
    const voo = andar(q, Math.sin(t * 0.35 + tamanho * 20) * 45 + t * (v - 0.5) * 12, Math.cos(t * 0.27 + v * 20) * 35);
    const [x, y, forca] = [emX(voo, a), emY(voo, b), Math.max(0, Math.sin(t * (0.6 + v * 0.7) + b * 20))];
    luzinha(c, '190 230 80', x, y, 9 + tamanho * 9, forca * 0.55);
    luzinha(c, '250 255 190', x, y, 2.5 + tamanho * 1.5, forca);
  }
}

const DESENHOS = {
  chuva: (q) => chover(q, { cada: 3600, queda: 950, vento: -0.14 }),
  tempestade: (q) => {
    chover(q, { cada: 2200, queda: 1350, vento: -0.34 });
    relampejar(q);
  },
  neve: (q) => nevar(q, { cada: 2400, cor: 'rgb(255 255 255 / 0.85)' }),
  neblina: enevoar,
  brasas: soprarBrasas,
  vagalumes: piscarVagalumes,
};

/** Anima o clima no canvas, só dentro do mapa. area() devolve {x, y, largura, altura} do mapa na tela e cobertos, os telhados. */
export function criarClima(canvas, area) {
  const parado = matchMedia('(prefers-reduced-motion: reduce)'); // aí fica só o tom do clima no mapa
  const c = canvas.getContext('2d');
  let desenho = null;
  let proximo = null; // o clima que entra quando o atual termina de sumir
  let forca = 0;
  let antes = 0;
  let quadro = 0;
  function desenhar(agora = performance.now()) {
    // um clima some e o outro aparece em 1,5 segundo cada; trocar no meio continua de onde está
    const passo = Math.min(100, agora - antes) / 1500;
    antes = agora;
    forca = desenho === proximo ? Math.min(1, forca + passo) : Math.max(0, forca - passo);
    if (!forca || !desenho) desenho = proximo;
    canvas.style.opacity = forca;
    quadro = desenho || proximo ? requestAnimationFrame(desenhar) : 0;
    const nitidez = Math.min(devicePixelRatio, 1.5);
    const { clientWidth: largura, clientHeight: altura } = canvas;
    const [w, h] = [Math.round(largura * nitidez), Math.round(altura * nitidez)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    c.setTransform(nitidez, 0, 0, nitidez, 0, 0);
    c.clearRect(0, 0, largura, altura);
    if (!desenho) return;
    const mapa = area();
    c.save();
    c.beginPath();
    c.rect(mapa.x, mapa.y, mapa.largura, mapa.altura);
    c.clip();
    for (const r of mapa.cobertos ?? []) {
      c.beginPath();
      c.rect(mapa.x, mapa.y, mapa.largura, mapa.altura);
      c.rect(r.x, r.y, r.largura, r.altura);
      c.clip('evenodd');
    }
    desenho({ c, largura, altura, dx: mapa.x, dy: mapa.y, t: (Date.now() / 1000) % 86400 });
    c.restore();
  }
  return (clima) => {
    proximo = (!parado.matches && DESENHOS[clima]) || null;
    if (!quadro && proximo) {
      antes = performance.now();
      desenhar();
    }
  };
}
