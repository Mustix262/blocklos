/*
 * Spielmodul: Wizard (Amigo)
 * 3–6 Spieler (7–12 als Hausregel), Rundenzahl = Karten im Stapel / Spielerzahl,
 * in Runde n hat jeder n Karten.
 */

const sum = (a) => a.reduce((x, y) => x + y, 0);
const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const MAX_OFFICIAL_PLAYERS = 6;

const CARDS = 60;

/** Karten, die für die Rundenzahl zählen: Sonderkarten nur, wenn so viele Runden wie möglich gespielt werden. */
const cardCount = (options) => CARDS + (options && options.maxRounds ? options.extraCards : 0);

/** Rundenzahl = abgerundet(Karten / Spielerzahl). 60 Karten: 3→20, 4→15, 5→12, 6→10; 69 Karten: 3→23, 4→17, 5→13, 6→11. */
export function roundCount(numPlayers, cards = CARDS) {
  if (!Number.isInteger(numPlayers) || numPlayers < MIN_PLAYERS || numPlayers > MAX_PLAYERS) {
    throw new RangeError(`Wizard: Spielerzahl muss zwischen ${MIN_PLAYERS} und ${MAX_PLAYERS} liegen`);
  }
  return Math.floor(cards / numPlayers);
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

/** Rundenzahl zur Wahl auf dem Startbildschirm. null, solange es nichts zu wählen gibt. */
function roundChoices(options, numPlayers) {
  if (numPlayers < MIN_PLAYERS || numPlayers > MAX_PLAYERS) return null;
  const normal = roundCount(numPlayers);
  const most = roundCount(numPlayers, CARDS + options.extraCards);
  return most === normal ? null : {
    title: 'Wie viele Runden?',
    choices: [
      { value: false, label: `${normal} Runden`, note: 'normal' },
      { value: true, label: `${most} Runden`, note: 'so viele wie möglich' },
    ],
    hint: `Für ${most} Runden müssen mindestens ${plural(most * numPlayers - CARDS, 'Sonderkarte', 'Sonderkarten')} im Stapel sein, egal welche.`,
  };
}

function inRange(values, round) {
  return values.every((v) => Number.isInteger(v) && v >= 0 && v <= round);
}

/* ---------- Sonderkarten der Jubiläumsausgaben (Schalter „specialCards“) ----------
 * Für den Punkteblock zählen nur zwei, beide haben einen Knopf bei den Stichen (extras):
 *   Wolke – wer ihren Stich gewinnt, ändert die eigene Ansage um eins nach oben oder unten
 *   Bombe – ihr Stich zählt für niemanden, in der Summe fehlt dann einer (data.bomb = 1)
 * Beide können ein zweites Mal drankommen, wenn die Hexe sie aus dem Stich zurückholt.
 */
const bombPlayed = (data) => data.bomb === 1;

/**
 * Änderung durch die Wolke: −1, 0 oder +1. data.cloud hat je Spieler einen Wert und fehlt, solange in der
 * Runde nichts geändert wurde. Was unter 0 oder über die Rundenzahl führen würde, zählt nicht.
 */
function cloudShift(data, i, round) {
  const shift = data.cloud ? data.cloud[i] : 0;
  return (shift === 1 || shift === -1) && inRange([data.bids[i] + shift], round) ? shift : 0;
}

/** Ansage, die am Ende gewertet wird. */
export function finalBid(data, i, round) {
  return data.bids[i] + cloudShift(data, i, round);
}

const changedBids = (data, round) => data.bids.filter((_, i) => cloudShift(data, i, round) !== 0).length;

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
    {
      id: 'specialCards',
      label: 'Sonderkarten Wolke und Bombe',
      description: 'Zwei Knöpfe bei den Stichen: „Wolke“ ändert eine Ansage um eins, mit „Bombe“ zählt ein Stich für niemanden.',
      default: false,
    },
    {
      id: 'maxRounds',
      label: 'So viele Runden wie möglich',
      description: 'Sonderkarten zählen als Karten mit, der Stapel reicht dann für mehr Runden.',
      default: (saved) => saved.specialCards === true, // früher hing beides an einem Schalter: Dabei bleibt es bis zur ersten Änderung
      setup: roundChoices,
    },
    {
      id: 'extraCards',
      type: 'number',
      label: 'Sonderkarten im Stapel',
      description: (options, numPlayers) => 'Zähle alle, die ihr mitspielt. '
        + (numPlayers >= MIN_PLAYERS && numPlayers <= MAX_PLAYERS
          ? `${cardCount(options)} Karten reichen bei ${numPlayers} Spielern für ${roundCount(numPlayers, cardCount(options))} Runden.`
          : 'Mehr Karten reichen für mehr Runden.'),
      default: 9, // so viele liegen der Jubiläumsausgabe zum 30. Geburtstag bei
      min: 0, // 0 = normale Rundenzahl, so steht es auch mit Sonderkarten in der Anleitung
      max: 20,
      when: (options) => options.maxRounds,
    },
  ],

  totalRounds: (numPlayers, options) => roundCount(numPlayers, cardCount(options)),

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
      hint: (c, data) => (bombPlayed(data) ? 'Bombe gespielt: Ein Stich zählt für niemanden.'
        : 'Wie viele Stiche hat jeder tatsächlich gemacht?'),
      fields: [{ key: 'tricks', type: 'number', label: 'Stiche', min: 0, max: (c) => c.round }],
      // Schalter später ausgeschaltet: Runden mit Sonderkarten müssen sich trotzdem berichtigen lassen (when).
      extras: [
        {
          key: 'cloud',
          label: 'Wolke',
          icon: 'cloud',
          when: (c, data) => c.options.specialCards || changedBids(data, c.round) > 0,
          hint: 'Stich mit der Wolke gewonnen? Dann die neue Ansage antippen.',
          choices(data, i, c) {
            const now = cloudShift(data, i, c.round);
            return [-1, 0, 1].map((shift) => {
              const bid = data.bids[i] + shift;
              return inRange([bid], c.round) ? { value: shift, label: `${bid}`, active: shift === now } : null;
            });
          },
        },
        {
          key: 'bomb',
          label: 'Bombe',
          icon: 'bomb',
          when: (c, data) => c.options.specialCards || bombPlayed(data),
        },
      ],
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
    const target = bombPlayed(data) ? r - 1 : r;
    const diff = target - total;
    const errors = [];
    const warnings = [];
    let info = `Stiche: ${total} von ${target}`;
    if (!inRange(data.tricks, r)) errors.push(`Stiche müssen zwischen 0 und ${r} liegen.`);
    if (diff > 0) {
      const missing = `Es ${diff === 1 ? 'fehlt' : 'fehlen'} noch ${plural(diff, 'Stich', 'Stiche')}.`;
      if (bombPlayed(data) && diff === 1) { // selten, aber möglich: Dann nicht sperren, sondern nachfragen
        info += `. ${missing}`;
        warnings.push({ onNext: true, text: 'Es fehlt 1 Stich. Das stimmt nur, wenn die Bombe zweimal gespielt wurde.' });
      } else {
        errors.push(missing);
      }
    }
    if (diff < 0) errors.push(`${plural(-diff, 'Stich', 'Stiche')} zu viel.`);
    if (changedBids(data, r) > 1) {
      warnings.push({ text: 'Mehrere Ansagen sind geändert. Das stimmt nur, wenn die Wolke mehrmals gespielt wurde.' });
    }
    return { errors, warnings, info };
  },

  scoreRound(data, ctx) {
    return data.bids.map((_, i) => roundScore(finalBid(data, i, ctx.round), data.tricks[i]));
  },

  isGameOver({ roundsPlayed, numPlayers, options }) {
    return roundsPlayed >= roundCount(numPlayers, cardCount(options));
  },

  summary(data, i, ctx) {
    return `${finalBid(data, i, ctx.round)} | ${data.tricks[i]}`;
  },
  summaryHint: 'Links: Ansage | Stiche',

  /** Kartenfarbe: Ansage getroffen oder daneben (erst sinnvoll, wenn die Stiche feststehen). */
  tone(stepId, data, i, ctx) {
    if (stepId !== 'tricks') return '';
    return finalBid(data, i, ctx.round) === data.tricks[i] ? 'hit' : 'miss';
  },

  /** Hinweis auf dem Startbildschirm (blockiert nicht). */
  setupNote(numPlayers) {
    return numPlayers > MAX_OFFICIAL_PLAYERS ? 'Mehr als 6 Spieler ist eine Hausregel' : '';
  },

  /** Kleine Zusatzinfo unter dem Namen während der Eingabe, nach der Wolke mit alter und neuer Ansage. */
  playerNote(stepId, data, i, ctx) {
    const bid = finalBid(data, i, ctx.round);
    const changed = bid !== data.bids[i];
    if (stepId !== 'tricks') return changed ? `nach der Wolke ${bid}` : ''; // noch einmal zurück zu den Ansagen
    const pts = roundScore(bid, data.tricks[i]);
    return `Ansage ${changed ? `${data.bids[i]}\u00a0→\u00a0` : ''}${bid} · ${pts > 0 ? '+' : pts < 0 ? '−' : ''}${Math.abs(pts)}`;
  },
};
