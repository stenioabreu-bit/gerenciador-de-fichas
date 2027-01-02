// Desenho animado de cada efeito sobre o token, no mesmo traço da poeira: contorno, sombra, cor e luz chapadas, a doze quadros
// por segundo. O raio do token vale 1 e o centro é (0, 0); y cresce para baixo. Quase tudo acontece na borda, para a imagem
// continuar visível. No token em pé a borda é o anel do chão, visto de lado; o que sobe dele não achata. A pose fica no CSS.
export const ALCANCE = 1.45; // quanto o canvas passa do raio
export const DEITADO = 0.4; // altura do anel do chão em relação à largura
const POR_SEGUNDO = 12;
const TAU = Math.PI * 2;
const sorte = (i, k = 0) => { const n = Math.sin(i * 127.1 + k * 311.7 + 7) * 43758.5453; return n - Math.floor(n); };
const vida = (t, i, dura) => (t / dura + sorte(i)) % 1; // 0 a 1, defasado por partícula
const some = (p) => Math.sin(p * Math.PI);
const TRACO = 0.045;
let plano = 1; // 1 no token deitado, DEITADO no que está em pé
const naBorda = (angulo, r = 1) => [Math.cos(angulo) * r, Math.sin(angulo) * r * plano];
/** n lugares em volta da borda, do fundo para a frente. */
const emVolta = (n, giro = 0) => Array.from({ length: n }, (_, i) => [giro + (i * TAU) / n, i]).sort(([a], [b]) => Math.sin(a) - Math.sin(b));

// cores de cada material: traço, sombra, meio e luz
const FOGO = ['#7a1a08', '#e8480f', '#ff9a24', '#ffe98a'];
const LODO = ['#23501c', '#4f9a2c', '#86d143', '#d6f79a'];
const GELO = ['#2f6c97', '#7cc3ea', '#bfe8fb', '#ffffff'];
const SANGUE = ['#45060d', '#9c1220', '#d4232f', '#ff8d86'];
const ROCHA = ['#3a3630', '#857d70', '#b5ac9c', '#e4dccb'];
const RAIO = ['#6b4a00', '#ffb81f', '#ffe14a', '#ffffff'];
const AGUA = ['#2f6f94', '#7cc4e8', '#b9e6f8', '#ffffff'];
const TREVA = ['#08060a', '#1d1822', '#37303f', '#5b5266'];
const PO = ['#86633f', '#b5946a', '#d4b78e', '#eddbb9'];
const VAPOR = ['#7f9aa6', '#c3d5dc', '#e6f0f3', '#ffffff'];
const OURO = ['#7d5208', '#e0a021', '#ffd255', '#fff6c8'];
const AZUL = ['#1f3c86', '#4c78e0', '#8fb2ff', '#e3ecff'];
const ROXO = ['#260a3d', '#6a2aa6', '#a457e6', '#e3b9ff'];
const ROSA = ['#7d1450', '#e0449c', '#ff85c6', '#ffe0f2'];
const RUBRO = ['#4a0808', '#c71f16', '#ff4a2e', '#ffb07a'];
const FERRO = ['#22262b', '#6d7780', '#a6b1ba', '#e9eff3'];

