import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretar } from '../js/comandos.js';
import { PADROES, gifDaMensagem, gifDaRolagem, gifDoTipo, gifEscolhido, lerEndereco, lerGif } from '../js/gifs.js';
import { existsSync } from 'node:fs';
import { normalizarFicha } from '../js/regras.js';

test('GIF automático segue o tipo de dano', () => {
  assert.equal(gifDaRolagem({ tipo: 'dano', de: ['elétrico', 'fogo'] }), 'padrao:eletrico');
  assert.equal(gifDaRolagem({ tipo: 'cura' }), 'padrao:cura');
  assert.equal(gifDaRolagem(undefined), 'padrao:magia');
  assert.equal(gifDoTipo('Dano de concussão', 'cortante'), 'padrao:concussao');
  assert.equal(gifDoTipo('', 'cortante'), 'padrao:cortante');
});

test('toda animação do site existe', () => {
  for (const id of Object.keys(PADROES)) assert.ok(existsSync(new URL(`../gifs/${id}.webp`, import.meta.url)), id);
});

test('a escolha do jogador vence, e dá para ficar sem', () => {
  assert.deepEqual([gifEscolhido('', 'a'), gifEscolhido('mesa:x', 'a'), gifEscolhido('nenhum', 'a'), gifEscolhido(undefined)], ['a', 'mesa:x', '', '']);
});

test('só aceita os formatos conhecidos', () => {
  assert.deepEqual(['padrao:fogo', 'mesa:Ab-1', 'https://x.com/a.gif'].map(lerGif), [{ padrao: 'fogo' }, { id: 'Ab-1' }, { url: 'https://x.com/a.gif' }]);
  assert.deepEqual(['padrao:constructor', 'padrao:../x', 'javascript:alert(1)', 'http://x.com/a.gif', 'data:image/gif;base64,AA', '', 5, null, `https://x.com/${'a'.repeat(500)}`].map(lerGif), Array(9).fill(null));
});

test('link do Giphy vira a imagem; no chat, só link de imagem vira GIF', () => {
  assert.equal(lerEndereco(' https://giphy.com/gifs/fire-ball-magic-3o7abKhOpu0NwenH3O '), 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif');
  assert.equal(lerEndereco('https://giphy.com/gifs/3o7abKhOpu0NwenH3O'), 'https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif');
  assert.equal(lerEndereco('https://exemplo.com/dragao.gif?x=1'), 'https://exemplo.com/dragao.gif?x=1');
  assert.equal(lerEndereco('dragão'), null);
  assert.equal(gifDaMensagem('https://exemplo.com/dragao.gif?x=1'), 'https://exemplo.com/dragao.gif?x=1');
  assert.deepEqual(['https://exemplo.com/regras', 'olha https://exemplo.com/a.gif'].map(gifDaMensagem), [null, null]);
});

test('rolagem digitada no chat leva o GIF', () => {
  const rolagens = [{ nome: 'Ataque com Espada', bonus: 5, gif: 'mesa:e' }, { nome: 'Dano de Bola de Fogo', expressao: '8d6', gif: 'padrao:fogo' }];
  assert.equal(interpretar('/ataque com espada', rolagens).gif, 'mesa:e');
  assert.deepEqual([interpretar('/bola de fogo', rolagens).gif, interpretar('/bola de fogo', rolagens).expressao], ['padrao:fogo', '8d6']);
  assert.equal(interpretar('/1d20', rolagens).gif, undefined);
});

test('a ficha guarda os GIFs e descarta o que não é texto', () => {
  const f = normalizarFicha({ ataques: [{ nome: 'Espada', gif: 'mesa:e' }, { nome: 'Arco', gif: 7 }], gifs: { 'Fúria v2.0': 'padrao:fogo', x: {} } });
  assert.deepEqual(f.ataques.map((a) => a.gif), ['mesa:e', '']);
  assert.deepEqual(f.gifs, { 'Fúria v2.0': 'padrao:fogo', x: '' });
  assert.deepEqual([normalizarFicha({}).gifs, normalizarFicha({ gifs: ['a'] }).gifs], [{}, {}]);
});
