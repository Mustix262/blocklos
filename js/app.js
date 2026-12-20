/*
 * Oberfläche des Kerns. Kennt keine Spielregeln – alles kommt aus dem Spielmodul.
 *
 * Sicherheit: HTML-Vorlagen enthalten nur feste Texte. Alles, was von Nutzern stammt
 * (Spieler- und Spielnamen) oder aus einem Modul kommt, wird über t() als Platzhalter
 * eingefügt und nach dem Einsetzen per textContent befüllt – nie als HTML.
 */
import { games, getGame } from '../games/index.js';
import {
  createCustomGame, validateConfig, defaultDraft, draftToConfig, configToDraft, newCustomId,
  NAME_MAX, PLAYERS_MIN, PLAYERS_MAX, QUICK_MAX, QUICK_LIMIT, BID_VALUE_LIMIT, ROUNDS_MAX, CARDS_MAX, LIMIT_MAX,
} from '../games/custom.js';
import * as core from './core.js';
import * as store from './storage.js';

const app = document.getElementById('app');
const settingsDialog = document.getElementById('settings');
const settingsBody = document.getElementById('settings-body');

/* ---------- Sicheres Einsetzen von Texten ---------- */

let pendingTexts = [];

/** Platzhalter für einen Text; der Text wird später per textContent gesetzt. */
function t(value) {
  pendingTexts.push(String(value));
  return `<span data-t="${pendingTexts.length - 1}"></span>`;
}

/** Vorlage einsetzen und alle Platzhalter per textContent befüllen. */
function mount(el, template) {
  const texts = pendingTexts;
  pendingTexts = [];
  el.innerHTML = template;
  for (const span of el.querySelectorAll('[data-t]')) {
    span.textContent = texts[Number(span.dataset.t)] ?? '';
    span.removeAttribute('data-t');
  }
}

const num = (v) => (v < 0 ? '−' + Math.abs(v) : String(v));

/** Eigenes SVG-Icon aus dem Symbol-Satz in index.html (nur feste Namen). */
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

/* ---------- Gespeicherte Daten ---------- */

function readStorage(key) {
  try { return store.parseJSON(localStorage.getItem(key)); } catch (e) { return null; }
}

/** Rohdaten eines nicht ladbaren Spielstands sichern, bevor neu begonnen wird. */
function backupState() {
  try {
    const raw = localStorage.getItem(store.STATE_KEY) ?? localStorage.getItem(store.LEGACY_STATE_KEY);
    if (raw) localStorage.setItem(store.BACKUP_KEY, raw);
  } catch (e) { /* Speicher nicht verfügbar */ }
}

function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

let customGames = store.readCustomGames(readStorage(store.CUSTOM_KEY));

function saveCustomGames() {
  writeStorage(store.CUSTOM_KEY, store.wrapCustomGames(customGames));
}

const gameCache = new Map();

/** Spielmodul aus einer Baukasten-Konfiguration (zwischengespeichert). */
function gameFromConfig(cfg) {
  const key = JSON.stringify(cfg);
  if (!gameCache.has(key)) gameCache.set(key, createCustomGame(cfg));
  return gameCache.get(key);
}

function defaultState(prev) {
  return {
    version: store.STATE_VERSION,
    phase: 'setup', // setup | play | end
    gameId: prev ? prev.gameId : games[0].id,
    players: prev ? prev.players.slice() : ['', '', ''],
    options: prev ? prev.options : {}, // { [gameId]: { [optionId]: bool } }
    rounds: [], // [data, data, …] – Eingaben je abgeschlossener Runde
    entry: null, // { step: Index, data }
    customConfig: null, // Kopie der Einstellungen eines eigenen Spiels für das laufende Spiel
  };
}

/** Spielstand laden; alte Version 1 wird übernommen, Unbrauchbares verworfen. */
function load() {
  let raw = readStorage(store.STATE_KEY);
  if (!raw) raw = readStorage(store.LEGACY_STATE_KEY);
  const s = store.migrateState(raw);
  if (!s) {
    if (raw) backupState();
    return defaultState();
  }
  if (s.phase === 'setup') return s;
  if (s.customConfig) {
    if (validateConfig(s.customConfig).length || s.customConfig.id !== s.gameId) {
      backupState();
      return defaultState();
    }
    return s;
  }
  if (getGame(s.gameId)) return s;
  backupState();
  return defaultState();
}

