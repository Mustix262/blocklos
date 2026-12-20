import { test } from 'node:test';
import assert from 'node:assert/strict';
import wizard, { roundCount } from '../games/wizard.js';
import { checkPlayerCount } from '../js/core.js';

test('Wizard: Rundenzahl = abgerundet(60 / Spielerzahl) für 3, 6, 7, 10, 12 Spieler', () => {
  assert.equal(roundCount(3), 20);
  assert.equal(roundCount(6), 10);
  assert.equal(roundCount(7), 8);
  assert.equal(roundCount(10), 6);
  assert.equal(roundCount(12), 5);
  assert.equal(wizard.totalRounds(7), 8);
});

test('Wizard: 3 bis 12 Spieler erlaubt, 2 und 13 nicht', () => {
  assert.equal(wizard.minPlayers, 3);
  assert.equal(wizard.maxPlayers, 12);
  assert.equal(checkPlayerCount(wizard, 12), '');
  assert.notEqual(checkPlayerCount(wizard, 2), '');
  assert.notEqual(checkPlayerCount(wizard, 13), '');
  assert.throws(() => roundCount(13), RangeError);
});

test('Wizard: Hausregel-Hinweis erst ab 7 Spielern', () => {
  assert.equal(wizard.setupNote(6), '');
  assert.equal(wizard.setupNote(7), 'Mehr als 6 Spieler ist eine Hausregel');
  assert.equal(wizard.setupNote(12), 'Mehr als 6 Spieler ist eine Hausregel');
});

test('Wizard: Spielende nach 8 Runden bei 7 Spielern', () => {
  assert.equal(wizard.isGameOver({ roundsPlayed: 7, numPlayers: 7 }), false);
  assert.equal(wizard.isGameOver({ roundsPlayed: 8, numPlayers: 7 }), true);
});
