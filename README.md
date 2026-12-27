# Blocklos

**Dein digitaler Punkteblock – nie wieder Zettel suchen.**

Blocklos ersetzt den Papier-Punkteblock bei Kartenspielen – als Web-App fürs Handy am Spieltisch.
Aktuell dabei: ein Punkteblock für Wizard und ein Punkteblock für Skyjo. Mit dem **Spiel-Baukasten**
legst du in der App eigene Spielmodi an. Weitere fest eingebaute Spiele lassen sich als eigenes Modul ergänzen.

**Live-Version:** https://mustix262.github.io/blocklos/

## Was die App kann

- Spiel auswählen, Spieler eintragen und Reihenfolge festlegen (Spielerzahl wird pro Spiel geprüft)
- Geber rotiert jede Runde und wird angezeigt
- Jedes Spiel hat seine eigene Farbwelt: Wizard Brombeere und Gold, Skyjo Türkis, eigene Spiele grüner Filztisch
- Eingabe mit großen +/−-Buttons, keine Tastatur nötig (außer für die Namen); der Knopf für den nächsten Schritt bleibt unten sichtbar
- Zahlen als Spielkarten, deren Farbe etwas bedeutet: bei Wizard Ansage getroffen (grün), bei Skyjo wie eine Ampel die
  Höhe der Rundenpunkte (dunkelgrün unter 0, weiß bei 0, grün bis 14, gelb bis 29, rot ab 30)
- Tabelle wie auf dem Block: Runden als Zeilen, je Spieler Eingabe, Rundenpunkte und Gesamtstand
- Rangliste und Gesamtpunkte immer oben sichtbar; wer überholt, gleitet sichtbar an den neuen Platz
- Letzte Runde bearbeiten oder rückgängig machen
- Spielstand wird automatisch im Browser gespeichert (übersteht Neuladen); „Neues Spiel“ nur nach Bestätigung
- Spielende-Ansicht mit den ersten drei als Kartenhand
- Dark Mode, für Handy hochkant gemacht; auf Tablet und Computer stehen Eingabe und Block nebeneinander
- Installierbar auf dem Homescreen (PWA) und funktioniert offline
- Spiel-Baukasten: eigene Spielmodi anlegen, bearbeiten und löschen
- Keine Anmeldung, keine Cookies, kein Tracking, keine Inhalte von fremden Servern
- Impressum und Datenschutzerklärung

### Punkteblock für Wizard

- 3–12 Spieler; Rundenzahl = abgerundet(Karten / Spielerzahl), mit 60 Karten also 3 → 20, 4 → 15, 5 → 12, 6 → 10,
  7 → 8, 10 → 6, 12 → 5. In Runde n hat jeder n Karten
- Auf dem Startbildschirm wählbar: **so viele Runden wie möglich**. Dann zählen die Sonderkarten im Stapel als Karten mit,
  egal ob mit oder ohne Wolke und Bombe gespielt wird. Voreingestellt sind die 9 der Ausgabe zum 30. Geburtstag, zusammen
  69 Karten (3 → 23, 4 → 17, 5 → 13, 6 → 11). Andere Zahl: Einstellungen, „Sonderkarten im Stapel“. „Normal“ heißt wie in
  der Anleitung, dort bleibt es auch mit Sonderkarten bei der Rundenzahl für 60 Karten
- Ab 7 Spielern erscheint der Hinweis „Mehr als 6 Spieler ist eine Hausregel“ (das Spiel startet trotzdem)
- Pro Runde erst die Ansagen, dann die tatsächlichen Stiche
- Ansage getroffen: 20 + 10 pro Stich; daneben: −10 pro Stich Abweichung
- Die Runde lässt sich nur abschließen, wenn die Summe der Stiche der Rundenzahl entspricht
- Optional (Einstellungen oben rechts, standardmäßig aus): Summe der Ansagen darf nicht der Rundenzahl entsprechen – der letzte Ansager bekommt eine Warnung
- Optional (ebenfalls standardmäßig aus): **Sonderkarten Wolke und Bombe** der Jubiläumsausgaben. Bei den Stichen stehen dann
  zwei Knöpfe; was benutzt wurde, zeigt auch die Tabelle mit einem kleinen Symbol
  - *Wolke*: ändert die Ansage des Spielers, der den Stich mit der Wolke gewonnen hat, um eins nach oben oder unten
    (nie unter 0 oder über die Rundenzahl). Gewertet wird die neue Ansage
  - *Bombe*: Ein Stich zählt für niemanden, die Summe der Stiche muss also um eins kleiner sein als die Rundenzahl
