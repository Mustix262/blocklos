import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCustomGame, validateConfig, parseCustomGames, draftToConfig, configToDraft, defaultDraft, newCustomId,
  CUSTOM_ID_PATTERN,
} from '../games/custom.js';
import { checkGameModule, GAME_INTERFACE, makeContext, emptyEntry, winners, currentTotals, gameOver } from '../js/core.js';
import wizard from '../games/wizard.js';

function config(overrides = {}) {
  return {
    id: 'custom-test01',
    name: 'Testspiel',
    minPlayers: 2,
    maxPlayers: 6,
    scoring: { type: 'points', allowNegative: false, quickValues: [10, -5] },
    rounds: { type: 'unlimited' },
    end: { type: 'manual' },
    winner: 'highest',
    ...overrides,
  };
}
const bidsScoring = { type: 'bids', base: 10, perTrick: 5, penalty: 3 };
const players = ['A', 'B', 'C'];
const ctx = (game, round = 1) => makeContext(game, players, {}, round);

test('Baukasten: createCustomGame erfüllt die vollständige Spiel-Schnittstelle', () => {
  const variants = [
    config(),
    config({ scoring: bidsScoring, rounds: { type: 'cards', cards: 60 }, end: { type: 'lastRound' } }),
    config({ rounds: { type: 'fixed', count: 5 }, end: { type: 'limit', limit: 100 }, winner: 'lowest' }),
  ];
  for (const cfg of variants) {
    const game = createCustomGame(cfg);
    assert.deepEqual(checkGameModule(game), []);
    assert.deepEqual(Object.keys(GAME_INTERFACE).filter((k) => !(k in game)), []);
  }
  // dieselben Schlüssel wie die fest eingebauten Spiele
  const keys = (g) => Object.keys(g).filter((k) => k in GAME_INTERFACE).sort();
  assert.deepEqual(keys(createCustomGame(config())), keys(wizard));
});

test('Baukasten: „Punkte eintragen“ übernimmt die Punkte', () => {
  const g = createCustomGame(config());
  assert.deepEqual(g.scoreRound({ points: [10, 0, 35] }, ctx(g)), [10, 0, 35]);
  assert.deepEqual(emptyEntry(g, ctx(g)), { points: [0, 0, 0] });
  assert.deepEqual(g.steps[0].fields[0].quick, [10, -5]);
});

test('Baukasten: negative Punkte verboten', () => {
  const g = createCustomGame(config());
  assert.equal(g.steps[0].fields[0].min, 0);
  assert.ok(g.validate('points', { points: [5, -1, 0] }, ctx(g)).errors.length > 0);
  assert.equal(g.validate('points', { points: [5, 0, 0] }, ctx(g)).errors.length, 0);
});

test('Baukasten: negative Punkte erlaubt', () => {
  const g = createCustomGame(config({ scoring: { type: 'points', allowNegative: true, quickValues: [] } }));
  assert.ok(g.steps[0].fields[0].min < 0);
  assert.equal(g.validate('points', { points: [5, -20, 0] }, ctx(g)).errors.length, 0);
  assert.deepEqual(g.scoreRound({ points: [5, -20, 0] }, ctx(g)), [5, -20, 0]);
});

test('Baukasten: „Ansage & Ergebnis“ mit eigenen Werten', () => {
  const g = createCustomGame(config({ scoring: bidsScoring }));
  assert.deepEqual(g.steps.map((s) => s.id), ['bids', 'tricks']);
  // Treffer: 10 + 5 × Stiche; daneben: −3 je Stich Abweichung
  assert.deepEqual(g.scoreRound({ bids: [2, 0, 1], tricks: [2, 0, 3] }, ctx(g)), [20, 10, -6]);
});

test('Baukasten: Ansage & Ergebnis mit „Karten ÷ Spieler“ prüft die Stich-Summe', () => {
  const g = createCustomGame(config({ scoring: bidsScoring, rounds: { type: 'cards', cards: 60 } }));
  const c = ctx(g, 3);
  assert.equal(g.validate('tricks', { bids: [0, 0, 0], tricks: [1, 1, 1] }, c).errors.length, 0);
  assert.ok(g.validate('tricks', { bids: [0, 0, 0], tricks: [1, 1, 0] }, c).errors.length > 0);
});

test('Baukasten: Rundenarten fest, Karten ÷ Spieler (abgerundet), unbegrenzt', () => {
  assert.equal(createCustomGame(config({ rounds: { type: 'fixed', count: 7 } })).totalRounds(4), 7);
  const cards = createCustomGame(config({ rounds: { type: 'cards', cards: 52 } }));
  assert.equal(cards.totalRounds(4), 13);
  assert.equal(cards.totalRounds(5), 10);
  assert.equal(createCustomGame(config()).totalRounds(4), null);
});

