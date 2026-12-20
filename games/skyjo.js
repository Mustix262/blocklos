/*
 * Spielmodul: Skyjo
 * 2–8 Spieler. Pro Runde die Kartensumme jedes Spielers (Kartenwerte −2 bis 12).
 * Wer die Runde beendet und nicht allein die niedrigste Summe hat, bekommt eine
 * positive Summe verdoppelt. Spielende, sobald jemand 100 oder mehr Punkte hat.
 */

export const MIN_SUM = -24; // 12 Karten × −2
export const MAX_SUM = 144; // 12 Karten × 12
export const END_SCORE = 100;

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
      title: (c) => `Runde ${c.round}`,
      hint: 'Summe der Karten jedes Spielers eintragen (auch negativ möglich).',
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

  summary(data, i) {
    const s = data.sums[i];
    if (i !== data.ender) return String(s);
    const doubled = applyEnderRule(data.sums, data.ender)[i] !== s;
    return `⚑ ${s}${doubled ? ' ×2' : ''}`;
  },
  summaryHint: 'Kartensumme · ⚑ = hat beendet · ×2 = verdoppelt',

  setupNote: () => '',

  playerNote(stepId, data, i, ctx) {
    if (i !== data.ender || !validEnder(data.ender, ctx.numPlayers)) return '';
    const pts = applyEnderRule(data.sums, data.ender)[i];
    return pts !== data.sums[i] ? `hat beendet · wird verdoppelt → ${pts}` : 'hat beendet';
  },
};