- Höchste Punktzahl gewinnt

### Punkteblock für Skyjo

- 2–8 Spieler; pro Runde wird die Kartensumme jedes Spielers eingetragen (auch negativ)
- Auswahl, wer die Runde beendet hat: Hat diese Person nicht allein die niedrigste Rundensumme und ist ihre Summe positiv, wird sie verdoppelt
- Spielende, sobald nach einer Runde jemand 100 oder mehr Punkte hat
- Niedrigste Punktzahl gewinnt

### Spiel-Baukasten (eigene Spiele)

Auf dem Startbildschirm: die gestrichelte Karte **„Eigenes Spiel“**. Einstellbar sind:

- **Name** (Pflichtfeld, höchstens 40 Zeichen) und **Spieleranzahl** (Minimum und Maximum, 1–20)
- **Wertungsart**
  - *Punkte eintragen*: Punkte pro Spieler und Runde; Schalter „Negative Punkte erlaubt“; bis zu 4 Schnell-Buttons mit festen Werten (z. B. +10, −5)
  - *Ansage & Ergebnis* (wie Wizard): Grundwert bei Treffer, Punkte pro Stich bei Treffer und Abzug pro Stich Abweichung frei wählbar.
    Bei „Karten ÷ Spieler“ hat jeder in Runde n genau n Karten und die Summe der Stiche muss n ergeben
- **Rundenzahl**: feste Anzahl, Kartenanzahl ÷ Spieler (abgerundet) oder unbegrenzt
- **Spielende**: nach der letzten Runde, sobald jemand eine Punktegrenze erreicht, oder manuell per Button „Spiel beenden“
  (bei begrenzter Rundenzahl endet das Spiel spätestens nach der letzten Runde)
- **Gewinner**: höchste oder niedrigste Punktzahl

Fehler (z. B. Minimum größer als Maximum, leerer Name) werden direkt im Formular angezeigt; Speichern geht erst,
wenn alles stimmt. Eigene Spiele erscheinen in der Spielauswahl mit dem Hinweis „Eigenes Spiel“ und lassen sich
dort bearbeiten oder (nach Bestätigung) löschen. Ein laufendes Spiel behält eine Kopie seiner Einstellungen –
spätere Änderungen an der Vorlage betreffen erst das nächste Spiel.

## Gespeicherte Daten

Alles bleibt im Browser (localStorage), jeweils mit Versionsnummer:

| Schlüssel | Inhalt |
|-----------|--------|
| `blocklos.state` | aktueller Spielstand (Version 2) |
| `blocklos.customGames` | eigene Spiele (Version 1) |
| `blocklos.state.backup` | Sicherung eines Spielstands, der nicht geladen werden konnte |

Spielstände der ersten Version (Schlüssel `blocklos-v1`) werden beim ersten Start automatisch übernommen;
der alte Eintrag bleibt als Reserve erhalten. Ungültige oder kaputte Einträge werden übersprungen. Kann ein
Spielstand nicht geladen werden, sichert die App ihn unter `blocklos.state.backup`, bevor sie neu beginnt.

**Updates:** Bei **jeder** Änderung an der App `VERSION` in `sw.js` erhöhen, sonst kommt sie auf den Handys nicht an.
Eine neue Version wird immer als Ganzes geladen (am Browser-Cache vorbei), damit nie alte und neue Dateien gemischt
werden. Auf dem Startbildschirm erscheint sie sofort, ein laufendes Spiel wird nicht gestört.

## Auf dem Handy installieren

- **iPhone (Safari):** Seite öffnen → Teilen → „Zum Home-Bildschirm“
- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“

## Lokal starten

Die App nutzt ES-Module und braucht deshalb einen kleinen lokalen Webserver (direktes Öffnen der
`index.html` per Doppelklick funktioniert nicht). Im Projektordner zum Beispiel:

```powershell
python -m http.server 8000
```

Dann im Browser http://localhost:8000 öffnen.

## Tests