test('Baukasten: Spielende nach der letzten Runde', () => {
  const g = createCustomGame(config({ rounds: { type: 'fixed', count: 3 }, end: { type: 'lastRound' } }));
  assert.equal(g.manualEnd, false);
  assert.equal(g.isGameOver({ roundsPlayed: 2, numPlayers: 3, totals: [0, 0, 0] }), false);
  assert.equal(g.isGameOver({ roundsPlayed: 3, numPlayers: 3, totals: [0, 0, 0] }), true);
});

test('Baukasten: Spielende bei Punktegrenze', () => {
  const g = createCustomGame(config({ end: { type: 'limit', limit: 50 } }));
  assert.equal(g.isGameOver({ roundsPlayed: 9, numPlayers: 3, totals: [49, 10, 0] }), false);
  assert.equal(g.isGameOver({ roundsPlayed: 9, numPlayers: 3, totals: [50, 10, 0] }), true);
  const rounds = [{ points: [30, 0, 0] }, { points: [25, 0, 0] }];
  assert.equal(gameOver(g, players, rounds.slice(0, 1), {}), false);
  assert.equal(gameOver(g, players, rounds, {}), true);
});

test('Baukasten: Spielende manuell', () => {
  const g = createCustomGame(config({ end: { type: 'manual' } }));
  assert.equal(g.manualEnd, true);
  assert.equal(g.isGameOver({ roundsPlayed: 500, numPlayers: 3, totals: [99999, 0, 0] }), false);
});

test('Baukasten: höchste oder niedrigste Punktzahl gewinnt', () => {
  const rounds = [{ points: [10, 30, 20] }];
  const high = createCustomGame(config({ winner: 'highest' }));
  const low = createCustomGame(config({ winner: 'lowest' }));
  assert.deepEqual(winners(currentTotals(high, players, rounds, {}), high.winner), [1]);
  assert.deepEqual(winners(currentTotals(low, players, rounds, {}), low.winner), [0]);
});

test('Baukasten: ungültige Konfigurationen werden abgelehnt', () => {
  const bad = [
    null,
    'text',
    config({ name: '' }),
    config({ name: '   ' }),
    config({ name: 'x'.repeat(41) }),
    config({ minPlayers: 5, maxPlayers: 4 }),
    config({ minPlayers: 0 }),
    config({ maxPlayers: 21 }),
    config({ id: 'wizard' }),
    config({ id: 'custom-<b>' }),
    config({ scoring: { type: 'points', allowNegative: false, quickValues: [1, 2, 3, 4, 5] } }),
    config({ scoring: { type: 'points', allowNegative: false, quickValues: [0] } }),
    config({ scoring: { type: 'points', allowNegative: 'ja', quickValues: [] } }),
    config({ scoring: { type: 'bids', base: 20, perTrick: 10 } }),
    config({ scoring: { type: 'bids', base: 20, perTrick: 10, penalty: -5 } }),
    config({ scoring: { type: 'eval', code: 'alert(1)' } }),
    config({ rounds: { type: 'fixed', count: 0 } }),
    config({ rounds: { type: 'cards', cards: 3 } }), // weniger Karten als max. Spieler
    config({ rounds: { type: 'unlimited' }, end: { type: 'lastRound' } }),
    config({ end: { type: 'limit', limit: 0 } }),
    config({ end: { type: 'limit' } }),
    config({ winner: 'mittel' }),
  ];
  for (const cfg of bad) {
    assert.ok(validateConfig(cfg).length > 0, JSON.stringify(cfg));
    assert.throws(() => createCustomGame(cfg));
  }
  assert.deepEqual(validateConfig(config()), []);
  assert.deepEqual(validateConfig(config({ name: 'x'.repeat(40) })), []);
  assert.equal(validateConfig(config({ minPlayers: 5, maxPlayers: 4 }))[0].field, 'players');
});

test('Baukasten: kaputte gespeicherte Einträge werden übersprungen', () => {
  const ok = config({ id: 'custom-gut001' });
  const list = [ok, null, 42, { id: 'custom-kaputt1' }, config({ id: 'custom-gut002', minPlayers: 9, maxPlayers: 2 }), ok];
  const parsed = parseCustomGames(list);
  assert.deepEqual(parsed.map((c) => c.id), ['custom-gut001']);
  assert.deepEqual(parseCustomGames('kein Array'), []);
  assert.deepEqual(parseCustomGames(undefined), []);
});

test('Baukasten: Formular-Entwurf und Konfiguration passen zusammen', () => {
  const id = newCustomId();
  assert.ok(CUSTOM_ID_PATTERN.test(id));
  const draft = { ...defaultDraft(), name: '  Kniffel-Abend  ', scoringType: 'bids', roundsType: 'fixed', roundCount: 8, endType: 'lastRound' };
  const cfg = draftToConfig(draft, id);
  assert.deepEqual(validateConfig(cfg), []);
  assert.equal(cfg.name, 'Kniffel-Abend');
  assert.deepEqual(draftToConfig(configToDraft(cfg), id), cfg);
  // Standard-Entwurf ohne Name ist ungültig (Pflichtfeld)
  assert.equal(validateConfig(draftToConfig(defaultDraft(), id))[0].field, 'name');
});
