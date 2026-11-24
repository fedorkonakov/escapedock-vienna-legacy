# EscapeDock Vienna, Legacy-Website

Klassische Website mit HTML, CSS und JavaScript ohne Framework und ohne Build-Schritt.
Studienprojekt Webentwicklung und E-Commerce, HWG Wien, WS 2026/27. Live: https://fedor.it-tools.me/

## Aufbau

| Ordner / Datei | Inhalt |
|---|---|
| `index.html`, `raeume.html`, `buchen.html` | Startseite, Räume, Buchung |
| `softwaretest.html` | integrierter Softwaretest: Requirements, Testlauf im Browser, Findings, Nachweise |
| `impressum.html`, `datenschutz.html`, `404.html` | Rechtliches und Fehlerseite |
| `css/style.css` | Design-System: Farben, Schriften, Buttons, Header, Footer, Formulare |
| `css/pages.css`, `css/app.css` | Startseite und Räume; Buchung, Softwaretest, Rechtliches |
| `js/main.js` | auf jeder Seite: Menü, Einwilligung, Einblendungen, Hilfsfunktionen |
| `js/data.js` | `fetch()` für die JSON-Dateien und die APIs Open-Meteo und Nager.Date |
| `js/booking-core.js` | Buchungslogik ohne DOM (Startzeiten, Belegung, Validierung, Preis) |
| `js/home.js`, `js/rooms.js`, `js/booking-ui.js` | Verhalten der einzelnen Seiten |
| `js/qa-tests.js`, `js/softwaretest.js` | die 36 automatischen Tests und ihre Anzeige |
| `data/*.json` | Räume, Zeitplan, Preise, Feiertage, Requirements, Testprotokoll, Findings |
| `img/`, `fonts/`, `evidence/` | Bilder als WebP, lokale Schriften, Screenshots der manuellen Tests |
| `_dev/` | Header und Footer zum Kopieren in alle Seiten, Versionsdatei, Deployment (wird nicht ausgeliefert) |

## In VS Code starten

1. Ordner `legacy` in VS Code öffnen und die empfohlenen Erweiterungen installieren (Live Server, Prettier).
2. Unten rechts auf "Go Live" klicken oder `index.html` mit Rechtsklick "Open with Live Server" öffnen.
3. Die Seite läuft auf http://127.0.0.1:5500/. Ein lokaler Server ist nötig, weil `fetch()` aus `file://` nicht funktioniert.

Header oder Footer ändern: `_dev/header.html` bzw. `_dev/footer.html` bearbeiten, dann `node _dev/sync-partials.mjs`.

## Tests

`softwaretest.html` öffnen. Beim ersten Besuch läuft der Test automatisch, danach über "Erneut ausführen".
Das Ergebnis lässt sich als CSV im Format der Testprotokoll-Vorlage exportieren.

## Deployment

`powershell -ExecutionPolicy Bypass -File .\_dev\deploy.ps1 -RemoteDir "/<Ordner>"` erzeugt `data/version.json` aus dem Git-Stand
und lädt die Seite per SFTP hoch (WinSCP, das Passwort wird beim Verbinden abgefragt).
