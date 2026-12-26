import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import wizard, { finalBid } from '../games/wizard.js';
import {
  checkGameModule, emptyEntry, extraUsed, extraValue, gameOptions, gameOver, makeContext, resolve, scoreRounds, setExtra, toggleExtra,
} from '../js/core.js';
import { migrateState } from '../js/storage.js';

const players = ['Anna', 'Ben', 'Cem', 'Dana'];
const ctx = (round, options = { specialCards: true }) => makeContext(wizard, players, options, round);
const off = (round) => ctx(round, {});
const step = wizard.steps.find((s) => s.id === 'tricks');
const cloud = step.extras.find((x) => x.key === 'cloud');
const bomb = step.extras.find((x) => x.key === 'bomb');

/** Die drei Auswahlfelder von Spieler i: neue Ansage, gewählt in Klammern, '' = nicht möglich. */
const shown = (data, i, c) => cloud.choices(data, i, c).map((o) => (o ? (o.active ? `(${o.label})` : o.label) : ''));
const check = (data, c) => wizard.validate('tricks', data, c);

test('Sonderkarten: standardmäßig aus, dann ändert sich nichts', () => {
  assert.equal(wizard.options.find((o) => o.id === 'specialCards').default, false);
  const data = { bids: [2, 1, 0, 1], tricks: [2, 1, 1, 0] };
  for (const button of [cloud, bomb]) {
    assert.equal(button.when(off(5), data), false, button.label);
    assert.equal(button.when(ctx(5), data), true, button.label);
    assert.equal(extraUsed(button, data, ctx(5)), false, button.label);
  }
  const v = check(data, off(5)); // 4 von 5 Stichen: weiterhin gesperrt
  assert.deepEqual(v, { errors: ['Es fehlt noch 1 Stich.'], warnings: [], info: 'Stiche: 4 von 5' });
  assert.deepEqual(emptyEntry(wizard, ctx(1)), { bids: [0, 0, 0, 0], tricks: [0, 0, 0, 0] });
});

test('Wolke: Ansage geht um eins hoch oder runter, gewertet wird die neue', () => {
  const up = { bids: [2, 1, 0, 1], tricks: [3, 1, 1, 0], cloud: [1, 0, 0, 0] };
  assert.equal(finalBid(up, 0, 5), 3);
  assert.deepEqual(wizard.scoreRound(up, ctx(5)), [50, 30, -10, -10]); // ohne Wolke hätte Anna −10
  const down = { bids: [2, 1, 0, 1], tricks: [2, 0, 1, 2], cloud: [0, -1, 0, 0] };
  assert.equal(finalBid(down, 1, 5), 0);
  assert.deepEqual(wizard.scoreRound(down, ctx(5)), [40, 20, -10, -10]); // ohne Wolke hätte Ben −10
});

test('Wolke: angeboten werden alte Ansage und eins drunter/drüber, nie unter 0 oder über die Rundenzahl', () => {
  const data = { bids: [2, 0, 5, 1], tricks: [0, 0, 0, 0] };
  const c = ctx(5);
  assert.deepEqual(shown(data, 0, c), ['1', '(2)', '3']);
  assert.deepEqual(shown(data, 1, c), ['', '(0)', '1']);
  assert.deepEqual(shown(data, 2, c), ['4', '(5)', '']);
  assert.deepEqual(shown({ ...data, cloud: [-1, 1, 0, 0] }, 0, c), ['(1)', '2', '3']);
  assert.deepEqual(shown({ ...data, cloud: [-1, 1, 0, 0] }, 1, c), ['', '0', '(1)']);
});

test('Wolke: Auswahl eintragen, ändern und zurücknehmen – die alte Ansage bleibt erhalten', () => {
  const data = { bids: [2, 0, 5, 1], tricks: [0, 0, 0, 0] };
  const c = ctx(5);
  assert.equal(setExtra(cloud, data, 0, 1, c), true);
  assert.deepEqual(data, { bids: [2, 0, 5, 1], tricks: [0, 0, 0, 0], cloud: [1, 0, 0, 0] });
  setExtra(cloud, data, 0, -1, c);
  assert.deepEqual(data.cloud, [-1, 0, 0, 0]);
  assert.equal(extraUsed(cloud, data, c), true);
  setExtra(cloud, data, 0, 0, c);
  assert.equal(extraUsed(cloud, data, c), false);
  assert.deepEqual(data.cloud, [0, 0, 0, 0]);
  // Was nicht angeboten wird, lässt sich auch nicht eintragen
  assert.equal(setExtra(cloud, data, 1, -1, c), false);
  assert.equal(setExtra(cloud, data, 2, 1, c), false);
  assert.equal(setExtra(cloud, data, 0, 2, c), false);
  assert.deepEqual(data.cloud, [0, 0, 0, 0]);
});