let state = load();
let builder = null; // { editingId, draft } während das Formular „Eigenes Spiel“ offen ist

// Der alte Schlüssel (Version 1) wird nicht gelöscht – er bleibt als Reserve liegen.
function save() {
  writeStorage(store.STATE_KEY, state);
}

function findCustom(id) {
  return customGames.find((c) => c.id === id) || null;
}

function game() {
  if (state.phase !== 'setup' && state.customConfig) return gameFromConfig(state.customConfig);
  const builtin = getGame(state.gameId);
  if (builtin) return builtin;
  const cfg = findCustom(state.gameId);
  if (cfg) return gameFromConfig(cfg);
  state.gameId = games[0].id;
  return games[0];
}

const roundNo = () => state.rounds.length + 1;
const opts = () => state.options[state.gameId];
const ctx = (round = roundNo()) => core.makeContext(game(), state.players, opts(), round);

function newEntry() {
  return { step: 0, data: core.emptyEntry(game(), ctx()) };
}

/* ---------- Darstellung ---------- */

/*
 * WERBUNG-PLATZHALTER: leerer Container für ein späteres Werbebanner.
 * Nur auf Startseite und Spielende-Ansicht – nie während der Eingabe.
 * Solange er leer ist, wird er nicht angezeigt (CSS .ad-slot:empty).
 */
function adSlot(name) {
  return `<aside class="ad-slot" data-ad-slot="${name}" aria-label="Werbefläche (Platzhalter)"></aside>`;
}

function render() {
  save();
  pendingTexts = [];
  if (builder) renderBuilder();
  else if (state.phase === 'setup') renderSetup();
  else if (state.phase === 'end') renderEnd();
  else renderPlay();
}

/** title und sub sind fertige Vorlagen-Teile (Nutzertexte darin bereits über t()). */
function topbar(title, sub, withSettings = true) {
  return `
    <header class="topbar">
      <div>
        <h1>${title}</h1>
        ${sub ? `<p class="sub">${sub}</p>` : ''}
      </div>
      ${withSettings ? `<button class="btn icon" data-action="settings" aria-label="Einstellungen">${icon('settings')}</button>` : ''}
    </header>`;
}

function setupProblem() {
  const names = state.players.map((p) => p.trim());
  const countProblem = core.checkPlayerCount(game(), names.length);
  if (countProblem) return countProblem;
  if (names.some((p) => !p)) return 'Bitte alle Namen eintragen.';
  const lower = names.map((p) => p.toLowerCase());
  if (new Set(lower).size !== lower.length) return 'Jeder Name darf nur einmal vorkommen.';
  return '';
}

function renderSetup() {
  const g = game();
  const count = state.players.length;
  const choice = (x, label) => `
    <button class="btn choice ${x.id === g.id ? 'selected' : ''}" data-action="pick-game" data-id="${x.id}">
      <small>${label}</small><strong>${t(x.name)}</strong><small>${x.minPlayers}–${x.maxPlayers} Spieler</small>
    </button>`;
  const gameButtons = games.map((x) => choice(x, 'Punkteblock für')).join('')
    + customGames.map((c) => choice(gameFromConfig(c), 'Eigenes Spiel')).join('');
  const selectedCustom = findCustom(g.id);
  const rows = state.players.map((_, i) => `
    <li class="setup-row">
      <span class="seat">${i + 1}</span>
      <input type="text" class="name-input" data-i="${i}"
             placeholder="Spieler ${i + 1}" maxlength="16" autocomplete="off" enterkeyhint="next">
      <button class="btn icon" data-action="up" data-i="${i}" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
      <button class="btn icon" data-action="down" data-i="${i}" aria-label="Nach unten" ${i === count - 1 ? 'disabled' : ''}>${icon('down')}</button>
      <button class="btn icon danger" data-action="remove" data-i="${i}" aria-label="Entfernen" ${count <= 1 ? 'disabled' : ''}>${icon('x')}</button>
    </li>`).join('');
  const countOk = !core.checkPlayerCount(g, count);
  const total = countOk ? g.totalRounds(count) : null;
  const note = countOk ? g.setupNote(count) : '';

  mount(app, `
    ${topbar('Blocklos', 'Dein digitaler Punkteblock – nie wieder Zettel suchen')}
    <section class="card">
      <h2>Spiel wählen</h2>
      <div class="choices">${gameButtons}</div>
      ${selectedCustom ? `
        <div class="btn-row">
          <button class="btn grow" data-action="custom-edit">${icon('pencil')}Bearbeiten</button>
          <button class="btn grow danger" data-action="custom-delete">${icon('trash')}Löschen</button>
        </div>` : ''}
      <button class="btn wide" data-action="custom-new">${icon('plus')}Eigenes Spiel erstellen</button>
    </section>
    <section class="card">
      <h2>Spieler</h2>
      <p class="hint">In Sitzreihenfolge eintragen. Spieler 1 ist in Runde 1 ${t(g.rotationLabel)}, danach reihum.</p>
      <ol class="setup-list">${rows}</ol>
      <button class="btn wide" data-action="add" ${count >= g.maxPlayers ? 'disabled' : ''}>${icon('plus')}Spieler hinzufügen</button>
      <p class="hint center">${count} Spieler${total ? ` → <strong>${total} Runden</strong>` : ''}</p>
      ${note ? `<p class="warning">${icon('alert')}<span>${t(note)}</span></p>` : ''}
      <p class="error center" id="setup-error"></p>
      <button class="btn primary wide big" data-action="start" id="start-btn">${t(g.name)} starten</button>
    </section>
    ${adSlot('start')}`);
  for (const input of app.querySelectorAll('.name-input[data-i]')) {
    input.value = state.players[Number(input.dataset.i)];
  }
  updateSetupState();
}

