/*
 * Oberfläche des Kerns. Kennt keine Spielregeln – alles kommt aus dem Spielmodul.
 */
import { games, getGame } from '../games/index.js';
import * as core from './core.js';

const KEY = 'blocklos-v1';
const app = document.getElementById('app');
const settingsDialog = document.getElementById('settings');
const settingsBody = document.getElementById('settings-body');

/* ---------- Spielstand ---------- */

function defaultState(prev) {
  return {
    phase: 'setup', // setup | play | end
    gameId: prev ? prev.gameId : games[0].id,
    players: prev ? prev.players.slice() : ['', '', ''],
    options: prev ? prev.options : {}, // { [gameId]: { [optionId]: bool } }
    rounds: [], // [data, data, …] – Eingaben je abgeschlossener Runde
    entry: null, // { step: Index, data }
  };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.phase && Array.isArray(s.players) && getGame(s.gameId)) return s;
  } catch (e) { /* defekter Speicher → Startbildschirm */ }
  return defaultState();
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* Speicher nicht verfügbar */ }
}

let state = load();

const game = () => getGame(state.gameId);
const roundNo = () => state.rounds.length + 1;
const opts = () => state.options[state.gameId];
const ctx = (round = roundNo()) => core.makeContext(game(), state.players, opts(), round);

function newEntry() {
  return { step: 0, data: core.emptyEntry(game(), ctx()) };
}

/* ---------- Hilfen ---------- */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (v < 0 ? '−' + Math.abs(v) : String(v));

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
  if (state.phase === 'setup') renderSetup();
  else if (state.phase === 'end') renderEnd();
  else renderPlay();
}