test('Wolke: Anzeige, Farbe und Kennzeichen richten sich nach der neuen Ansage', () => {
  const data = { bids: [2, 1, 0, 1], tricks: [3, 1, 1, 0], cloud: [1, 0, 0, 0] };
  const c = ctx(5);
  assert.equal(wizard.playerNote('tricks', data, 0, c), 'Ansage 2\u00a0→\u00a03 · +50');
  assert.equal(wizard.playerNote('tricks', data, 1, c), 'Ansage 1 · +30');
  assert.equal(wizard.playerNote('bids', data, 0, c), 'nach der Wolke 3'); // zurück zu den Ansagen: dort steht die 2
  assert.equal(wizard.playerNote('bids', data, 1, c), '');
  assert.equal(wizard.summary(data, 0, c), '3 | 3');
  assert.equal(wizard.summary(data, 3, c), '1 | 0');
  assert.deepEqual([0, 1, 2, 3].map((i) => extraValue(cloud, data, i, c)), [1, 0, 0, 0]);
  assert.deepEqual([0, 1, 2, 3].map((i) => wizard.tone('tricks', data, i, c)), ['hit', 'hit', 'miss', 'miss']);
});

test('Wolke: nachträglich korrigierte Ansage – was nicht mehr geht, zählt nicht und stürzt nicht ab', () => {
  // Ben hatte 1 und ging auf 0; danach wird die Ansage auf 0 berichtigt
  const data = { bids: [2, 0, 0, 1], tricks: [2, 0, 1, 2], cloud: [0, -1, 0, 0] };
  const c = ctx(5);
  assert.equal(finalBid(data, 1, 5), 0);
  assert.deepEqual(wizard.scoreRound(data, c), [40, 20, -10, -10]);
  assert.deepEqual(shown(data, 1, c), ['', '(0)', '1']);
  assert.equal(extraValue(cloud, data, 1, c), 0);
  assert.equal(wizard.playerNote('tricks', data, 1, c), 'Ansage 0 · +20');
  for (const broken of [undefined, null, [], {}, 'x', [null, 'a', 7, NaN]]) {
    assert.deepEqual(wizard.scoreRound({ ...data, cloud: broken }, c), [40, 20, -10, -10]);
  }
});

test('Wolke: mehrere geänderte Ansagen sind möglich, fragen aber nach', () => {
  const data = { bids: [2, 1, 0, 1], tricks: [3, 0, 1, 1], cloud: [1, 0, 0, 0] };
  assert.deepEqual(check(data, ctx(5)).warnings, []);
  const v = check({ ...data, cloud: [1, -1, 0, 0] }, ctx(5));
  assert.deepEqual(v.errors, []);
  assert.equal(v.warnings.length, 1);
  assert.match(v.warnings[0].text, /Wolke mehrmals/);
  assert.notEqual(v.warnings[0].onNext, true); // gleich anzeigen, vielleicht war es ein Versehen
});

test('Wolke: Schalter später aus – alte Runden behalten ihre Punkte, der Knopf bleibt für geänderte Runden', () => {
  const round = { bids: [1, 0, 0, 0], tricks: [0, 1, 0, 0], cloud: [-1, 1, 0, 0] };
  const totals = (options) => scoreRounds(wizard, players, [round], options)[0].totals;
  assert.deepEqual(totals({ specialCards: true }), [20, 30, 20, 20]);
  assert.deepEqual(totals({}), [20, 30, 20, 20]);
  assert.equal(cloud.when(off(1), round), true);
  assert.equal(cloud.when(off(1), { ...round, cloud: [0, 0, 0, 0] }), false);
});

test('Wolke: die Regel zur Ansagen-Summe prüft weiter die ersten Ansagen', () => {
  const c = ctx(3, { sumRule: true, specialCards: true });
  assert.equal(wizard.validate('bids', { bids: [1, 1, 0, 0], tricks: [0, 0, 0, 0], cloud: [1, 0, 0, 0] }, c).warnings.length, 0);
  assert.equal(wizard.validate('bids', { bids: [1, 1, 1, 0], tricks: [0, 0, 0, 0], cloud: [1, 0, 0, 0] }, c).warnings.length, 1);
});

