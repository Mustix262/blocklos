import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkGameModule, dealerIndex, inputOrder, ranking, winners, checkPlayerCount, gameOptions } from '../js/core.js';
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

test('Kern: Einstellungen nutzen Standardwerte, auch für Unbrauchbares', () => {
  const standard = { sumRule: false, specialCards: false, maxRounds: false, extraCards: 9 };
  assert.deepEqual(gameOptions(wizard, undefined), standard);
  assert.deepEqual(gameOptions(wizard, { sumRule: true }), { ...standard, sumRule: true });
  assert.deepEqual(gameOptions(wizard, { extraCards: 6 }), { ...standard, extraCards: 6 });
  assert.deepEqual(gameOptions(wizard, { extraCards: 0 }), { ...standard, extraCards: 0 });
  for (const broken of [-1, 21, 2.5, '6', true, null, NaN]) assert.deepEqual(gameOptions(wizard, { extraCards: broken }), standard);
  assert.deepEqual(gameOptions(wizard, { sumRule: 1, specialCards: 'ja' }), standard);
});

test('Kern: ein Standardwert darf von den gespeicherten Einstellungen abhängen, eine eigene Wahl geht vor', () => {
  const game = { options: [{ id: 'a', default: false }, { id: 'b', default: (saved) => saved.a === true }] };
  assert.deepEqual(gameOptions(game, undefined), { a: false, b: false });
  assert.deepEqual(gameOptions(game, { a: true }), { a: true, b: true });
  assert.deepEqual(gameOptions(game, { a: true, b: false }), { a: true, b: false });
  assert.deepEqual(gameOptions(game, { a: true, b: 'kaputt' }), { a: true, b: true });
});

test('Kern: Einstellungen werden geprüft (Schalter und Zahlen)', () => {
  const withOption = (change) => checkGameModule({ ...wizard, options: [{ ...wizard.options.find((o) => o.type === 'number'), ...change }] });
  assert.deepEqual(withOption({}), []);
  for (const change of [{ default: 21 }, { default: true }, { min: undefined }, { max: '9' }, { label: 5 }, { when: true }, { setup: {} }, { type: undefined }]) {
    assert.ok(withOption(change).length > 0, JSON.stringify(change));
  }
  assert.ok(withOption({ default: () => 21 }).length > 0);
  assert.deepEqual(withOption({ default: () => 20 }), []);
});
