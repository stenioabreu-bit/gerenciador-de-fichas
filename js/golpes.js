// Animação das ações no mapa. Tudo sai do tempo decorrido e da semente da jogada, então a mesa inteira vê o mesmo desenho.
// Coordenadas do mapa em pixels; quem chama já aplicou a câmera. As peças reais não saem do lugar: só a figura se inclina.
import { DE_PERTO } from './acoes.js';
import { limitar } from './grade.js';

const TAU = Math.PI * 2;
const PREPARO = 70; // ms recuando antes do golpe
const sorte = (semente, i) => { const n = Math.sin(semente * 12.9898 + i * 78.233) * 43758.5453; return n - Math.floor(n); };
const parte = (ms, de, ate) => limitar((ms - de) / (ate - de), 0, 1);
const suave = (p) => p * p * (3 - 2 * p);
const CORES = { fogo: ['#fff0b0', '#ff8a2a', '#c8321a'], gelo: ['#ffffff', '#9be0ff', '#3f8fd0'], magia: ['#ffffff', '#cda6ff', '#7a4be0'] };
const PASSOU = ['esquiva', 'erro'];

/** Momento do impacto em ms. distancia em casas; só os golpes à distância têm voo. */
export const momentoDoImpacto = (golpe, distancia) => (DE_PERTO.includes(golpe) ? 150 : golpe === 'cura' ? 120 : PREPARO + limitar(distancia * 35, 120, 450));
export const duracao = (golpe, distancia) => momentoDoImpacto(golpe, distancia) + 750;

/** Quanto a figura de quem age sai do lugar, em partes do diâmetro, na direção do alvo. */
export function avanco(golpe, ms) {
  if (golpe === 'cura') return 0;
  const [recuo, frente] = DE_PERTO.includes(golpe) ? [-0.04, 0.14] : [-0.04, 0.03];
  if (ms < PREPARO) return recuo * suave(parte(ms, 0, PREPARO));
  if (ms < 150) return recuo + (frente - recuo) * suave(parte(ms, PREPARO, 150));
  return frente * (1 - suave(parte(ms, 240, 360)));
}
/** Reação do alvo, em partes do diâmetro: [para trás, para o lado]. */
export function reacao(resultado, golpe, ms, impacto) {
  if (golpe === 'cura') return [0, 0];
  if (PASSOU.includes(resultado)) return resultado === 'erro' ? [0, 0] : [0, 0.2 * suave(parte(ms, impacto - 80, impacto)) * (1 - suave(parte(ms, impacto + 90, impacto + 210)))];
  const forca = { critico: 0.13, bloqueio: 0.03, ileso: 0.02, resistiu: 0.04 }[resultado] ?? 0.07;
  return [ms < impacto ? 0 : forca * (1 - suave(parte(ms, impacto + 60, impacto + 210))), 0];
}

