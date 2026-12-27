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
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Eigenes SVG-Icon aus dem Symbol-Satz in index.html (nur feste Namen). */
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

/* ---------- Farben des Spiels ---------- */

const TONES = ['hit', 'miss', 'minus', 'low', 'mid', 'high'];

/** Farbwelt eines Spiels (Name aus style.css). Ohne Angabe: grüner Filztisch. */
const themeOf = (g) => (/^[a-z]+$/.test(g.theme || '') ? g.theme : 'filz');

/** Ganze Seite und Browserleiste in der Tischfarbe des Spiels. */
function applyTheme(name) {
  const root = document.documentElement;
  if (name) root.dataset.theme = name;
  const color = getComputedStyle(root).getPropertyValue('--deep').trim();
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = color;
}
const darkMode = matchMedia('(prefers-color-scheme: dark)');
darkMode.onchange = () => applyTheme();

/** Kartenfarbe eines Werts laut Spielmodul als CSS-Klasse ('' = neutral). */
function toneClass(g, stepId, data, i, c) {
  const tone = g.tone ? g.tone(stepId, data, i, c) : '';
  return TONES.includes(tone) ? `tone-${tone}` : '';
}

/** Eine Zahl als Spielkarte. */
function numberCard(value, tone = '') {
  const text = num(value);
  return `<span class="num ${tone}" data-len="${text.length}">${text}</span>`;
}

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
    options: prev ? prev.options : {}, // { [gameId]: { [optionId]: true/false oder Zahl } }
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

let saveFailed = false; // true = Browser speichert nicht (voll oder gesperrt) → Hinweis im Spiel

