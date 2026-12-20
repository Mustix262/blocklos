/*
 * Registry aller Spiele. Ein neues Spiel: Datei in games/ anlegen,
 * hier importieren und in die Liste eintragen (siehe docs/NEUES-SPIEL.md).
 */
import wizard from './wizard.js';
import skyjo from './skyjo.js';

export const games = [wizard, skyjo];

export function getGame(id) {
  return games.find((g) => g.id === id) || null;
}