test('Bombe: Ein Tipp auf den Knopf und es muss ein Stich weniger herauskommen, noch ein Tipp nimmt das zurück', () => {
  const c = ctx(5);
  const data = { bids: [1, 1, 1, 1], tricks: [2, 1, 1, 0] };
  const locked = { errors: ['Es fehlt noch 1 Stich.'], warnings: [], info: 'Stiche: 4 von 5' };
  assert.deepEqual(check(data, c), locked); // Schalter allein genügt nicht: vielleicht ist nur falsch gezählt
  toggleExtra(bomb, data);
  assert.equal(data.bomb, 1);
  assert.equal(extraUsed(bomb, data, c), true);
  assert.deepEqual(check(data, c), { errors: [], warnings: [], info: 'Stiche: 4 von 4' });
  assert.match(resolve(step.hint, c, data), /Bombe/);
  assert.deepEqual(wizard.scoreRound(data, c), [-10, 30, 30, -10]);
  assert.deepEqual(check({ ...data, tricks: [2, 1, 1, 1] }, c).errors, ['1 Stich zu viel.']);
  toggleExtra(bomb, data);
  assert.equal(extraUsed(bomb, data, c), false);
  assert.deepEqual(check(data, c), locked);
  assert.doesNotMatch(resolve(step.hint, c, data), /Bombe/);
});

test('Bombe: zweimal in einer Runde ist möglich (Hexe), dann fragt die App nach', () => {
  const c = ctx(5);
  const data = { bids: [1, 1, 1, 1], tricks: [2, 1, 0, 0], bomb: 1 };
  const v = check(data, c);
  assert.deepEqual(v.errors, []);
  assert.equal(v.info, 'Stiche: 3 von 4. Es fehlt noch 1 Stich.');
  assert.deepEqual(v.warnings, [{ onNext: true, text: 'Es fehlt 1 Stich. Das stimmt nur, wenn die Bombe zweimal gespielt wurde.' }]);
  assert.deepEqual(check({ ...data, tricks: [1, 1, 0, 0] }, c).errors, ['Es fehlen noch 2 Stiche.']);
});

test('Bombe: in der ersten Runde bekommt dann niemand den Stich', () => {
  const data = { bids: [1, 0, 0, 0], tricks: [0, 0, 0, 0], bomb: 1 };
  assert.deepEqual(check(data, ctx(1)), { errors: [], warnings: [], info: 'Stiche: 0 von 0' });
  assert.deepEqual(wizard.scoreRound(data, ctx(1)), [-10, 20, 20, 20]);
});

test('Bombe: Schalter später aus – der Knopf bleibt für Runden mit Bombe', () => {
  const data = { bids: [1, 1, 1, 1], tricks: [2, 1, 1, 0], bomb: 1 };
  assert.equal(bomb.when(off(5), data), true);
  assert.deepEqual(check(data, off(5)).errors, []);
  assert.equal(bomb.when(off(5), { ...data, bomb: 0 }), false);
});

test('Wolke und Bombe in einer Runde: beide zählen', () => {
  const data = { bids: [2, 1, 0, 1], tricks: [3, 1, 0, 0], cloud: [1, 0, 0, 0], bomb: 1 };
  assert.deepEqual(check(data, ctx(5)), { errors: [], warnings: [], info: 'Stiche: 4 von 4' });
  assert.deepEqual(wizard.scoreRound(data, ctx(5)), [50, 30, 20, -10]);
});

test('Sonderkarten: ein laufendes Spiel von früher funktioniert weiter', () => {
  const old = migrateState({
    version: 2, phase: 'play', gameId: 'wizard', players, options: { wizard: { sumRule: false } }, customConfig: null,
    rounds: [{ bids: [0, 1, 0, 0], tricks: [0, 1, 0, 0] }],
    entry: { step: 1, data: { bids: [1, 0, 1, 0], tricks: [0, 0, 0, 0] } },
  });
  assert.deepEqual(scoreRounds(wizard, players, old.rounds, old.options.wizard)[0].totals, [20, 30, 20, 20]);
  const c = ctx(2, { ...old.options.wizard, specialCards: true }); // mitten in der Runde eingeschaltet
  assert.equal(setExtra(cloud, old.entry.data, 3, 1, c), true);
  toggleExtra(bomb, old.entry.data);
  assert.deepEqual(old.entry.data, { bids: [1, 0, 1, 0], tricks: [0, 0, 0, 0], cloud: [0, 0, 0, 1], bomb: 1 });
});

