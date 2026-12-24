import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { games, getGame } from '../games/index.js';
import { createCustomGame } from '../games/custom.js';
import { checkGameModule, makeContext } from '../js/core.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('style.css');
const html = read('index.html');
const app = read('js/app.js');

const config = (scoring) => ({
  id: 'custom-test01', name: 'Test', minPlayers: 2, maxPlayers: 4, scoring,
  rounds: { type: 'fixed', count: 5 }, end: { type: 'lastRound' }, winner: 'highest',
});
const pointsGame = createCustomGame(config({ type: 'points', allowNegative: true, quickValues: [] }));
const bidsGame = createCustomGame(config({ type: 'bids', base: 20, perTrick: 10, penalty: 10 }));
const ctx = (game, n = 3) => makeContext(game, ['A', 'B', 'C', 'D'].slice(0, n), {}, 1);

test('Aussehen: jedes Spiel hat eine Farbwelt mit Farben (hell und dunkel) und Kartenbild', () => {
  for (const game of [...games, pointsGame, bidsGame]) {
    const blocks = css.split(`[data-theme="${game.theme}"]`).length - 1;
    assert.equal(blocks, 2, `${game.id}: [data-theme="${game.theme}"] fehlt in style.css (hell und dunkel)`);
    assert.ok(html.includes(`id="art-${game.theme}"`), `${game.id}: Kartenbild art-${game.theme} fehlt in index.html`);
  }
});

test('Aussehen: Wizard färbt erst bei den Stichen – getroffen oder daneben', () => {
  const g = getGame('wizard');
  const data = { bids: [1, 0, 2], tricks: [1, 1, 0] };
  assert.deepEqual([0, 1, 2].map((i) => g.tone('bids', data, i, ctx(g))), ['', '', '']);
  assert.deepEqual([0, 1, 2].map((i) => g.tone('tricks', data, i, ctx(g))), ['hit', 'miss', 'miss']);
});

test('Aussehen: Skyjo färbt nach Rundenpunkten, eine Verdopplung zählt mit', () => {
  const g = getGame('skyjo');
  const tones = (sums, ender) => sums.map((_, i) => g.tone('sums', { sums, ender }, i, ctx(g, sums.length)));
  assert.deepEqual(tones([-1, 0, 1, 14], null), ['minus', '', 'low', 'low']);
  assert.deepEqual(tones([15, 29, 30, 144], null), ['mid', 'mid', 'high', 'high']);
  assert.deepEqual(tones([16, 3, 8], 0), ['high', 'low', 'low']); // 16 verdoppelt = 32
  assert.deepEqual(tones([16, 30, 18], 0), ['mid', 'high', 'mid']); // allein am niedrigsten: nicht verdoppelt
});

test('Aussehen: eigene Spiele färben nur bei Ansage & Ergebnis', () => {
  assert.equal(pointsGame.tone('points', { points: [5, -5, 0] }, 1, ctx(pointsGame)), '');
  assert.equal(bidsGame.tone('tricks', { bids: [1, 0], tricks: [1, 1] }, 0, ctx(bidsGame)), 'hit');
  assert.equal(bidsGame.tone('tricks', { bids: [1, 0], tricks: [1, 1] }, 1, ctx(bidsGame)), 'miss');
});

test('Aussehen: jede Kartenfarbe ist in app.js erlaubt und in style.css gestaltet', () => {
  const allowed = [...app.match(/const TONES = \[(.*)\];/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual([...allowed].sort(), ['high', 'hit', 'low', 'mid', 'minus', 'miss']);
  for (const tone of allowed) assert.ok(css.includes(`.tone-${tone}`), `.tone-${tone} fehlt in style.css`);
});

test('Aussehen: theme und tone sind freiwillig, falsche Typen werden erkannt', () => {
  const { theme, tone, ...plain } = getGame('wizard');
  assert.deepEqual(checkGameModule(plain), []);
  assert.ok(checkGameModule({ ...plain, theme: 5 }).length > 0);
  assert.ok(checkGameModule({ ...plain, tone: 'hit' }).length > 0);
});