function lamina(c, { x, y, d }, angulo, ms) {
  if (ms < 0 || ms >= 180) return;
  const t = ms / 180;
  c.save();
  c.translate(x, y);
  c.rotate(angulo);
  c.scale(d, d);
  c.globalAlpha = Math.sin(Math.PI * t);
  c.translate(0.45 * t - 0.25, 0);
  c.beginPath();
  c.moveTo(-0.65, 0);
  c.lineTo(-0.12, -0.045);
  c.lineTo(0.56, 0);
  c.lineTo(-0.12, 0.045);
  c.closePath();
  c.fillStyle = '#fff3ce';
  c.fill();
  c.restore();
}
function meiaLua(c, { x, y, d }, angulo, ms) {
  if (ms < 0 || ms >= 200) return;
  const t = ms / 200;
  c.save();
  c.translate(x, y);
  c.rotate(angulo - 1.1 + t * 0.9);
  c.globalAlpha = Math.sin(Math.PI * t);
  c.fillStyle = '#fff3ce';
  c.beginPath();
  c.arc(0, 0, d * 0.62, -0.9, 0.9);
  c.arc(-d * 0.14, 0, d * 0.62, 0.72, -0.72, true);
  c.fill();
  c.restore();
}
function anel(c, x, y, raio, cor, grossura, forca) {
  if (forca <= 0 || raio <= 0) return;
  c.globalAlpha = forca;
  c.strokeStyle = cor;
  c.lineWidth = grossura;
  c.beginPath();
  c.arc(x, y, raio, 0, TAU);
  c.stroke();
}
/** Faíscas a partir de um ponto; cair puxa para baixo. */
function faiscas(c, x, y, d, angulo, ms, { quantas, cor, semente, abertura = 1.6, cair = 0, dura = 320 }) {
  if (ms < 0 || ms >= dura) return;
  const t = ms / dura;
  c.strokeStyle = cor;
  c.lineWidth = d * 0.025;
  c.globalAlpha = 1 - t;
  c.beginPath();
  for (let i = 0; i < quantas; i++) {
    const a = angulo + (sorte(semente, i) - 0.5) * abertura;
    const longe = d * (0.25 + 0.45 * sorte(semente, i + 20));
    const [px, py] = [x + Math.cos(a) * longe * t, y + Math.sin(a) * longe * t + cair * d * t * t];
    c.moveTo(px, py);
    c.lineTo(px - Math.cos(a) * d * 0.12 * (1 - t), py - Math.sin(a) * d * 0.12 * (1 - t));
  }
  c.stroke();
}
function projetil(c, golpe, de, ate, d, p) {
  const angulo = Math.atan2(ate.y - de.y, ate.x - de.x);
  c.save();
  c.translate(de.x + (ate.x - de.x) * p, de.y + (ate.y - de.y) * p);
  c.rotate(angulo);
  c.scale(d, d);
  c.globalAlpha = 1;
  if (golpe === 'flecha') {
    c.strokeStyle = 'rgb(255 243 206 / 0.35)';
    c.lineWidth = 0.03;
    c.beginPath();
    c.moveTo(-0.9, 0);
    c.lineTo(-0.35, 0);
    c.stroke();
    c.strokeStyle = '#f2e3bd';
    c.lineWidth = 0.045;
    c.beginPath();
    c.moveTo(-0.35, 0);
    c.lineTo(0.2, 0);
    c.moveTo(-0.35, 0);
    c.lineTo(-0.43, -0.08);
    c.moveTo(-0.35, 0);
    c.lineTo(-0.43, 0.08);
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0.34, 0);
    c.lineTo(0.17, -0.06);
    c.lineTo(0.17, 0.06);
    c.fill();
  } else {
    const [claro, cor, escuro] = CORES[golpe];
    const cauda = c.createLinearGradient(-0.9, 0, 0, 0);
    cauda.addColorStop(0, 'transparent');
    cauda.addColorStop(1, cor);
    c.fillStyle = cauda;
    c.beginPath();
    c.moveTo(-0.9, 0);
    c.lineTo(0, -0.16);
    c.lineTo(0, 0.16);
    c.fill();
    [[0.2, escuro], [0.16, cor], [0.09, claro]].forEach(([r, tinta]) => { c.fillStyle = tinta; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); });
  }
  c.restore();
}
/** Contorno de uma área: círculo, cone ou linha. */
export function contornarArea(c, { x, y, raio, forma, angulo, largura }) {
  c.beginPath();
  if (!forma) return c.arc(x, y, raio, 0, TAU);
  const [fx, fy] = [Math.cos(angulo) * raio, Math.sin(angulo) * raio];
  const meia = (forma === 'cone' ? raio : largura) / 2;
  const [lx, ly] = [-Math.sin(angulo) * meia, Math.cos(angulo) * meia];
  if (forma === 'cone') c.moveTo(x, y);
  else { c.moveTo(x - lx, y - ly); c.lineTo(x + lx, y + ly); }
  c.lineTo(x + fx + lx, y + fy + ly);
  c.lineTo(x + fx - lx, y + fy - ly);
  c.closePath();
}
function explosao(c, golpe, x, y, raio, ms, semente) {
  if (ms < 0 || ms >= 600) return;
  const t = ms / 600;
  const [claro, cor, escuro] = CORES[golpe] ?? CORES.magia;
  const cresce = 1 - (1 - t) ** 3;
  const tinta = c.createRadialGradient(x, y, 0, x, y, raio);
  tinta.addColorStop(0, claro);
  tinta.addColorStop(0.45, cor);
  tinta.addColorStop(1, escuro);
  c.globalAlpha = 0.6 * (1 - t);
  c.fillStyle = tinta;
  c.beginPath();
  c.arc(x, y, raio * cresce, 0, TAU);
  c.fill();
  anel(c, x, y, raio * cresce, claro, raio * 0.05, 1 - t);
  c.fillStyle = cor;
  for (let i = 0; i < 18; i++) {
    const a = sorte(semente, i) * TAU;
    const longe = raio * cresce * (0.3 + 0.7 * sorte(semente, i + 40));
    c.globalAlpha = (1 - t) * 0.9;
    c.beginPath();
    c.arc(x + Math.cos(a) * longe, y + Math.sin(a) * longe - raio * 0.15 * t, raio * 0.03 * (1 - t * 0.6), 0, TAU);
    c.fill();
  }
}
function curar(c, { x, y, d }, ms, semente) {
  if (ms < 0 || ms >= 700) return;
  const t = ms / 700;
  anel(c, x, y, d * (0.3 + 0.4 * suave(t)), '#8fe388', d * 0.05, 1 - t);
  anel(c, x, y, d * (0.22 + 0.36 * suave(t)), '#ffd479', d * 0.03, 1 - t);
  c.fillStyle = '#c9f7a8';
  for (let i = 0; i < 6; i++) {
    c.globalAlpha = Math.sin(Math.PI * t);
    c.beginPath();
    c.arc(x + (sorte(semente, i) - 0.5) * d * 0.9, y + d * (0.35 - t * (0.5 + 0.4 * sorte(semente, i + 9))), d * 0.035, 0, TAU);
    c.fill();
  }
  c.globalAlpha = Math.sin(Math.PI * t);
  c.fillRect(x - d * 0.04, y - d * 0.16, d * 0.08, d * 0.32);
  c.fillRect(x - d * 0.16, y - d * 0.04, d * 0.32, d * 0.08);
}
function escudo(c, { x, y, d }, angulo, ms, semente) {
  if (ms < 0 || ms >= 420) return;
  const t = ms / 420;
  c.globalAlpha = 1 - t * t;
  c.lineCap = 'round';
  [['#3f6fd8', 0.11], ['#dfe9ff', 0.05]].forEach(([cor, grossura]) => {
    c.strokeStyle = cor;
    c.lineWidth = d * grossura;
    c.beginPath();
    c.arc(x, y, d * 0.6, angulo + Math.PI - 0.8, angulo + Math.PI + 0.8);
    c.stroke();
  });
  faiscas(c, x - Math.cos(angulo) * d * 0.6, y - Math.sin(angulo) * d * 0.6, d, angulo + Math.PI, ms, { quantas: 6, cor: '#ffe9a8', semente, cair: 0.5, dura: 420 });
}