function topbar(title, sub) {
  return `
    <header class="topbar">
      <div>
        <h1>${title}</h1>
        ${sub ? `<p class="sub">${sub}</p>` : ''}
      </div>
      <button class="btn icon" data-action="settings" aria-label="Einstellungen">⚙</button>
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
  const maxAll = Math.max(...games.map((x) => x.maxPlayers));
  const gameButtons = games.map((x) => `
    <button class="btn choice ${x.id === g.id ? 'selected' : ''}" data-action="pick-game" data-id="${x.id}">
      <small>Punkteblock für</small><strong>${esc(x.name)}</strong><small>${x.minPlayers}–${x.maxPlayers} Spieler</small>
    </button>`).join('');
  const rows = state.players.map((name, i) => `
    <li class="setup-row">
      <span class="seat">${i + 1}</span>
      <input type="text" class="name-input" data-i="${i}" value="${esc(name)}"
             placeholder="Spieler ${i + 1}" maxlength="16" autocomplete="off" enterkeyhint="next">
      <button class="btn icon" data-action="up" data-i="${i}" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>▲</button>
      <button class="btn icon" data-action="down" data-i="${i}" aria-label="Nach unten" ${i === count - 1 ? 'disabled' : ''}>▼</button>
      <button class="btn icon danger" data-action="remove" data-i="${i}" aria-label="Entfernen" ${count <= 1 ? 'disabled' : ''}>✕</button>
    </li>`).join('');
  const total = core.checkPlayerCount(g, count) ? null : g.totalRounds(count);

  app.innerHTML = `
    ${topbar('Blocklos', 'Dein digitaler Punkteblock – nie wieder Zettel suchen')}
    <section class="card">
      <h2>Spiel wählen</h2>
      <div class="choices">${gameButtons}</div>
    </section>
    <section class="card">
      <h2>Spieler</h2>
      <p class="hint">In Sitzreihenfolge eintragen. Spieler 1 ist in Runde 1 ${esc(g.rotationLabel)}, danach reihum.</p>
      <ol class="setup-list">${rows}</ol>
      <button class="btn wide" data-action="add" ${count >= Math.min(g.maxPlayers, maxAll) ? 'disabled' : ''}>+ Spieler hinzufügen</button>
      <p class="hint center">${count} Spieler${total ? ` → <strong>${total} Runden</strong>` : ''}</p>
      <p class="error center" id="setup-error"></p>
      <button class="btn primary wide big" data-action="start" id="start-btn">${esc(g.name)} starten</button>
    </section>
    ${adSlot('start')}`;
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
      <span class="rname">${esc(e.name)}</span>
      <span class="rtotal">${num(e.total)}</span>
    </li>`).join('')}</ol>`;
}

function stepper(field, i, value, c) {
  const min = core.resolve(field.min ?? 0, c);
  const max = core.resolve(field.max ?? Infinity, c);
  const big = field.bigStep;
  const b = (delta, label) => {
    const off = delta < 0 ? value + delta < min : value + delta > max;
    return `<button class="btn step ${Math.abs(delta) > 1 ? 'big-step' : ''}" data-action="change" data-key="${field.key}"
      data-i="${i}" data-delta="${delta}" ${off ? 'disabled' : ''} aria-label="${label}">${delta < 0 ? '−' : '+'}${Math.abs(delta) > 1 ? Math.abs(delta) : ''}</button>`;
  };
  return `
    <div class="stepper">
      ${big ? b(-big, `${big} weniger`) : ''}
      ${b(-1, 'weniger')}
      <span class="value">${num(value)}</span>
      ${b(1, 'mehr')}
      ${big ? b(big, `${big} mehr`) : ''}
    </div>`;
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
      const note = g.playerNote ? g.playerNote(step.id, e.data, i, c) : '';
      const pw = warnings.filter((w) => w.player === i);
      const steppers = numberFields.map((f) => `
        <div class="field">
          ${numberFields.length > 1 ? `<span class="flabel">${esc(f.label)}</span>` : ''}
          ${stepper(f, i, e.data[f.key][i], c)}
        </div>`).join('');
      return `
        <li class="entry-row ${pw.length ? 'warn' : ''} ${rowClass(numberFields)}">
          <div class="who">
            <span class="pname">${esc(c.players[i])}</span>
            ${i === c.dealer ? `<span class="badge">${esc(g.rotationLabel)}</span>` : ''}
            ${note ? `<span class="note">${esc(note)}</span>` : ''}
          </div>
          ${steppers}
        </li>
        ${pw.map((w) => `<li class="warning">⚠ ${esc(w.text)}</li>`).join('')}`;
    }).join('');
  }

  const pickers = playerFields.map((f) => `
    <div class="picker">
      <p class="flabel">${esc(f.label)}</p>
      <div class="choices">${c.order.map((i) => `
        <button class="btn choice ${e.data[f.key] === i ? 'selected' : ''}" data-action="pick-player" data-key="${f.key}" data-i="${i}">${esc(c.players[i])}</button>`).join('')}
      </div>
    </div>`).join('');

  const generalWarnings = warnings.filter((w) => w.player === undefined || w.player === null)
    .map((w) => `<p class="warning">⚠ ${esc(w.text)}</p>`).join('');
  const last = e.step === g.steps.length - 1;
  const ok = errors.length === 0;
  const status = [v.info, errors[0]].filter(Boolean).join(' – ');

  return `
    <section class="card">
      <h2>${esc(core.resolve(step.title, c) || `Runde ${c.round}`)}</h2>
      ${step.hint ? `<p class="hint">${esc(core.resolve(step.hint, c))}</p>` : ''}
      ${rows ? `<ol class="entry-list">${rows}</ol>` : ''}
      ${pickers}
      ${generalWarnings}
      ${status ? `<p class="sumline ${ok ? 'ok' : 'bad'}">${esc(status)}</p>` : ''}
      <div class="btn-row">
        ${e.step > 0 ? '<button class="btn" data-action="step-back">← Zurück</button>' : ''}
        <button class="btn primary big grow" data-action="step-next" ${ok ? '' : 'disabled'}>
          ${last ? 'Runde abschließen' : esc(step.next || 'Weiter')}
        </button>
      </div>
    </section>`;
}

// Zeilen mit großen Steppern (z. B. ±10) brechen um, damit sie aufs Handy passen.
function rowClass(numberFields) {
  return numberFields.some((x) => x.bigStep) || numberFields.length > 1 ? 'wide-row' : '';
}

function renderTable() {
  const g = game();
  const computed = core.scoreRounds(g, state.players, state.rounds, opts());
  const current = state.phase === 'play' ? roundNo() : 0;
  const fixed = g.totalRounds(state.players.length);
  const rowsCount = fixed || state.rounds.length + (state.phase === 'play' ? 1 : 0);
  const head = state.players.map((p) => `<th>${esc(p)}</th>`).join('');
  let body = '';
  for (let r = 1; r <= rowsCount; r++) {
    const data = state.rounds[r - 1];
    const dealer = core.dealerIndex(r, state.players.length);
    const cells = state.players.map((_, i) => {
      const mark = i === dealer ? '<span class="g">G</span>' : '';
      if (!data) return `<td class="empty">${mark}</td>`;
      const s = computed[r - 1].scores[i];
      return `<td>${mark}
        <span class="at">${esc(g.summary(data, i, ctx(r)))}</span>
        <span class="pts ${s >= 0 ? 'pos' : 'neg'}">${s > 0 ? '+' : ''}${num(s)}</span>
        <span class="tot">${num(computed[r - 1].totals[i])}</span></td>`;
    }).join('');
    body += `<tr class="${r === current ? 'current' : ''}"><th>${r}</th>${cells}</tr>`;
  }
  return `
    <section class="card table-card">
      <h2>Block</h2>
      <p class="hint">Je Zelle: ${esc(g.summaryHint)}, Rundenpunkte, Gesamtstand. G = ${esc(g.rotationLabel)}.</p>
      <div class="table-wrap">
        <table class="block">
          <thead><tr><th>Rd.</th>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>`;
}

function renderActions() {
  const has = state.rounds.length > 0;
  return `
    <section class="card actions">
      <button class="btn wide" data-action="edit-last" ${has ? '' : 'disabled'}>✎ Letzte Runde bearbeiten</button>
      <button class="btn wide" data-action="undo-last" ${has ? '' : 'disabled'}>↶ Letzte Runde rückgängig</button>
      <button class="btn wide danger" data-action="new-game">Neues Spiel</button>
    </section>`;
}

function renderPlay() {
  const g = game();
  if (!state.entry) state.entry = newEntry();
  const c = ctx();
  const total = g.totalRounds(c.numPlayers);
  app.innerHTML = `
    <div class="sticky">
      ${topbar(`${esc(g.name)} · Runde ${c.round}${total ? ` / ${total}` : ''}`,
        `${esc(g.rotationLabel)}: <strong>${esc(c.players[c.dealer])}</strong>`)}
      ${renderRanking()}
    </div>
    ${renderEntry()}
    ${renderTable()}
    ${renderActions()}`;
}

function renderEnd() {
  const g = game();
  const totals = core.currentTotals(g, state.players, state.rounds, opts());
  const win = core.winners(totals, g.winner);
  app.innerHTML = `
    <div class="sticky">${topbar(`${esc(g.name)} · Spielende`)}</div>
    <section class="card winner">
      <div class="trophy">🏆</div>
      <p>${win.length > 1 ? 'Gewinner (Gleichstand)' : 'Gewinner'}</p>
      <h2>${win.map((i) => esc(state.players[i])).join(' &amp; ')}</h2>
      <p class="big-points">${num(totals[win[0]])} Punkte</p>
    </section>
    <section class="card">
      <h2>Endstand</h2>
      ${renderRanking()}
    </section>
    ${adSlot('spielende')}
    ${renderTable()}
    ${renderActions()}`;
}

function renderSettings() {
  const g = game();
  const o = core.gameOptions(g, opts());
  settingsBody.innerHTML = g.options.length
    ? g.options.map((opt) => `
      <label class="switch-row">
        <span><strong>${esc(opt.label)}</strong>${opt.description ? `<br><small>${esc(opt.description)}</small>` : ''}</span>
        <input type="checkbox" class="switch" data-option="${esc(opt.id)}" ${o[opt.id] ? 'checked' : ''}>
      </label>`).join('')
    : `<p class="hint">Für ${esc(g.name)} gibt es keine zusätzlichen Regeln.</p>`;
}

/* ---------- Aktionen ---------- */

function toTop() { window.scrollTo({ top: 0 }); }

const actions = {
  settings() {
    renderSettings();
    settingsDialog.showModal();
  },

  'pick-game'(btn) {
    state.gameId = btn.dataset.id;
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
    state.players = state.players.map((p) => p.trim());
    state.options[state.gameId] = core.gameOptions(game(), opts());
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
  if (!ev.target.classList.contains('name-input')) return;
  state.players[Number(ev.target.dataset.i)] = ev.target.value;
  save();
  updateSetupState();
});

app.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || !ev.target.classList.contains('name-input')) return;
  const next = app.querySelector(`.name-input[data-i="${Number(ev.target.dataset.i) + 1}"]`);
  if (next) next.focus(); else ev.target.blur();
});

settingsBody.addEventListener('change', (ev) => {
  const id = ev.target.dataset.option;
  if (!id) return;
  state.options[state.gameId] = { ...core.gameOptions(game(), opts()), [id]: ev.target.checked };
  render();
});

render();

/* ---------- Offline (Service Worker) ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* dann eben ohne Offline-Modus */ });
  });
}
