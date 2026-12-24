/*
 * Spiel-Baukasten: erzeugt aus einer Konfiguration (vom Nutzer in der App angelegt)
 * ein Spielmodul mit genau derselben Schnittstelle wie wizard.js und skyjo.js.
 *
 * Sicherheit: Die Konfiguration enthält nur Daten (Texte, Zahlen, feste Auswahlwerte).
 * Sie wird vollständig geprüft und nie als Code ausgeführt.
 */

export const CUSTOM_ID_PATTERN = /^custom-[a-z0-9]{4,32}$/;
export const NAME_MAX = 40;
export const PLAYERS_MIN = 1;
export const PLAYERS_MAX = 20;
export const QUICK_MAX = 4;
export const QUICK_LIMIT = 999;
export const POINTS_LIMIT = 9999;
export const BID_VALUE_LIMIT = 1000;
export const ROUNDS_MAX = 100;
export const CARDS_MAX = 1000;
export const LIMIT_MAX = 100000;
export const BID_MAX_FREE = 30; // max. Ansage, wenn die Kartenzahl pro Runde nicht bekannt ist

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

/** Neue, zufällige ID für ein eigenes Spiel. */
export function newCustomId() {
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `custom-${Date.now().toString(36)}${rand}`;
}

/**
 * Prüft eine Konfiguration. Ergebnis: Liste von { field, message }; leer = gültig.
 * field: general | name | players | scoring | rounds | end | winner
 */
export function validateConfig(cfg) {
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  if (!isObj(cfg)) {
    err('general', 'Ungültige Spiel-Konfiguration.');
    return errors;
  }

  if (typeof cfg.id !== 'string' || !CUSTOM_ID_PATTERN.test(cfg.id)) err('general', 'Ungültige Spiel-ID.');

  if (typeof cfg.name !== 'string' || cfg.name.trim() === '') err('name', 'Bitte einen Namen eingeben.');
  else if (cfg.name.trim().length > NAME_MAX) err('name', `Der Name darf höchstens ${NAME_MAX} Zeichen haben.`);

  const { minPlayers: lo, maxPlayers: hi } = cfg;
  if (!isInt(lo, PLAYERS_MIN, PLAYERS_MAX) || !isInt(hi, PLAYERS_MIN, PLAYERS_MAX)) {
    err('players', `Spieleranzahl muss zwischen ${PLAYERS_MIN} und ${PLAYERS_MAX} liegen.`);
  } else if (lo > hi) {
    err('players', 'Minimum darf nicht größer als Maximum sein.');
  }

  const s = cfg.scoring;
  if (!isObj(s) || !['points', 'bids'].includes(s.type)) {
    err('scoring', 'Bitte eine Wertungsart wählen.');
  } else if (s.type === 'points') {
    if (typeof s.allowNegative !== 'boolean') err('scoring', 'Schalter „Negative Punkte“ fehlt.');
    if (!Array.isArray(s.quickValues)) err('scoring', 'Schnell-Buttons fehlen.');
    else if (s.quickValues.length > QUICK_MAX) err('scoring', `Höchstens ${QUICK_MAX} Schnell-Buttons.`);
    else if (!s.quickValues.every((v) => isInt(v, -QUICK_LIMIT, QUICK_LIMIT) && v !== 0)) {
      err('scoring', `Schnell-Buttons brauchen einen Wert zwischen −${QUICK_LIMIT} und ${QUICK_LIMIT} (nicht 0).`);
    }
  } else {
    if (!isInt(s.base, -BID_VALUE_LIMIT, BID_VALUE_LIMIT)) err('scoring', 'Grundwert bei Treffer ist ungültig.');
    if (!isInt(s.perTrick, -BID_VALUE_LIMIT, BID_VALUE_LIMIT)) err('scoring', 'Punkte pro Stich sind ungültig.');
    if (!isInt(s.penalty, 0, BID_VALUE_LIMIT)) err('scoring', `Abzug pro Stich muss zwischen 0 und ${BID_VALUE_LIMIT} liegen.`);
  }

  const r = cfg.rounds;
  if (!isObj(r) || !['fixed', 'cards', 'unlimited'].includes(r.type)) {
    err('rounds', 'Bitte eine Rundenzahl wählen.');
  } else if (r.type === 'fixed' && !isInt(r.count, 1, ROUNDS_MAX)) {
    err('rounds', `Rundenzahl muss zwischen 1 und ${ROUNDS_MAX} liegen.`);
  } else if (r.type === 'cards') {
    if (!isInt(r.cards, 1, CARDS_MAX)) err('rounds', `Kartenanzahl muss zwischen 1 und ${CARDS_MAX} liegen.`);
    else if (isInt(hi, PLAYERS_MIN, PLAYERS_MAX) && r.cards < hi) {
      err('rounds', 'Kartenanzahl muss mindestens so groß wie die maximale Spieleranzahl sein.');
    }
  }

  const e = cfg.end;
  if (!isObj(e) || !['lastRound', 'limit', 'manual'].includes(e.type)) {
    err('end', 'Bitte ein Spielende wählen.');
  } else if (e.type === 'lastRound' && isObj(r) && r.type === 'unlimited') {
    err('end', '„Nach der letzten Runde“ geht nicht bei unbegrenzten Runden.');
  } else if (e.type === 'limit' && !isInt(e.limit, 1, LIMIT_MAX)) {
    err('end', `Punktegrenze muss zwischen 1 und ${LIMIT_MAX} liegen.`);
  }

  if (!['highest', 'lowest'].includes(cfg.winner)) err('winner', 'Bitte die Gewinnregel wählen.');
  return errors;
}