const TEXTOS = { esquiva: 'Esquivou', erro: 'Errou', bloqueio: 'Bloqueou', ileso: 'Resistiu', resistiu: 'Resistiu' };
/** Número ou palavra que sobe do alvo, do mesmo tamanho em qualquer zoom. */
function letreiro(c, { x, y, d }, { resultado, numero }, ms, zoom, parado) {
  const texto = numero ? `${TEXTOS[resultado] ? `${TEXTOS[resultado]} ` : ''}${numero > 0 ? '+' : '−'}${Math.abs(numero)}${resultado === 'critico' ? '!' : ''}` : TEXTOS[resultado] ?? (resultado === 'critico' ? 'Crítico!' : '');
  if (!texto || ms < 0 || ms >= 700) return;
  const t = ms / 700;
  c.globalAlpha = 1 - parte(t, 0.6, 1);
  c.font = `800 ${(numero ? 26 : 20) / zoom}px "Alegreya Sans", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 5 / zoom;
  c.strokeStyle = '#0b1512';
  c.fillStyle = numero > 0 ? '#a6f09a' : resultado === 'critico' ? '#ffd479' : numero ? '#ffb3a6' : '#fff';
  const alto = y - d * 0.45 - (parado ? 18 : 10 + 26 * (1 - (1 - t) ** 2)) / zoom;
  c.strokeText(texto, x, alto);
  c.fillText(texto, x, alto);
}

/**
 * Um quadro de uma jogada. lugar(id) devolve {x, y, d} (centro e diâmetro) ou null se a pessoa não vê a peça;
 * ponto é o da área, {x, y, raio}, já em pixels. inclinar(id, dx, dy) desloca só a figura, em partes do diâmetro.
 * Devolve se a animação continua.
 */
export function desenharJogada(c, jogada, ms, { lugar, ponto, casa, zoom, inclinar, clarear, parado }) {
  const { golpe, origem, impactos, semente } = jogada;
  const de = lugar(origem);
  const alvos = impactos.map((i) => ({ ...i, em: lugar(i.alvo) })).filter((i) => i.em);
  const centro = ponto ?? alvos[0]?.em;
  if (!centro) return false;
  const longe = (ate) => (de ? Math.hypot(ate.x - de.x, ate.y - de.y) / casa : 0);
  const fim = duracao(golpe, longe(centro));
  const deLonge = !DE_PERTO.includes(golpe) && golpe !== 'cura';

  if (de && !parado) {
    const angulo = Math.atan2(centro.y - de.y, centro.x - de.x);
    const sai = longe(centro) ? avanco(golpe, ms) * (de.emPe ? 2.6 : 1) : 0; // quem está em pé avança de verdade sobre o alvo
    inclinar(origem, Math.cos(angulo) * sai, Math.sin(angulo) * sai);
  }
  if (ponto) {
    const impacto = momentoDoImpacto(golpe, longe(ponto));
    if (de && deLonge && !parado && ms >= PREPARO && ms < impacto) projetil(c, golpe, de, ponto, casa, parte(ms, PREPARO, impacto));
    c.save();
    contornarArea(c, ponto);
    if (parado) {
      c.globalAlpha = ms < impacto ? 0 : 0.4 * (1 - parte(ms, impacto, fim));
      c.fillStyle = CORES[golpe]?.[1] ?? '#fff3ce';
      c.fill();
    } else {
      if (ponto.forma) c.clip();
      explosao(c, golpe, ponto.x, ponto.y, ponto.raio * (ponto.forma ? 1.15 : 1), ms - impacto, semente);
    }
    c.restore();
  }
  alvos.forEach(({ alvo, resultado, numero, em }, i) => {
    const vindo = ponto ?? de;
    const angulo = vindo && (vindo.x !== em.x || vindo.y !== em.y) ? Math.atan2(em.y - vindo.y, em.x - vindo.x) : -Math.PI / 2;
    const impacto = momentoDoImpacto(golpe, longe(centro));
    const passou = PASSOU.includes(resultado);
    const desde = ms - impacto;
    if (!parado) {
      const [tras, lado] = reacao(resultado, golpe, ms, impacto).map((n) => n * (em.emPe ? 1.8 : 1));
      if (!passou && golpe !== 'cura' && resultado !== 'bloqueio' && desde >= 0) clarear(alvo, 1.6 * (1 - parte(desde, 0, 200)));
      // quem cura a si mesmo não pode perder a própria inclinação
      if (alvo !== origem) inclinar(alvo, Math.cos(angulo) * tras - Math.sin(angulo) * lado, Math.sin(angulo) * tras + Math.cos(angulo) * lado);
      const desvio = passou ? em.d * 0.55 : 0;
      const ao = { ...em, x: em.x + Math.sin(angulo) * desvio, y: em.y - Math.cos(angulo) * desvio };
      if (vindo && golpe === 'estocada') lamina(c, ao, angulo, ms - 110);
      if (vindo && golpe === 'corte') meiaLua(c, ao, angulo, ms - 100);
      if (de && !ponto && deLonge && ms >= PREPARO && ms < impacto + (passou ? 60 : 0)) projetil(c, golpe, de, ao, em.d, (ms - PREPARO) / (impacto - PREPARO));
      if (golpe === 'cura') curar(c, em, desde, semente + i);
      else if (resultado === 'bloqueio') escudo(c, em, angulo, desde, semente + i);
      else if (!passou) {
        const critico = resultado === 'critico';
        faiscas(c, em.x, em.y, em.d, angulo, desde, { quantas: critico ? 9 : 3, cor: critico ? '#ffd479' : CORES[golpe]?.[1] ?? '#fff3ce', semente: semente + i, abertura: vindo ? 1.6 : TAU });
        if (critico || golpe === 'impacto') anel(c, em.x, em.y, em.d * (0.3 + 0.4 * parte(desde, 0, 260)), critico ? '#ffd479' : '#fff3ce', em.d * 0.05, desde < 0 ? 0 : 1 - parte(desde, 0, 260));
        if (!ponto && deLonge && golpe !== 'flecha') explosao(c, golpe, em.x, em.y, em.d * 0.55, desde, semente + i);
      }
    } else if (golpe === 'cura' || !passou) anel(c, em.x, em.y, em.d * 0.56, golpe === 'cura' ? '#8fe388' : '#ffd479', em.d * 0.05, desde < 0 ? 0 : 1 - parte(desde, 0, 700));
    letreiro(c, em, { resultado: golpe === 'cura' ? 'acerto' : resultado, numero }, desde, zoom, parado);
  });
  c.globalAlpha = 1;
  return ms < fim;
}