function updateSetupState() {
  const problem = setupProblem();
  const err = document.getElementById('setup-error');
  const btn = document.getElementById('start-btn');
  if (err) err.textContent = problem;
  if (btn) btn.disabled = !!problem;
}

function renderRanking() {
  const g = game();
  const totals = core.currentTotals(g, state.players, state.rounds, opts());
  const list = core.ranking(totals, state.players, g.winner);
  return `<ol class="ranking">${list.map((e) => `
    <li class="${e.place === 1 ? 'lead' : ''}">
      <span class="place">${e.place}.</span>
      <span class="rname">${t(e.name)}</span>
      <span class="rtotal">${num(e.total)}</span>
    </li>`).join('')}</ol>`;
}

function stepButton(attrs, delta, disabled, label) {
  const text = `${delta < 0 ? '−' : '+'}${Math.abs(delta) > 1 ? Math.abs(delta) : ''}`;
  return `<button class="btn step ${Math.abs(delta) > 1 ? 'big-step' : ''}" ${attrs}
    data-delta="${delta}" ${disabled ? 'disabled' : ''} aria-label="${label}">${text}</button>`;
}

function stepper(field, i, value, c) {
  const min = core.resolve(field.min ?? 0, c);
  const max = core.resolve(field.max ?? Infinity, c);
  const big = field.bigStep;
  const attrs = `data-action="change" data-key="${field.key}" data-i="${i}"`;
  const b = (delta, label) => stepButton(attrs, delta, delta < 0 ? value + delta < min : value + delta > max, label);
  const quick = (field.quick || []).map((q) => {
    const off = value + q < min || value + q > max;
    return `<button class="btn step big-step" ${attrs} data-delta="${q}" ${off ? 'disabled' : ''}
      aria-label="${q} Punkte">${q > 0 ? '+' : '−'}${Math.abs(q)}</button>`;
  }).join('');
  return `
    <div class="stepper">
      ${big ? b(-big, `${big} weniger`) : ''}
      ${b(-1, 'weniger')}
      <span class="value">${num(value)}</span>
      ${b(1, 'mehr')}
      ${big ? b(big, `${big} mehr`) : ''}
    </div>
    ${quick ? `<div class="stepper quick">${quick}</div>` : ''}`;
}

