import { test } from 'node:test';
import assert from 'node:assert/strict';
import wizard, { roundCount, roundScore, bidSumConflict } from '../games/wizard.js';
import { makeContext, emptyEntry } from '../js/core.js';

const players = ['Anna', 'Ben', 'Cem', 'Dana'];
const ctx = (round, options = {}) => makeContext(wizard, players, options, round);

test('Wizard: Rundenzahlen für 3–6 Spieler', () => {
  assert.equal(roundCount(3), 20);
  assert.equal(roundCount(4), 15);
  assert.equal(roundCount(5), 12);
  assert.equal(roundCount(6), 10);
  assert.equal(wizard.totalRounds(5), 12);
  assert.throws(() => roundCount(2), RangeError);
  assert.throws(() => roundCount(13), RangeError);
});

test('Wizard: 0 angesagt / 0 gemacht = 20', () => {
  assert.equal(roundScore(0, 0), 20);
});

test('Wizard: 2 angesagt / 0 gemacht = −20', () => {
  assert.equal(roundScore(2, 0), -20);
});

test('Wizard: 3 angesagt / 3 gemacht = 50', () => {
  assert.equal(roundScore(3, 3), 50);
});

test('Wizard: daneben = −10 pro Stich Abweichung', () => {
  assert.equal(roundScore(0, 1), -10);
  assert.equal(roundScore(1, 4), -30);
  assert.equal(roundScore(5, 2), -30);
});

test('Wizard: Punkte einer ganzen Runde', () => {
  const data = { bids: [1, 0, 2, 0], tricks: [1, 1, 1, 0] };
  assert.deepEqual(wizard.scoreRound(data, ctx(3)), [30, -10, -10, 20]);
});

test('Wizard: Summe der Stiche muss der Rundenzahl entsprechen', () => {
  const c = ctx(3);
  assert.equal(wizard.validate('tricks', { bids: [0, 0, 0, 0], tricks: [1, 1, 1, 0] }, c).errors.length, 0);
  assert.ok(wizard.validate('tricks', { bids: [0, 0, 0, 0], tricks: [1, 1, 0, 0] }, c).errors.length > 0);
  assert.ok(wizard.validate('tricks', { bids: [0, 0, 0, 0], tricks: [2, 1, 1, 0] }, c).errors.length > 0);
});

test('Wizard: optionale Ansagen-Regel ist standardmäßig aus', () => {
  const opt = wizard.options.find((o) => o.id === 'sumRule');
  assert.equal(opt.default, false);
  const v = wizard.validate('bids', { bids: [1, 1, 1, 0], tricks: [0, 0, 0, 0] }, ctx(3));
  assert.deepEqual(v.warnings, []);
});

test('Wizard: optionale Regel warnt beim letzten Ansager (= Geber)', () => {
  const c = ctx(3, { sumRule: true }); // Runde 3: Geber = Spieler 3 (Cem)
  assert.equal(bidSumConflict([1, 1, 1, 0], 3), true);
  const v = wizard.validate('bids', { bids: [1, 1, 1, 0], tricks: [0, 0, 0, 0] }, c);
  assert.equal(v.errors.length, 0); // nur Warnung, kein Fehler
  assert.equal(v.warnings.length, 1);
  assert.equal(v.warnings[0].player, 2);
  assert.equal(c.order[c.order.length - 1], 2);
  const ok = wizard.validate('bids', { bids: [1, 1, 0, 0], tricks: [0, 0, 0, 0] }, c);
  assert.equal(ok.warnings.length, 0);
});

test('Wizard: Spielende nach der letzten Runde, höchste Punktzahl gewinnt', () => {
  assert.equal(wizard.isGameOver({ roundsPlayed: 14, numPlayers: 4 }), false);
  assert.equal(wizard.isGameOver({ roundsPlayed: 15, numPlayers: 4 }), true);
  assert.equal(wizard.winner, 'highest');
});

test('Wizard: leere Eingabe hat Ansagen und Stiche für alle Spieler', () => {
  assert.deepEqual(emptyEntry(wizard, ctx(1)), { bids: [0, 0, 0, 0], tricks: [0, 0, 0, 0] });
});
