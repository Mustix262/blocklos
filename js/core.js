/*
 * Allgemeiner Kern: reine Funktionen ohne Oberfläche und ohne spielspezifischen Code.
 * Alles Spielabhängige kommt aus dem jeweiligen Spielmodul (games/*.js).
 */

/** Pflicht-Schnittstelle eines Spielmoduls: Name → erwarteter Typ. */
export const GAME_INTERFACE = {
  id: 'string',
  name: 'string',
  minPlayers: 'number',
  maxPlayers: 'number',
  rotationLabel: 'string',
  winner: 'string', // 'highest' oder 'lowest'
  options: 'object', // Array optionaler Einstellungen: Schalter oder Zahlen
  steps: 'object', // Array der Eingabeschritte pro Runde
  validate: 'function',
  scoreRound: 'function',
  isGameOver: 'function',
  totalRounds: 'function',
  summary: 'function',
  summaryHint: 'string',
  playerNote: 'function', // Zusatzinfo unter dem Namen während der Eingabe ('' = keine)
  setupNote: 'function', // Hinweis auf dem Startbildschirm je Spielerzahl ('' = keiner)
  manualEnd: 'boolean', // true = Button „Spiel beenden“ anzeigen
};

/** Freiwillige Angaben fürs Aussehen; fehlen sie, gilt der grüne Filztisch ohne Kartenfarben. */
export const GAME_LOOK = {
  theme: 'string', // Farbwelt aus style.css: 'magie', 'himmel' oder 'filz'
  tone: 'function', // Kartenfarbe eines Werts, z. B. 'hit' oder 'low' ('' = neutral)
};

/** Liefert eine Liste von Fehlern; leer = Modul erfüllt die Schnittstelle. */
export function checkGameModule(game) {
  const problems = [];
  for (const [key, type] of Object.entries(GAME_INTERFACE)) {
    if (typeof game[key] !== type) problems.push(`${key} fehlt oder ist kein ${type}`);
  }
  for (const [key, type] of Object.entries(GAME_LOOK)) {
    if (game[key] !== undefined && typeof game[key] !== type) problems.push(`${key} ist kein ${type}`);
  }
  if (problems.length) return problems;
  if (!['highest', 'lowest'].includes(game.winner)) problems.push('winner muss "highest" oder "lowest" sein');
  if (!Array.isArray(game.options)) problems.push('options muss ein Array sein');
  if (!Array.isArray(game.steps) || game.steps.length === 0) problems.push('steps muss ein nicht-leeres Array sein');
  if (!Number.isInteger(game.minPlayers) || !Number.isInteger(game.maxPlayers) || game.minPlayers > game.maxPlayers) {
    problems.push('minPlayers/maxPlayers ungültig');
  }
  for (const opt of game.options || []) {
    if (typeof opt.id !== 'string' || typeof opt.label !== 'string' || !validOption(opt, resolve(opt.default, {}))
      || ![opt.when, opt.setup].every((f) => ['undefined', 'function'].includes(typeof f))) {
      problems.push('Einstellung braucht id, label und default (true/false, bei type "number" eine Zahl von min bis max)');
    }
  }
  const keys = (game.steps || []).flatMap((s) => [s.fields, s.extras].flatMap((list) => (Array.isArray(list) ? list : [])))
    .map((f) => f && f.key);
  for (const step of game.steps || []) {
    if (typeof step.id !== 'string' || !Array.isArray(step.fields) || step.fields.length === 0) {
      problems.push('Jeder Schritt braucht id und fields');
      continue;
    }
    for (const f of step.fields) {
      if (typeof f.key !== 'string' || !['number', 'player'].includes(f.type)) {
        problems.push(`Feld in Schritt ${step.id}: key und type ("number"/"player") nötig`);
      }
      if (f.quick !== undefined && !(Array.isArray(f.quick) && f.quick.every(Number.isInteger))) {
        problems.push(`Feld ${f.key}: quick muss eine Liste ganzer Zahlen sein`);
      }
    }
    if (step.extras !== undefined && !(Array.isArray(step.extras) && step.extras.every((x) => validExtra(x, keys)))) {
      problems.push(`Schritt ${step.id}: extras brauchen einen eigenen key, label, icon (Kleinbuchstaben) und when, mit choices auch hint`);
    }
  }
  return problems;
}

function validExtra(extra, keys) {
  if (extra === null || typeof extra !== 'object') return false;
  const { key, label, icon, hint, when, choices } = extra;
  const text = (v) => typeof v === 'string' && v !== '';
  return [key, label, icon].every(text) && /^[a-z]+$/.test(key + icon) && typeof when === 'function'
    && keys.filter((k) => k === key).length === 1
    && (choices === undefined || (typeof choices === 'function' && text(hint)));
}

/** Wert oder Funktion(ctx, data) auflösen – Module dürfen Texte/Grenzen dynamisch angeben. */
export function resolve(value, ctx, data) {
  return typeof value === 'function' ? value(ctx, data) : value;
}

/** Wer gibt / beginnt in Runde r (1-basiert)? Spieler 1 in Runde 1, dann reihum. */
export function dealerIndex(round, numPlayers) {
  return (round - 1) % numPlayers;
}

/** Eingabe-Reihenfolge: links vom Geber beginnend, Geber zuletzt. */
export function inputOrder(round, numPlayers) {
  const d = dealerIndex(round, numPlayers);
  return Array.from({ length: numPlayers }, (_, k) => (d + 1 + k) % numPlayers);
}

