// Monstros do livro, sem tela: o que cada um faz no mapa, lido do texto das ações. O conteúdo fica no banco da mesa, nunca aqui.
// Monstro: {id, nome, tipo, tamanho, ca, caTexto, pv, pvDados, deslocamento, deslocamentoTexto, atributos, salvaguardas, nd,
// detalhes: [[rótulo, texto]], tracos, acoes, reacoes, lendarias: [{nome, texto}], arte}.
import { golpeDoAtaque, lerAtributo } from './acoes.js';
import { gifDoTipo } from './gifs.js';
import { modificador } from './regras.js';

const metros = (t) => Number(t.replace(',', '.'));
const DANO = /(?:(\d+d\d+(?:\s*(?:[+−–-]|mais)\s*\d+(?:d\d+)?)*)\s*\)|(\d+))\s*(?:pontos?\s+)?de\s+dano(?:\s+de)?\s+(\p{L}+)/giu;
/** Soma os danos de uma frase: "5 (1d6 + 2) de dano cortante mais 3 (1d6) de dano de fogo". O que vem depois de "ou" é alternativa. */
function lerDano(texto) {
  const partes = [];
  let fim = 0;
  for (const m of texto.matchAll(DANO)) {
    const entre = texto.slice(fim, m.index);
    if (partes.length && !/^[^.]{0,25}\b(?:mais|e)\b[^.]{0,12}$/i.test(entre)) break;
    partes.push({ expressao: m[1]?.replaceAll('mais', '+').replace(/[−–]/g, '-').replace(/\s+/g, '') ?? m[2], tipo: m[3].toLowerCase() });
    fim = m.index + m[0].length;
  }
  return { expressao: partes.map((p) => p.expressao).join('+'), tipo: partes.map((p) => p.tipo).join(' ') };
}

function lerAtaque({ nome, texto }) {
  const [, sinal, n] = /^\s*Ataque[^:]{0,60}:\s*([+−–-])\s?(\d+)\s+para\s+(?:atingir|acertar)/i.exec(texto) ?? [];
  if (!n) return null;
  const [cabeca, ...resto] = texto.split(/Acerto:/i);
  const perto = /alcance\s+(?:de\s+)?(\d+(?:,\d+)?)\s*m/i.exec(cabeca);
  const longe = /(?:distância|alcance)\s+(?:de\s+)?(\d+(?:,\d+)?)\s*(?:m\s*)?\/\s*(\d+(?:,\d+)?)\s*m/i.exec(cabeca);
  const dano = lerDano(resto.join(' '));
  const golpe = golpeDoAtaque({ nome, tipo: dano.tipo || 'perfurante' });
  const alcance = Math.max(perto ? metros(perto[1]) : 1.5, longe ? metros(longe[1]) : 0);
  return {
    nome, bonus: (sinal === '+' ? 1 : -1) * Number(n), expressao: dano.expressao, alcance, longo: longe ? metros(longe[2]) : 0, raio: 0,
    golpe: /^\s*Ataque à Distância/i.test(texto) && ['estocada', 'corte', 'impacto'].includes(golpe) ? 'flecha' : golpe,
    gif: gifDoTipo(dano.tipo, 'cortante'),
  };
}

/** Sopros e outras ações que pedem teste de resistência e causam dano. */
function lerSopro({ nome, texto }) {
  const teste = /teste de resistência de (\p{L}+)(?:\s*\(?CD\s*(\d+))?/iu.exec(texto);
  const cone = /\bcone\s+(?:de|com)\s+(\d+(?:,\d+)?)\s*metros?/i.exec(texto);
  const linha = /\blinha\s+(?:de\s+\p{L}+\s+)?(?:de|com)\s+(\d+(?:,\d+)?)\s*metros?(?:[^.]{0,30}?(\d+(?:,\d+)?)\s*metros? de largura)?/iu.exec(texto);
  const esfera = /\b(?:esfera|raio|cilindro)\s+(?:de\s+|com\s+)?(\d+(?:,\d+)?)\s*metros/i.exec(texto) ?? /(\d+(?:,\d+)?)\s*metros? de raio/i.exec(texto);
  const ate = /\ba até (\d+(?:,\d+)?)\s*metros? d/i.exec(texto);
  const dano = lerDano(texto.slice(teste?.index ?? 0));
  if (!teste || !dano.expressao || /engol|agarr/i.test(texto) || !(cone || linha || esfera || ate)) return null;
  const tamanho = cone ?? linha ?? esfera;
  return {
    nome, bonus: null, expressao: dano.expressao, alcance: cone || linha || !ate ? null : metros(ate[1]), raio: tamanho ? metros(tamanho[1]) : 0,
    ...((cone || linha) && { forma: cone ? 'cone' : 'linha', largura: linha?.[2] ? metros(linha[2]) : 1.5 }),
    atributo: lerAtributo(teste[1]), cd: teste[2] ? Number(teste[2]) : null, metade: /metade/i.test(texto),
    golpe: /fogo/.test(dano.tipo) ? 'fogo' : /frio/.test(dano.tipo) ? 'gelo' : 'magia', gif: gifDoTipo(dano.tipo, 'magia'),
  };
}
export const acaoDoTexto = (acao) => lerAtaque(acao) ?? lerSopro(acao);
export const acoesDoMonstro = (m) => m.acoes.map(acaoDoTexto).filter(Boolean);
export const salvaguardaDoMonstro = (m, atributo) => m.salvaguardas[atributo] ?? modificador(m.atributos[atributo]);

const ordemNd = (nd) => { const [a, b = 1] = String(nd).split('/').map(Number); return a / b || 0; };
export const nivelDeDesafio = (m) => ordemNd(m.nd);
export const niveis = (monstros) => [...new Set(monstros.map((m) => m.nd))].sort((a, b) => ordemNd(a) - ordemNd(b));
const limpo = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Acha por parte do nome ou do tipo ("morto-vivo"), sem ligar para acentos. */
export const buscarMonstros = (monstros, texto, nd = '') => {
  const palavras = limpo(texto).split(/\s+/).filter(Boolean);
  return monstros.filter((m) => (!nd || m.nd === nd) && palavras.every((p) => limpo(`${m.nome} ${m.tipo}`).includes(p)));
};