function renderEntry() {
  const g = game();
  const c = ctx();
  const e = state.entry;
  const step = g.steps[e.step];
  const v = g.validate(step.id, e.data, c) || {};
  const errors = v.errors || [];
  const warnings = v.warnings || [];
  const numberFields = step.fields.filter((f) => f.type === 'number');
  const playerFields = step.fields.filter((f) => f.type === 'player');

  let rows = '';
  if (numberFields.length) {
    rows = c.order.map((i) => {
      const note = g.playerNote(step.id, e.data, i, c);
      const pw = warnings.filter((w) => w.player === i);
      const steppers = numberFields.map((f) => `
        <div class="field">
          ${numberFields.length > 1 ? `<span class="flabel">${t(f.label)}</span>` : ''}
          ${stepper(f, i, e.data[f.key][i], c)}
        </div>`).join('');
      return `
        <li class="entry-row ${pw.length ? 'warn' : ''} ${rowClass(numberFields)}">
          <div class="who">
            <span class="pname">${t(c.players[i])}</span>
            ${i === c.dealer ? `<span class="badge">${t(g.rotationLabel)}</span>` : ''}
            ${note ? `<span class="note">${t(note)}</span>` : ''}
          </div>
          ${steppers}
        </li>
        ${pw.map((w) => `<li class="warning">${icon('alert')}<span>${t(w.text)}</span></li>`).join('')}`;
    }).join('');
  }

  const pickers = playerFields.map((f) => `
    <div class="picker">
      <p class="flabel">${t(f.label)}</p>
      <div class="choices">${c.order.map((i) => `
        <button class="btn choice ${e.data[f.key] === i ? 'selected' : ''}" data-action="pick-player" data-key="${f.key}" data-i="${i}">${t(c.players[i])}</button>`).join('')}
      </div>
    </div>`).join('');

  const generalWarnings = warnings.filter((w) => w.player === undefined || w.player === null)
    .map((w) => `<p class="warning">${icon('alert')}<span>${t(w.text)}</span></p>`).join('');
  const last = e.step === g.steps.length - 1;
  const ok = errors.length === 0;
  const status = [v.info, errors[0]].filter(Boolean).join(' – ');

  return `
    <section class="card">
      <h2>${t(core.resolve(step.title, c) || `Runde ${c.round}`)}</h2>
      ${step.hint ? `<p class="hint">${t(core.resolve(step.hint, c))}</p>` : ''}
      ${rows ? `<ol class="entry-list">${rows}</ol>` : ''}
      ${pickers}
      ${generalWarnings}
      ${status ? `<p class="sumline ${ok ? 'ok' : 'bad'}">${t(status)}</p>` : ''}
      <div class="btn-row">
        ${e.step > 0 ? `<button class="btn" data-action="step-back">${icon('back')}Zurück</button>` : ''}
        <button class="btn primary big grow" data-action="step-next" ${ok ? '' : 'disabled'}>
          ${last ? 'Runde abschließen' : t(step.next || 'Weiter')}
        </button>
      </div>
    </section>`;
}

// Zeilen mit großen Steppern (z. B. ±10) brechen um, damit sie aufs Handy passen.
function rowClass(numberFields) {
  return numberFields.some((x) => x.bigStep || (x.quick && x.quick.length)) || numberFields.length > 1 ? 'wide-row' : '';
}

function renderTable() {
  const g = game();
  const computed = core.scoreRounds(g, state.players, state.rounds, opts());
  const current = state.phase === 'play' ? roundNo() : 0;
  const fixed = g.totalRounds(state.players.length);
  const rowsCount = fixed || state.rounds.length + (state.phase === 'play' ? 1 : 0);
  const head = state.players.map((p) => `<th>${t(p)}</th>`).join('');
  let body = '';
  for (let r = 1; r <= rowsCount; r++) {
    const data = state.rounds[r - 1];
    const dealer = core.dealerIndex(r, state.players.length);
    const cells = state.players.map((_, i) => {
      const mark = i === dealer ? '<span class="g">G</span>' : '';
      if (!data) return `<td class="empty">${mark}</td>`;
      const s = computed[r - 1].scores[i];
      return `<td>${mark}
        <span class="at">${t(g.summary(data, i, ctx(r)))}</span>
        <span class="pts ${s >= 0 ? 'pos' : 'neg'}">${s > 0 ? '+' : ''}${num(s)}</span>
        <span class="tot">${num(computed[r - 1].totals[i])}</span></td>`;
    }).join('');
    body += `<tr class="${r === current ? 'current' : ''}"><th>${r}</th>${cells}</tr>`;
  }
  return `
    <section class="card table-card">
      <h2>Block</h2>
      <p class="hint">Je Zelle: ${t(g.summaryHint)}, Rundenpunkte, Gesamtstand. G = ${t(g.rotationLabel)}.</p>
      <div class="table-wrap">
        <table class="block">
          <thead><tr><th>Rd.</th>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>`;
}

