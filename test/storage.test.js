import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateState, readCustomGames, wrapCustomGames, parseJSON, STATE_VERSION } from '../js/storage.js';

test('Speicher: alter Spielstand (Version 1, ohne Versionsnummer) funktioniert weiter', () => {
  const v1 = {
    phase: 'play',
    gameId: 'wizard',
    players: ['Anna', 'Ben', 'Cem'],
    options: { wizard: { sumRule: true } },
    rounds: [{ bids: [0, 1, 0], tricks: [0, 1, 0] }],
    entry: { step: 1, data: { bids: [1, 0, 0], tricks: [1, 1, 0] } },
  };
  const s = migrateState(v1);
  assert.equal(s.version, STATE_VERSION);
  assert.equal(s.customConfig, null);
  assert.deepEqual(s.players, v1.players);
  assert.deepEqual(s.rounds, v1.rounds);
  assert.deepEqual(s.entry, v1.entry);
  assert.deepEqual(s.options, v1.options);
});

test('Speicher: aktuelle Version bleibt erhalten, kaputte Daten werden verworfen', () => {
  const v2 = { version: 2, phase: 'setup', gameId: 'skyjo', players: ['', ''], options: {}, rounds: [], entry: null, customConfig: null };
  assert.deepEqual(migrateState(v2), v2);
  assert.equal(migrateState(null), null);
  assert.equal(migrateState('text'), null);
  assert.equal(migrateState({ ...v2, version: 99 }), null);
  assert.equal(migrateState({ ...v2, phase: 'quatsch' }), null);
  assert.equal(migrateState({ ...v2, players: [1, 2] }), null);
  assert.equal(migrateState({ ...v2, entry: 'kaputt' }).entry, null);
  assert.equal(parseJSON('{kaputt'), null);
  assert.equal(parseJSON(null), null);
});

test('Speicher: eigene Spiele mit Versionsnummer, Ungültiges wird übersprungen', () => {
  const good = {
    id: 'custom-abcd12', name: 'Gut', minPlayers: 2, maxPlayers: 4,
    scoring: { type: 'points', allowNegative: true, quickValues: [] },
    rounds: { type: 'unlimited' }, end: { type: 'manual' }, winner: 'lowest',
  };
  const wrapped = wrapCustomGames([good, { id: 'kaputt' }]);
  assert.equal(wrapped.version, 1);
  assert.deepEqual(readCustomGames(wrapped), [good]);
  assert.deepEqual(readCustomGames({ version: 7, games: [good] }), []);
  assert.deepEqual(readCustomGames(null), []);
});
