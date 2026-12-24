/*
 * Spielmodul: Wizard (Amigo)
 * 3–6 Spieler (7–12 als Hausregel), abgerundet(60 / Spielerzahl) Runden,
 * in Runde n hat jeder n Karten.
 */

const sum = (a) => a.reduce((x, y) => x + y, 0);

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const MAX_OFFICIAL_PLAYERS = 6;

/** Rundenzahl = abgerundet(60 / Spielerzahl) (3→20, 4→15, 6→10, 7→8, 10→6, 12→5). */
export function roundCount(numPlayers) {
  if (!Number.isInteger(numPlayers) || numPlayers < MIN_PLAYERS || numPlayers > MAX_PLAYERS) {
    throw new RangeError(`Wizard: Spielerzahl muss zwischen ${MIN_PLAYERS} und ${MAX_PLAYERS} liegen`);
  }
  return Math.floor(60 / numPlayers);
}

/** Ansage getroffen = 20 + 10 pro Stich; daneben = −10 pro Stich Abweichung. */
export function roundScore(bid, tricks) {
  for (const v of [bid, tricks]) {
    if (!Number.isInteger(v) || v < 0) throw new RangeError('Ansage und Stiche müssen ganze Zahlen ≥ 0 sein');
  }
  return bid === tricks ? 20 + 10 * tricks : -10 * Math.abs(bid - tricks);
}

/** Optionale Regel: Summe der Ansagen = Rundenzahl ist verboten. */
export function bidSumConflict(bids, round) {
  return sum(bids) === round;
}

function inRange(values, round) {
  return values.every((v) => Number.isInteger(v) && v >= 0 && v <= round);
}

const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

export default {
  id: 'wizard',
  name: 'Wizard',
  theme: 'magie',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  rotationLabel: 'Geber',
  winner: 'highest',
  manualEnd: false,

  options: [
    {
      id: 'sumRule',
      label: 'Ansagen-Summe begrenzen',
      description: 'Die Summe der Ansagen darf nicht der Rundenzahl entsprechen. Der letzte Ansager bekommt eine Warnung.',
      default: false,
    },
  ],

  totalRounds: (numPlayers) => roundCount(numPlayers),

  steps: [
    {
      id: 'bids',
      title: 'Ansagen',
      hint: (c) => `Jeder hat ${plural(c.round, 'Karte', 'Karten')}. Wie viele Stiche sagst du an?`,
      next: 'Weiter zu den Stichen',
      fields: [{ key: 'bids', type: 'number', label: 'Ansage', min: 0, max: (c) => c.round }],
    },
    {
      id: 'tricks',
      title: 'Stiche',
      hint: 'Wie viele Stiche hat jeder tatsächlich gemacht?',
      fields: [{ key: 'tricks', type: 'number', label: 'Stiche', min: 0, max: (c) => c.round }],
    },
  ],

  validate(stepId, data, ctx) {
    const r = ctx.round;
    if (stepId === 'bids') {
      const errors = inRange(data.bids, r) ? [] : [`Ansagen müssen zwischen 0 und ${r} liegen.`];
      const warnings = [];
      if (ctx.options.sumRule && bidSumConflict(data.bids, r)) {
        const last = ctx.order[ctx.order.length - 1];
        warnings.push({
          player: last,
          text: `Summe der Ansagen (${sum(data.bids)}) = Rundenzahl (${r}). ${ctx.players[last]} muss anders ansagen.`,
        });
      }
      return { errors, warnings, info: `Summe der Ansagen: ${sum(data.bids)} von ${r} Stichen` };
    }
    const total = sum(data.tricks);
    const diff = r - total;
    const errors = [];
    if (!inRange(data.tricks, r)) errors.push(`Stiche müssen zwischen 0 und ${r} liegen.`);
    if (diff > 0) errors.push(`Es ${diff === 1 ? 'fehlt' : 'fehlen'} noch ${plural(diff, 'Stich', 'Stiche')}.`);
    if (diff < 0) errors.push(`${plural(-diff, 'Stich', 'Stiche')} zu viel.`);
    return { errors, warnings: [], info: `Stiche: ${total} von ${r}` };
  },

  scoreRound(data) {
    return data.bids.map((bid, i) => roundScore(bid, data.tricks[i]));
  },

  isGameOver({ roundsPlayed, numPlayers }) {
    return roundsPlayed >= roundCount(numPlayers);
  },

  summary(data, i) {
    return `${data.bids[i]} | ${data.tricks[i]}`;
  },
  summaryHint: 'Links: Ansage | Stiche',

  /** Kartenfarbe: Ansage getroffen oder daneben (erst sinnvoll, wenn die Stiche feststehen). */
  tone(stepId, data, i) {
    if (stepId !== 'tricks') return '';
    return data.bids[i] === data.tricks[i] ? 'hit' : 'miss';
  },

  /** Hinweis auf dem Startbildschirm (blockiert nicht). */
  setupNote(numPlayers) {
    return numPlayers > MAX_OFFICIAL_PLAYERS ? 'Mehr als 6 Spieler ist eine Hausregel' : '';
  },

  /** Kleine Zusatzinfo unter dem Namen während der Eingabe. */
  playerNote(stepId, data, i) {
    if (stepId !== 'tricks') return '';
    const pts = roundScore(data.bids[i], data.tricks[i]);
    return `Ansage ${data.bids[i]} · ${pts > 0 ? '+' : pts < 0 ? '−' : ''}${Math.abs(pts)}`;
  },
};
