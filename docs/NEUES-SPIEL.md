# Neues Spiel hinzufügen

Es gibt zwei Wege:

1. **Ohne Code – Spiel-Baukasten in der App:** Für Spiele, bei denen pro Runde Punkte eingetragen oder
   Ansage und Ergebnis verglichen werden, reicht die Karte „Eigenes Spiel“ auf dem Startbildschirm
   (siehe README, Abschnitt „Spiel-Baukasten“). Das eigene Spiel wird nur im Browser gespeichert.
2. **Als fest eingebautes Spielmodul** (für alle Nutzer, mit eigenen Regeln) – wie unten beschrieben.

Jedes Spiel ist ein eigenes ES-Modul in `games/`. Der Kern (`js/`) wird dafür **nicht** geändert.

## Schritte

1. `games/<id>.js` anlegen (Vorlage unten) und `export default` mit der Schnittstelle liefern.
2. In `games/index.js` importieren und in die Liste `games` eintragen.
3. `test/<id>.test.js` mit den Regeln des Spiels schreiben.
4. In `sw.js` die neue Datei in `FILES` eintragen und `VERSION` erhöhen (sonst fehlt sie offline).
5. `node --test` – alles muss grün sein (der Registry-Test prüft die Schnittstelle automatisch).
6. README: Spiel und Regeln unter „Was die App kann“ ergänzen.

**Marken beachten:** Spielnamen nur beschreibend verwenden (z. B. „Punkteblock für …“), nie im App-Namen,
Logo oder in Dateinamen von Seiten (`*.html`). Den Namen im Footer-Hinweis (`index.html`) und im Impressum ergänzen.
Beim Aussehen nur die Stimmung des Spiels aufgreifen: keine Logos, Schachtelmotive, Kartenbilder, Auslagen oder Farbcodes
des Originals. Hinweise in eigenen Worten schreiben, nicht aus der Anleitung.

## Schnittstelle (Pflicht)

| Feld | Typ | Bedeutung |
|------|-----|-----------|
| `id` | string | eindeutig, klein, z. B. `'skyjo'` (wird gespeichert – nie ändern) |
| `name` | string | Anzeigename |
| `minPlayers`, `maxPlayers` | number | erlaubte Spielerzahl |
| `rotationLabel` | string | Bezeichnung der rotierenden Rolle, z. B. `'Geber'` oder `'Startspieler'` |
| `winner` | `'highest'` \| `'lowest'` | Gewinnregel |
| `options` | Array | optionale Einstellungen: Schalter `{ id, label, description, default: false }` oder Zahlen `{ id, type: 'number', label, description, default: 9, min: 0, max: 20 }`. `when(options)` blendet eine Einstellung aus, solange sie keine Rolle spielt; `description` darf auch eine Funktion `(options, numPlayers)` sein, `default` eine Funktion der gespeicherten Einstellungen. `setup(options, numPlayers)` zeigt die Einstellung zusätzlich als Knöpfe auf dem Startbildschirm → `{ title, choices: [{ value, label, note }], hint }` oder `null` (nichts zu wählen) |
| `steps` | Array | Eingabeschritte pro Runde (siehe unten) |
| `validate(stepId, data, ctx)` | Funktion | Prüfung der Eingabe → `{ errors: [], warnings: [{ player?, text, onNext? }], info: '' }`. Fehler sperren das Weitergehen, Warnungen fragen nach. `onNext: true` = nicht schon während der Eingabe anzeigen, erst beim Weitertippen fragen |
| `scoreRound(data, ctx)` | Funktion | Punkte der Runde → Array, ein Wert je Spieler |
| `isGameOver({ roundsPlayed, numPlayers, totals, options })` | Funktion | `true`, wenn das Spiel nach dieser Runde vorbei ist |
| `totalRounds(numPlayers, options)` | Funktion | feste Rundenzahl oder `null` (offen) |
| `summary(data, i, ctx)` | Funktion | kurzer Zusatz in der Tabellenzelle von Spieler `i`, z. B. `2 \| 1` (`''` = keiner; Rundenpunkte und Gesamtstand zeigt der Kern) |
| `summaryHint` | string | Erklärung zu `summary` unter der Tabelle (`''` = keine) |
| `playerNote(stepId, data, i, ctx)` | Funktion | kleiner Hinweis unter dem Namen während der Eingabe (`''` = keiner) |
| `setupNote(numPlayers)` | Funktion | Hinweis auf dem Startbildschirm, blockiert nicht (`''` = keiner) |
| `manualEnd` | boolean | `true` = Button „Spiel beenden“ anzeigen |

### Aussehen (freiwillig)

| Feld | Typ | Bedeutung |
|------|-----|-----------|
| `theme` | string | Farbwelt: `'magie'` (Brombeere und Gold), `'himmel'` (Türkis) oder `'filz'` (grüner Filztisch, Standard) |
| `tone(stepId, data, i, ctx)` | Funktion | Kartenfarbe für den Wert von Spieler `i`: `'hit'` / `'miss'` (getroffen / daneben), `'minus'`, `'low'`, `'mid'`, `'high'` (Ampel: dunkelgrün, grün, gelb, rot) oder `''` (weiß). In der Tabelle wird die Funktion mit der `id` des letzten Schritts aufgerufen |

**Neue Farbwelt:** in `style.css` einen Block `[data-theme="<name>"]` für hell **und** dunkel anlegen (Vorlage: die
vorhandenen) und in `index.html` ein Kartenbild `<symbol id="art-<name>">` ergänzen. Name nur aus Kleinbuchstaben.
Bilder selbst zeichnen. `test/aussehen.test.js` prüft, ob beides da ist.

