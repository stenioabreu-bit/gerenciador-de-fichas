// GIF que acompanha ataques, magias e habilidades no chat. Sem tela: a janela de escolha está em janela-gif.js.
// Na ficha e no chat ele é um texto: "padrao:fogo" (animação do site), "mesa:id" (arquivo enviado) ou um endereço https.
// Na ficha vale também "" (automático, pelo tipo de dano) e "nenhum".
export const PADROES = {
  fogo: 'Fogo', frio: 'Frio', eletrico: 'Elétrico', acido: 'Ácido', veneno: 'Veneno', necrotico: 'Necrótico', radiante: 'Radiante', psiquico: 'Psíquico', energia: 'Energia', trovejante: 'Trovejante',
  cortante: 'Corte', perfurante: 'Perfuração', concussao: 'Impacto', cura: 'Cura', magia: 'Magia',
};
const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Animação do primeiro tipo de dano citado ("cortante", "dano de fogo"); sem nenhum, a reserva. */
export function gifDoTipo(texto, reserva) {
  const palavras = semAcento(texto).split(/[^a-z]+/);
  return `padrao:${palavras.find((p) => Object.hasOwn(PADROES, p)) ?? reserva}`;
}
/** GIF automático de uma rolagem de lerTexto(). */
export const gifDaRolagem = ({ tipo, de = [] } = {}) => (tipo === 'cura' || tipo === 'temporarios' ? 'padrao:cura' : gifDoTipo(de.join(' '), 'magia'));
/** O que vai para o chat: a escolha do jogador ou, sem ela, o automático. */
export const gifEscolhido = (escolha, automatico = '') => (escolha === 'nenhum' ? '' : escolha || automatico);

/** Confere um GIF que veio do chat ou da ficha. Devolve {padrao}, {id}, {url} ou null. */
export function lerGif(gif) {
  if (typeof gif !== 'string' || gif.length > 500) return null;
  const [, tipo, resto] = /^(padrao|mesa):([\w-]+)$/.exec(gif) ?? [];
  if (tipo === 'padrao') return Object.hasOwn(PADROES, resto) ? { padrao: resto } : null;
  if (tipo) return { id: resto };
  return URL.canParse(gif) && new URL(gif).protocol === 'https:' ? { url: gif } : null;
}

/** Endereço de GIF ou imagem mandado sozinho numa mensagem do chat, ou null. */
export const gifDaMensagem = (texto) => {
  const url = lerEndereco(texto);
  return url && /\.(?:gif|webp|png|jpe?g)$/i.test(new URL(url).pathname) ? url : null;
};

/** Endereço colado pela pessoa. A página do Giphy vira o endereço da imagem dela; null quando não serve. */
export function lerEndereco(texto) {
  const colado = texto.trim();
  if (!lerGif(colado)?.url) return null;
  const { hostname, pathname } = new URL(colado);
  const [, id] = (/^(?:www\.)?giphy\.com$/.test(hostname) && /^\/(?:gifs|stickers|embed)\/(?:[^/]*-)?([A-Za-z0-9]+)\/?$/.exec(pathname)) || [];
  return id ? `https://media.giphy.com/media/${id}/giphy.gif` : colado;
}
