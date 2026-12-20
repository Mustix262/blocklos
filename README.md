# Blocklos

**Dein digitaler Punkteblock – nie wieder Zettel suchen.**

Blocklos ersetzt den Papier-Punkteblock bei Kartenspielen – als Web-App fürs Handy am Spieltisch.
Aktuell dabei: ein Punkteblock für Wizard und ein Punkteblock für Skyjo. Weitere Spiele lassen sich als
eigenes Modul ergänzen.

**Live-Version:** https://mustix262.github.io/blocklos/

## Was die App kann

- Spiel auswählen, Spieler eintragen und Reihenfolge festlegen (Spielerzahl wird pro Spiel geprüft)
- Geber rotiert jede Runde und wird angezeigt
- Eingabe mit großen +/−-Buttons, keine Tastatur nötig (außer für die Namen)
- Tabelle wie auf dem Block: Runden als Zeilen, je Spieler Eingabe, Rundenpunkte und Gesamtstand
- Rangliste und Gesamtpunkte immer oben sichtbar
- Letzte Runde bearbeiten oder rückgängig machen
- Spielstand wird automatisch im Browser gespeichert (übersteht Neuladen); „Neues Spiel“ nur nach Bestätigung
- Spielende-Ansicht mit Gewinner
- Dark Mode, für Handy hochkant gemacht
- Installierbar auf dem Homescreen (PWA) und funktioniert offline
- Keine Anmeldung, keine Cookies, kein Tracking, keine Inhalte von fremden Servern
- Impressum und Datenschutzerklärung (Platzhalter `[NAME]`, `[ADRESSE]`, `[E-MAIL]`, `[DATUM]` noch ausfüllen)

### Punkteblock für Wizard

- 3–6 Spieler, Rundenzahl = 60 / Spielerzahl (3 → 20, 4 → 15, 5 → 12, 6 → 10); in Runde n hat jeder n Karten
- Pro Runde erst die Ansagen, dann die tatsächlichen Stiche
- Ansage getroffen: 20 + 10 pro Stich; daneben: −10 pro Stich Abweichung
- Die Runde lässt sich nur abschließen, wenn die Summe der Stiche der Rundenzahl entspricht
- Optional (⚙ Einstellungen, standardmäßig aus): Summe der Ansagen darf nicht der Rundenzahl entsprechen – der letzte Ansager bekommt eine Warnung
- Höchste Punktzahl gewinnt

### Punkteblock für Skyjo

- 2–8 Spieler; pro Runde wird die Kartensumme jedes Spielers eingetragen (auch negativ)
- Auswahl, wer die Runde beendet hat: Hat diese Person nicht allein die niedrigste Rundensumme und ist ihre Summe positiv, wird sie verdoppelt
- Spielende, sobald nach einer Runde jemand 100 oder mehr Punkte hat
- Niedrigste Punktzahl gewinnt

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
index.html, style.css      Oberfläche
impressum.html             Impressum (Platzhalter ausfüllen)
datenschutz.html           Datenschutzerklärung (Platzhalter ausfüllen)
js/core.js                 Kern: Runden, Geber, Punkte, Rangliste, Schnittstellen-Prüfung
js/app.js                  Kern: Bildschirme, Eingabe, Speichern
games/index.js             Registry aller Spiele
games/wizard.js            Spielmodul Wizard
games/skyjo.js             Spielmodul Skyjo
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

## Marken

Wizard und Skyjo sind Marken ihrer jeweiligen Inhaber. Blocklos ist ein unabhängiger Punkteblock und steht
in keiner Verbindung zu den Verlagen. Die Spielnamen werden nur beschreibend verwendet.