### Eingabeschritte

```js
steps: [
  {
    id: 'punkte',
    title: 'Punkte',                     // Text oder Funktion(ctx); die Rundennummer steht schon oben
    hint: 'Kurze Erklärung',             // optional
    next: 'Weiter',                      // optional, Text des Weiter-Buttons
    fields: [
      // Zahl pro Spieler, Eingabe mit +/−; min/max dürfen Funktionen(ctx) sein; bigStep = zusätzliche ±-Buttons;
      // quick = optionale Schnell-Buttons mit festen Werten
      { key: 'punkte', type: 'number', label: 'Punkte', min: 0, max: 200, default: 0, bigStep: 10, quick: [10, -5] },
      // genau einen Spieler auswählen (Wert = Spieler-Index oder null)
      { key: 'gewinner', type: 'player', label: 'Wer hat gewonnen?' },
    ],
    extras: [ /* optional, siehe unten */ ],
  },
],
```

Die Eingaben einer Runde landen in `data`, z. B. `{ punkte: [5, 0, 12], gewinner: 2 }`.

### Zusatz-Knöpfe (`extras`, freiwillig)

Für etwas, das nur selten vorkommt, z. B. Sonderkarten. Neben der Überschrift des Schritts erscheint je Eintrag ein Knopf;
wurde er in der Runde benutzt, ist er farbig. Mehr als zwei passen auf schmalen Handys nicht nebeneinander. Beispiele in
`games/wizard.js`:

- **Mit `choices`** („Wolke“) betrifft der Zusatz einzelne Spieler: Der Knopf öffnet eine Liste mit allen Spielern und
  wenigen Auswahlfeldern. In `data` steht eine Zahl je Spieler, 0 = nichts Besonderes.
- **Ohne `choices`** („Bombe“) betrifft er die ganze Runde: Der Knopf schaltet nur an und aus. In `data` steht 1 oder 0.

| Feld | Bedeutung |
|------|-----------|
| `key` | Name in `data` (nur Kleinbuchstaben, darf sonst nirgends vorkommen). Der Eintrag entsteht erst, wenn der Knopf benutzt wird – `scoreRound` und Co. müssen auch ohne ihn rechnen (alte Spielstände!) |
| `label`, `icon` | Aufschrift und Symbol (`i-<icon>` in `index.html`). Das Symbol steht auch in der Tabelle: beim Spieler oder, ohne `choices`, unter der Rundenzahl |
| `when(ctx, data)` | Funktion: Knopf anzeigen? Meist hängt das an einem Schalter aus `options`. Für Runden, in denen der Zusatz schon benutzt wurde, immer `true` – sonst lassen sie sich nicht mehr berichtigen |
| `choices(data, i, ctx)` | Funktion: Auswahlfelder für Spieler `i` als `[{ value, label, active }]`, `null` lässt den Platz frei |
| `hint` | kurze Erklärung in der Liste (nur mit `choices`) |

Ändert ein Zusatz, was einzugeben ist, kann der `hint` des Schritts das sagen: Er darf eine Funktion `(ctx, data)` sein.

### Kontext `ctx`

`{ round, numPlayers, players, options, dealer, order }` – `round` beginnt bei 1, `dealer` ist der Index
des Gebers (rotiert jede Runde), `order` die Eingabe-Reihenfolge (links vom Geber beginnend, Geber zuletzt),
`options` die Einstellungen mit aktuellen Werten.

## Vorlage

```js
export default {
  id: 'meinspiel',
  name: 'Mein Spiel',
  theme: 'filz',
  minPlayers: 2,
  maxPlayers: 6,
  rotationLabel: 'Geber',
  winner: 'highest',
  options: [],
  manualEnd: false,
  totalRounds: () => null,
  steps: [
    {
      id: 'punkte',
      title: 'Punkte',
      fields: [{ key: 'punkte', type: 'number', label: 'Punkte', min: 0, max: 100, bigStep: 10 }],
    },
  ],
  validate: () => ({ errors: [], warnings: [], info: '' }),
  scoreRound: (data) => data.punkte.slice(),
  isGameOver: ({ totals }) => totals.some((t) => t >= 500),
  summary: () => '', // die Rundenpunkte stehen ohnehin in der Zelle
  summaryHint: '',
  playerNote: () => '',
  setupNote: () => '',
};
```

## Baukasten intern

`games/custom.js` erzeugt mit `createCustomGame(config)` ein Modul mit genau dieser Schnittstelle. Die
Konfiguration besteht nur aus Daten und wird mit `validateConfig(config)` geprüft – sie wird nie als Code
ausgeführt. Nutzertexte (Spieler- und Spielnamen) setzt die Oberfläche nur per `textContent` ein (Hilfsfunktion
`t()` in `js/app.js`). Neue Baukasten-Optionen: in `validateConfig`, `normalizeConfig`, `draftToConfig`/
`configToDraft`, im Formular (`renderBuilder`) und in `test/custom.test.js` ergänzen.

## Prompt-Vorlage für Claude Code

> Füge dem Projekt „blocklos“ das Spiel **<Name>** hinzu. Halte dich an `docs/NEUES-SPIEL.md`
> und ändere den Kern (`js/`) nicht. Regeln (MÜSSEN genau so umgesetzt werden): <Spielerzahl, Eingaben pro
> Runde, Punkteberechnung, Prüfungen, Spielende, Gewinnregel, optionale Schalter>. Schreibe Tests in
> `test/<id>.test.js`, u. a. für <wichtige Fälle>. Alle Tests mit `node --test` müssen grün sein.
> Danach committen und pushen.