const ligar = (c, pontos) => { c.beginPath(); pontos.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); };
/** Preenche o caminho aberto e passa o contorno por baixo. */
function encher(c, cor, traco, g = TRACO) {
  if (traco) { c.strokeStyle = traco; c.lineWidth = g * 2; c.stroke(); }
  c.fillStyle = cor;
  c.fill();
}
const poligono = (c, pontos, cor, traco, g) => { ligar(c, pontos); encher(c, cor, traco, g); };
function risco(c, pontos, cor, g, traco) {
  c.beginPath();
  pontos.forEach(([x, y]) => c.lineTo(x, y));
  for (const [tinta, largo] of [[traco, g + TRACO * 1.6], [cor, g]]) if (tinta) { c.strokeStyle = tinta; c.lineWidth = largo; c.stroke(); }
}
/** Massa de gomos amassados [x, y, r], pintada cor por cor para virar um corpo só. */
function massa(c, gomos, [traco, sombra, meio, luz]) {
  for (const [cor, fator, dx, dy, extra] of [[traco, 1, 0, 0, TRACO], [sombra, 1, 0, 0, 0], [meio, 0.86, -0.08, -0.2, 0], [luz, 0.5, -0.16, -0.44, 0]]) {
    c.fillStyle = cor;
    c.beginPath();
    gomos.forEach(([x, y, r], i) => {
      if (r < 0.012) return;
      for (let k = 0; k <= 14; k++) {
        const a = (k / 14) * TAU;
        const raio = (r * fator + extra) * (1 + 0.09 * Math.sin(a * 2 + i * 2.3) + 0.06 * Math.sin(a * 3 + i));
        c[k ? 'lineTo' : 'moveTo'](x + r * dx + Math.cos(a) * raio * 1.08, y + r * dy + Math.sin(a) * raio * 0.94);
      }
    });
    c.fill();
  }
}
/** Pincelada que começa e termina fina. */
function pincelada(c, pontos, g, cor, traco, forma = some) {
  const lados = [1, -1].map((lado) => pontos.map(([x, y], i) => {
    const [a, b] = [pontos[Math.max(0, i - 1)], pontos[Math.min(pontos.length - 1, i + 1)]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const n = (lado * g * forma(i / (pontos.length - 1))) / (Math.hypot(dx, dy) || 1);
    return [x - dy * n, y + dx * n];
  }));
  poligono(c, [...lados[0], ...lados[1].reverse()], cor, traco, TRACO * 0.8);
}
/** Labareda: pé redondo, corpo em S e ponta virada para onde o vento leva. */
function labareda(c, x, y, l, a, verga, cor, traco) {
  c.beginPath();
  c.moveTo(x - l, y - l * 0.3);
  c.bezierCurveTo(x - l * 1.15, y - a * 0.45, x - l * 0.1 + verga * 0.2, y - a * 0.55, x + verga, y - a);
  c.bezierCurveTo(x + l * 0.35 + verga, y - a * 0.6, x + l * 1.35, y - a * 0.5, x + l, y - l * 0.25);
  c.bezierCurveTo(x + l * 0.8, y + l * 0.55, x - l * 0.8, y + l * 0.55, x - l, y - l * 0.3);
  encher(c, cor, traco);
}
/** Gota apontada para cima, girada. */
function gota(c, x, y, r, [traco, , meio, luz], giro = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(giro);
  c.beginPath();
  c.moveTo(0, -r * 1.9);
  c.bezierCurveTo(r * 0.5, -r * 0.9, r * 1.05, -r * 0.3, r, r * 0.25);
  c.bezierCurveTo(r * 0.9, r * 1.25, -r * 0.9, r * 1.25, -r, r * 0.25);
  c.bezierCurveTo(-r * 1.05, -r * 0.3, -r * 0.5, -r * 0.9, 0, -r * 1.9);
  encher(c, meio, traco);
  c.beginPath();
  c.ellipse(-r * 0.35, r * 0.2, r * 0.22, r * 0.4, 0.3, 0, TAU);
  encher(c, luz);
  c.restore();
}
/** Bola com contorno, sombra embaixo e brilho. */
function esfera(c, x, y, r, [traco, sombra, meio, luz]) {
  if (r < 0.015) return;
  for (const [cor, dx, dy, f, t] of [[sombra, 0, 0, 1, traco], [meio, -0.1, -0.16, 0.8], [luz, -0.34, -0.38, 0.28]]) { c.beginPath(); c.arc(x + r * dx, y + r * dy, r * f, 0, TAU); encher(c, cor, t); }
}
function estrela(c, x, y, r, giro, [traco, sombra, meio, luz], pontas = 5, fundo = 0.48) {
  const em = (f, dy = 0) => Array.from({ length: pontas * 2 }, (_, i) => { const a = giro - Math.PI / 2 + (i * Math.PI) / pontas; const raio = (i % 2 ? r * fundo : r) * f; return [x + Math.cos(a) * raio, y + Math.sin(a) * raio + dy]; });
  poligono(c, em(1), sombra, traco);
  poligono(c, em(0.8, -r * 0.08), meio);
  poligono(c, em(0.34, -r * 0.12), luz);
}
function coracao(c, x, y, r, [traco, , meio, luz]) {
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.25, x, y - r * 0.35);
  c.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r * 1.7, y - r * 0.2, x, y + r);
  encher(c, meio, traco);
  c.beginPath();
  c.ellipse(x - r * 0.5, y - r * 0.32, r * 0.2, r * 0.3, 0.7, 0, TAU);
  encher(c, luz);
}
/** Cristal ou pedra em pé, com uma face clara e outra escura. */
function cristal(c, x, y, l, a, tomba, [traco, sombra, meio, luz]) {
  const ponta = [x + tomba, y - a];
  const pe = [x + l * 0.15, y + l * 0.3];
  poligono(c, [[x - l, y], [x - l * 0.8 + tomba * 0.6, y - a * 0.62], ponta, [x + l * 0.9 + tomba * 0.6, y - a * 0.55], [x + l, y], pe], sombra, traco);
  poligono(c, [[x - l, y], [x - l * 0.8 + tomba * 0.6, y - a * 0.62], ponta, pe], meio);
  risco(c, [[x - l * 0.5, y - a * 0.15], [x - l * 0.42 + tomba * 0.5, y - a * 0.56]], luz, l * 0.24);
}
function letra(c, texto, x, y, tamanho, [traco, , meio]) {
  c.save();
  c.translate(x, y);
  c.scale(tamanho / 40, tamanho / 40); // fonte menor que 1px não desenha
  c.rotate(-0.12);
  c.font = '800 40px "Alegreya Sans", sans-serif';
  c.strokeStyle = traco;
  c.lineWidth = (TRACO * 2 * 40) / tamanho;
  c.strokeText(texto, 0, 0);
  c.fillStyle = meio;
  c.fillText(texto, 0, 0);
  c.restore();
}
const xis = (c, x, y, r, [traco, , meio]) => { for (const [cor, g] of [[traco, 0.15], [meio, 0.075]]) for (const s of [1, -1]) risco(c, [[x - r, y - r * s], [x + r, y + r * s]], cor, g); };
const arcoDoAnel = (de, ate, r = 1, n = 16) => Array.from({ length: n + 1 }, (_, i) => naBorda(de + ((ate - de) * i) / n, r));
/** Batida de coração: duas pulsadas e uma pausa. */
const batida = (t, dura) => { const p = (t / dura) % 1; return Math.max(0, 1 - Math.abs(p - 0.12) * 11, 0.7 - Math.abs(p - 0.34) * 8); };
const respira = (t, dura) => 0.5 + 0.5 * Math.sin((t * TAU) / dura);

