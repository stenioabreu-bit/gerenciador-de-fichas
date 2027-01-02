// Paredes, portas, visão e regiões do mapa, sem tela. Tudo em casas da grade.
// Parede: {id, x1, y1, x2, y2, tipo, aberta}; tipo é "parede", "porta" ou "janela" (deixa ver, não deixa passar).
import { limitar } from './grade.js';

export const bloqueiaLuz = (p) => p.tipo !== 'janela' && !(p.tipo === 'porta' && p.aberta);
export const bloqueiaPasso = (p) => !(p.tipo === 'porta' && p.aberta);

/** Distância de o até o segmento na direção (dx, dy), ou Infinity. */
function ateSegmento(o, dx, dy, { x1, y1, x2, y2 }) {
  const [sx, sy] = [x2 - x1, y2 - y1];
  const det = dx * sy - dy * sx;
  if (Math.abs(det) < 1e-12) return Infinity;
  const t = ((x1 - o.x) * sy - (y1 - o.y) * sx) / det;
  const u = ((x1 - o.x) * dy - (y1 - o.y) * dx) / det;
  return t >= 0 && u >= -1e-9 && u <= 1 + 1e-9 ? t : Infinity;
}
/** Polígono do que se vê de um ponto: um raio para cada ponta de parede e dois ao lado dela. limites = {x1, y1, x2, y2} do mapa. */
export function poligonoDeVisao(o, paredes, { x1, y1, x2, y2 }) {
  const borda = [{ x1, y1, x2, y2: y1 }, { x1: x2, y1, x2, y2 }, { x1: x2, y1: y2, x2: x1, y2 }, { x1, y1: y2, x2: x1, y2: y1 }];
  const todos = [...paredes, ...borda];
  const angulos = todos.flatMap((s) => [Math.atan2(s.y1 - o.y, s.x1 - o.x), Math.atan2(s.y2 - o.y, s.x2 - o.x)]).flatMap((a) => [a - 1e-5, a, a + 1e-5]);
  return angulos
    .map((a) => Math.atan2(Math.sin(a), Math.cos(a)))
    .sort((a, b) => a - b)
    .flatMap((a) => {
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      const t = todos.reduce((perto, s) => Math.min(perto, ateSegmento(o, dx, dy, s)), Infinity);
      return Number.isFinite(t) ? [{ x: o.x + dx * t, y: o.y + dy * t }] : [];
    });
}
export function dentroDoPoligono({ x, y }, pontos) {
  let dentro = false;
  for (let i = 0, j = pontos.length - 1; i < pontos.length; j = i++) {
    const [a, b] = [pontos[i], pontos[j]];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
  }
  return dentro;
}
/** Uma peça aparece se o centro ou parte do corpo dela está num dos polígonos. */
export const pecaAVista = ({ x, y, tamanho }, poligonos) =>
  [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].some(([a, b]) => poligonos.some((p) => dentroDoPoligono({ x: x + a * tamanho, y: y + b * tamanho }, p)));

const lado = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
/** Se o caminho pelos pontos atravessa alguma parede. Encostar na ponta não conta. */
export const atravessa = (pontos, paredes) =>
  pontos.slice(1).some((b, i) => paredes.some((p) => {
    const [a, c, d] = [pontos[i], { x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 }];
    return lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
  }));

export const noRetangulo = ({ x, y }, r) => x >= r.x && x <= r.x + r.l && y >= r.y && y <= r.y + r.a;
/** Se alguém que andou de um ponto a outro entrou na região, mesmo que tenha passado direto por ela. */
export function entrou(de, ate, regiao) {
  if (noRetangulo(de, regiao)) return false;
  const passos = Math.ceil(Math.hypot(ate.x - de.x, ate.y - de.y) * 4) || 1;
  return Array.from({ length: passos }, (_, i) => (i + 1) / passos).some((t) => noRetangulo({ x: de.x + (ate.x - de.x) * t, y: de.y + (ate.y - de.y) * t }, regiao));
}

const meia = (n) => Math.round(n * 2) / 2;
/** Retângulo arrastado de um ponto a outro, preso de meia em meia casa; null se não tem área. */
export function retangulo(a, b) {
  const [x, y] = [meia(Math.min(a.x, b.x)), meia(Math.min(a.y, b.y))];
  const [l, alto] = [meia(Math.max(a.x, b.x)) - x, meia(Math.max(a.y, b.y)) - y];
  return l && alto ? { x, y, l, a: alto } : null;
}
export function segmento(a, b) {
  const s = { x1: meia(a.x), y1: meia(a.y), x2: meia(b.x), y2: meia(b.y) };
  return s.x1 === s.x2 && s.y1 === s.y2 ? null : s;
}
export const ateParede = ({ x, y }, { x1, y1, x2, y2 }) => {
  const t = limitar(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2), 0, 1);
  return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1));
};
