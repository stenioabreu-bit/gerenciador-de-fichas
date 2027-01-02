// Variação de cor de uma arte, feita na hora de mostrar: o arquivo do artista não muda. Em vez de pintar tudo de um tom só,
// leva a cor principal para a nova e conserva a distância entre as outras, a luz, o contorno e o que é osso ou metal.

/** Nome, cor nova em graus (null mantém), quanto da variação fica, saturação, saturação mínima e claridade (1 mantém). */
export const TONS = {
  fogo: ['Fogo', 8, 0.45, 1.25, 0.12, 0.95], ouro: ['Ouro', 42, 0.4, 1, 0.12, 1.12], latao: ['Latão', 40, 0.35, 0.5, 0.08, 1.25], bronze: ['Bronze', 28, 0.4, 0.85, 0.08, 0.95], terra: ['Terra', 28, 0.45, 0.65, 0.06, 0.85], castanho: ['Castanho', 24, 0.45, 0.6, 0.08, 0.72],
  verde: ['Verde', 98, 0.45, 0.58, 0.07, 0.88], verdeagua: ['Verde-água', 168, 0.45, 0.8, 0.1, 1], agua: ['Água', 198, 0.4, 0.95, 0.1, 1.05], azul: ['Azul', 216, 0.4, 0.78, 0.1, 0.92], gelo: ['Gelo', 204, 0.35, 0.5, 0.08, 1.35], violeta: ['Violeta', 276, 0.45, 0.66, 0.08, 0.92],
  claro: ['Claro', null, 1, 0.45, 0, 1.45], osso: ['Osso', 42, 0.3, 0.35, 0.05, 1.3], cinza: ['Cinza', 210, 0.3, 0.18, 0.02, 1], preto: ['Preto', 225, 0.3, 0.13, 0.02, 0.5], sombra: ['Sombra', 262, 0.35, 0.5, 0.06, 0.48],
};

const matiz = (r, g, b, maior, d) => (!d ? 0 : maior === r ? 60 * (((g - b) / d + 6) % 6) : maior === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4));
/** Troca as cores dos pontos (RGBA) no lugar. */
export function recolorir(p, tom) {
  const [, nova, variacao, satura, minimo, claridade] = TONS[tom];
  const graus = new Float32Array(p.length / 4);
  let [x, y] = [0, 0];
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 8) continue;
    const [r, g, b] = [p[i], p[i + 1], p[i + 2]];
    const maior = Math.max(r, g, b);
    const d = maior - Math.min(r, g, b);
    const h = (graus[i / 4] = matiz(r, g, b, maior, d));
    x += Math.cos((h * Math.PI) / 180) * d; // as cores vivas pesam mais na média
    y += Math.sin((h * Math.PI) / 180) * d;
  }
  const principal = (Math.atan2(y, x) * 180) / Math.PI;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 8) continue;
    const [r, g, b] = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255];
    const [maior, menor] = [Math.max(r, g, b), Math.min(r, g, b)];
    let l = (maior + menor) / 2;
    const alcance = 1 - Math.abs(2 * l - 1);
    const s = alcance > 0.01 ? (maior - menor) / alcance : 0;
    l = claridade > 1 ? 1 - (1 - l) ** claridade : l * (claridade + (1 - claridade) * l); // clareia sem estourar e escurece sem apagar os brilhos
    const desvio = ((graus[i / 4] - principal + 540) % 360) - 180;
    const h = nova === null ? graus[i / 4] : (nova + desvio * variacao + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * Math.min(1, s * satura + minimo);
    const k = (n) => { const q = (n + h / 60) % 6; return l - c / 2 + c * Math.max(0, Math.min(1, Math.abs(q - 3) - 1)); };
    p[i] = 255 * k(0);
    p[i + 1] = 255 * k(4);
    p[i + 2] = 255 * k(2);
  }
}

const prontas = new Map(); // "endereço tom" -> endereço da imagem recolorida
/** Endereço da imagem com a cor trocada. */
export function tingida(url, tom) {
  const chave = `${tom} ${url}`;
  if (!prontas.has(chave)) {
    prontas.set(chave, (async () => {
      const imagem = new Image();
      imagem.src = url;
      await imagem.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: imagem.naturalWidth, height: imagem.naturalHeight });
      const c = canvas.getContext('2d', { willReadFrequently: true });
      c.drawImage(imagem, 0, 0);
      const pontos = c.getImageData(0, 0, canvas.width, canvas.height);
      recolorir(pontos.data, tom);
      c.putImageData(pontos, 0, 0);
      return URL.createObjectURL(await new Promise((pronto) => canvas.toBlob(pronto, 'image/png')));
    })());
  }
  return prontas.get(chave);
}