function renderActions() {
  const g = game();
  const has = state.rounds.length > 0;
  const manual = state.phase === 'play' && g.manualEnd;
  return `
    <section class="card actions">
      ${manual ? `<button class="btn wide" data-action="end-game" ${has ? '' : 'disabled'}>${icon('flag')}Spiel beenden</button>` : ''}
      <button class="btn wide" data-action="edit-last" ${has ? '' : 'disabled'}>${icon('pencil')}Letzte Runde bearbeiten</button>
      <button class="btn wide" data-action="undo-last" ${has ? '' : 'disabled'}>${icon('undo')}Letzte Runde rückgängig</button>
      <button class="btn wide danger" data-action="new-game">Neues Spiel</button>
    </section>`;
}

function renderPlay() {
  const g = game();
  if (!state.entry) state.entry = newEntry();
  const c = ctx();
  const total = g.totalRounds(c.numPlayers);
  mount(app, `
    <div class="sticky">
      ${topbar(`${t(g.name)} · Runde ${c.round}${total ? ` / ${total}` : ''}`,
        `${t(g.rotationLabel)}: <strong>${t(c.players[c.dealer])}</strong>`)}
      ${renderRanking()}
    </div>
    ${renderEntry()}
    ${renderTable()}
    ${renderActions()}`);
}

function renderEnd() {
  const g = game();
  const totals = core.currentTotals(g, state.players, state.rounds, opts());
  const win = core.winners(totals, g.winner);
  mount(app, `
    <div class="sticky">${topbar(`${t(g.name)} · Spielende`)}</div>
    <section class="card winner">
      <p>${win.length > 1 ? 'Gewinner (Gleichstand)' : 'Gewinner'}</p>
      <h2>${win.map((i) => t(state.players[i])).join(' &amp; ')}</h2>
      <p class="big-points">${num(totals[win[0]])} Punkte</p>
    </section>
    <section class="card final">
      <h2>Endstand</h2>
      ${renderRanking()}
    </section>
    ${adSlot('spielende')}
    ${renderTable()}
    ${renderActions()}`);
}

function renderSettings() {
  const g = game();
  const o = core.gameOptions(g, opts());
  pendingTexts = [];
  mount(settingsBody, g.options.length
    ? g.options.map((opt, idx) => `
      <label class="switch-row">
        <span><strong>${t(opt.label)}</strong>${opt.description ? `<br><small>${t(opt.description)}</small>` : ''}</span>
        <input type="checkbox" class="switch" data-option-index="${idx}" ${o[opt.id] ? 'checked' : ''}>
      </label>`).join('')
    : `<p class="hint">Für ${t(g.name)} gibt es keine zusätzlichen Regeln.</p>`);
}

/* ---------- Baukasten: eigenes Spiel erstellen / bearbeiten ---------- */

const BUILDER_RANGES = {
  minPlayers: [PLAYERS_MIN, PLAYERS_MAX],
  maxPlayers: [PLAYERS_MIN, PLAYERS_MAX],
  quickValues: [-QUICK_LIMIT, QUICK_LIMIT],
  base: [-BID_VALUE_LIMIT, BID_VALUE_LIMIT],
  perTrick: [-BID_VALUE_LIMIT, BID_VALUE_LIMIT],
  penalty: [0, BID_VALUE_LIMIT],
  roundCount: [1, ROUNDS_MAX],
  cards: [1, CARDS_MAX],
  limit: [1, LIMIT_MAX],
};
const BUILDER_CHOICES = {
  scoringType: ['points', 'bids'],
  roundsType: ['fixed', 'cards', 'unlimited'],
  endType: ['lastRound', 'limit', 'manual'],
  winner: ['highest', 'lowest'],
};

function builderStepper(key, value, big = 0, i = '') {
  const [min, max] = BUILDER_RANGES[key];
  const attrs = `data-action="b-change" data-key="${key}" data-i="${i}"`;
  const b = (delta, label) => stepButton(attrs, delta, delta < 0 ? value + delta < min : value + delta > max, label);
  return `
    <div class="stepper">
      ${big ? b(-big, `${big} weniger`) : ''}
      ${b(-1, 'weniger')}
      <span class="value">${num(value)}</span>
      ${b(1, 'mehr')}
      ${big ? b(big, `${big} mehr`) : ''}
    </div>`;
}

