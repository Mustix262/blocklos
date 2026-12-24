/*
 * Spielmodul: Skyjo
 * 2–8 Spieler. Pro Runde die Kartensumme jedes Spielers (Kartenwerte −2 bis 12).
 * Wer die Runde beendet und nicht allein die niedrigste Summe hat, bekommt eine
 * positive Summe verdoppelt. Spielende, sobald jemand 100 oder mehr Punkte hat.
 */

export const MIN_SUM = -24; // 12 Karten × −2
export const MAX_SUM = 144; // 12 Karten × 12
export const END_SCORE = 100;

// Ab diesen Rundenpunkten wird die Karte gelb bzw. rot (nur Anzeige, keine Spielregel)
const MID_FROM = 15;
const HIGH_FROM = 30;

/** Rundenpunkte nach der Beender-Regel. */
export function applyEnderRule(sums, ender) {
  const scores = sums.slice();
  const own = sums[ender];
  const othersMin = Math.min(...sums.filter((_, i) => i !== ender));
  const aloneLowest = own < othersMin;
  if (!aloneLowest && own > 0) scores[ender] = own * 2;
  return scores;
}

function validEnder(ender, numPlayers) {
  return Number.isInteger(ender) && ender >= 0 && ender < numPlayers;
}

export default {
  id: 'skyjo',
  name: 'Skyjo',
  theme: 'himmel',
  minPlayers: 2,
  maxPlayers: 8,
  rotationLabel: 'Geber',
  winner: 'lowest',
  options: [],
  manualEnd: false,

  totalRounds: () => null, // offen – endet über isGameOver

  steps: [
    {
      id: 'sums',
      title: 'Kartensummen',
      hint: 'Summe der Karten jedes Spielers eintragen, auch Minuspunkte sind möglich.',
      fields: [
        { key: 'sums', type: 'number', label: 'Kartensumme', min: MIN_SUM, max: MAX_SUM, default: 0, bigStep: 10 },
        { key: 'ender', type: 'player', label: 'Wer hat die Runde beendet?' },
      ],
    },
  ],

  validate(stepId, data, ctx) {
    const errors = [];
    if (!data.sums.every((s) => Number.isInteger(s) && s >= MIN_SUM && s <= MAX_SUM)) {
      errors.push(`Summen müssen zwischen ${MIN_SUM} und ${MAX_SUM} liegen.`);
    }
    if (!validEnder(data.ender, ctx.numPlayers)) errors.push('Bitte auswählen, wer die Runde beendet hat.');
    return { errors, warnings: [], info: '' };
  },

  scoreRound(data) {
    return applyEnderRule(data.sums, data.ender);
  },

  isGameOver({ totals }) {
    return totals.some((t) => t >= END_SCORE);
  },

  /** Nur beim Beender: Die Summe der anderen steht schon als Rundenpunkte in der Zelle. */
  summary(data, i) {
    if (i !== data.ender) return '';
    const s = data.sums[i];
    return applyEnderRule(data.sums, data.ender)[i] !== s ? `${s} ×2` : 'Ende';
  },
  summaryHint: 'Ende = hat die Runde beendet, ×2 = dabei verdoppelt',

  /** Kartenfarbe wie eine Ampel nach Höhe der Rundenpunkte: je grüner, desto besser (0 bleibt weiß). */
  tone(stepId, data, i, ctx) {
    const pts = validEnder(data.ender, ctx.numPlayers) ? applyEnderRule(data.sums, data.ender)[i] : data.sums[i];
    if (pts === 0) return '';
    if (pts < 0) return 'minus';
    if (pts < MID_FROM) return 'low';
    return pts < HIGH_FROM ? 'mid' : 'high';
  },

  setupNote: () => '',

  playerNote(stepId, data, i, ctx) {
    if (i !== data.ender || !validEnder(data.ender, ctx.numPlayers)) return '';
    const pts = applyEnderRule(data.sums, data.ender)[i];
    return pts !== data.sums[i] ? `hat beendet · wird verdoppelt → ${pts}` : 'hat beendet';
  },
};