const DESENHOS = {
  queimando(c, t) {
    const chamas = emVolta(13, 0.2).map(([a, i]) => {
      const [x, y] = naBorda(a, 0.98);
      const quadro = Math.floor(t * 9 + i * 3); // cada labareda troca de forma na sua vez
      return [x, y, 0.15 + 0.05 * sorte(i), (0.36 + 0.26 * sorte(quadro, i)) * (0.85 + 0.3 * sorte(i, 4)), (sorte(quadro, i + 40) - 0.5) * 0.2];
    });
    for (const [x, y, l, a, v] of chamas) labareda(c, x, y, l, a, v, FOGO[1], FOGO[0]);
    for (const [cor, f, h] of [[FOGO[2], 0.72, 0.7], [FOGO[3], 0.42, 0.4]]) for (const [x, y, l, a, v] of chamas) labareda(c, x, y + 0.02, l * f, a * h, v * h, cor);
    for (let i = 0; i < 6; i++) { const p = vida(t, i + 90, 1.4); const [x, y] = naBorda(sorte(i, 5) * TAU, 0.9); labareda(c, x + Math.sin(t * 4 + i) * 0.08, y - 0.3 - p * 0.75, 0.045 * (1 - p), 0.13 * (1 - p), 0.02, FOGO[2], FOGO[0]); }
  },
  envenenado(c, t) {
    massa(c, emVolta(15).map(([a, i]) => [...naBorda(a, 0.98), 0.13 + 0.05 * sorte(i) + 0.025 * Math.sin(t * 3 + i * 2)]), LODO);
    for (let i = 0; i < 7; i++) {
      const p = vida(t, i, 2);
      const [x, y] = naBorda(sorte(i, 3) * TAU, 0.95);
      const r = (0.05 + 0.06 * sorte(i, 1)) * Math.min(1, p * 3);
      const alto = y - 0.05 - p * 0.6;
      if (p > 0.88) for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; risco(c, [[x + Math.cos(a) * r, alto + Math.sin(a) * r], [x + Math.cos(a) * r * 1.5, alto + Math.sin(a) * r * 1.5]], LODO[3], 0.03); } // estourou
      else esfera(c, x + Math.sin(t * 2 + i) * 0.04, alto, r, LODO);
    }
  },
  congelado(c, t) {
    for (const [a, i] of emVolta(14, 0.1)) { const [x, y] = naBorda(a, 0.97); cristal(c, x, y + 0.06, 0.1 + 0.05 * sorte(i), 0.24 + 0.3 * sorte(i, 1), Math.cos(a) * 0.14, GELO); }
    for (let i = 0; i < 4; i++) { const p = vida(t, i, 1.8); const [x, y] = naBorda(sorte(i, 3) * TAU, 0.95); estrela(c, x, y - 0.22, 0.14 * some(p), 0, ['#5aa5cf', '#fff', '#fff', '#fff'], 4, 0.25); }
  },
  sangrando(c, t) {
    // poça de borda escorrida; no token deitado ela só contorna a metade de baixo
    const [de, ate, dentro] = plano < 1 ? [0, TAU, 0] : [0.05, Math.PI - 0.05, 0.84];
    const beira = (a) => 0.98 + 0.13 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7 + 2) + 0.05 * Math.sin(a * 11) + 0.02 * Math.sin(t * 2.5);
    const volta = (r) => Array.from({ length: 61 }, (_, i) => { const a = de + ((ate - de) * i) / 60; const fim = dentro ? Math.min(1, some(i / 60) * 4) : 1; return naBorda(a, dentro + (beira(a) * r - dentro) * fim); });
    const miolo = dentro ? arcoDoAnel(ate, de, dentro, 30) : [];
    poligono(c, [...volta(1), ...miolo], SANGUE[1], SANGUE[0]);
    poligono(c, [...volta(0.94), ...miolo], SANGUE[2]);
    for (const [a, l] of [[0.5, 0.5], [2.1, 0.35], [3.6, 0.5]]) if (a < ate) pincelada(c, arcoDoAnel(a, a + l, 0.93), 0.03, SANGUE[3], null);
    for (const [a, r] of [[0.9, 1.3], [2.5, 1.32], [0.2, 1.28]]) { const [x, y] = naBorda(a, r); massa(c, [[x, y, 0.06]], SANGUE); }
    for (let i = 0; i < 4; i++) {
      const p = vida(t, i, 1.3);
      const [x, y] = naBorda(0.35 + sorte(i, 6) * 2.4, 0.9);
      if (p < 0.6) gota(c, x, y - 0.55 * (1 - (p / 0.6) ** 2), 0.065, SANGUE);
      else { const q = (p - 0.6) / 0.4; for (const s of [-1, 0, 1]) esfera(c, x + s * 0.18 * q, y - 0.16 * some(q) * (s ? 0.7 : 1), 0.04 * (1 - q), SANGUE); } // respingo
    }
  },
  petrificado(c, t) {
    for (const [a, i] of emVolta(12, 0.3)) { const [x, y] = naBorda(a, 1 + 0.06 * sorte(i, 2)); cristal(c, x, y + 0.06, 0.1 + 0.07 * sorte(i), 0.13 + 0.16 * sorte(i, 1), (sorte(i, 5) - 0.5) * 0.1, ROCHA); }
    for (let i = 0; i < 4; i++) { const p = vida(t, i, 2.6); const [x, y] = naBorda(sorte(i, 8) * TAU, 0.95); massa(c, [[x, y - p * 0.3, 0.07 * some(p)], [x + 0.08, y - p * 0.22, 0.05 * some(p)]], ROCHA); }
  },
  paralisado(c, t) {
    const vez = Math.floor(t * 8);
    for (let i = 0; i < 4; i++) {
      if (sorte(vez, i) < 0.3) continue;
      const a = (i + sorte(vez, i + 10)) * (TAU / 4);
      const pontos = Array.from({ length: 7 }, (_, k) => { const [x, y] = naBorda(a + k * 0.19, 1 + (k % 2 ? 0.1 : -0.1)); return [x, y + (sorte(vez, k + i * 9) - 0.6) * 0.3]; });
      pincelada(c, pontos, 0.065, RAIO[2], RAIO[0], (p) => 0.35 + some(p));
      pincelada(c, pontos, 0.025, RAIO[3], null);
    }
    for (let i = 0; i < 3; i++) { const [x, y] = naBorda(sorte(vez, i + 30) * TAU, 1.05); estrela(c, x, y - 0.1, 0.12, sorte(vez, i) * 2, RAIO, 4, 0.3); }
  },
  invisivel(c, t) {
    for (let i = 0; i < 5; i++) { const a = t * 0.7 + (i * TAU) / 5; pincelada(c, arcoDoAnel(a, a + 0.85, 0.98 + 0.05 * (i % 2)), 0.04, '#e4f5ff', '#6c9dbb'); }
    for (let i = 0; i < 4; i++) { const p = vida(t, i, 2); const [x, y] = naBorda(sorte(i, 3) * TAU, 0.9); estrela(c, x, y - p * 0.5, 0.1 * some(p), 0, ['#6c9dbb', '#e4f5ff', '#fff', '#fff'], 4, 0.28); }
  },
  atordoado(c, t) {
    pincelada(c, arcoDoAnel(t * 2.6 - 2.2, t * 2.6, 0.92), 0.03, OURO[3], null);
    for (const [a, i] of emVolta(5, t * 2.6)) { const [x, y] = naBorda(a, 0.92); estrela(c, x, y - 0.12 + Math.sin(t * 6 + i * 2) * 0.04, 0.2 + 0.05 * Math.sin(a), Math.sin(t * 5 + i) * 0.4, OURO); }
  },
  inconsciente(c, t) {
    for (let i = 0; i < 3; i++) { const p = (t / 3 + i / 3) % 1; letra(c, 'Z', 0.35 + p * 0.55 + Math.sin(p * 9) * 0.07, 0.05 - p * 1.15, (0.3 + p * 0.35) * Math.min(1, some(p) * 2.5), ['#27305e', '', '#dbe4ff']); }
  },
  amedrontado(c, t) {
    for (let i = 0; i < 8; i++) { const p = vida(t, i, 0.9); const a = (i / 8) * TAU + 0.2; const [x, y] = naBorda(a, 0.9 + p * 0.35); gota(c, x, y - 0.35 * some(p * 0.8), 0.07 * (1 - p * 0.6), AGUA, Math.cos(a) * 0.9); }
    for (const lado of [-1, 1]) for (let i = 0; i < 2; i++) { const x = lado * (1.14 + i * 0.13 + 0.02 * Math.sin(t * 30)); risco(c, Array.from({ length: 5 }, (_, k) => [x + (k % 2 ? 0.05 : -0.05), (k - 2) * 0.11 * (1 - i * 0.25)]), '#d9ecff', 0.035, '#2c4a63'); }
  },
  enfeiticado(c, t) {
    for (let i = 0; i < 8; i++) { const p = vida(t, i, 2.4); const [x, y] = naBorda((i / 8) * TAU, 0.95); coracao(c, x + Math.sin(t * 2 + i * 2) * 0.08, y - p * 0.75, (0.1 + sorte(i, 2) * 0.07) * Math.min(1, some(p) * 2), ROSA); }
  },
  caido(c, t) {
    for (const lado of [-1, 1]) { const p = (t / 1.7 + (lado > 0 ? 0.4 : 0)) % 1; massa(c, [[0.75, 0.13], [0.95, 0.17], [1.12, 0.1]].map(([x, r], i) => [lado * (x + p * 0.18), 0.35 * plano - r * 0.5 - p * 0.1, r * some(Math.min(1, p * 1.1 + i * 0.04))]), PO); }
  },
  agarrado(c, t) {
    // corrente que aperta: elos de frente e de perfil, alternados
    const r = 1 - 0.07 * respira(t, 1.6);
    for (const [a, i] of emVolta(18)) {
      const [x, y] = naBorda(a, r);
      const giro = Math.atan2(Math.cos(a) * plano, -Math.sin(a));
      for (const [cor, g] of [[FERRO[0], 0.13], [i % 2 ? FERRO[2] : FERRO[1], 0.06]]) { c.beginPath(); c.ellipse(x, y, 0.16, i % 2 ? 0.085 : 0.03, giro, 0, TAU); c.strokeStyle = cor; c.lineWidth = g; c.stroke(); }
      if (i % 2) risco(c, [[x - 0.07, y - 0.08], [x + 0.03, y - 0.085]], FERRO[3], 0.025);
    }
  },
  impedido(c, t) {
    const fios = Array.from({ length: 9 }, (_, i) => (i * TAU) / 9 + 0.15);
    const teia = [...fios.map((a) => [naBorda(a, 0.35), naBorda(a, 1.22 + 0.1 * sorte(a))]), ...[0.5, 0.78, 1.04].map((r, k) => [...fios, fios[0] + TAU].flatMap((a, i) => (i ? [naBorda(a - TAU / 18, r * 0.87 + 0.015 * Math.sin(t * 2 + k)), naBorda(a, r)] : [naBorda(a, r)])))];
    for (const [cor, g] of [['#4b5a60', 0.1], ['#f4f8f8', 0.045]]) teia.forEach((fio) => risco(c, fio, cor, g));
  },
  cego(c, t) {
    massa(c, emVolta(17, t * 0.25).map(([a, i]) => { const [x, y] = naBorda(a, 0.98); return [x, y - 0.08 - 0.05 * Math.sin(t * 2 + i * 1.9), 0.17 + 0.07 * sorte(i)]; }), TREVA);
  },
  surdo(c, t) {
    for (const lado of [0, Math.PI]) {
      for (let i = 0; i < 3; i++) { const p = (t / 1.5 + i / 3) % 1; const r = 0.14 + p * 0.38; pincelada(c, Array.from({ length: 9 }, (_, k) => { const a = lado + Math.PI - 0.8 + k * 0.2; return [Math.cos(lado) * 1.42 + Math.cos(a) * r, Math.sin(a) * r]; }), 0.045 * (1 - p * 0.6), '#eef5f2', '#3d4f4a'); }
      xis(c, Math.cos(lado) * 0.9, 0, 0.1, RUBRO);
    }
  },
  exausto(c, t) {
    const p = (t / 2.2) % 1;
    massa(c, [[0, 0.1], [0.14, 0.13], [0.27, 0.09]].map(([x, r]) => [0.82 + x + p * 0.25, -0.05 - p * 0.3, r * some(p)]), VAPOR);
    for (let i = 0; i < 5; i++) { const q = vida(t, i, 1.7); const [x, y] = naBorda(sorte(i, 3) * TAU, 0.9); gota(c, x, y - 0.45 + q * 0.5, 0.07 * Math.min(1, some(q) * 2), AGUA); }
  },
  incapacitado(c, t) {
    for (const [a, i] of emVolta(4, Math.PI / 4)) { const [x, y] = naBorda(a, 0.97); xis(c, x, y - 0.06, 0.13 + 0.025 * Math.sin(t * 4 + i), RUBRO); }
  },
  lento(c, t) {
    for (const [a, i] of emVolta(12)) risco(c, [naBorda(a, 1.06), naBorda(a, i % 3 ? 0.94 : 0.84)], i % 3 ? OURO[3] : OURO[2], i % 3 ? 0.05 : 0.08, OURO[0]);
    const a = ((Math.floor(t) + Math.min(1, (t % 1) * 4)) * TAU) / 12 - Math.PI / 2; // tique: pula de marca em marca
    pincelada(c, arcoDoAnel(a - 0.9, a, 0.99), 0.05, '#ffbd80', '#7c3a10', (p) => p);
    esfera(c, ...naBorda(a, 0.99), 0.12, ['#7c3a10', '#e5702a', '#ff9d5c', '#ffe4cb']);
  },
  amaldicoado(c, t) {
    // fogo-fátuo: chamas roxas, lentas e compridas, com almas que escapam
    const chamas = emVolta(10, 0.3).map(([a, i]) => { const [x, y] = naBorda(a, 0.98); return [x, y, 0.13 + 0.05 * sorte(i), 0.42 + 0.16 * Math.sin(t * 2.2 + i * 1.9), Math.sin(t * 1.8 + i * 1.3) * 0.16]; });
    for (const [cor, f, h, traco] of [[ROXO[1], 1, 1, ROXO[0]], [ROXO[2], 0.7, 0.66], [ROXO[3], 0.36, 0.34]]) for (const [x, y, l, a, v] of chamas) labareda(c, x, y + (1 - f) * 0.05, l * f, a * h, v * h, cor, traco);
    for (let i = 0; i < 3; i++) {
      const p = vida(t, i, 2.6);
      const [bx, by] = naBorda(sorte(i, 4) * TAU, 0.85);
      const [x, y, r] = [bx + Math.sin(p * 7 + i) * 0.1, by - 0.2 - p * 0.75, 0.1 * Math.min(1, some(p) * 2)];
      gota(c, x, y, r, [ROXO[0], ROXO[1], ROXO[3], '#fff'], Math.sin(p * 7 + i) * 0.4);
      for (const s of [-0.4, 0.4]) { c.beginPath(); c.ellipse(x + s * r, y + r * 0.1, r * 0.2, r * 0.32, 0, 0, TAU); encher(c, ROXO[0]); }
    }
  },
  marcado(c, t) {
    const r = 1 + 0.08 * Math.abs(Math.sin(t * 2.4));
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + t * 0.5;
      risco(c, arcoDoAnel(a + 0.3, a + 1.27, r), RUBRO[2], 0.085, RUBRO[0]);
      const [b, f] = [naBorda(a, r + 0.26), naBorda(a, r - 0.14)];
      const n = [-(f[1] - b[1]), f[0] - b[0]].map((v) => v * 0.28);
      poligono(c, [[b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], f], RUBRO[2], RUBRO[0]);
    }
  },
  concentrando(c, t) {
    for (const [a, i] of emVolta(3, -t * 1.5)) pincelada(c, arcoDoAnel(a, a + 1.5, 0.98), 0.045, i % 2 ? AZUL[3] : AZUL[2], AZUL[0], (p) => p);
    for (let i = 0; i < 9; i++) { const p = vida(t, i, 1.6); const a = sorte(i, 1) * TAU + p * 1.3; const [x, y] = naBorda(a, 1.38 - p * 0.42); esfera(c, x, y - 0.1 * some(p), 0.07 * some(p), AZUL); }
  },
  abencoado(c, t) {
    const luz = c.createLinearGradient(0, -1.4, 0, 0.2);
    luz.addColorStop(0, 'rgb(255 236 160 / 0)');
    luz.addColorStop(1, `rgb(255 236 160 / ${0.42 + 0.12 * respira(t, 2.2)})`);
    poligono(c, [[-0.5, -1.4], [0.5, -1.4], ...arcoDoAnel(0, Math.PI, 0.94)], luz);
    risco(c, arcoDoAnel(0, TAU, 0.98, 40), OURO[2], 0.07, OURO[0]);
    for (const a of [3.5, 0.5]) pincelada(c, arcoDoAnel(a, a + 1.1, 0.98), 0.025, OURO[3], null);
    for (let i = 0; i < 7; i++) { const p = vida(t, i, 2.1); const [x, y] = naBorda((i / 7) * TAU, 0.9); estrela(c, x, y - p * 0.85, 0.13 * some(p), 0, OURO, 4, 0.28); }
  },
  inspirado(c, t) {
    for (let i = 0; i < 5; i++) {
      const p = (t / 2.8 + i / 5) % 1;
      const [bx, by] = naBorda(i * 2.5, 0.95);
      const [x, y, g] = [bx + Math.sin(p * 6 + i) * 0.1, by - p * 0.8, Math.min(1, some(p) * 2.2)];
      const nota = (cor, e) => { c.beginPath(); c.ellipse(x, y, (0.09 + e) * g, (0.065 + e) * g, -0.4, 0, TAU); c.fillStyle = cor; c.fill(); risco(c, [[x + 0.08 * g, y - 0.02], [x + 0.08 * g, y - 0.32 * g], [x + 0.22 * g, y - 0.22 * g]], cor, (0.05 + e * 1.8) * g); };
      nota(OURO[0], TRACO);
      nota(OURO[2], 0);
    }
  },
  protegido(c, t) {
    const altura = 0.3;
    for (const [a, i] of emVolta(8, Math.PI / 8)) {
      const acende = Math.max(0, Math.sin(t * 2.6 - i * 0.785));
      const [x1, y1] = naBorda(a - 0.35, 1.08);
      const [x2, y2] = naBorda(a + 0.35, 1.08);
      c.globalAlpha = 0.62 + 0.3 * acende;
      const sobe = altura * (0.85 + 0.25 * acende);
      const placa = (f) => { const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2 - sobe / 2]; return [[x1, y1], [x1, y1 - sobe * 0.8], [(x1 + x2) / 2, my - sobe * 0.62], [x2, y2 - sobe * 0.8], [x2, y2]].map(([x, y]) => [mx + (x - mx) * f, my + (y - my) * f]); };
      poligono(c, placa(1), AZUL[1], AZUL[0]);
      poligono(c, placa(0.7), acende > 0.5 ? AZUL[3] : AZUL[2]);
    }
  },
  furia(c, t) {
    const pulso = batida(t, 1.1);
    const quadro = Math.floor(t * 8);
    const espinhos = (r, f) => Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; const fora = i % 2 ? (0.13 + 0.2 * sorte(quadro, i) + 0.12 * pulso) * f : 0; const [x, y] = naBorda(a, r + fora * 0.8); return [x, y - fora * 0.55 * (1 - plano)]; });
    for (const [cor, r, f, traco] of [[RUBRO[1], 1, 1, RUBRO[0]], [RUBRO[2], 0.96, 0.66], [RUBRO[3], 0.92, 0.3]]) {
      // faixa: o miolo fica vazado para a figura
      ligar(c, espinhos(r, f));
      arcoDoAnel(TAU, 0, 0.84, 40).forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
      c.closePath();
      encher(c, cor, traco);
    }
    for (const lado of [-1, 1]) { const p = (t / 1.1 + (lado > 0 ? 0.5 : 0)) % 1; massa(c, [[0, 0.08], [0.1, 0.11], [0.2, 0.07]].map(([x, r]) => [lado * (0.95 + x + p * 0.15), -0.15 - p * 0.45, r * some(p)]), VAPOR); }
  },
  acelerado(c, t) {
    for (let i = 0; i < 7; i++) {
      const p = vida(t, i, 0.55);
      const y = (-0.85 + i * 0.28) * Math.max(plano, 0.5);
      const x = -0.35 - p * 0.6 - 0.25 * sorte(i, 2);
      pincelada(c, Array.from({ length: 7 }, (_, k) => [x + k * 0.1, y + Math.sin(k * 0.9 + i) * 0.015]), 0.05 * some(p), i % 2 ? '#ffffff' : OURO[2], OURO[0], (q) => q);
    }
    const p = (t / 0.6) % 1;
    massa(c, [[0, 0.1], [-0.15, 0.13], [-0.3, 0.08]].map(([x, r]) => [-0.75 + x - p * 0.25, 0.6 * plano - p * 0.08, r * some(p)]), PO);
  },
  voando(c, t) {
    // vento rodando sob os pés; a figura sobe e desce no CSS
    c.globalAlpha = 0.28;
    c.beginPath();
    c.ellipse(0, plano < 1 ? 0 : 1.16, 0.62, 0.17, 0, 0, TAU);
    encher(c, '#000');
    c.globalAlpha = 1;
    for (const [r, v, k] of [[0.98, 2.4, 0], [0.98, 2.4, Math.PI], [0.66, 3.2, 1.2]]) pincelada(c, arcoDoAnel(t * v + k, t * v + k + 1.5, r), 0.05, '#eef8ff', '#5d87a3', (p) => p);
  },
};
export const temDesenho = (id) => Object.hasOwn(DESENHOS, id);

/** Desenha os efeitos dados num canvas quadrado, centrado no token ou, com emPe, nos pés dele. t em segundos. */
export function desenharAura(canvas, ids, t, emPe = false) {
  const quadro = Math.floor(t * POR_SEGUNDO) / POR_SEGUNDO;
  const chave = `${ids} ${quadro} ${emPe}`;
  if (canvas.quadro === chave) return; // ainda é o mesmo quadro
  canvas.quadro = chave;
  const c = canvas.getContext('2d');
  const meio = canvas.width / 2;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(meio / ALCANCE, 0, 0, meio / ALCANCE, meio, meio);
  c.lineCap = c.lineJoin = 'round';
  plano = emPe ? DEITADO : 1;
  for (const id of ids) {
    c.save();
    DESENHOS[id](c, quadro);
    c.restore();
  }
}
