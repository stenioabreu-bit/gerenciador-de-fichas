// Comandos do chat, no estilo do Mini Kraken: "/1d20+5", "/d 4d6k3", "/dh d20 adv", "/furtividade".
import { rolar } from './dados.js';
import { comBonus, comSinal } from './regras.js';

export const EXEMPLOS = [
  ['/1d20+5', 'Rola dados e soma'],
  ['/d20 adv', 'Com vantagem; dis é desvantagem'],
  ['/furtividade', 'Pela ficha: perícia, atributo, iniciativa, ataque, dano'],
  ['/4d6k3', 'Fica com os 3 maiores; kl fica com os menores'],
  ['/6#4d6k3', 'Repete 6 vezes'],
  ['/2d6 bola de fogo', 'Põe um nome na rolagem'],
  ['/dh 1d20', 'Escondida: só você vê'],
];
const MODOS = { adv: 'adv', vant: 'adv', vantagem: 'adv', dis: 'dis', desv: 'dis', desvantagem: 'dis' };
const COMANDO = /^\/\s*(?:(dh|secreta|dados?|dice|d|rolar|roll|r)(?=\s|$))?\s*(.*)$/is;
const NAO_ENTENDI = 'Não entendi. Digite / para ver os comandos.';

const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palavrasDe = (t) => semAcento(t).split(/[^a-z0-9]+/).filter(Boolean);

/** Nome de um teste de d20 da ficha, como aparece no chat. */
export const tituloTeste = (nome, bonus, modo = '', extra = '') => `${nome} (${comSinal(bonus)}${extra.replaceAll('-', '−')})${modo && (modo === 'adv' ? ' com vantagem' : ' com desvantagem')}`;

/** Rolagens da ficha em que cada palavra digitada começa uma palavra do nome, das mais parecidas para as menos. */
function procurar(digitadas, rolagens) {
  const nota = (nome) => {
    const partes = palavrasDe(nome);
    let de = 0;
    let primeira = null;
    for (const p of digitadas) {
      const onde = partes.findIndex((parte, i) => i >= de && parte.startsWith(p));
      if (onde < 0) return null;
      primeira ??= onde;
      de = onde + 1;
    }
    if (partes.join() === digitadas.join()) return 0;
    return primeira === 0 ? 1 : 2;
  };
  return rolagens.map((r) => ({ ...r, nota: nota(r.nome) })).filter((r) => r.nota !== null).sort((a, b) => a.nota - b.nota);
}

/** Devolve {titulo, expressao, vezes, secreta, gif} ou {erro}. rolagens vem de rolagensDaFicha(). */
export function interpretar(texto, rolagens = []) {
  const [, comando = '', resto] = COMANDO.exec(texto);
  const secreta = /^(dh|secreta)$/i.test(comando);
  const [, repeticoes, repetida] = /^(\d+)\s*#\s*(.+)$/s.exec(resto) ?? [null, 1, resto];
  const vezes = Number(repeticoes);
  if (vezes < 1 || vezes > 20) return { erro: 'Dá para repetir de 1 a 20 vezes.' };
  const [, corpo, comentario = ''] = /^(.*?)\s*(?:\/\/|#|\[)\s*(.*?)\s*\]?$/s.exec(repetida) ?? [null, repetida];
  const prefixo = vezes > 1 ? `${vezes}× ` : '';

  // dados: o que sobrar depois da conta é o nome da rolagem
  const palavras = (corpo.trim() || (comando && '1d20')).split(/\s+/).filter(Boolean);
  const traduzidas = palavras.map((p) => MODOS[semAcento(p)] ?? p);
  for (let n = palavras.length; n > 0; n--) {
    const expressao = traduzidas.slice(0, n).join(' ');
    if (!/d/i.test(expressao) || !rolar(expressao, { sorteio: () => 1 })) continue;
    const nome = [palavras.slice(n).join(' '), comentario].filter(Boolean).join(' ');
    return { titulo: prefixo + (nome ? `${nome} (${expressao})` : expressao), expressao, vezes, secreta };
  }

  // nome de uma rolagem da ficha, com vantagem e bônus opcionais
  const nome = [];
  let modo = '';
  let extra = '';
  for (const p of corpo.replace(/([^\s\d])([+-]\d)/g, '$1 $2').split(/\s+/).filter(Boolean)) {
    const chave = semAcento(p);
    if (MODOS[chave]) modo = MODOS[chave];
    else if (/^[+-]?(\d+|\d*d\d+)$/.test(chave)) extra += /^[+-]/.test(chave) ? chave : `+${chave}`;
    else nome.push(...palavrasDe(p));
  }
  if (!nome.length) return { erro: NAO_ENTENDI };
  if (!rolagens.length) return { erro: 'Não entendi. Para rolar pelo nome, abra uma ficha.' };
  const achadas = procurar(nome, rolagens);
  if (!achadas.length) return { erro: NAO_ENTENDI };
  const empatadas = achadas.filter((r) => r.nota === achadas[0].nota);
  // "/int" é Inteligência, mesmo que Intuição também comece assim
  const [escolhida] = empatadas;
  if (empatadas.length > 1 && !(escolhida.atributo && nome.join('').length <= 3)) return { erro: `Qual delas? ${empatadas.slice(0, 6).map((r) => r.nome).join(', ')}.` };
  const sufixo = comentario && `: ${comentario}`;
  if (escolhida.expressao !== undefined) {
    const expressao = escolhida.expressao + extra;
    return { titulo: `${prefixo}${escolhida.nome} (${expressao})${sufixo}`, expressao, vezes, secreta, gif: escolhida.gif };
  }
  return { titulo: prefixo + tituloTeste(escolhida.nome, escolhida.bonus, modo, extra) + sufixo, expressao: comBonus(`1d20${modo}`, escolhida.bonus) + extra, vezes, secreta, gif: escolhida.gif };
}

/** O que mostrar enquanto a pessoa digita: [[comando, explicação]]. */
export function sugerir(texto, rolagens = []) {
  if (!texto.startsWith('/')) return [];
  if (texto.trim() === '/') return EXEMPLOS;
  const [, comando, corpo] = COMANDO.exec(texto);
  if (!/^[^\W\d_]{2,}/.test(semAcento(corpo))) return [];
  return procurar(palavrasDe(corpo), rolagens)
    .slice(0, 6)
    .map((r) => [`/${comando ? `${comando} ` : ''}${r.nome.toLowerCase()}`, r.expressao ?? comSinal(r.bonus)]);
}