/** Erlaubte Spielerzahl als Text, z. B. „3–12“ oder „4“. */
export const playerRange = (game) => (game.minPlayers === game.maxPlayers
  ? `${game.minPlayers}` : `${game.minPlayers}–${game.maxPlayers}`);

/** Prüft die Spielerzahl gegen min/max des Spiels. Leerer Text = in Ordnung. */
export function checkPlayerCount(game, count) {
  if (count < game.minPlayers || count > game.maxPlayers) {
    return `${game.name} braucht ${playerRange(game)} Spieler.`;
  }
  return '';
}

/** Passt der Wert zu dieser Einstellung (Schalter oder Zahl)? */
function validOption(opt, value) {
  if (opt.type === 'number') return [value, opt.min, opt.max].every(Number.isInteger) && value >= opt.min && value <= opt.max;
  return typeof value === 'boolean';
}

/** Gespeicherte Einstellungen mit den Standardwerten des Spiels zusammenführen (default darf darauf aufbauen). */
export function gameOptions(game, stored) {
  const saved = stored || {};
  const result = {};
  for (const opt of game.options) {
    result[opt.id] = validOption(opt, saved[opt.id]) ? saved[opt.id] : resolve(opt.default, saved);
  }
  return result;
}

/** Kontext für eine Runde, wie ihn die Spielmodule bekommen. */
export function makeContext(game, players, options, round) {
  const numPlayers = players.length;
  return {
    round,
    numPlayers,
    players,
    options: gameOptions(game, options),
    dealer: dealerIndex(round, numPlayers),
    order: inputOrder(round, numPlayers),
  };
}

/** Leere Eingabe für eine Runde: Zahlenfelder pro Spieler, Spieler-Auswahl = null. */
export function emptyEntry(game, ctx) {
  const data = {};
  for (const step of game.steps) {
    for (const f of step.fields) {
      if (f.type === 'number') data[f.key] = new Array(ctx.numPlayers).fill(f.default ?? 0);
      else data[f.key] = null;
    }
  }
  return data;
}

/*
 * Zusatz-Knöpfe eines Schritts (step.extras), z. B. für Sonderkarten. Es gibt zwei Arten:
 *   mit choices  – Auswahl je Spieler, data[key] ist eine Liste
 *   ohne choices – an/aus für die ganze Runde, data[key] ist 1 oder 0
 * Der Eintrag in data entsteht erst, wenn der Knopf benutzt wird: Runden ohne Zusatz bleiben unverändert.
 */

/** Zusatz für die ganze Runde an- oder ausschalten. */
export function toggleExtra(extra, data) {
  data[extra.key] = data[extra.key] === 1 ? 0 : 1;
}

/** Auswahl für Spieler i eintragen. false = Wert steht nicht zur Wahl. */
export function setExtra(extra, data, i, value, ctx) {
  if (!extra.choices(data, i, ctx).some((o) => o && o.value === value)) return false;
  const old = Array.isArray(data[extra.key]) ? data[extra.key] : [];
  data[extra.key] = Array.from({ length: ctx.numPlayers }, (_, k) => (k === i ? value : old[k] ?? 0));
  return true;
}

/** Was Spieler i im Zusatz gewählt hat; 0 = nichts Besonderes. */
export function extraValue(extra, data, i, ctx) {
  const chosen = extra.choices(data, i, ctx).find((o) => o && o.active);
  return chosen ? chosen.value : 0;
}

/** Kommt der Zusatz in dieser Runde vor? */
export function extraUsed(extra, data, ctx) {
  return extra.choices ? ctx.order.some((i) => extraValue(extra, data, i, ctx) !== 0) : data[extra.key] === 1;
}

/** Punkte und Zwischenstände aller abgeschlossenen Runden. */
export function scoreRounds(game, players, rounds, options) {
  const running = new Array(players.length).fill(0);
  return rounds.map((data, idx) => {
    const ctx = makeContext(game, players, options, idx + 1);
    const scores = game.scoreRound(data, ctx);
    scores.forEach((s, i) => { running[i] += s; });
    return { scores, totals: running.slice() };
  });
}

export function currentTotals(game, players, rounds, options) {
  const all = scoreRounds(game, players, rounds, options);
  return all.length ? all[all.length - 1].totals : new Array(players.length).fill(0);
}

/** Rangliste nach Gewinnregel ('highest' oder 'lowest'); Gleichstand = gleicher Platz. */
export function ranking(totals, names, winner) {
  const dir = winner === 'lowest' ? 1 : -1;
  const list = totals.map((total, index) => ({ index, name: names[index], total }));
  list.sort((a, b) => dir * (a.total - b.total) || a.index - b.index);
  list.forEach((e, pos) => {
    e.place = pos > 0 && e.total === list[pos - 1].total ? list[pos - 1].place : pos + 1;
  });
  return list;
}

/** Indizes aller Gewinner (bei Gleichstand mehrere). */
export function winners(totals, winner) {
  const best = winner === 'lowest' ? Math.min(...totals) : Math.max(...totals);
  return totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
}

/** Ist das Spiel nach den abgeschlossenen Runden vorbei? */
export function gameOver(game, players, rounds, options) {
  return game.isGameOver({
    roundsPlayed: rounds.length,
    numPlayers: players.length,
    totals: currentTotals(game, players, rounds, options),
    options: gameOptions(game, options),
  });
}
