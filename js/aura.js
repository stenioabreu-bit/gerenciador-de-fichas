// Desenho animado de cada efeito sobre o token. O raio do token vale 1 e o centro é (0, 0); y cresce para baixo.
// Quase tudo acontece na borda, para a imagem continuar visível. Pose da figura (tremer, cair...) fica no CSS.
export const ALCANCE = 1.45; // quanto o canvas passa do raio
const TAU = Math.PI * 2;
const sorte = (i, k = 0) => { const n = Math.sin(i * 127.1 + k * 311.7 + 7) * 43758.5453; return n - Math.floor(n); };
const vida = (t, i, dura) => (t / dura + sorte(i)) % 1; // 0 a 1, defasado por partícula
const some = (p) => Math.sin(p * Math.PI);

function bola(c, x, y, r, cor, forca = 1) {
  c.globalAlpha = Math.max(0, forca);
  c.fillStyle = cor;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fill();
}
function linha(c, pontos, cor, grossura, forca = 1) {
  c.globalAlpha = Math.max(0, forca);
  c.strokeStyle = cor;
  c.lineWidth = grossura;
  c.beginPath();
  pontos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function arco(c, x, y, r, de, ate, cor, grossura, forca = 1) {
  c.globalAlpha = Math.max(0, forca);
  c.strokeStyle = cor;
  c.lineWidth = grossura;
  c.beginPath();
  c.arc(x, y, r, de, ate);
  c.stroke();
}
function forma(c, pontos, cor, forca = 1) {
  c.globalAlpha = Math.max(0, forca);
  c.fillStyle = cor;
  c.beginPath();
  pontos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}
const naBorda = (angulo, r = 1) => [Math.cos(angulo) * r, Math.sin(angulo) * r];
function estrela(c, x, y, r, giro, cor, forca) {
  forma(c, Array.from({ length: 10 }, (_, i) => { const a = giro + (i * TAU) / 10; const raio = i % 2 ? r * 0.45 : r; return [x + Math.cos(a) * raio, y + Math.sin(a) * raio]; }), cor, forca);
}
function coracao(c, x, y, r, cor, forca) {
  c.globalAlpha = forca;
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.2, x, y - r * 0.35);
  c.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.7, y - r * 0.2, x, y + r);
  c.fill();
}
function letra(c, texto, x, y, tamanho, cor, forca) {
  c.save();
  c.globalAlpha = Math.max(0, forca);
  c.fillStyle = cor;
  c.translate(x, y);
  c.scale(tamanho / 40, tamanho / 40); // fonte menor que 1px não desenha
  c.font = '800 40px "Alegreya Sans", sans-serif';
  c.fillText(texto, 0, 0);
  c.restore();
}

