// Servidor local para desenvolver: node ferramentas/servir.mjs [porta] [--sem-firebase]
// Com --sem-firebase, os dados ficam só na memória do navegador (testes/nuvem-falsa.js).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const porta = Number(process.argv[2]) || 5178;
const falsa = process.argv.includes('--sem-firebase');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };

createServer(async (pedido, resposta) => {
  const { pathname } = new URL(pedido.url, 'http://localhost');
  const caminho = normalize(pathname === '/' ? '/index.html' : decodeURIComponent(pathname));
  const arquivo = falsa && pathname === '/js/nuvem.js' ? 'testes/nuvem-falsa.js' : join('.', caminho);
  try {
    if (arquivo.startsWith('..')) throw new Error('fora da pasta');
    const corpo = await readFile(arquivo);
    const tipo = TIPOS[extname(arquivo)] ?? 'application/octet-stream';
    resposta.writeHead(200, { 'Content-Type': tipo.startsWith('application/wasm') ? tipo : `${tipo}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(corpo);
  } catch {
    resposta.writeHead(404).end('Não encontrado');
  }
}).listen(porta, '127.0.0.1', () => console.log(`http://localhost:${porta}`));