/** Saubere Kopie einer gültigen Konfiguration – nur bekannte Felder. */
export function normalizeConfig(cfg) {
  const s = cfg.scoring;
  const r = cfg.rounds;
  const e = cfg.end;
  return {
    id: cfg.id,
    name: cfg.name.trim(),
    minPlayers: cfg.minPlayers,
    maxPlayers: cfg.maxPlayers,
    scoring: s.type === 'points'
      ? { type: 'points', allowNegative: s.allowNegative, quickValues: s.quickValues.slice() }
      : { type: 'bids', base: s.base, perTrick: s.perTrick, penalty: s.penalty },
    rounds: r.type === 'fixed' ? { type: 'fixed', count: r.count }
      : r.type === 'cards' ? { type: 'cards', cards: r.cards } : { type: 'unlimited' },
    end: e.type === 'limit' ? { type: 'limit', limit: e.limit } : { type: e.type },
    winner: cfg.winner,
  };
}

/** Liest gespeicherte eigene Spiele; ungültige oder doppelte Einträge werden übersprungen. */
export function parseCustomGames(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    try {
      if (validateConfig(item).length === 0 && !seen.has(item.id)) {
        seen.add(item.id);
        result.push(normalizeConfig(item));
      }
    } catch (e) { /* kaputter Eintrag → überspringen */ }
  }
  return result;
}

/* ---------- Formular-Entwurf <-> Konfiguration ---------- */

/** Startwerte für das Formular „Eigenes Spiel“. */
export function defaultDraft() {
  return {
    name: '',
    minPlayers: 2,
    maxPlayers: 6,
    scoringType: 'points',
    allowNegative: false,
    quickValues: [],
    base: 20,
    perTrick: 10,
    penalty: 10,
    roundsType: 'unlimited',
    roundCount: 10,
    cards: 60,
    endType: 'manual',
    limit: 100,
    winner: 'highest',
  };
}

export function draftToConfig(d, id) {
  return {
    id,
    name: typeof d.name === 'string' ? d.name.trim() : '',
    minPlayers: d.minPlayers,
    maxPlayers: d.maxPlayers,
    scoring: d.scoringType === 'bids'
      ? { type: 'bids', base: d.base, perTrick: d.perTrick, penalty: d.penalty }
      : { type: 'points', allowNegative: d.allowNegative, quickValues: d.quickValues.slice() },
    rounds: d.roundsType === 'fixed' ? { type: 'fixed', count: d.roundCount }
      : d.roundsType === 'cards' ? { type: 'cards', cards: d.cards } : { type: 'unlimited' },
    end: d.endType === 'limit' ? { type: 'limit', limit: d.limit } : { type: d.endType },
    winner: d.winner,
  };
}

export function configToDraft(cfg) {
  const d = defaultDraft();
  d.name = cfg.name;
  d.minPlayers = cfg.minPlayers;
  d.maxPlayers = cfg.maxPlayers;
  d.scoringType = cfg.scoring.type;
  if (cfg.scoring.type === 'points') {
    d.allowNegative = cfg.scoring.allowNegative;
    d.quickValues = cfg.scoring.quickValues.slice();
  } else {
    d.base = cfg.scoring.base;
    d.perTrick = cfg.scoring.perTrick;
    d.penalty = cfg.scoring.penalty;
  }
  d.roundsType = cfg.rounds.type;
  if (cfg.rounds.type === 'fixed') d.roundCount = cfg.rounds.count;
  if (cfg.rounds.type === 'cards') d.cards = cfg.rounds.cards;
  d.endType = cfg.end.type;
  if (cfg.end.type === 'limit') d.limit = cfg.end.limit;
  d.winner = cfg.winner;
  return d;
}

/* ---------- Spielmodul erzeugen ---------- */

