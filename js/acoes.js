// Regras das ações no mapa, sem tela: o que cada peça pode fazer, a que distância e o que a mesa pode ver do resultado.
// Jogada: {id, estado, origem, nome, golpe, ponto, impactos, semente}. estado é "pedido" (o jogador declarou e o mestre
// ainda vai resolver) ou "feita" (todos veem). ponto = {x, y, raio} em casas, só nas ações em área.
// impactos = [{alvo, resultado, numero}]; numero negativo é dano, positivo é cura e ausente é segredo.
import { lerItem } from './dano.js';
import { gifDaRolagem, gifEscolhido } from './gifs.js';
import { METROS_POR_CASA } from './grade.js';
import { ATRIBUTOS, calcularAtaque, comBonus, gifDoAtaque } from './regras.js';

/** id -> nome. O desenho de cada um está em golpes.js. */
export const GOLPES = { estocada: 'Estocada', corte: 'Corte', impacto: 'Impacto', flecha: 'Flecha', fogo: 'Fogo', gelo: 'Gelo', magia: 'Magia', cura: 'Cura' };
export const RESULTADOS = { acerto: 'Acertou', critico: 'Crítico', resistiu: 'Resistiu (metade)', ileso: 'Resistiu', bloqueio: 'Bloqueou', esquiva: 'Esquivou', erro: 'Errou' };
const SEM_DANO = ['ileso', 'bloqueio', 'esquiva', 'erro'];
export const DE_PERTO = ['estocada', 'corte', 'impacto'];

const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "Destreza" vira "dex"; null quando não é um atributo. */
export const lerAtributo = (nome = '') => Object.keys(ATRIBUTOS).find((a) => semAcento(ATRIBUTOS[a]) === semAcento(nome)) ?? null;
// arma -> [alcance normal, alcance longo] em metros; no longo o ataque tem desvantagem
const DISTANCIAS = [[/arco curto|besta leve/, 24, 96], [/arco longo/, 45, 180], [/besta pesada/, 30, 120], [/besta de mao|funda|azagaia/, 9, 36], [/zarabatana/, 7.5, 30], [/dardo|adaga|lanca|machadinha|martelo leve/, 6, 18], [/tridente/, 6, 18], [/rede/, 1.5, 4.5]];
const LONGAS = /alabarda|glaive|lanca de montaria|pique|chicote/;
/** {alcance, longo} de um ataque da ficha; o que a pessoa escreveu vale mais que o da arma. */
function distanciaDoAtaque({ nome, alcance }, golpe) {
  if (Number.isFinite(alcance)) return { alcance, longo: 0 };
  const arma = semAcento(nome);
  if (LONGAS.test(arma)) return { alcance: 3, longo: 0 };
  const [, normal, longo] = DISTANCIAS.find(([padrao]) => padrao.test(arma)) ?? [];
  return normal ? { alcance: normal, longo } : { alcance: DE_PERTO.includes(golpe) ? METROS_POR_CASA : null, longo: 0 };
}

const ARREMESSO = /\b(?:arco|besta|dardo|funda|zarabatana|pistola|mosquete|rifle|bow|sling|blowgun)/i;
/** Golpe de um ataque da ficha: o escolhido ou, sem ele (ou se ele não existe mais), o do nome e do tipo de dano. */
export function golpeDoAtaque({ golpe, nome, tipo }) {
  if (Object.hasOwn(GOLPES, golpe ?? '')) return golpe;
  if (ARREMESSO.test(nome)) return 'flecha';
  if (/fogo/i.test(tipo)) return 'fogo';
  if (/frio|gelo/i.test(tipo)) return 'gelo';
  if (/perfurante/i.test(tipo)) return 'estocada';
  if (/cortante/i.test(tipo)) return 'corte';
  return /concuss|contundente/i.test(tipo) || !tipo ? 'impacto' : 'magia';
}

const metros = (texto) => Number(texto.replace(',', '.'));
/** "45 metros" vira 45 e "Toque", 1,5. null quando o texto não diz. */
export function lerAlcance(texto = '') {
  if (/toque|touch/i.test(texto)) return METROS_POR_CASA;
  const [, n, quilo] = /^\s*(?:alcance:\s*)?(\d+(?:,\d+)?)\s*(quil[oô]metros?|metros?|m\b)/i.exec(texto) ?? [];
  return n ? metros(n) * (/^quil/i.test(quilo) ? 1000 : 1) : null;
}
/** Raio em metros de "esfera de 6 metros de raio" ou "raio de 6 metros"; 0 quando não é área redonda. */
export function lerRaio(texto) {
  const m = /(?:esfera|cilindro|círculo|hemisfério)[^.]{0,30}?(\d+(?:,\d+)?)\s*metros? de raio|(?:esfera|cilindro|círculo)[^.]{0,30}?raio de (\d+(?:,\d+)?)\s*metros?/i.exec(texto);
  return m ? metros(m[1] ?? m[2]) : 0;
}

