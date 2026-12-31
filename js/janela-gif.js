// Mostra os GIFs das rolagens e abre a janela em que o jogador troca o de um ataque, magia ou habilidade.
import { PADROES, lerEndereco, lerGif } from './gifs.js';
import { apagarGif, criarGif, lerGifs, lerImagemGif } from './nuvem.js';
import { aviso, h, janela, tentar } from './tela.js';

const LIMITE = 4_000_000; // bytes; o arquivo fica no banco da mesa
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const enviados = new Map(); // id -> endereço local da imagem já lida

function enderecoDe({ padrao, id, url }) {
  if (padrao) return `gifs/${padrao}.webp`;
  if (url) return url;
  if (!enviados.has(id)) {
    enviados.set(id, lerImagemGif(id).then((blob) => blob && URL.createObjectURL(blob)).catch((erro) => {
      enviados.delete(id);
      throw erro;
    }));
  }
  return enviados.get(id);
}
function imagem(lido) {
  const el = h('img', { class: 'gif', alt: '', decoding: 'async', referrerPolicy: 'no-referrer', onerror: () => el.remove() });
  Promise.resolve(enderecoDe(lido)).then((url) => (url ? (el.src = url) : el.remove()), () => el.remove());
  return el;
}

/** Elemento com o GIF de uma mensagem, ou null. Quem pediu menos movimento ao sistema só vê se tocar. */
export function imagemGif(gif) {
  const lido = lerGif(gif);
  if (!lido) return null;
  if (!semMovimento.matches) return imagem(lido);
  const botao = h('button', { type: 'button', class: 'link', onclick: () => botao.replaceWith(imagem(lido)) }, 'Ver GIF');
  return botao;
}

const abre = (url) =>
  new Promise((aceitar) => {
    const teste = h('img', { referrerPolicy: 'no-referrer', onload: () => aceitar(true), onerror: () => aceitar(false) });
    teste.src = url;
  });

/** Janela de escolha. atual é o que está na ficha, automatico o GIF do tipo de dano e escolher(gif) guarda. */
export function abrirGifs({ nome, atual, automatico, escolher }) {
  janela(
    `GIF de ${nome}`,
    (fechar) => {
      const usar = (gif) => {
        escolher(gif);
        fechar();
      };
      const opcao = (gif, rotulo, mostrar = gif) => {
        const lido = lerGif(mostrar);
        return h('li', {}, h('button', { type: 'button', class: 'opcao-gif', 'aria-pressed': String(gif === atual), onclick: () => usar(gif) }, lido ? imagem(lido) : h('span', { class: 'gif' }), h('span', {}, rotulo)));
      };
      const meus = h('ul', { class: 'galeria' });
      const tituloMeus = h('h3', { hidden: true }, 'Seus GIFs');
      const mostrarMeus = (lista) => {
        tituloMeus.hidden = !lista.length;
        meus.replaceChildren(
          ...lista.map((g) => {
            const item = opcao(`mesa:${g.id}`, g.nome);
            const apagar = () => confirm(`Apagar o GIF ${g.nome}? Ele some também das mensagens em que já apareceu.`) && tentar(() => apagarGif(g).then(() => item.remove()), 'O GIF não foi apagado.');
            item.append(h('button', { type: 'button', class: 'apagar', 'aria-label': `Apagar o GIF ${g.nome}`, onclick: apagar }, '×'));
            return item;
          }),
        );
      };
      tentar(async () => mostrarMeus(await lerGifs()), 'Seus GIFs não carregaram.');

      const endereco = h('input', { type: 'text', inputMode: 'url', maxLength: 500, placeholder: 'https://giphy.com/gifs/…', autocomplete: 'off', value: lerGif(atual)?.url ?? '' });
      const usarEndereco = async (e) => {
        e.preventDefault();
        const url = lerEndereco(endereco.value);
        const botao = e.submitter;
        botao.disabled = true;
        if (url && (await abre(url))) usar(url);
        else aviso('Não consegui abrir essa imagem. Clique com o botão direito no GIF, copie o endereço da imagem e cole aqui.', true);
        botao.disabled = false;
      };
      const enviar = async (e) => {
        const [arquivo] = e.target.files;
        e.target.value = '';
        if (!arquivo) return;
        if (!arquivo.type.startsWith('image/')) return aviso('Escolha um GIF ou outra imagem.', true);
        if (arquivo.size > LIMITE) return aviso(`Este arquivo tem ${(arquivo.size / 1e6).toFixed(1).replace('.', ',')} MB e o limite é 4 MB. Use um menor ou cole o endereço dele.`, true);
        rotuloEnviar.textContent = 'Enviando…';
        await tentar(async () => usar(`mesa:${await criarGif(arquivo.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'GIF', arquivo)}`), 'O GIF não foi enviado.');
        rotuloEnviar.textContent = 'Enviar do aparelho';
      };
      const rotuloEnviar = h('span', {}, 'Enviar do aparelho');

      return [
        h('p', { class: 'dica' }, 'Aparece no chat para a mesa inteira quando você usa. Se houver ataque, vem com o ataque; se não, com o dano ou a cura.'),
        h('form', { class: 'linha', onsubmit: usarEndereco }, h('label', { class: 'campo' }, h('span', {}, 'Endereço de um GIF (Giphy ou qualquer site)'), endereco), h('button', { class: 'principal' }, 'Usar'), h('label', { class: 'secundario arquivo' }, rotuloEnviar, h('input', { type: 'file', accept: 'image/*', onchange: enviar }))),
        tituloMeus,
        meus,
        h('h3', {}, 'Animações do site'),
        h('ul', { class: 'galeria' }, opcao('', 'Automático', automatico), opcao('nenhum', 'Sem GIF'), Object.entries(PADROES).map(([id, rotulo]) => opcao(`padrao:${id}`, rotulo))),
      ];
    },
    'larga',
  );
}