function builderRow(label, key, big = 0) {
  return `
    <div class="entry-row ${big ? 'wide-row' : ''}">
      <div class="who"><span class="pname">${label}</span></div>
      <div class="field">${builderStepper(key, builder.draft[key], big)}</div>
    </div>`;
}

function segment(key, options) {
  const d = builder.draft;
  return `<div class="choices">${options.map(([value, label]) => `
    <button class="btn choice ${d[key] === value ? 'selected' : ''}" data-action="b-set" data-key="${key}" data-value="${value}">${label}</button>`).join('')}
  </div>`;
}

function renderBuilder() {
  const d = builder.draft;
  const scoringPart = d.scoringType === 'points'
    ? `
      <label class="switch-row">
        <span><strong>Negative Punkte erlaubt</strong></span>
        <input type="checkbox" class="switch" id="b-neg" ${d.allowNegative ? 'checked' : ''}>
      </label>
      <p class="flabel">Schnell-Buttons (optional, höchstens ${QUICK_MAX})</p>
      ${d.quickValues.map((v, i) => `
        <div class="entry-row wide-row">
          <div class="who"><span class="pname">Button ${i + 1}</span></div>
          <div class="field">${builderStepper('quickValues', v, 10, i)}</div>
          <button class="btn wide danger" data-action="b-quick-remove" data-i="${i}">${icon('x')}Button ${i + 1} entfernen</button>
        </div>`).join('')}
      <button class="btn wide" data-action="b-quick-add" ${d.quickValues.length >= QUICK_MAX ? 'disabled' : ''}>${icon('plus')}Schnell-Button</button>`
    : `
      ${builderRow('Grundwert bei Treffer', 'base', 10)}
      ${builderRow('Punkte pro Stich bei Treffer', 'perTrick', 10)}
      ${builderRow('Abzug pro Stich Abweichung', 'penalty', 10)}`;

  const roundsPart = d.roundsType === 'fixed' ? builderRow('Anzahl Runden', 'roundCount', 10)
    : d.roundsType === 'cards' ? `${builderRow('Kartenanzahl', 'cards', 10)}
      <p class="hint">Runden = Kartenanzahl ÷ Spieler (abgerundet). In Runde n hat jeder n Karten.</p>` : '';

  mount(app, `
    ${topbar(builder.editingId ? 'Eigenes Spiel bearbeiten' : 'Eigenes Spiel erstellen', '', false)}
    <section class="card">
      <h2>Name</h2>
      <input type="text" id="b-name" class="name-input" maxlength="${NAME_MAX}"
             placeholder="z. B. Unser Familienspiel" autocomplete="off" enterkeyhint="done">
      <p class="error" data-err="name"></p>
    </section>
    <section class="card">
      <h2>Spieleranzahl</h2>
      ${builderRow('Minimum', 'minPlayers')}
      ${builderRow('Maximum', 'maxPlayers')}
      <p class="error" data-err="players"></p>
    </section>
    <section class="card">
      <h2>Wertungsart</h2>
      ${segment('scoringType', [['points', 'Punkte eintragen'], ['bids', 'Ansage &amp; Ergebnis']])}
      ${scoringPart}
      <p class="error" data-err="scoring"></p>
    </section>
    <section class="card">
      <h2>Rundenzahl</h2>
      ${segment('roundsType', [['fixed', 'Feste Anzahl'], ['cards', 'Karten ÷ Spieler'], ['unlimited', 'Unbegrenzt']])}
      ${roundsPart}
      <p class="error" data-err="rounds"></p>
    </section>
    <section class="card">
      <h2>Spielende</h2>
      ${segment('endType', [['lastRound', 'Nach der letzten Runde'], ['limit', 'Punktegrenze erreicht'], ['manual', 'Manuell per Button']])}
      ${d.endType === 'limit' ? builderRow('Punktegrenze', 'limit', 10) : ''}
      <p class="error" data-err="end"></p>
    </section>
    <section class="card">
      <h2>Gewinner</h2>
      ${segment('winner', [['highest', 'Höchste Punktzahl'], ['lowest', 'Niedrigste Punktzahl']])}
      <p class="error" data-err="winner"></p>
    </section>
    <section class="card">
      <p class="error center" data-err="general"></p>
      <div class="btn-row">
        <button class="btn" data-action="b-cancel">Abbrechen</button>
        <button class="btn primary big grow" data-action="b-save" id="b-save">Speichern</button>
      </div>
    </section>`);
  app.querySelector('#b-name').value = d.name;
  updateBuilderErrors();
}