Benötigt [Node.js](https://nodejs.org/) (ab Version 20), sonst nichts – keine npm-Pakete.

```powershell
node --test
```

## Aufbau

```
index.html, style.css      Oberfläche (alle Farben und Maße als Variablen oben in style.css)
fonts/                     Schrift Gabarito (SIL Open Font License, siehe fonts/OFL.txt)
impressum.html             Impressum
datenschutz.html           Datenschutzerklärung
js/core.js                 Kern: Runden, Geber, Punkte, Rangliste, Schnittstellen-Prüfung
js/app.js                  Kern: Bildschirme, Eingabe, Baukasten-Formular
js/storage.js              Speichern mit Versionsnummer, Übernahme alter Spielstände
games/index.js             Registry aller Spiele
games/wizard.js            Spielmodul Wizard
games/skyjo.js             Spielmodul Skyjo
games/custom.js            Spiel-Baukasten: createCustomGame(config) und Prüfung der Konfiguration
test/                      Tests (node --test)
sw.js, manifest.webmanifest, icons/   Offline-Betrieb und Installation
docs/NEUES-SPIEL.md        Anleitung: weiteres Spiel hinzufügen
```

Reines HTML, CSS und JavaScript – kein Framework, keine Abhängigkeiten, kein Build-Schritt.

**Werbung:** Noch nicht eingebaut. Auf der Startseite und in der Spielende-Ansicht gibt es je einen leeren
Platzhalter `<aside class="ad-slot" data-ad-slot="…">` (in `js/app.js`, Funktion `adSlot`). Während des Spiels
wird bewusst keine Werbefläche angezeigt. Vor dem Einbau von Werbung müssen die Datenschutzerklärung
angepasst und ein Einwilligungs-Banner ergänzt werden.

## Eigene Domain (blocklos.de)

Erst ausführen, wenn die Domain gekauft ist.

1. **Domain bei GitHub bestätigen (empfohlen):** GitHub → Profilbild → *Settings* → *Pages* →
   *Add a domain* → `blocklos.de` eintragen. GitHub zeigt einen TXT-Eintrag an; diesen beim Domain-Anbieter
   anlegen und dann *Verify* klicken. Das verhindert, dass jemand anderes die Domain auf GitHub nutzt.
2. **DNS-Einträge beim Domain-Anbieter anlegen:**

   | Typ | Name | Wert |
   |-----|------|------|
   | A | `@` | `185.199.108.153` |
   | A | `@` | `185.199.109.153` |
   | A | `@` | `185.199.110.153` |
   | A | `@` | `185.199.111.153` |
   | AAAA | `@` | `2606:50c0:8000::153` |
   | AAAA | `@` | `2606:50c0:8001::153` |
   | AAAA | `@` | `2606:50c0:8002::153` |
   | AAAA | `@` | `2606:50c0:8003::153` |
   | CNAME | `www` | `mustix262.github.io` |

   Vorhandene andere A-/AAAA-Einträge für `@` (z. B. Parkseite des Anbieters) entfernen.
3. **CNAME-Datei anlegen:** im Projektordner eine Datei `CNAME` (ohne Endung) mit genau einer Zeile
   `blocklos.de`, committen und pushen. Alternativ im Repo unter *Settings* → *Pages* → *Custom domain*
   `blocklos.de` eintragen – GitHub legt die Datei dann selbst an.
4. **Warten**, bis die DNS-Einträge aktiv sind (meist Minuten, bis zu 24 Stunden). Prüfen:
   `nslookup blocklos.de` muss die vier `185.199.…`-Adressen zeigen.
5. **HTTPS erzwingen:** Repo → *Settings* → *Pages* → Haken bei *Enforce HTTPS* setzen
   (wird anklickbar, sobald GitHub das Zertifikat ausgestellt hat).
6. **Adressen in der App anpassen:** in `index.html` die Einträge `canonical`, `og:url` und `og:image`
   auf `https://blocklos.de/…` ändern, in `README.md` den Link zur Live-Version, dann in `sw.js` `VERSION`
   erhöhen, committen und pushen.

Hinweis: Gespeicherte Spielstände hängen an der Adresse. Nach dem Umzug auf blocklos.de startet die App
dort ohne die alten Spielstände von der github.io-Adresse.

## Marken und Urheberrecht

Wizard und Skyjo sind Marken ihrer jeweiligen Inhaber. Blocklos ist ein unabhängiger Punkteblock und steht
in keiner Verbindung zu den Verlagen. Die Spielnamen werden nur beschreibend verwendet.

- Keine Logos, Kartenbilder, Schachtelmotive, Farbcodes oder Anleitungstexte der Verlage. Kartenbilder, Symbole und
  App-Icon sind für Blocklos gezeichnet, alle Texte selbst geschrieben.
- Schrift: Gabarito, © 2023 The Gabarito Project Authors, SIL Open Font License 1.1 (`fonts/OFL.txt`). Die Lizenz erlaubt
  auch den Einsatz auf Seiten mit Werbung. `fonts/gabarito.woff2` ist eine verkleinerte Fassung (nur benötigte Zeichen).