/** Erzeugt ein Spielmodul. Wirft einen Fehler, wenn die Konfiguration ungültig ist. */
export function createCustomGame(config) {
  const problems = validateConfig(config);
  if (problems.length) throw new Error(`Ungültiges eigenes Spiel: ${problems.map((p) => p.message).join(' ')}`);
  const cfg = normalizeConfig(config);
  const { scoring, rounds, end } = cfg;

  function totalRounds(numPlayers) {
    if (rounds.type === 'fixed') return rounds.count;
    if (rounds.type === 'cards') return Math.max(1, Math.floor(rounds.cards / numPlayers));
    return null;
  }

  // Bei „Kartenanzahl ÷ Spieler“ hat jeder in Runde n genau n Karten (wie bei Wizard).
  const cardsPerRound = rounds.type === 'cards';
  const bidMax = (c) => (cardsPerRound ? c.round : BID_MAX_FREE);

  function bidScore(bid, tricks) {
    return bid === tricks ? scoring.base + scoring.perTrick * tricks : -scoring.penalty * Math.abs(bid - tricks);
  }

  const pointsMin = scoring.allowNegative ? -POINTS_LIMIT : 0;

  const steps = scoring.type === 'points'
    ? [{
      id: 'points',
      title: 'Punkte',
      hint: scoring.allowNegative ? 'Punkte jedes Spielers eintragen (auch negativ).' : 'Punkte jedes Spielers eintragen.',
      fields: [{
        key: 'points', type: 'number', label: 'Punkte', min: pointsMin, max: POINTS_LIMIT,
        default: 0, bigStep: 10, quick: scoring.quickValues.slice(),
      }],
    }]
    : [
      {
        id: 'bids',
        title: 'Ansagen',
        hint: (c) => (cardsPerRound ? `Jeder hat ${plural(c.round, 'Karte', 'Karten')}. Wie viele Stiche sagst du an?` : 'Wie viele Stiche sagst du an?'),
        next: 'Weiter zum Ergebnis',
        fields: [{ key: 'bids', type: 'number', label: 'Ansage', min: 0, max: bidMax }],
      },
      {
        id: 'tricks',
        title: 'Ergebnis',
        hint: 'Wie viele Stiche hat jeder tatsächlich gemacht?',
        fields: [{ key: 'tricks', type: 'number', label: 'Stiche', min: 0, max: bidMax }],
      },
    ];

  function validate(stepId, data, c) {
    if (stepId === 'points') {
      const ok = data.points.every((v) => isInt(v, pointsMin, POINTS_LIMIT));
      const errors = ok ? [] : [scoring.allowNegative
        ? `Punkte müssen zwischen −${POINTS_LIMIT} und ${POINTS_LIMIT} liegen.`
        : 'Negative Punkte sind in diesem Spiel nicht erlaubt.'];
      return { errors, warnings: [], info: '' };
    }
    const values = stepId === 'bids' ? data.bids : data.tricks;
    const max = bidMax(c);
    const errors = values.every((v) => isInt(v, 0, max)) ? [] : [`Werte müssen zwischen 0 und ${max} liegen.`];
    if (stepId === 'bids') return { errors, warnings: [], info: `Summe der Ansagen: ${sum(data.bids)}` };
    const total = sum(data.tricks);
    if (cardsPerRound) {
      const diff = c.round - total;
      if (diff > 0) errors.push(`Es ${diff === 1 ? 'fehlt' : 'fehlen'} noch ${plural(diff, 'Stich', 'Stiche')}.`);
      if (diff < 0) errors.push(`${plural(-diff, 'Stich', 'Stiche')} zu viel.`);
      return { errors, warnings: [], info: `Stiche: ${total} von ${c.round}` };
    }
    return { errors, warnings: [], info: `Stiche gesamt: ${total}` };
  }

  return {
    id: cfg.id,
    name: cfg.name,
    theme: 'filz',
    minPlayers: cfg.minPlayers,
    maxPlayers: cfg.maxPlayers,
    rotationLabel: 'Geber',
    winner: cfg.winner,
    options: [],
    manualEnd: end.type === 'manual',
    totalRounds,
    steps,
    validate,

    scoreRound(data) {
      if (scoring.type === 'points') return data.points.slice();
      return data.bids.map((b, i) => bidScore(b, data.tricks[i]));
    },

    isGameOver({ roundsPlayed, numPlayers, totals }) {
      const total = totalRounds(numPlayers);
      if (total && roundsPlayed >= total) return true;
      if (end.type === 'limit') return totals.some((t) => t >= end.limit);
      return false;
    },

    summary(data, i) {
      if (scoring.type === 'points') return ''; // steht schon als Rundenpunkte in der Zelle
      return `${data.bids[i]} | ${data.tricks[i]}`;
    },
    summaryHint: scoring.type === 'points' ? '' : 'Links: Ansage | Stiche',

    /** Kartenfarbe: nur bei „Ansage & Ergebnis“ – getroffen oder daneben. */
    tone(stepId, data, i) {
      if (stepId !== 'tricks') return '';
      return data.bids[i] === data.tricks[i] ? 'hit' : 'miss';
    },

    playerNote(stepId, data, i) {
      if (stepId !== 'tricks') return '';
      const pts = bidScore(data.bids[i], data.tricks[i]);
      return `Ansage ${data.bids[i]} · ${pts > 0 ? '+' : pts < 0 ? '−' : ''}${Math.abs(pts)}`;
    },

    setupNote: () => '',
  };
}