const golpeDoTexto = ({ tipo, de }) => (tipo === 'cura' || tipo === 'temporarios' ? 'cura' : de.includes('fogo') ? 'fogo' : de.includes('frio') ? 'gelo' : 'magia');
/** Ações da ficha: ataques e magias que causam dano ou curam. magias já vem com o texto do livro. */
export function acoesDaFicha({ ficha, calc }, magias) {
  const ataques = ficha.ataques.map((a) => {
    const { acerto, dano } = calcularAtaque(a, calc);
    const golpe = golpeDoAtaque(a);
    return { nome: a.nome || 'Ataque', golpe, bonus: acerto, expressao: a.dano && comBonus(a.dano, dano), ...distanciaDoAtaque(a, golpe), raio: 0, gif: gifDoAtaque(a) };
  });
  const doTexto = magias.filter((m) => m.nome && m.texto).flatMap((m) => {
    const { rolagens, ataque, teste } = lerItem({ ...m, circulo: m.nivel }, { ficha, calc });
    const r = rolagens.find(({ tipo }) => tipo === 'dano' || tipo === 'cura');
    if (!r) return [];
    return [{ nome: m.nome, golpe: golpeDoTexto(r), bonus: ataque ? calc.ataqueMagia : null, expressao: r.expressao, alcance: lerAlcance(m.alcance ?? m.texto), raio: lerRaio(m.texto), gif: gifEscolhido(m.gif, gifDaRolagem(r)), ...(teste && !ataque && { atributo: lerAtributo(teste.atributo), cd: teste.cd, metade: /metade|half/i.test(m.texto) }) }];
  });
  return [...ataques, ...doTexto];
}
/** Ação sem ficha: quem resolve escreve o resultado e o número. */
export const acaoManual = (golpe, raio = 0) => ({ nome: raio ? `${GOLPES[golpe]} em área` : GOLPES[golpe], golpe, bonus: null, expressao: '', alcance: DE_PERTO.includes(golpe) ? METROS_POR_CASA : null, raio, gif: '' });

/** Metros de uma peça até outra, ou até um ponto; vizinhas ficam a 1,5 m. */
export function metrosAte(a, b) {
  const vao = (eixo) => Math.max(0, b[eixo] - (a[eixo] + a.tamanho), a[eixo] - (b[eixo] + (b.tamanho ?? 0)));
  return (Math.ceil(Math.max(vao('x'), vao('y')) - 1e-6) + 1) * METROS_POR_CASA;
}
/**
 * Peças que a área toca: as que têm o centro dentro do círculo ou, com forma "cone" ou "linha", no que sai de (x, y) para
 * o angulo. O cone tem na ponta a largura do comprimento.
 */
export const naArea = (pecas, { x, y, raio, forma, angulo, largura }) => pecas.filter((p) => {
  const [dx, dy] = [p.x + p.tamanho / 2 - x, p.y + p.tamanho / 2 - y];
  if (!forma) return Math.hypot(dx, dy) <= raio + 1e-6;
  const frente = dx * Math.cos(angulo) + dy * Math.sin(angulo);
  const lado = Math.abs(dy * Math.cos(angulo) - dx * Math.sin(angulo));
  return frente > 0 && frente <= raio + p.tamanho / 2 && lado <= (forma === 'cone' ? frente / 2 : largura / 2) + p.tamanho * 0.35;
});

/** Resultado para começar: crítico e falha pelo dado; o resto pela CA, quando ela é conhecida. */
export function resultadoProvavel({ total, natural }, ca) {
  if (natural === 20) return 'critico';
  if (natural === 1) return 'erro';
  return Number.isFinite(total) && Number.isFinite(ca) && total < ca ? 'erro' : 'acerto';
}
/** Resultado de um teste de resistência. */
export const resultadoDoTeste = (total, cd, metade) => (total < cd ? 'acerto' : metade ? 'resistiu' : 'ileso');
/** Mudança de PV de um resultado. quanto é o valor rolado ou escrito. */
export function numeroDo(resultado, quanto, cura, vida) {
  if (cura) return vida ? Math.max(0, Math.min(quanto, vida.maximo - vida.pv)) : quanto;
  if (SEM_DANO.includes(resultado)) return 0;
  return -(resultado === 'resistiu' ? Math.floor(quanto / 2) : quanto) || 0;
}

/**
 * O que a mesa pode receber de uma jogada, ou null se nada. Peça oculta nunca sai daqui: sem a origem, vai só a reação
 * do alvo, sem nome, trajetória nem área. mostrar(peca) diz se o número é público.
 */
export function paraMesa(jogada, pecas, mostrar) {
  const visivel = (id) => pecas.find((p) => p.id === id && !p.oculta);
  const origem = visivel(jogada.origem);
  const impactos = jogada.impactos.filter((i) => visivel(i.alvo)).map(({ alvo, resultado, numero }) => ({ alvo, resultado, ...(numero && mostrar(visivel(alvo)) && { numero }) }));
  if (!impactos.length && !(origem && jogada.ponto)) return null;
  const { id, estado, golpe, semente } = jogada;
  return { id, estado, golpe, semente, impactos, origem: origem ? jogada.origem : '', nome: origem ? jogada.nome : '', ponto: origem ? jogada.ponto ?? null : null };
}

/** Lembra as últimas jogadas já mostradas: o eco da nuvem e a reconexão não repetem nenhuma. */
export function criarMemoria(limite = 200) {
  const vistas = new Set();
  return (id) => {
    if (vistas.has(id)) return false;
    vistas.add(id);
    if (vistas.size > limite) vistas.delete(vistas.values().next().value);
    return true;
  };
}