function builderErrors() {
  return validateConfig(draftToConfig(builder.draft, builder.editingId || 'custom-entwurf0'));
}

/** Fehler direkt im Formular anzeigen und Speichern sperren. */
function updateBuilderErrors() {
  const errors = builderErrors();
  for (const el of app.querySelectorAll('[data-err]')) {
    el.textContent = errors.filter((e) => e.field === el.dataset.err).map((e) => e.message).join(' ');
  }
  const btn = document.getElementById('b-save');
  if (btn) btn.disabled = errors.length > 0;
}

/* ---------- Aktionen ---------- */

function toTop() { window.scrollTo({ top: 0 }); }

const actions = {
  settings() {
    renderSettings();
    settingsDialog.showModal();
  },

  'pick-game'(btn) {
    const id = btn.dataset.id;
    if (getGame(id) || findCustom(id)) state.gameId = id;
    render();
  },
  add() {
    state.players.push('');
    render();
  },
  remove(btn) {
    if (state.players.length > 1) state.players.splice(Number(btn.dataset.i), 1);
    render();
  },
  up(btn) { swap(Number(btn.dataset.i), -1); },
  down(btn) { swap(Number(btn.dataset.i), 1); },

  start() {
    if (setupProblem()) return;
    const custom = findCustom(state.gameId);
    state.players = state.players.map((p) => p.trim());
    state.options[state.gameId] = core.gameOptions(game(), opts());
    // Kopie der Einstellungen: spätere Änderungen an der Vorlage ändern dieses Spiel nicht.
    state.customConfig = custom ? JSON.parse(JSON.stringify(custom)) : null;
    state.rounds = [];
    state.phase = 'play';
    state.entry = newEntry();
    render();
  },

  change(btn) {
    const c = ctx();
    const field = game().steps[state.entry.step].fields.find((x) => x.key === btn.dataset.key);
    if (!field) return;
    const i = Number(btn.dataset.i);
    const values = state.entry.data[field.key];
    const next = values[i] + Number(btn.dataset.delta);
    if (next < core.resolve(field.min ?? 0, c) || next > core.resolve(field.max ?? Infinity, c)) return;
    values[i] = next;
    render();
  },
  'pick-player'(btn) {
    state.entry.data[btn.dataset.key] = Number(btn.dataset.i);
    render();
  },

  'step-back'() {
    if (state.entry.step > 0) state.entry.step--;
    render();
  },
  'step-next'() {
    const g = game();
    const c = ctx();
    const e = state.entry;
    const step = g.steps[e.step];
    const v = g.validate(step.id, e.data, c) || {};
    if ((v.errors || []).length) return;
    const warnings = v.warnings || [];
    if (warnings.length && !confirm(`${warnings.map((w) => w.text).join('\n')}\n\nTrotzdem weiter?`)) return;
    if (e.step < g.steps.length - 1) {
      e.step++;
    } else {
      state.rounds.push(e.data);
      if (core.gameOver(g, state.players, state.rounds, opts())) {
        state.phase = 'end';
        state.entry = null;
      } else {
        state.entry = newEntry();
      }
    }
    render();
    toTop();
  },

  'end-game'() {
    if (!state.rounds.length) return;
    if (!confirm('Spiel jetzt beenden? Eingaben der laufenden Runde werden verworfen.')) return;
    state.phase = 'end';
    state.entry = null;
    render();
    toTop();
  },
  'edit-last'() {
    if (!state.rounds.length) return;
    if (!confirm(`Runde ${state.rounds.length} wieder öffnen und bearbeiten? Eingaben der laufenden Runde gehen verloren.`)) return;
    state.entry = { step: 0, data: state.rounds.pop() };
    state.phase = 'play';
    render();
    toTop();
  },
  'undo-last'() {
    if (!state.rounds.length) return;
    if (!confirm(`Runde ${state.rounds.length} komplett rückgängig machen? Die Eingaben dieser Runde werden gelöscht.`)) return;
    state.rounds.pop();
    state.phase = 'play';
    state.entry = newEntry();
    render();
    toTop();
  },
  'new-game'() {
    if (!confirm('Neues Spiel starten? Der aktuelle Spielstand wird gelöscht.')) return;
    state = defaultState(state);
    render();
    toTop();
  },

  /* Baukasten */
  'custom-new'() {
    builder = { editingId: null, draft: defaultDraft() };
    render();
    toTop();
  },
  'custom-edit'() {
    const cfg = findCustom(state.gameId);
    if (!cfg) return;
    builder = { editingId: cfg.id, draft: configToDraft(cfg) };
    render();
    toTop();
  },
  'custom-delete'() {
    const cfg = findCustom(state.gameId);
    if (!cfg) return;
    if (!confirm(`Eigenes Spiel „${cfg.name}“ wirklich löschen?`)) return;
    customGames = customGames.filter((c) => c.id !== cfg.id);
    saveCustomGames();
    state.gameId = games[0].id;
    render();
  },
  'b-set'(btn) {
    const { key, value } = btn.dataset;
    if (!BUILDER_CHOICES[key] || !BUILDER_CHOICES[key].includes(value)) return;
    builder.draft[key] = value;
    render();
  },
  'b-change'(btn) {
    const key = btn.dataset.key;
    if (!BUILDER_RANGES[key]) return;
    const [min, max] = BUILDER_RANGES[key];
    const delta = Number(btn.dataset.delta);
    const d = builder.draft;
    if (key === 'quickValues') {
      const i = Number(btn.dataset.i);
      let next = d.quickValues[i] + delta;
      if (next === 0) next = delta > 0 ? 1 : -1; // 0 wäre ein wirkungsloser Button
      if (next >= min && next <= max) d.quickValues[i] = next;
    } else {
      const next = d[key] + delta;
      if (next >= min && next <= max) d[key] = next;
    }
    render();
  },
  'b-quick-add'() {
    if (builder.draft.quickValues.length < QUICK_MAX) builder.draft.quickValues.push(10);
    render();
  },
  'b-quick-remove'(btn) {
    builder.draft.quickValues.splice(Number(btn.dataset.i), 1);
    render();
  },
  'b-cancel'() {
    builder = null;
    render();
    toTop();
  },
  'b-save'() {
    if (builderErrors().length) return;
    const id = builder.editingId || newCustomId();
    const cfg = draftToConfig(builder.draft, id);
    if (validateConfig(cfg).length) return;
    const idx = customGames.findIndex((c) => c.id === id);
    if (idx >= 0) customGames[idx] = cfg;
    else customGames.push(cfg);
    saveCustomGames();
    state.gameId = id;
    builder = null;
    render();
    toTop();
  },
};