const DESENHOS = {
  queimando(c, t) {
    // línguas de fogo que sobem da metade de baixo da borda, laranja por fora e amarelo por dentro
    for (const [cor, largo, alto, forca] of [['#e8420c', 0.17, 0.5, 0.75], ['#ff8a1f', 0.12, 0.36, 0.9], ['#ffe27a', 0.06, 0.2, 1]]) {
      for (let i = 0; i < 13; i++) {
        const a = Math.PI * (-0.02 + (i / 12) * 1.04);
        const [x, y] = naBorda(a, 1);
        const pula = 0.65 + 0.35 * Math.sin(t * (7 + sorte(i) * 5) + i * 2.1);
        const h = alto * pula * (0.75 + 0.5 * sorte(i, 1));
        const verga = Math.sin(t * 5 + i * 1.7) * 0.07 - x * 0.05;
        c.globalAlpha = forca;
        c.fillStyle = cor;
        c.beginPath();
        c.moveTo(x - largo, y + 0.03);
        c.quadraticCurveTo(x - largo * 0.9, y - h * 0.5, x + verga, y - h);
        c.quadraticCurveTo(x + largo * 0.9, y - h * 0.45, x + largo, y + 0.03);
        c.quadraticCurveTo(x, y + 0.12, x - largo, y + 0.03);
        c.fill();
      }
    }
    for (let i = 0; i < 8; i++) { const p = vida(t, i + 90, 1.5); bola(c, (sorte(i, 5) - 0.5) * 2 + Math.sin(t * 3 + i) * 0.08, 0.6 - p * 1.9, 0.028, '#ffc247', 1 - p); }
  },
  envenenado(c, t) {
    for (let i = 0; i < 11; i++) {
      const p = vida(t, i, 2.2);
      const x = (sorte(i, 1) - 0.5) * 1.9 + Math.sin(t * 2 + i) * 0.05;
      const r = 0.05 + sorte(i, 2) * 0.08;
      if (p < 0.9) { arco(c, x, 0.95 - p * 1.9, r, 0, TAU, '#7be04a', 0.03, 0.9); bola(c, x - r * 0.35, 0.95 - p * 1.9 - r * 0.35, r * 0.2, '#fff', 0.9); }
      else for (let k = 0; k < 5; k++) { const a = (k * TAU) / 5; const d = r + (p - 0.9) * 1.6; bola(c, x + Math.cos(a) * d, -0.76 + Math.sin(a) * d, 0.02, '#a8f07a', (1 - p) * 10); }
    }
  },
  congelado(c, t) {
    for (let i = 0; i < 15; i++) {
      const a = (i * TAU) / 15 + sorte(i) * 0.25;
      const fundo = 0.62 + sorte(i, 1) * 0.22;
      forma(c, [naBorda(a - 0.17, 1.05), naBorda(a + 0.03, fundo), naBorda(a + 0.17, 1.05)], i % 2 ? '#bfeaff' : '#7cc8f5', 0.8);
      linha(c, [naBorda(a + 0.03, fundo), naBorda(a, 1.03)], '#fff', 0.02, 0.8);
    }
    for (let i = 0; i < 4; i++) { const p = vida(t, i, 2.4); const [x, y] = naBorda(sorte(i, 3) * TAU, 0.85); const r = 0.14 * some(p); linha(c, [[x - r, y], [x + r, y]], '#fff', 0.025, some(p)); linha(c, [[x, y - r], [x, y + r]], '#fff', 0.025, some(p)); }
  },
  sangrando(c, t) {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.1 + (i + sorte(i) * 0.6) * 0.125);
      const [x, y] = naBorda(a, 0.97);
      const p = vida(t, i, 1.9);
      const pende = 0.08 + 0.16 * Math.min(1, p * 2);
      linha(c, [[x, y - 0.1], [x, y + pende]], '#b3121f', 0.07, 0.95);
      bola(c, x, y + pende, 0.055, '#b3121f');
      if (p > 0.5) bola(c, x, y + pende + (p - 0.5) ** 2 * 2.6, 0.045, '#d3202f', 1 - (p - 0.5) * 1.6);
    }
  },
  petrificado(c, t) {
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 + sorte(i);
      const pontos = Array.from({ length: 5 }, (_, k) => naBorda(a + (sorte(i, k + 1) - 0.5) * 0.5, 1 - k * 0.15));
      linha(c, pontos, '#1c1a17', 0.045, 0.85);
      linha(c, pontos.map(([x, y]) => [x + 0.02, y + 0.02]), '#e6dfd0', 0.015, 0.7);
    }
    for (let i = 0; i < 5; i++) { const p = vida(t, i, 3); const [x] = naBorda(sorte(i, 8) * Math.PI); bola(c, x, 0.75 + p * 0.6, 0.03, '#a59d8d', 1 - p); }
  },
  paralisado(c, t) {
    const vez = Math.floor(t * 9);
    for (let i = 0; i < 3; i++) {
      if (sorte(vez, i) < 0.35) continue;
      const a = sorte(vez, i + 10) * TAU;
      const pontos = Array.from({ length: 7 }, (_, k) => naBorda(a + k * 0.16, 0.9 + (sorte(vez, k + i * 9) - 0.5) * 0.36));
      linha(c, pontos, '#ffe14a', 0.075, 0.45);
      linha(c, pontos, '#fff', 0.028);
    }
  },
  invisivel(c, t) {
    c.setLineDash([0.16, 0.12]);
    c.lineDashOffset = -t * 0.12;
    arco(c, 0, 0, 0.95, 0, TAU, '#d8f1ff', 0.035, 0.85);
    c.setLineDash([]);
  },
  atordoado(c, t) {
    for (let i = 0; i < 4; i++) {
      const a = t * 2.6 + (i * TAU) / 4;
      const perto = 0.75 + 0.25 * Math.sin(a);
      estrela(c, Math.cos(a) * 0.72, -0.82 + Math.sin(a) * 0.2, 0.17 * perto, t * 2 + i, '#ffd84a', 0.55 + 0.45 * perto);
    }
  },
  inconsciente(c, t) {
    for (let i = 0; i < 3; i++) { const p = (t / 3 + i / 3) % 1; letra(c, 'Z', 0.3 + p * 0.6 + Math.sin(p * 9) * 0.06, -0.45 - p * 0.8, 0.28 + p * 0.3, '#dbe4ff', some(p)); }
  },
  amedrontado(c, t) {
    for (let i = 0; i < 6; i++) {
      const p = vida(t, i, 1.1);
      const a = -Math.PI / 2 + (i - 2.5) * 0.36;
      const [x, y] = naBorda(a, 0.98 + p * 0.3);
      bola(c, x, y, 0.055 * (1 - p * 0.5), '#a9dcff', 1 - p);
      linha(c, [naBorda(a, 0.98 + p * 0.3), naBorda(a, 0.88 + p * 0.3)], '#a9dcff', 0.04, 1 - p);
    }
  },
  enfeiticado(c, t) {
    for (let i = 0; i < 7; i++) { const p = vida(t, i, 2.8); coracao(c, (sorte(i, 1) - 0.5) * 1.9 + Math.sin(t * 2 + i * 2) * 0.12, 0.8 - p * 1.9, 0.08 + sorte(i, 2) * 0.07, i % 2 ? '#ff6fc4' : '#ff9ad8', some(p)); }
  },
  caido(c, t) {
    for (let i = 0; i < 8; i++) { const p = vida(t, i, 2); const lado = i % 2 ? 1 : -1; bola(c, lado * (0.5 + p * 0.75), 0.95 - some(p) * 0.12, 0.06 + p * 0.1, '#cbb893', 0.5 * (1 - p)); }
  },
  agarrado(c, t) {
    const puxa = 0.03 * Math.sin(t * 5) * (Math.sin(t * 0.9) > 0.3 ? 1 : 0);
    for (let i = 0; i < 16; i++) {
      const [x, y] = naBorda((i * TAU) / 16, 0.97 + puxa);
      c.save();
      c.translate(x, y);
      c.rotate((i * TAU) / 16 + Math.PI / 2);
      for (const [cor, g] of [['#20262a', 0.09], ['#b9c4c9', 0.045]]) { c.globalAlpha = 1; c.strokeStyle = cor; c.lineWidth = g; c.beginPath(); c.ellipse(0, 0, i % 2 ? 0.16 : 0.13, i % 2 ? 0.02 : 0.075, 0, 0, TAU); c.stroke(); }
      c.restore();
    }
  },
  impedido(c, t) {
    const balanca = Math.sin(t * 1.3) * 0.015;
    const [cx, cy] = [-0.72, -0.72];
    const fios = Array.from({ length: 6 }, (_, i) => -0.25 + i * 0.42);
    for (const a of fios) linha(c, [[cx, cy], [cx + Math.cos(a) * 1.15, cy + Math.sin(a) * 1.15]], '#fff', 0.025, 0.75);
    for (let k = 1; k < 5; k++) {
      const r = k * 0.25 + balanca;
      c.globalAlpha = 0.7; c.strokeStyle = '#fff'; c.lineWidth = 0.022; c.beginPath();
      fios.forEach((a, i) => { const x = cx + Math.cos(a) * r; const y = cy + Math.sin(a) * r; if (!i) return c.moveTo(x, y); const m = a - 0.21; c.quadraticCurveTo(cx + Math.cos(m) * r * 0.86, cy + Math.sin(m) * r * 0.86, x, y); });
      c.stroke();
    }
  },
  cego(c, t) {
    const abre = 0.72 + 0.14 * Math.sin(t * 1.4);
    const sombra = c.createRadialGradient(0, 0, abre * 0.75, 0, 0, 1);
    sombra.addColorStop(0, 'rgb(0 0 0 / 0)');
    sombra.addColorStop(1, 'rgb(0 0 0 / 0.95)');
    bola(c, 0, 0, 1, sombra);
  },
  surdo(c, t) {
    for (const lado of [0, Math.PI]) for (let i = 0; i < 3; i++) { const p = (t / 1.8 + i / 3) % 1; arco(c, Math.cos(lado) * 1.4, 0, 0.12 + p * 0.42, lado + Math.PI - 0.7, lado + Math.PI + 0.7, '#dfe9e4', 0.045, (1 - p) * 0.9); }
    for (const x of [-0.92, 0.92]) { linha(c, [[x - 0.1, -0.1], [x + 0.1, 0.1]], '#ff6b6b', 0.06); linha(c, [[x + 0.1, -0.1], [x - 0.1, 0.1]], '#ff6b6b', 0.06); }
  },
  exausto(c, t) {
    const p = (t / 2.6) % 1;
    for (let i = 0; i < 5; i++) { const q = Math.min(1, Math.max(0, p * 1.5 - i * 0.09)); if (q > 0 && q < 1) bola(c, 0.75 + q * 0.6, 0.25 - q * 0.22 + (sorte(i) - 0.5) * 0.2, 0.05 + q * 0.12, '#eef4f1', 0.6 * (1 - q)); }
    for (let i = 0; i < 2; i++) { const q = vida(t, i, 2.2); bola(c, i ? -0.62 : 0.55, -0.62 + q * 0.7, 0.05, '#a9dcff', some(q)); }
  },
  incapacitado(c, t) {
    for (const [i, a] of [0.6, 2.2, 3.75, 5.3].entries()) {
      const [x, y] = naBorda(a, 0.86);
      const r = 0.12 + 0.02 * Math.sin(t * 3 + i);
      for (const [cor, g] of [['#2b0711', 0.1], ['#ff5a4a', 0.055]]) { linha(c, [[x - r, y - r], [x + r, y + r]], cor, g); linha(c, [[x + r, y - r], [x - r, y + r]], cor, g); }
    }
  },
  lento(c, t) {
    for (let i = 0; i < 12; i++) linha(c, [naBorda((i * TAU) / 12, 1.02), naBorda((i * TAU) / 12, i % 3 ? 0.92 : 0.84)], '#ffe9c0', 0.045, 0.85);
    const a = Math.floor(t) + Math.min(1, (t % 1) * 5); // tique: pula de marca em marca
    const [x, y] = naBorda((a * TAU) / 12 - Math.PI / 2, 0.97);
    bola(c, x, y, 0.1, '#ff9d5c');
  },
  amaldicoado(c, t) {
    for (let i = 0; i < 7; i++) {
      const x = -0.9 + i * 0.3;
      const alto = 0.55 + 0.25 * Math.sin(t * 1.7 + i * 1.3);
      const pontos = Array.from({ length: 9 }, (_, k) => [x + Math.sin(k * 0.9 + t * 2.4 + i) * 0.07 * (k / 4), 1.05 - (k / 8) * alto]);
      linha(c, pontos, '#2a0b40', 0.11, 0.7);
      linha(c, pontos, '#b45cff', 0.035, 0.9);
    }
  },
  marcado(c, t) {
    const r = 0.86 + 0.1 * Math.abs(Math.sin(t * 2));
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * TAU) / 4; for (const [cor, g] of [['#2b0711', 0.12], ['#ff4d3d', 0.065]]) arco(c, 0, 0, r * 1.08, a - 0.28, a + 0.28, cor, g); const b = (i * TAU) / 4; linha(c, [naBorda(b, r + 0.24), naBorda(b, r - 0.06)], '#ff4d3d', 0.055); }
  },
  concentrando(c, t) {
    for (let i = 0; i < 18; i++) { const p = vida(t, i, 1.9); const a = sorte(i, 1) * TAU; linha(c, [naBorda(a, 1.42 - p * 0.42), naBorda(a, 1.5 - p * 0.42)], '#a9c4ff', 0.045, some(p)); }
    arco(c, 0, 0, 0.99, 0, TAU, '#93b7ff', 0.03 + 0.02 * Math.sin(t * 3), 0.8);
  },
  abencoado(c, t) {
    c.globalCompositeOperation = 'lighter';
    forma(c, [[-0.22, -1.45], [0.22, -1.45], [0.75, 0.9], [-0.75, 0.9]], '#ffe39a', 0.1 + 0.04 * Math.sin(t * 2));
    c.globalCompositeOperation = 'source-over';
    for (const [cor, g] of [['#8a5a10', 0.1], ['#ffe08a', 0.055]]) { c.globalAlpha = 1; c.strokeStyle = cor; c.lineWidth = g; c.beginPath(); c.ellipse(0, -1.08 + Math.sin(t * 2) * 0.03, 0.46, 0.13, 0, 0, TAU); c.stroke(); }
    for (let i = 0; i < 9; i++) { const p = vida(t, i, 2.6); bola(c, (sorte(i, 1) - 0.5) * 1.5, -1 + p * 1.8, 0.028, '#fff3c4', some(p)); }
  },
  inspirado(c, t) {
    for (let i = 0; i < 4; i++) {
      const p = (t / 3.2 + i / 4) % 1;
      const x = (i % 2 ? 1 : -1) * (0.55 + 0.25 * Math.sin(p * 6 + i));
      const y = 0.55 - p * 1.7;
      const f = some(p);
      bola(c, x, y, 0.075, '#ffd479', f);
      linha(c, [[x + 0.065, y], [x + 0.065, y - 0.3], [x + 0.2, y - 0.22]], '#ffd479', 0.045, f);
    }
  },
  protegido(c, t) {
    for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 - Math.PI / 2; const f = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.2 - i * 1.05)); linha(c, [naBorda(a + 0.06, 1.16), naBorda(a + TAU / 6 - 0.06, 1.16)], '#dbe8ff', 0.045, f); forma(c, [naBorda(a + 0.06, 1.16), naBorda(a + TAU / 6 - 0.06, 1.16), naBorda(a + TAU / 6 - 0.06, 0.98), naBorda(a + 0.06, 0.98)], '#6f9bff', f * 0.55); }
  },
  furia(c, t) {
    for (const lado of [-1, 1]) for (let i = 0; i < 6; i++) { const p = (t / 0.9 + i / 6) % 1; bola(c, lado * (0.72 + p * 0.5), -0.6 - p * 0.45 + (sorte(i) - 0.5) * 0.1, 0.05 + p * 0.12, '#fff', 0.55 * (1 - p)); }
    for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9 + 0.3; const r = 0.12 + 0.1 * Math.abs(Math.sin(t * 6 + i * 2)); forma(c, [naBorda(a - 0.1, 0.98), naBorda(a, 0.98 + r), naBorda(a + 0.1, 0.98)], '#ff3b2f', 0.9); }
  },
  acelerado(c, t) {
    // rastro de vento que sai pela esquerda, como em quadrinho
    for (let i = 0; i < 9; i++) {
      const p = vida(t, i, 0.6);
      const y = -0.8 + i * 0.2;
      const borda = -Math.sqrt(1 - Math.min(0.99, y * y));
      const x = borda + 0.35 - p * 0.75;
      linha(c, [[x, y], [x + 0.5, y]], '#4a3a12', 0.085, some(p) * 0.6);
      linha(c, [[x, y], [x + 0.5, y]], i % 2 ? '#fff' : '#ffd479', 0.05, some(p));
    }
  },
  voando(c, t) {
    const bate = Math.sin(t * 5) * 0.32;
    c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); c.ellipse(0, 1.28, 0.6 - bate * 0.2, 0.1, 0, 0, TAU); c.fill();
    for (const lado of [-1, 1]) {
      c.save();
      c.scale(lado, 1);
      c.translate(0.78, -0.12);
      c.rotate(-bate);
      for (let i = 0; i < 4; i++) { c.globalAlpha = 0.95; c.fillStyle = i % 2 ? '#e4f2fb' : '#ffffff'; c.strokeStyle = '#6f8fa6'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0, i * 0.1); c.quadraticCurveTo(0.4, -0.42 + i * 0.16, 0.62 - i * 0.09, -0.34 + i * 0.22); c.quadraticCurveTo(0.35, i * 0.17 + 0.02, 0, i * 0.1 + 0.12); c.fill(); c.stroke(); }
      c.restore();
    }
  },
};
export const temDesenho = (id) => Object.hasOwn(DESENHOS, id);

/** Desenha os efeitos dados num canvas quadrado, centrado no token. t em segundos. */
export function desenharAura(canvas, ids, t) {
  const c = canvas.getContext('2d');
  const meio = canvas.width / 2;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(meio / ALCANCE, 0, 0, meio / ALCANCE, meio, meio);
  c.lineCap = c.lineJoin = 'round';
  for (const id of ids) {
    c.save();
    DESENHOS[id](c, t);
    c.restore();
  }
}
