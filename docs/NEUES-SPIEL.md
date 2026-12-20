# Neues Spiel hinzufügen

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

## Schnittstelle (Pflicht)

| Feld | Typ | Bedeutung |
|------|-----|-----------|
| `id` | string | eindeutig, klein, z. B. `'skyjo'` (wird gespeichert – nie ändern) |
| `name` | string | Anzeigename |
| `minPlayers`, `maxPlayers` | number | erlaubte Spielerzahl |
| `rotationLabel` | string | Bezeichnung der rotierenden Rolle, z. B. `'Geber'` oder `'Startspieler'` |
| `winner` | `'highest'` \| `'lowest'` | Gewinnregel |
| `options` | Array | optionale Regel-Schalter: `{ id, label, description, default: false }` |
| `steps` | Array | Eingabeschritte pro Runde (siehe unten) |
| `validate(stepId, data, ctx)` | Funktion | Prüfung der Eingabe → `{ errors: [], warnings: [{ player?, text }], info: '' }`. Fehler sperren das Weitergehen, Warnungen fragen nach |
| `scoreRound(data, ctx)` | Funktion | Punkte der Runde → Array, ein Wert je Spieler |
| `isGameOver({ roundsPlayed, numPlayers, totals, options })` | Funktion | `true`, wenn das Spiel nach dieser Runde vorbei ist |
| `totalRounds(numPlayers)` | Funktion | feste Rundenzahl oder `null` (offen) |
| `summary(data, i, ctx)` | Funktion | kurzer Text für die Tabellenzelle von Spieler `i` |
| `summaryHint` | string | Erklärung zu `summary` (steht über der Tabelle) |

Optional: `playerNote(stepId, data, i, ctx)` → kleiner Hinweis unter dem Namen während der Eingabe.

### Eingabeschritte

```js
steps: [
  {
    id: 'punkte',
    title: (c) => `Runde ${c.round}`,   // Text oder Funktion(ctx)
    hint: 'Kurze Erklärung',             // optional
    next: 'Weiter',                      // optional, Text des Weiter-Buttons
    fields: [
      // Zahl pro Spieler, Eingabe mit +/−; min/max dürfen Funktionen(ctx) sein; bigStep = zusätzliche ±-Buttons
      { key: 'punkte', type: 'number', label: 'Punkte', min: 0, max: 200, default: 0, bigStep: 10 },
      // genau einen Spieler auswählen (Wert = Spieler-Index oder null)
      { key: 'gewinner', type: 'player', label: 'Wer hat gewonnen?' },
    ],
  },
],
```

Die Eingaben einer Runde landen in `data`, z. B. `{ punkte: [5, 0, 12], gewinner: 2 }`.

### Kontext `ctx`

`{ round, numPlayers, players, options, dealer, order }` – `round` beginnt bei 1, `dealer` ist der Index
des Gebers (rotiert jede Runde), `order` die Eingabe-Reihenfolge (links vom Geber beginnend, Geber zuletzt),
`options` die Regel-Schalter mit aktuellen Werten.

## Vorlage

```js
export default {
  id: 'meinspiel',
  name: 'Mein Spiel',
  minPlayers: 2,
  maxPlayers: 6,
  rotationLabel: 'Geber',
  winner: 'highest',
  options: [],
  totalRounds: () => null,
  steps: [
    {
      id: 'punkte',
      title: (c) => `Runde ${c.round}`,
      fields: [{ key: 'punkte', type: 'number', label: 'Punkte', min: 0, max: 100, bigStep: 10 }],
    },
  ],
  validate: () => ({ errors: [], warnings: [], info: '' }),
  scoreRound: (data) => data.punkte.slice(),
  isGameOver: ({ totals }) => totals.some((t) => t >= 500),
  summary: (data, i) => String(data.punkte[i]),
  summaryHint: 'Punkte',
};
```

## Prompt-Vorlage für Claude Code

> Füge dem Projekt „blocklos“ das Spiel **<Name>** hinzu. Halte dich an `docs/NEUES-SPIEL.md`
> und ändere den Kern (`js/`) nicht. Regeln (MÜSSEN genau so umgesetzt werden): <Spielerzahl, Eingaben pro
> Runde, Punkteberechnung, Prüfungen, Spielende, Gewinnregel, optionale Schalter>. Schreibe Tests in
> `test/<id>.test.js`, u. a. für <wichtige Fälle>. Alle Tests mit `node --test` müssen grün sein.
> Danach committen und pushen.
