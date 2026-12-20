/*
 * Gespeicherte Daten (localStorage) mit Versionsnummer.
 * Reine Funktionen ohne Browser-Zugriff, damit sie mit node --test prüfbar sind.
 *
 * Versionen des Spielstands:
 *   1 – erste Version (Schlüssel "blocklos-v1", ohne Versionsfeld)
 *   2 – Versionsfeld, Kopie der Einstellungen eines eigenen Spiels (customConfig)
 */
import { parseCustomGames } from '../games/custom.js';

export const STATE_KEY = 'blocklos.state';
export const LEGACY_STATE_KEY = 'blocklos-v1';
export const CUSTOM_KEY = 'blocklos.customGames';
export const BACKUP_KEY = 'blocklos.state.backup'; // Sicherung eines Spielstands, der nicht geladen werden konnte
export const STATE_VERSION = 2;
export const CUSTOM_VERSION = 1;

const PHASES = ['setup', 'play', 'end'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Text aus localStorage sicher als JSON lesen (kaputt → null). */
export function parseJSON(text) {
  if (typeof text !== 'string') return null;
  try { return JSON.parse(text); } catch (e) { return null; }
}

/** Bringt einen gespeicherten Spielstand auf die aktuelle Version. Unbrauchbar → null. */
export function migrateState(raw) {
  if (!isObj(raw)) return null;
  let s = { ...raw };
  if (s.version === undefined) {
    // Version 1 → 2: Versionsfeld und customConfig ergänzen
    s = { ...s, version: 2, customConfig: null };
  }
  if (s.version !== STATE_VERSION) return null; // unbekannte (z. B. neuere) Version
  if (!PHASES.includes(s.phase)) return null;
  if (typeof s.gameId !== 'string') return null;
  if (!Array.isArray(s.players) || !s.players.every((p) => typeof p === 'string')) return null;
  if (!Array.isArray(s.rounds) || !s.rounds.every(isObj)) return null;
  if (!isObj(s.options)) s.options = {};
  if (s.entry !== null && s.entry !== undefined && !(isObj(s.entry) && Number.isInteger(s.entry.step) && isObj(s.entry.data))) {
    s.entry = null;
  }
  if (s.entry === undefined) s.entry = null;
  if (s.customConfig === undefined) s.customConfig = null;
  return s;
}

/** Eigene Spiele aus dem gespeicherten Objekt lesen; Ungültiges wird übersprungen. */
export function readCustomGames(raw) {
  if (!isObj(raw) || raw.version !== CUSTOM_VERSION) return [];
  return parseCustomGames(raw.games);
}

/** Eigene Spiele für localStorage verpacken. */
export function wrapCustomGames(configs) {
  return { version: CUSTOM_VERSION, games: configs };
}
