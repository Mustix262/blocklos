import { test } from 'node:test';
import assert from 'node:assert/strict';
import wizard from '../games/wizard.js';
import { gameOptions, gameOver, makeContext } from '../js/core.js';
import { migrateState } from '../js/storage.js';

const option = (id) => wizard.options.find((o) => o.id === id);
const COUNTS = [3, 4, 5, 6, 7, 8, 12];
const rounds = (stored) => COUNTS.map((n) => wizard.totalRounds(n, gameOptions(wizard, stored)));
const NORMAL = [20, 15, 12, 10, 8, 7, 5]; // 60 Karten
const MOST = [23, 17, 13, 11, 9, 8, 5]; // 69 Karten

const six = ['A', 'B', 'C', 'D', 'E', 'F'];
const played = (count) => Array.from({ length: count }, (_, k) => ({ bids: [k + 1, 0, 0, 0, 0, 0], tricks: [k + 1, 0, 0, 0, 0, 0] }));

test('Rundenzahl: normal oder so viele wie möglich – mit und ohne Wolke und Bombe', () => {
  assert.deepEqual(rounds({}), NORMAL);
  for (const specialCards of [true, false]) {
    assert.deepEqual(rounds({ specialCards, maxRounds: true }), MOST);
    assert.deepEqual(rounds({ specialCards, maxRounds: false }), NORMAL);
    assert.deepEqual(rounds({ specialCards, maxRounds: true, extraCards: 6 }), [22, 16, 13, 11, 9, 8, 5]); // ältere Ausgabe: 66 Karten
    assert.deepEqual(rounds({ specialCards, maxRounds: true, extraCards: 0 }), NORMAL);
  }
  assert.deepEqual(COUNTS.map((n) => wizard.totalRounds(n)), NORMAL);
  for (const [k, n] of COUNTS.entries()) assert.ok(n * MOST[k] <= 69 && n * (MOST[k] + 1) > 69, `${n} Spieler`);
});

test('Rundenzahl: Wer vorher mit Sonderkarten gespielt hat, behält die Runden – auch im laufenden Spiel', () => {
  const old = migrateState({
    version: 2, phase: 'play', gameId: 'wizard', players: six, rounds: played(10), entry: null, customConfig: null,
    options: { wizard: { sumRule: false, specialCards: true, extraCards: 9 } }, // so gespeichert, als es maxRounds noch nicht gab
  });
  assert.equal(gameOver(wizard, six, old.rounds, old.options.wizard), false);
  assert.equal(wizard.totalRounds(6, gameOptions(wizard, old.options.wizard)), 11);
  assert.deepEqual(rounds({ sumRule: false, specialCards: false, extraCards: 9 }), NORMAL);
});

test('Rundenzahl: Beide Schalter sind unabhängig, sobald einer benutzt wurde', () => {
  const change = (stored, id, value) => ({ ...gameOptions(wizard, stored), [id]: value }); // wie changeOption in app.js
  assert.equal(change({}, 'specialCards', true).maxRounds, false);
  assert.equal(change({ specialCards: true }, 'specialCards', false).maxRounds, true);
  assert.equal(change({ specialCards: true }, 'maxRounds', false).specialCards, true);
  assert.equal(change({}, 'maxRounds', true).specialCards, false);
});

test('Rundenzahl: Das Spiel endet erst nach der letzten möglichen Runde', () => {
  assert.equal(gameOver(wizard, six, played(10), { maxRounds: true }), false);
  assert.equal(gameOver(wizard, six, played(11), { maxRounds: true }), true);
  assert.equal(gameOver(wizard, six, played(10), { maxRounds: true, extraCards: 0 }), true);
  assert.equal(gameOver(wizard, six, played(10), {}), true);
  assert.deepEqual(wizard.validate('tricks', played(11)[10], makeContext(wizard, six, { maxRounds: true }, 11)).errors, []);
});

test('Startbildschirm: zwei Knöpfe mit der Rundenzahl für genau diese Spielerzahl', () => {
  const setup = (n, stored) => option('maxRounds').setup(gameOptions(wizard, stored), n);
  assert.deepEqual(setup(6), {
    title: 'Wie viele Runden?',
    choices: [
      { value: false, label: '10 Runden', note: 'normal' },
      { value: true, label: '11 Runden', note: 'so viele wie möglich' },
    ],
    hint: 'Für 11 Runden müssen mindestens 6 Sonderkarten im Stapel sein, egal welche.',
  });
  for (const [n, normal, most, special] of [[3, 20, 23, 9], [4, 15, 17, 8], [5, 12, 13, 5], [7, 8, 9, 3]]) {
    const s = setup(n);
    assert.deepEqual(s.choices.map((c) => c.label), [`${normal} Runden`, `${most} Runden`], `${n} Spieler`);
    assert.match(s.hint, new RegExp(`${most} Runden .* ${special} Sonderkarten `));
    for (const { value, label } of s.choices) { // was auf dem Knopf steht, wird auch gespielt
      assert.equal(label, `${wizard.totalRounds(n, gameOptions(wizard, { maxRounds: value }))} Runden`);
    }
  }
  assert.match(setup(3, { extraCards: 3 }).hint, /21 Runden .* 3 Sonderkarten /);
  assert.match(setup(3, { extraCards: 5 }).hint, /21 Runden .* 3 Sonderkarten /); // 65 Karten: für 22 fehlt eine
  for (const n of [1, 2, 10, 12, 13]) assert.equal(setup(n), null, `${n} Spieler: nichts zu wählen`);
  assert.equal(setup(6, { extraCards: 0 }), null);
});

test('Sonderkarten im Stapel: nur zu sehen, wenn sie für die Runden zählen; der Text rechnet mit', () => {
  const extra = option('extraCards');
  const o = gameOptions(wizard, { maxRounds: true });
  assert.equal(extra.when(gameOptions(wizard, {})), false);
  assert.equal(extra.when(gameOptions(wizard, { specialCards: true, maxRounds: false })), false);
  assert.equal(extra.when(o), true);
  assert.match(extra.description(o, 6), /69 Karten reichen bei 6 Spielern für 11 Runden/);
  assert.match(extra.description({ ...o, extraCards: 0 }, 6), /60 Karten reichen bei 6 Spielern für 10 Runden/);
  for (const n of [1, 2, 13]) assert.doesNotMatch(extra.description(o, n), /\d/); // Spielerzahl passt noch nicht
});
