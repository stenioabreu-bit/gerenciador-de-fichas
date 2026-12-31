import test from 'node:test';
import assert from 'node:assert/strict';
import { facesDe } from '../js/desenho-dados.js';

test('faces de cada dado saem do título', () => {
  const casos = [
    ['Dano de Rapieira (1d8+1d6+4)', '[3] + [1] + 4', [8, 6]],
    ['Dano de Bola de Fogo: fogo, Destreza CD 15 (8d6), crítico', '[3, 2]', [6]],
    ['Ataque com Rapieira (+7)', '[13] + 7', [20]],
    ['Ataque com Rapieira (+7) com vantagem', '[13, ~2~] + 7', [20]],
    ['Furtividade (+5+1d4)', '[13] + 5 + [2]', [20, 4]],
    ['1d12+5', '[7] + 5', [12]],
    ['4d6k3', '[4, 4, 3, ~1~]', [6]],
    ['4d6d1', '[4, 4, 3, ~1~]', [6]],
    ['sorte (d%)', '[45]', [100]],
    ['Canção (d8) ((1d6+2)*2)', '([6] + 2) × 2', [6]],
    ['6× 1d10', '4 ⟵ [4]\n7 ⟵ [7]', [10]],
    ['total', '5', []],
  ];
  for (const [titulo, detalhe, esperado] of casos) assert.deepEqual(facesDe(titulo, detalhe), esperado, titulo);
});