function swap(i, dir) {
  const p = state.players;
  const j = i + dir;
  if (j < 0 || j >= p.length) return;
  [p[i], p[j]] = [p[j], p[i]];
  render();
}

app.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const fn = actions[btn.dataset.action];
  if (fn) fn(btn);
});

app.addEventListener('input', (ev) => {
  if (ev.target.id === 'b-name' && builder) {
    builder.draft.name = ev.target.value;
    updateBuilderErrors();
    return;
  }
  if (!ev.target.classList.contains('name-input')) return;
  state.players[Number(ev.target.dataset.i)] = ev.target.value;
  save();
  updateSetupState();
});

app.addEventListener('change', (ev) => {
  if (ev.target.id === 'b-neg' && builder) {
    builder.draft.allowNegative = ev.target.checked;
    render();
  }
});

app.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || !ev.target.classList.contains('name-input')) return;
  const next = app.querySelector(`.name-input[data-i="${Number(ev.target.dataset.i) + 1}"]`);
  if (next) next.focus(); else ev.target.blur();
});

settingsBody.addEventListener('change', (ev) => {
  const opt = game().options[Number(ev.target.dataset.optionIndex)];
  if (!opt) return;
  state.options[state.gameId] = { ...core.gameOptions(game(), opts()), [opt.id]: ev.target.checked };
  render();
});

// Start: Falls ein gespeicherter Stand trotz Prüfung nicht darstellbar ist, neu beginnen statt abstürzen.
try {
  render();
} catch (e) {
  console.error(e);
  backupState(); // nichts verwerfen: Stand sichern, dann neu beginnen
  state = defaultState();
  builder = null;
  render();
}

/* ---------- Offline (Service Worker) ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* dann eben ohne Offline-Modus */ });
  });
}
