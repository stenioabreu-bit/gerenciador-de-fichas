// Leitura e compressão de imagens no navegador.
export async function abrirImagem(arquivo) {
  try {
    return await createImageBitmap(arquivo);
  } catch {
    throw new Error('Não consegui ler esta imagem. Use PNG, JPG ou WebP.');
  }
}

/** WebP; no Safari, que não grava WebP, sai no formato alternativo. */
export async function exportar(canvas, alternativo) {
  const gerar = (tipo) => new Promise((pronto) => canvas.toBlob(pronto, tipo, 0.85));
  const imagem = await gerar('image/webp');
  const final = imagem?.type === 'image/webp' ? imagem : await gerar(alternativo);
  if (!final) throw new Error('O navegador não conseguiu gerar a imagem.');
  return final;
}

/** Reduz o mapa até caber bem no banco. */
export async function prepararMapa(arquivo) {
  const original = await abrirImagem(arquivo);
  for (const lado of [4096, 3000, 2000]) {
    const escala = Math.min(1, lado / Math.max(original.width, original.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(original.width * escala);
    canvas.height = Math.round(original.height * escala);
    canvas.getContext('2d').drawImage(original, 0, 0, canvas.width, canvas.height);
    const imagem = await exportar(canvas, 'image/jpeg');
    if (imagem.size <= 4_000_000) return { imagem, largura: canvas.width, altura: canvas.height };
  }
  throw new Error('A imagem continua grande demais mesmo reduzida.');
}
