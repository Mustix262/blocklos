import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealerIndex, inputOrder, ranking, winners, checkPlayerCount, gameOptions } from '../js/core.js';
import wizard from '../games/wizard.js';

test('Kern: Geber rotiert jede Runde', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((r) => dealerIndex(r, 4)), [0, 1, 2, 3, 0]);
});

test('Kern: Eingabe beginnt links vom Geber, Geber zuletzt', () => {
  assert.deepEqual(inputOrder(1, 4), [1, 2, 3, 0]);
  assert.deepEqual(inputOrder(2, 3), [2, 0, 1]);
});

test('Kern: Rangliste nach höchster und niedrigster Punktzahl, Gleichstand = gleicher Platz', () => {
  const names = ['A', 'B', 'C', 'D'];
  const hi = ranking([30, 50, 50, -10], names, 'highest');
  assert.deepEqual(hi.map((e) => [e.name, e.place]), [['B', 1], ['C', 1], ['A', 3], ['D', 4]]);
  const lo = ranking([30, 50, 50, -10], names, 'lowest');
  assert.deepEqual(lo.map((e) => [e.name, e.place]), [['D', 1], ['A', 2], ['B', 3], ['C', 3]]);
  assert.deepEqual(winners([30, 50, 50, -10], 'highest'), [1, 2]);
  assert.deepEqual(winners([30, 50, 50, -10], 'lowest'), [3]);
});

test('Kern: Spielerzahl wird gegen min/max geprüft', () => {
  assert.notEqual(checkPlayerCount(wizard, 2), '');
  assert.equal(checkPlayerCount(wizard, 3), '');
  assert.equal(checkPlayerCount(wizard, 6), '');
  assert.notEqual(checkPlayerCount(wizard, 13), '');
});

test('Kern: Regel-Schalter nutzen Standardwerte', () => {
  assert.deepEqual(gameOptions(wizard, undefined), { sumRule: false, specialCards: false });
  assert.deepEqual(gameOptions(wizard, { sumRule: true }), { sumRule: true, specialCards: false });
});