// Der alte Schlüssel (Version 1) wird nicht gelöscht – er bleibt als Reserve liegen.
function save() {
  saveFailed = !writeStorage(store.STATE_KEY, state);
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
/** Feste Rundenzahl mit den aktuellen Einstellungen oder null (offen). */
const totalRounds = () => game().totalRounds(state.players.length, core.gameOptions(game(), opts()));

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

/*
 * Jede Eingabe baut die Ansicht neu auf. Damit das niemand merkt, werden Tastatur-Fokus, seitlich
 * verschobene Bereiche und die Plätze der Rangliste vorher gemerkt und danach wiederhergestellt.
 */
const CONTROLS = 'button, [type="checkbox"]';
const controlKey = (el) => [el.id, ...['action', 'key', 'i', 'delta', 'id', 'value'].map((k) => el.dataset[k])].join('|');

function remember() {
  const active = document.activeElement;
  return {
    control: active && app.contains(active) && active.matches(CONTROLS) ? controlKey(active) : null,
    scroll: new Map([...app.querySelectorAll('[data-scroll]')].map((el) => [el.dataset.scroll, el.scrollLeft])),
    places: new Map([...app.querySelectorAll('.ranking li')].map((el) => [el.dataset.p, el.getBoundingClientRect()])),
  };
}

function restore(before) {
  for (const el of app.querySelectorAll('[data-scroll]')) el.scrollLeft = before.scroll.get(el.dataset.scroll) ?? 0;
  if (before.control !== null) {
    const twin = [...app.querySelectorAll(CONTROLS)].find((el) => controlKey(el) === before.control);
    if (twin) twin.focus({ preventScroll: true });
  }
  // Hat jemand überholt, gleiten die Kärtchen sichtbar an ihren neuen Platz.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const el of app.querySelectorAll('.ranking li')) {
    const from = before.places.get(el.dataset.p);
    if (!from) continue;
    const to = el.getBoundingClientRect();
    const x = from.left - to.left;
    const y = from.top - to.top;
    if (x || y) {
      if (y > 0 || (y === 0 && x > 0)) el.style.zIndex = 1; // wer aufsteigt, liegt oben
      el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
        { duration: 450, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
  }
}

function render() {
  save();
  pendingTexts = [];
  const before = remember();
  const view = builder ? 'builder' : state.phase;
  applyTheme(builder ? themeOf({}) : themeOf(game()));
  app.dataset.view = view;
  if (view === 'builder') renderBuilder();
  else if (view === 'setup') renderSetup();
  else if (view === 'end') renderEnd();
  else renderPlay();
  restore(before);
  if (view === 'setup') showChosenGame();
}

/** Die gewählte Spielkarte seitlich ganz ins Bild schieben (die Seite selbst bleibt stehen). */
function showChosenGame() {
  const strip = app.querySelector('.game-cards');
  const card = strip.querySelector('[aria-pressed="true"]');
  if (!card) return;
  const edge = 16;
  const box = strip.getBoundingClientRect();
  const { left, right } = card.getBoundingClientRect();
  if (left < box.left + edge) strip.scrollLeft -= box.left + edge - left;
  else if (right > box.right - edge) strip.scrollLeft += right - box.right + edge;
}

/**
 * Titelzeile. title und sub sind fertige Vorlagen-Teile (Nutzertexte darin bereits über t()).
 * Der Einstellungen-Knopf erscheint nur, wenn das Spiel überhaupt Regel-Schalter hat.
 */
function topbar(title, sub, withSettings = true) {
  return `
    <div class="topbar">
      <div>
        <h1>${title}</h1>
        ${sub ? `<p class="sub">${sub}</p>` : ''}
      </div>
      ${withSettings && game().options.length ? `<button class="btn round" data-action="settings" aria-label="Einstellungen">${icon('settings')}</button>` : ''}
    </div>`;
}

const warning = (text) => `<p class="warning">${icon('alert')}<span>${text}</span></p>`;

function setupProblem() {
  const names = state.players.map((p) => p.trim());
  const countProblem = core.checkPlayerCount(game(), names.length);
  if (countProblem) return countProblem;
  if (names.some((p) => !p)) return 'Bitte alle Namen eintragen.';
  const lower = names.map((p) => p.toLowerCase());
  if (new Set(lower).size !== lower.length) return 'Jeder Name darf nur einmal vorkommen.';
  return '';
}

/** Einstellungen, die man gleich beim Start wählen kann (option.setup), als Knöpfe nebeneinander. */
function setupChoices() {
  const g = game();
  const o = core.gameOptions(g, opts());
  return g.options.map((opt, idx) => {
    const s = opt.setup && opt.setup(o, state.players.length);
    return !s ? '' : `
    <section>
      <h2 id="setup-${idx}">${t(s.title)}</h2>
      <div class="choices" role="group" aria-labelledby="setup-${idx}">${s.choices.map((c, k) => `
        <button class="btn choice" data-action="setup-option" data-key="${idx}" data-i="${k}"
          aria-pressed="${o[opt.id] === c.value}"><span>${t(c.label)}<small>${t(c.note)}</small></span></button>`).join('')}
      </div>
      <p class="hint">${t(s.hint)}</p>
    </section>`;
  }).join('');
}

function renderSetup() {
  const g = game();
  const count = state.players.length;
  const gameCard = (x, label) => `
    <button class="game-card" data-theme="${themeOf(x)}" data-action="pick-game" data-id="${x.id}" aria-pressed="${x.id === g.id}">
      <svg class="art" aria-hidden="true"><use href="#art-${themeOf(x)}"></use></svg>
      <small>${label}</small>
      <strong>${t(x.name)}</strong>
      <small>${core.playerRange(x)} Spieler</small>
      <span class="chosen">${icon('check')}</span>
    </button>`;
  const rows = state.players.map((_, i) => `
    <li class="player-row">
      <span class="seat">${i + 1}</span>
      <input type="text" class="name-input" data-i="${i}" aria-label="Name von Spieler ${i + 1}"
             placeholder="Spieler ${i + 1}" maxlength="16" autocomplete="off" enterkeyhint="next">
      <button data-action="up" data-i="${i}" aria-label="Spieler ${i + 1} nach oben" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
      <button data-action="down" data-i="${i}" aria-label="Spieler ${i + 1} nach unten" ${i === count - 1 ? 'disabled' : ''}>${icon('down')}</button>
      <button data-action="remove" data-i="${i}" aria-label="Spieler ${i + 1} entfernen" ${count <= 1 ? 'disabled' : ''}>${icon('x')}</button>
    </li>`).join('');
  const note = core.checkPlayerCount(g, count) ? '' : g.setupNote(count);

  mount(app, `
    <header class="head start">${topbar('Blocklos', 'Dein digitaler Punkteblock – nie wieder Zettel suchen')}</header>
    <section>
      <h2>Was spielt ihr?</h2>
      <div class="game-cards" data-scroll="games">
        ${games.map((x) => gameCard(x, 'Punkteblock für')).join('')}
        ${customGames.map((c) => gameCard(gameFromConfig(c), 'Eigenes Spiel')).join('')}
        <button class="game-card new" data-action="custom-new">${icon('plus')}<strong>Eigenes Spiel</strong><small>selbst zusammenstellen</small></button>
      </div>
      ${findCustom(g.id) ? `
        <div class="btn-row">
          <button class="btn grow" data-action="custom-edit">${icon('pencil')}Bearbeiten</button>
          <button class="btn grow" data-action="custom-delete">${icon('trash')}Löschen</button>
        </div>` : ''}
    </section>
    <section>
      <h2>Wer spielt mit?</h2>
      <p class="hint">In Sitzreihenfolge eintragen. Spieler 1 ist in Runde 1 ${t(g.rotationLabel)}, danach reihum.</p>
      <ol class="player-list">${rows}</ol>
      <button class="btn wide" data-action="add" ${count >= g.maxPlayers ? 'disabled' : ''}>${icon('plus')}Spieler hinzufügen</button>
      ${note ? warning(t(note)) : ''}
    </section>
    ${setupChoices()}
    <div class="dock">
      <p class="status" id="setup-status"></p>
      <button class="btn primary wide" data-action="start" id="start-btn">Punkteblock starten</button>
    </div>
    ${adSlot('start')}`);
  for (const input of app.querySelectorAll('.name-input[data-i]')) {
    input.value = state.players[Number(input.dataset.i)];
  }
  updateSetupState();
}

/** Zeile über dem Startknopf: was noch fehlt, sonst Spieler- und Rundenzahl. */
function updateSetupState() {
  const problem = setupProblem();
  const status = document.getElementById('setup-status');
  const btn = document.getElementById('start-btn');
  if (status) {
    const count = state.players.length;
    const total = problem ? null : totalRounds();
    status.textContent = problem || plural(count, 'Spieler', 'Spieler') + (total ? `, ${plural(total, 'Runde', 'Runden')}` : '');
  }
  if (btn) btn.disabled = !!problem;
}

/** Punktestand oben im Spiel. Wer führt, bekommt die helle Karte. */
function renderRanking() {
  const g = game();
  const n = state.players.length;
  const started = state.rounds.length > 0; // vor der ersten Runde gibt es noch keine Plätze
  const list = core.ranking(core.currentTotals(g, state.players, state.rounds, opts()), state.players, g.winner);
  const cols = n <= 4 ? n : n <= 6 || n > 8 ? 3 : 4;
  return `<ol class="ranking ${n > 8 ? 'dense' : ''}" style="--cols:${cols}">${list.map((e) => `
    <li data-p="${e.index}" class="${started && e.place === 1 ? 'lead' : ''}">
      <span class="rname">${started ? `${e.place} ` : ''}${t(e.name)}</span>
      <span class="rtotal" data-len="${num(e.total).length}">${num(e.total)}</span>
    </li>`).join('')}</ol>`;
}

/**
 * Zeile zum Zählen: die Zahl als Karte, dazu runde Steine für mehr und weniger.
 * Normal steht die Karte zwischen − und +. Mit ±10 oder Schnell-Buttons liegt sie links und die
 * Steine stehen daneben, sonst reicht die Breite auf dem Handy nicht.
 */
function counterRow({ tag = 'li', head, labelId, attrs, value, min, max, big = 0, quick = [], tone = '' }) {
  const wide = big || quick.length;
  const step = (delta, extra = '') => {
    const size = Math.abs(delta);
    const off = value + delta < min || value + delta > max;
    return `<button type="button" class="step ${extra}" ${attrs} data-delta="${delta}" ${off ? 'disabled' : ''}
      aria-label="${size} ${delta < 0 ? 'weniger' : 'mehr'}, jetzt ${value}">${delta < 0 ? '−' : '+'}${wide ? size : ''}</button>`;
  };
  const group = (content, extra = '') => `<div class="stepper ${extra}" role="group" aria-labelledby="${labelId}">${content}</div>`;
  const card = numberCard(value, tone);
  if (!wide) {
    return `<${tag} class="entry-row"><div class="who">${head}</div>${group(step(-1) + card + step(1))}</${tag}>`;
  }
  const steps = [big && -big, -1, 1, big].filter(Boolean).map((d) => step(d)).join('');
  return `<${tag} class="entry-row wide">${card}<div class="side">
    <div class="who">${head}</div>${group(steps)}${quick.length ? group(quick.map((q) => step(q, 'fixed')).join(''), 'quick') : ''}
  </div></${tag}>`;
}

/** Zusatz-Knöpfe, die im aktuellen Schritt gebraucht werden, z. B. für Sonderkarten. */
const currentExtras = () => (game().steps[state.entry.step].extras || []).filter((x) => x.when(ctx(), state.entry.data));

function extraButton(x, data, c) {
  const used = core.extraUsed(x, data, c);
  return `<button class="btn small ${used ? 'on' : ''}" data-action="extra" data-key="${x.key}"
    ${x.choices ? 'aria-haspopup="dialog"' : `aria-pressed="${used}"`}>${icon(x.icon)}${t(x.label)}</button>`;
}

function renderEntry() {
  const g = game();
  const c = ctx();
  const e = state.entry;
  const step = g.steps[e.step];
  const extras = currentExtras();
  const v = g.validate(step.id, e.data, c) || {};
  const errors = v.errors || [];
  const warnings = (v.warnings || []).filter((w) => !w.onNext); // die übrigen fragt erst der Weiter-Knopf ab
  const unsure = (v.warnings || []).some((w) => w.onNext); // … und trägt so lange nicht die Akzentfarbe
  const numberFields = step.fields.filter((f) => f.type === 'number');
  const playerFields = step.fields.filter((f) => f.type === 'player');

  const rows = !numberFields.length ? '' : c.order.map((i) => {
    const note = g.playerNote(step.id, e.data, i, c);
    const who = `
      <span class="pname" id="name-${i}">${t(c.players[i])}</span>
      ${i === c.dealer ? `<span class="tag">${t(g.rotationLabel)}</span>` : ''}
      ${extras.filter((x) => x.choices && core.extraValue(x, e.data, i, c)).map((x) => `<span class="tag">${t(x.label)}</span>`).join('')}
      ${note ? `<span class="note">${t(note)}</span>` : ''}`;
    const counters = numberFields.map((f, k) => counterRow({
      head: `${k === 0 ? who : ''}${numberFields.length > 1 ? `<span class="note">${t(f.label)}</span>` : ''}`,
      labelId: `name-${i}`,
      attrs: `data-action="change" data-key="${f.key}" data-i="${i}"`,
      value: e.data[f.key][i],
      min: core.resolve(f.min ?? 0, c),
      max: core.resolve(f.max ?? Infinity, c),
      big: f.bigStep,
      quick: f.quick,
      tone: toneClass(g, step.id, e.data, i, c),
    })).join('');
    return counters + warnings.filter((w) => w.player === i).map((w) => `<li>${warning(t(w.text))}</li>`).join('');
  }).join('');

  const pickers = playerFields.map((f) => `
    <div class="picker">
      <h3>${t(f.label)}</h3>
      <div class="choices">${c.order.map((i) => `
        <button class="btn choice" data-action="pick-player" data-key="${f.key}" data-i="${i}" aria-pressed="${e.data[f.key] === i}">${t(c.players[i])}</button>`).join('')}
      </div>
    </div>`).join('');

  const general = warnings.filter((w) => w.player === undefined || w.player === null).map((w) => warning(t(w.text))).join('');
  const last = e.step === g.steps.length - 1;
  const status = [v.info, errors[0]].filter(Boolean).join('. ');
  const heading = `<h2>${t(core.resolve(step.title, c) || `Runde ${c.round}`)}</h2>`;

  return `
    <section class="entry">
      ${extras.length ? `<div class="entry-head">${heading}<div class="extras">${extras.map((x) => extraButton(x, e.data, c)).join('')}</div></div>` : heading}
      ${step.hint ? `<p class="hint">${t(core.resolve(step.hint, c, e.data))}</p>` : ''}
      ${rows ? `<ol class="entry-list">${rows}</ol>` : ''}
      ${pickers}
      ${general}
      <div class="dock">
        ${status ? `<p class="status">${t(status)}</p>` : ''}
        <div class="btn-row">
          ${e.step > 0 ? `<button class="btn" data-action="step-back">${icon('back')}Zurück</button>` : ''}
          <button class="btn primary ${unsure ? 'unsure ' : ''}grow" data-action="step-next" ${errors.length ? 'disabled' : ''}>${last ? 'Runde abschließen' : t(step.next || 'Weiter')}</button>
        </div>
      </div>
    </section>`;
}

function renderTable() {
  const g = game();
  const computed = core.scoreRounds(g, state.players, state.rounds, opts());
  const current = state.phase === 'play' ? roundNo() : 0;
  // Nach dem Spiel nur die gespielten Runden: Die Einstellungen können sich seitdem geändert haben.
  const rowsCount = current ? Math.max(totalRounds() || 0, current) : state.rounds.length;
  const lastStep = g.steps[g.steps.length - 1].id; // dort stehen alle Eingaben der Runde fest
  const extras = g.steps.flatMap((s) => s.extras || []);
  const shown = new Set(); // Zusätze, die in der Tabelle vorkommen: Ihr Symbol wird darunter erklärt
  const extraMark = (x) => {
    shown.add(x);
    return `<span class="mark">${icon(x.icon)}<span class="sr-only">${t(x.label)}</span></span>`;
  };
  const head = state.players.map((p) => `<th scope="col">${t(p)}</th>`).join('');
  let body = '';
  for (let r = 1; r <= rowsCount; r++) {
    const data = state.rounds[r - 1];
    const dealer = core.dealerIndex(r, state.players.length);
    const c = ctx(r);
    const cells = state.players.map((_, i) => {
      const mark = i === dealer ? '<span class="dealer">G</span>' : '';
      if (!data) return `<td>${mark}</td>`;
      const s = computed[r - 1].scores[i];
      const marks = extras.filter((x) => x.choices && core.extraValue(x, data, i, c)).map(extraMark).join('');
      return `<td>
        <div><span class="at">${t(g.summary(data, i, c))}</span><span class="pts ${toneClass(g, lastStep, data, i, c)}">${s > 0 ? '+' : ''}${num(s)}</span></div>
        <div>${mark}${marks}<span class="tot">${num(computed[r - 1].totals[i])}</span></div></td>`;
    }).join('');
    const roundMarks = data ? extras.filter((x) => !x.choices && core.extraUsed(x, data, c)).map(extraMark).join('') : '';
    body += `<tr class="${data ? '' : 'open'} ${r === current ? 'current' : ''}"><th scope="row">${r}${roundMarks}</th>${cells}</tr>`;
  }
  return `
    <section class="sheet">
      <h2>Block</h2>
      <div class="table-wrap" data-scroll="block">
        <table class="block">
          <thead><tr><th scope="col"><span class="sr-only">Runde</span></th>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      <p class="hint">${g.summaryHint ? `${t(g.summaryHint)}. ` : ''}Rechts oben die Punkte der Runde, darunter der Gesamtstand. G = ${t(g.rotationLabel)}.${[...shown].map((x) => ` <span class="legend">${icon(x.icon)} = ${t(x.label)}.</span>`).join('')}</p>
    </section>`;
}

function renderActions() {
  const has = state.rounds.length > 0;
  const playing = state.phase === 'play';
  return `
    <section class="actions">
      ${playing && game().manualEnd ? `<button class="btn wide" data-action="end-game" ${has ? '' : 'disabled'}>${icon('flag')}Spiel beenden</button>` : ''}
      <button class="btn wide" data-action="edit-last" ${has ? '' : 'disabled'}>${icon('pencil')}Letzte Runde bearbeiten</button>
      <button class="btn wide" data-action="undo-last" ${has ? '' : 'disabled'}>${icon('undo')}Letzte Runde rückgängig</button>
      ${playing ? '<button class="btn wide" data-action="new-game">Neues Spiel</button>' : ''}
    </section>`;
}

function renderPlay() {
  const g = game();
  if (!state.entry) state.entry = newEntry();
  const c = ctx();
  const total = totalRounds();
  mount(app, `
    <header class="head">
      ${topbar(`Runde ${c.round}${total ? ` <span class="of">von ${total}</span>` : ''}`,
    `${t(g.name)} · ${t(g.rotationLabel)}: <strong>${t(c.players[c.dealer])}</strong>`)}
      ${renderRanking()}
    </header>
    ${saveFailed ? warning('Dieser Browser speichert den Spielstand gerade nicht. Bitte die Seite nicht schließen oder neu laden.') : ''}
    ${renderEntry()}
    ${renderTable()}
    ${renderActions()}`);
}

/** Spielende: die ersten drei als Kartenhand, alle weiteren darunter. */
function renderEnd() {
  const g = game();
  const totals = core.currentTotals(g, state.players, state.rounds, opts());
  const list = core.ranking(totals, state.players, g.winner);
  const names = core.winners(totals, g.winner).map((i) => t(state.players[i]));
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]} gewinnen` : `${names[0]} gewinnt`;
  mount(app, `
    <header class="head">${topbar(who, `${t(g.name)} · ${plural(state.rounds.length, 'Runde', 'Runden')} gespielt`)}</header>
    <section>
      <ol class="podium">${list.slice(0, 3).map((e, pos) => `
        <li class="pos-${pos} ${e.place === 1 ? 'first' : ''}">
          <span class="corner">${e.place}</span>
          <span class="podium-name">${t(e.name)}</span>
          <span class="podium-total">${num(e.total)}</span>
          <span class="corner turned" aria-hidden="true">${e.place}</span>
        </li>`).join('')}</ol>
      ${list.length > 3 ? `<ol class="rest">${list.slice(3).map((e) => `
        <li><span class="place">${e.place}</span><span class="rname">${t(e.name)}</span><span class="rtotal">${num(e.total)}</span></li>`).join('')}</ol>` : ''}
      <button class="btn primary wide" data-action="new-game">Neues Spiel</button>
    </section>
    ${adSlot('spielende')}
    ${renderTable()}
    ${renderActions()}`);
}

/** Eine Einstellung: Schalter oder Zahl. Leer, solange sie keine Rolle spielt (when). */
function settingRow(opt, idx) {
  const o = core.gameOptions(game(), opts());
  if (opt.when && !opt.when(o)) return '';
  const text = `<strong id="opt-${idx}">${t(opt.label)}</strong>${opt.description
    ? `<small>${t(core.resolve(opt.description, o, state.players.length))}</small>` : ''}`;
  if (opt.type === 'number') {
    return counterRow({
      tag: 'div', head: text, labelId: `opt-${idx}`, attrs: `data-option-index="${idx}"`, value: o[opt.id], min: opt.min, max: opt.max,
    });
  }
  return `
    <label class="switch-row">
      <span>${text}</span>
      <input type="checkbox" class="switch" data-option-index="${idx}" ${o[opt.id] ? 'checked' : ''}>
    </label>`;
}

function renderSettings() {
  pendingTexts = [];
  mount(settingsBody, game().options.map((opt, idx) => `<div>${settingRow(opt, idx)}</div>`).join(''));
}

/** Einstellung ändern. Im Dialog werden nur die Zeilen mit Zahlen neu gezeichnet, sonst ruckelt der angetippte Schalter. */
function changeOption(idx, change) {
  const opt = game().options[idx];
  if (!opt) return;
  const o = core.gameOptions(game(), opts());
  state.options[state.gameId] = core.gameOptions(game(), { ...o, [opt.id]: change(o[opt.id]) });
  render();
  if (!settingsDialog.open) return;
  game().options.forEach((other, i) => {
    if (other.type !== 'number') return;
    pendingTexts = [];
    mount(settingsBody.children[i], settingRow(other, i));
  });
}

/* ---------- Rückfragen im Aussehen der App (statt confirm) ---------- */

const askDialog = document.createElement('dialog');
askDialog.setAttribute('aria-labelledby', 'ask-title');
askDialog.innerHTML = `
  <form method="dialog">
    <h2 id="ask-title"></h2>
    <p id="ask-text"></p>
    <div class="btn-row">
      <button class="btn grow" value="">Abbrechen</button>
      <button class="btn primary grow" value="ok" id="ask-ok"></button>
    </div>
  </form>`;
document.body.append(askDialog);

/** Fragt nach und liefert true, wenn bestätigt wurde. Escape und „Abbrechen“ zählen als Nein. */
function ask(title, text, okLabel) {
  if (!askDialog.showModal) return Promise.resolve(confirm(`${title}\n\n${text}`)); // iPhones vor iOS 15.4
  askDialog.querySelector('#ask-title').textContent = title;
  askDialog.querySelector('#ask-text').textContent = text;
  askDialog.querySelector('#ask-ok').textContent = okLabel;
  askDialog.returnValue = '';
  askDialog.showModal();
  return new Promise((resolve) => {
    askDialog.addEventListener('close', () => resolve(askDialog.returnValue === 'ok'), { once: true });
  });
}

/* ---------- Zusatz mit Auswahl je Spieler (extras im Eingabeschritt), z. B. für eine Sonderkarte ---------- */

const extraDialog = document.createElement('dialog');
extraDialog.setAttribute('aria-labelledby', 'extra-title');
document.body.append(extraDialog);
let openExtra = null; // Zusatz, der gerade im Dialog steht

/** Alle Spieler mit ihren Auswahlfeldern. */
function showExtra(extra) {
  openExtra = extra;
  const c = ctx();
  const choice = (o, i) => (o ? `<button type="button" class="btn choice" data-i="${i}" data-value="${Number(o.value)}" aria-pressed="${!!o.active}">${t(o.label)}</button>` : '<span></span>');
  pendingTexts = [];
  mount(extraDialog, `
    <form method="dialog">
      <h2 id="extra-title" tabindex="-1" autofocus>${t(extra.label)}</h2>
      <p>${t(extra.hint)}</p>
      <ol class="extra-list">${c.order.map((i) => `
        <li>
          <span class="pname" id="extra-${i}">${t(c.players[i])}</span>
          <div class="choices" role="group" aria-labelledby="extra-${i}">${extra.choices(state.entry.data, i, c).map((o) => choice(o, i)).join('')}</div>
        </li>`).join('')}</ol>
      <button class="btn wide" value="">Schließen</button>
    </form>`);
  extraDialog.showModal();
  markAdvance();
}

// Ein Tipp genügt: Das Feld färbt sich, kurz darauf geht der Dialog zu und die Liste zeigt die Änderung.
// Die kleine Pause fängt auch Doppeltipps ab, die sonst einen Knopf unter dem Dialog träfen.
const EXTRA_CLOSE_MS = 250;
let extraClosing = 0;

extraDialog.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-value]');
  if (!btn || extraClosing || isDoubleTap()) return;
  core.setExtra(openExtra, state.entry.data, Number(btn.dataset.i), Number(btn.dataset.value), ctx());
  for (const other of btn.parentElement.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === btn));
  extraClosing = setTimeout(() => extraDialog.close(), EXTRA_CLOSE_MS);
});
extraDialog.addEventListener('close', () => {
  clearTimeout(extraClosing);
  extraClosing = 0;
  render();
});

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

function builderRow(label, key, big = 0) {
  const [min, max] = BUILDER_RANGES[key];
  return counterRow({
    tag: 'div',
    head: `<span class="pname" id="b-${key}">${label}</span>`,
    labelId: `b-${key}`,
    attrs: `data-action="b-change" data-key="${key}"`,
    value: builder.draft[key],
    min,
    max,
    big,
  });
}

function segment(key, options) {
  return `<div class="choices">${options.map(([value, label]) => `
    <button class="btn choice" data-action="b-set" data-key="${key}" data-value="${value}" aria-pressed="${builder.draft[key] === value}">${label}</button>`).join('')}
  </div>`;
}

function renderBuilder() {
  const d = builder.draft;
  const [quickMin, quickMax] = BUILDER_RANGES.quickValues;
  const scoringPart = d.scoringType === 'points'
    ? `
      <label class="switch-row">
        <strong>Negative Punkte erlaubt</strong>
        <input type="checkbox" class="switch" id="b-neg" ${d.allowNegative ? 'checked' : ''}>
      </label>
      ${d.quickValues.map((v, i) => counterRow({
    tag: 'div',
    head: `<span class="pname" id="b-quick-${i}">Schnell-Button ${i + 1}</span>
      <button class="remove" data-action="b-quick-remove" data-i="${i}" aria-label="Schnell-Button ${i + 1} entfernen">${icon('x')}</button>`,
    labelId: `b-quick-${i}`,
    attrs: `data-action="b-change" data-key="quickValues" data-i="${i}"`,
    value: v,
    min: quickMin,
    max: quickMax,
    big: 10,
  })).join('')}
      <button class="btn wide" data-action="b-quick-add" ${d.quickValues.length >= QUICK_MAX ? 'disabled' : ''}>${icon('plus')}Schnell-Button</button>
      <p class="hint">Für Werte, die oft vorkommen, zum Beispiel +25. Höchstens ${QUICK_MAX}.</p>`
    : `
      ${builderRow('Grundwert bei Treffer', 'base', 10)}
      ${builderRow('Punkte pro Stich bei Treffer', 'perTrick', 10)}
      ${builderRow('Abzug pro Stich Abweichung', 'penalty', 10)}`;

  const roundsPart = d.roundsType === 'fixed' ? builderRow('Anzahl Runden', 'roundCount', 10)
    : d.roundsType === 'cards' ? `${builderRow('Kartenanzahl', 'cards', 10)}
      <p class="hint">Runden = Kartenanzahl ÷ Spieler (abgerundet). In Runde n hat jeder n Karten.</p>` : '';

  mount(app, `
    <header class="head">${topbar(builder.editingId ? 'Eigenes Spiel bearbeiten' : 'Eigenes Spiel', '', false)}</header>
    <section>
      <h2><label for="b-name">Name</label></h2>
      <input type="text" id="b-name" class="name-input" maxlength="${NAME_MAX}"
             placeholder="z. B. Unser Familienspiel" autocomplete="off" enterkeyhint="done">
      <p class="error" data-err="name"></p>
    </section>
    <section>
      <h2>Spieleranzahl</h2>
      ${builderRow('Mindestens', 'minPlayers')}
      ${builderRow('Höchstens', 'maxPlayers')}
      <p class="error" data-err="players"></p>
    </section>
    <section>
      <h2>Wertung</h2>
      ${segment('scoringType', [['points', 'Punkte eintragen'], ['bids', 'Ansage &amp; Ergebnis']])}
      ${scoringPart}
      <p class="error" data-err="scoring"></p>
    </section>
    <section>
      <h2>Rundenzahl</h2>
      ${segment('roundsType', [['fixed', 'Feste Anzahl'], ['cards', 'Karten ÷ Spieler'], ['unlimited', 'Unbegrenzt']])}
      ${roundsPart}
      <p class="error" data-err="rounds"></p>
    </section>
    <section>
      <h2>Spielende</h2>
      ${segment('endType', [['lastRound', 'Nach der letzten Runde'], ['limit', 'Punktegrenze erreicht'], ['manual', 'Per Button']])}
      ${d.endType === 'limit' ? builderRow('Punktegrenze', 'limit', 10) : ''}
      <p class="error" data-err="end"></p>
    </section>
    <section>
      <h2>Wer gewinnt?</h2>
      ${segment('winner', [['highest', 'Höchste Punktzahl'], ['lowest', 'Niedrigste Punktzahl']])}
      <p class="error" data-err="winner"></p>
    </section>
    <div class="dock">
      <p class="status" data-err="general"></p>
      <div class="btn-row">
        <button class="btn" data-action="b-cancel">Abbrechen</button>
        <button class="btn primary grow" data-action="b-save" id="b-save">Speichern</button>
      </div>
    </div>`);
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

// Der Weiter-Knopf sitzt in jeder Ansicht an derselben Stelle. Ein Doppeltipp würde sonst gleich den
// nächsten Schritt mitnehmen – bei eigenen Spielen sogar eine leere Runde abschließen. Auch der Dialog
// für Sonderkarten geht genau unter dem Finger auf.
const DOUBLE_TAP_MS = 500;
let lastAdvance = -Infinity;
const isDoubleTap = () => performance.now() - lastAdvance < DOUBLE_TAP_MS;
const markAdvance = () => { lastAdvance = performance.now(); };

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
    app.querySelector(`.name-input[data-i="${state.players.length - 1}"]`).focus();
  },
  remove(btn) {
    if (state.players.length > 1) state.players.splice(Number(btn.dataset.i), 1);
    render();
  },
  up(btn) { swap(Number(btn.dataset.i), -1); },
  down(btn) { swap(Number(btn.dataset.i), 1); },
  'setup-option'(btn) {
    const idx = Number(btn.dataset.key);
    const shown = game().options[idx].setup(core.gameOptions(game(), opts()), state.players.length);
    if (shown) changeOption(idx, () => shown.choices[Number(btn.dataset.i)].value);
  },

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
    markAdvance();
    render();
    toTop();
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
  extra(btn) {
    const extra = currentExtras().find((x) => x.key === btn.dataset.key);
    if (!extra) return;
    if (extra.choices) {
      showExtra(extra);
    } else {
      core.toggleExtra(extra, state.entry.data);
      render();
    }
  },

  'step-back'() {
    if (state.entry.step > 0) state.entry.step--;
    render();
  },
  async 'step-next'() {
    if (isDoubleTap()) return;
    const g = game();
    const c = ctx();
    const e = state.entry;
    const step = g.steps[e.step];
    const v = g.validate(step.id, e.data, c) || {};
    if ((v.errors || []).length) return;
    const warnings = v.warnings || [];
    if (warnings.length && !await ask('Trotzdem weiter?', warnings.map((w) => w.text).join('\n'), 'Weiter')) return;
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
    markAdvance();
    render();
    toTop();
  },

  async 'end-game'() {
    if (!state.rounds.length) return;
    if (!await ask('Spiel jetzt beenden?', 'Eingaben der laufenden Runde werden verworfen.', 'Beenden')) return;
    state.phase = 'end';
    state.entry = null;
    render();
    toTop();
  },
  async 'edit-last'() {
    if (!state.rounds.length) return;
    const lost = state.phase === 'play' ? ' Eingaben der laufenden Runde gehen verloren.' : '';
    if (!await ask(`Runde ${state.rounds.length} bearbeiten?`, `Die Runde wird mit ihren Eingaben wieder geöffnet.${lost}`, 'Bearbeiten')) return;
    state.entry = { step: 0, data: state.rounds.pop() };
    state.phase = 'play';
    render();
    toTop();
  },
  async 'undo-last'() {
    if (!state.rounds.length) return;
    if (!await ask(`Runde ${state.rounds.length} rückgängig machen?`, 'Die Eingaben dieser Runde werden gelöscht.', 'Runde löschen')) return;
    state.rounds.pop();
    state.phase = 'play';
    state.entry = newEntry();
    render();
    toTop();
  },
  async 'new-game'() {
    if (!await ask('Neues Spiel?', 'Der aktuelle Spielstand wird gelöscht. Die Namen bleiben eingetragen.', 'Neues Spiel')) return;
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
  async 'custom-delete'() {
    const cfg = findCustom(state.gameId);
    if (!cfg) return;
    if (!await ask(`„${cfg.name}“ löschen?`, 'Das eigene Spiel verschwindet aus der Auswahl.', 'Löschen')) return;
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

// iPhones zeigen den gedrückten Zustand (:active) nur, wenn es einen Touch-Empfänger gibt.
document.addEventListener('touchstart', () => {}, { passive: true });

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

settingsBody.addEventListener('change', (ev) => changeOption(Number(ev.target.dataset.optionIndex), () => ev.target.checked));
settingsBody.addEventListener('click', (ev) => {
  const btn = ev.target.closest('.step');
  if (!btn || btn.disabled) return;
  const { optionIndex, delta } = btn.dataset;
  changeOption(Number(optionIndex), (value) => value + Number(delta));
  settingsBody.querySelector(`[data-option-index="${optionIndex}"][data-delta="${delta}"]`).focus({ preventScroll: true });
});
// Kann eine kleinere Zahl das laufende Spiel beenden, dann erst beim Schließen – nicht schon beim Tippen.
settingsDialog.addEventListener('close', () => {
  if (state.phase !== 'play' || !state.rounds.length || !core.gameOver(game(), state.players, state.rounds, opts())) return;
  state.phase = 'end';
  state.entry = null;
  render();
  toTop();
});

// Start: Falls ein gespeicherter Stand trotz Prüfung nicht darstellbar ist, nicht abstürzen. Erst wird
// alles gesichert, dann nur die angefangene Eingabe verworfen – neu begonnen wird erst, wenn das nicht hilft.
try {
  render();
} catch (e) {
  console.error(e);
  backupState();
  try {
    state.entry = null;
    render();
  } catch (e2) {
    state = defaultState();
    render();
  }
}

/* ---------- Offline (Service Worker) ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* dann eben ohne Offline-Modus */ });
  });
  // Neue Version fertig geladen: auf dem Startbildschirm gleich zeigen, ein laufendes Spiel nicht stören.
  let hadVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const typing = document.activeElement && document.activeElement.matches('input');
    if (hadVersion && state.phase === 'setup' && !builder && !typing) location.reload();
    hadVersion = true;
  });
}
