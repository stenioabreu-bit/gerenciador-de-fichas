import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIMAS, ateHora, brilhoDosTokens, corDoCeu, corDoMapa, formatarHora, horaCerta, lerHora } from '../js/ambiente.js';

test('hora digitada', () => {
  assert.deepEqual(['7', '7h', '7:30', '7h30', '0730', '730', ' 23:59 ', '0'].map(lerHora), [420, 420, 450, 450, 450, 450, 1439, 0]);
  assert.deepEqual(['24:00', '12:60', 'abc', '', '1:2:3', '-3'].map(lerHora), Array(6).fill(null));
});

test('relógio de 24 horas dá a volta na meia-noite', () => {
  assert.equal(formatarHora(horaCerta(23 * 60 + 30 + 60)), '00:30');
  assert.equal(formatarHora(horaCerta(30 - 60)), '23:30');
  assert.equal(formatarHora(1439.7), '00:00');
  assert.equal(ateHora(23 * 60, 60), 120);
  assert.equal(ateHora(60, 23 * 60), -120);
});

test('a luz é neutra de dia, escura à noite e não some em hora nenhuma', () => {
  assert.deepEqual(corDoMapa(720), [255, 255, 255]);
  assert.deepEqual(corDoMapa(0), corDoMapa(1439));
  assert.ok(corDoMapa(0)[0] < 128);
  for (let m = 0; m < 1440; m++) {
    for (const cor of [corDoMapa(m), corDoCeu(m)]) assert.ok(cor.length === 3 && cor.every((v) => v >= 0 && v <= 255), `${m}: ${cor}`);
  }
});

test('o clima soma com a hora e vale também no mapa sem luz do dia', () => {
  assert.deepEqual(corDoMapa(null, 'chuva'), CLIMAS.chuva.tom);
  assert.ok(corDoMapa(0, 'chuva')[0] < corDoMapa(0)[0]);
  assert.equal(brilhoDosTokens([255, 255, 255]), 1);
  assert.ok(brilhoDosTokens(corDoMapa(0, 'tempestade')) > 0.55);
});