test('Mehr Karten, mehr Runden: gespielt wird, so weit die Karten reichen', () => {
  const special = gameOptions(wizard, { specialCards: true });
  const rounds = (options) => [3, 4, 5, 6, 7, 8, 12].map((n) => wizard.totalRounds(n, options));
  assert.deepEqual(rounds(special), [23, 17, 13, 11, 9, 8, 5]); // 69 Karten
  assert.deepEqual(rounds({ ...special, extraCards: 6 }), [22, 16, 13, 11, 9, 8, 5]); // ältere Ausgabe: 66 Karten
  const normal = [20, 15, 12, 10, 8, 7, 5];
  assert.deepEqual(rounds({ ...special, extraCards: 0 }), normal);
  assert.deepEqual(rounds(gameOptions(wizard, {})), normal); // ohne Sonderkarten zählt die Zahl nicht mit
  assert.deepEqual(rounds(undefined), normal);
  for (const [n, count] of [[3, 23], [4, 17], [5, 13], [6, 11]]) assert.ok(n * count <= 69 && n * (count + 1) > 69, `${n} Spieler`);
});

test('Mehr Karten, mehr Runden: Das Spiel endet erst nach der letzten möglichen Runde', () => {
  const six = ['A', 'B', 'C', 'D', 'E', 'F'];
  const played = (count) => Array.from({ length: count }, (_, k) => ({ bids: [k + 1, 0, 0, 0, 0, 0], tricks: [k + 1, 0, 0, 0, 0, 0] }));
  assert.equal(gameOver(wizard, six, played(10), { specialCards: true }), false);
  assert.equal(gameOver(wizard, six, played(11), { specialCards: true }), true);
  assert.equal(gameOver(wizard, six, played(10), { specialCards: true, extraCards: 0 }), true);
  assert.equal(gameOver(wizard, six, played(10), {}), true);
  assert.deepEqual(wizard.validate('tricks', played(11)[10], makeContext(wizard, six, { specialCards: true }, 11)).errors, []);
});

test('Sonderkarten im Stapel: nur mit Sonderkarten zu sehen, der Text rechnet mit', () => {
  const option = wizard.options.find((o) => o.id === 'extraCards');
  const o = gameOptions(wizard, { specialCards: true });
  assert.equal(option.when(gameOptions(wizard, {})), false);
  assert.equal(option.when(o), true);
  assert.match(option.description(o, 6), /69 Karten reichen bei 6 Spielern für 11 Runden/);
  assert.match(option.description({ ...o, extraCards: 0 }, 6), /60 Karten reichen bei 6 Spielern für 10 Runden/);
  for (const n of [1, 2, 13]) assert.doesNotMatch(option.description(o, n), /\d/); // Spielerzahl passt noch nicht
});

test('Zusatz-Knöpfe: Schnittstelle wird geprüft, die Symbole gibt es in index.html', () => {
  assert.deepEqual(checkGameModule(wizard), []);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const { icon } of step.extras) assert.ok(html.includes(`id="i-${icon}"`), `Symbol i-${icon} fehlt in index.html`);
  const withExtras = (extras) => checkGameModule({ ...wizard, steps: wizard.steps.map((s) => (s === step ? { ...s, extras } : s)) });
  assert.deepEqual(withExtras([]), []);
  assert.deepEqual(withExtras([cloud, bomb]), []);
  for (const extras of [null, {}, cloud, [null], [cloud, cloud], [{ ...bomb, key: 'cloud' }, cloud]]) {
    assert.ok(withExtras(extras).length > 0, JSON.stringify(extras));
  }
  for (const change of [{ key: 5 }, { key: 'tricks' }, { key: 'bids' }, { key: 'x"y' }, { label: '' }, { hint: undefined }, { when: true },
    { choices: [] }, { icon: undefined }, { icon: 'x"><b' }]) {
    assert.ok(withExtras([{ ...cloud, ...change }, bomb]).length > 0, JSON.stringify(change));
  }
});
