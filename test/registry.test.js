import { test } from 'node:test';
import assert from 'node:assert/strict';
import { games, getGame } from '../games/index.js';
import { checkGameModule, GAME_INTERFACE } from '../js/core.js';

test('Registry enthält Wizard und Skyjo', () => {
  assert.ok(getGame('wizard'));
  assert.ok(getGame('skyjo'));
  assert.equal(getGame('gibtsnicht'), null);
});

test('Jedes Spielmodul hat die vollständige Schnittstelle', () => {
  assert.ok(games.length > 0);
  for (const game of games) {
    for (const key of Object.keys(GAME_INTERFACE)) {
      assert.ok(key in game, `${game.id ?? '?'}: ${key} fehlt`);
    }
    assert.deepEqual(checkGameModule(game), [], `${game.id}: Schnittstelle unvollständig`);
  }
});

test('Spiel-IDs sind eindeutig', () => {
  const ids = games.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('Schnittstellen-Prüfung erkennt kaputte Module', () => {
  assert.ok(checkGameModule({ id: 'x' }).length > 0);
  assert.ok(checkGameModule({ ...getGame('wizard'), winner: 'mittel' }).length > 0);
});
