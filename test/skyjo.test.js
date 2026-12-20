import { test } from 'node:test';
import assert from 'node:assert/strict';
import skyjo, { applyEnderRule } from '../games/skyjo.js';
import { makeContext, emptyEntry, gameOver, currentTotals } from '../js/core.js';

const players = ['Anna', 'Ben', 'Cem'];
const ctx = (round = 1) => makeContext(skyjo, players, {}, round);

test('Skyjo: Verdoppeln, wenn Beender nicht die niedrigste positive Summe hat', () => {
  assert.deepEqual(applyEnderRule([10, 5, 8], 0), [20, 5, 8]);
});

test('Skyjo: Verdoppeln auch bei Gleichstand um die niedrigste Summe', () => {
  assert.deepEqual(applyEnderRule([5, 5, 8], 0), [10, 5, 8]);
});

test('Skyjo: kein Verdoppeln bei negativer Summe', () => {
  assert.deepEqual(applyEnderRule([-3, -5, 8], 0), [-3, -5, 8]);
});

test('Skyjo: kein Verdoppeln bei Summe 0', () => {
  assert.deepEqual(applyEnderRule([0, -1, 4], 0), [0, -1, 4]);
});

test('Skyjo: kein Verdoppeln, wenn Beender allein die niedrigste Summe hat', () => {
  assert.deepEqual(applyEnderRule([4, 5, 8], 0), [4, 5, 8]);
});

test('Skyjo: scoreRound nutzt die Beender-Regel', () => {
  assert.deepEqual(skyjo.scoreRound({ sums: [12, 3, 7], ender: 0 }, ctx()), [24, 3, 7]);
  assert.deepEqual(skyjo.scoreRound({ sums: [12, 3, 7], ender: 1 }, ctx()), [12, 3, 7]);
});

test('Skyjo: Spielende bei 100 oder mehr Punkten', () => {
  assert.equal(skyjo.isGameOver({ totals: [99, 50, 20] }), false);
  assert.equal(skyjo.isGameOver({ totals: [100, 50, 20] }), true);
  assert.equal(skyjo.isGameOver({ totals: [40, 120, 20] }), true);
});

test('Skyjo: Spielende über mehrere Runden, niedrigste Punktzahl gewinnt', () => {
  const rounds = [
    { sums: [40, 10, 20], ender: 1 },
    { sums: [30, 50, 5], ender: 1 }, // Ben verdoppelt → 100
  ];
  assert.deepEqual(currentTotals(skyjo, players, rounds, {}), [70, 110, 25]);
  assert.equal(gameOver(skyjo, players, rounds.slice(0, 1), {}), false);
  assert.equal(gameOver(skyjo, players, rounds, {}), true);
  assert.equal(skyjo.winner, 'lowest');
});

test('Skyjo: Runde braucht Beender und gültige Summen', () => {
  assert.ok(skyjo.validate('sums', { sums: [1, 2, 3], ender: null }, ctx()).errors.length > 0);
  assert.equal(skyjo.validate('sums', { sums: [-5, 2, 3], ender: 2 }, ctx()).errors.length, 0);
  assert.ok(skyjo.validate('sums', { sums: [-30, 2, 3], ender: 2 }, ctx()).errors.length > 0);
  assert.deepEqual(emptyEntry(skyjo, ctx()), { sums: [0, 0, 0], ender: null });
});

test('Skyjo: 2–8 Spieler', () => {
  assert.equal(skyjo.minPlayers, 2);
  assert.equal(skyjo.maxPlayers, 8);
});
