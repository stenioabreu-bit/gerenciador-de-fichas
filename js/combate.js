// Ordem de iniciativa e PV das peças, sem tela. Está em combate a peça que tem "iniciativa".
import { limitar } from './grade.js';

export const emCombate = (p) => Number.isFinite(p.iniciativa);
export const naOrdem = (pecas) => pecas.filter(emCombate).sort((a, b) => b.iniciativa - a.iniciativa || a.nome.localeCompare(b.nome) || (a.id < b.id ? -1 : 1));

/** Passa a vez adiante (1) ou de volta (-1) na lista de naOrdem(). Depois do último começa outra rodada. */
export function passarVez(ordem, { rodada, vez }, passo) {
  const atual = ordem.findIndex((p) => p.id === vez);
  if (atual < 0) return { rodada, vez: ordem[0]?.id ?? null }; // quem estava na vez saiu do mapa
  const seguinte = ordem[atual + passo];
  if (seguinte) return { rodada, vez: seguinte.id };
  if (passo > 0) return { rodada: rodada + 1, vez: ordem[0].id };
  return rodada > 1 ? { rodada: rodada - 1, vez: ordem.at(-1).id } : { rodada, vez };
}

/** "-5" é dano, "+5" é cura, "12" troca o valor e "12/20" troca também o total. null quando não é nada disso. */
export function lerPv(texto) {
  const [, sinal, n, maximo] = /^\s*([+−-]?)\s*(\d{1,4})\s*(?:\/\s*(\d{1,4}))?\s*$/.exec(texto) ?? [];
  if (!n || (sinal && maximo)) return null;
  if (sinal) return { quanto: sinal === '+' ? Number(n) : -Number(n) };
  return { pv: Number(n), ...(maximo && { maximo: Number(maximo) }) };
}

/** PV de uma peça sem ficha depois de lerPv(). O primeiro valor escrito vira o total; null se ele ainda falta. */
export function novoPv({ pv, pvMaximo }, { quanto, pv: valor, maximo }) {
  const total = maximo ?? pvMaximo ?? valor;
  return total ? { pv: limitar(valor ?? pv + quanto, 0, total), pvMaximo: total } : null;
}
