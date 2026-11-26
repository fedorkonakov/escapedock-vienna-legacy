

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

## Dokumentation

| Datei | Inhalt |
|---|---|
| [`docs/DOKUMENTATION.md`](docs/DOKUMENTATION.md) | 13 Requirements, 36 automatische Tests, manuelles Testprotokoll M-01 bis M-07, Findings F-01 bis F-14 mit Ursache, Behebung und Nachtest |
| `softwaretest.html` | dieselben Inhalte interaktiv, mit Testlauf im Browser |
| `data/requirements.json`, `data/testprotokoll.json`, `data/findings.json` | Quelldaten der Dokumentation |
| `evidence/` | Screenshots zu den manuellen Tests |

Nach Änderungen an diesen Daten `node _dev/docs.mjs` ausführen, dann ist `docs/DOKUMENTATION.md` wieder aktuell.
Jede Behebung eines Findings steht in einem eigenen Commit, die Commit-Nummer ist beim Finding vermerkt.

## Deployment

`powershell -ExecutionPolicy Bypass -File .\_dev\deploy.ps1 -RemoteDir "/home/www/web/student/fedor"` erzeugt `data/version.json`
aus dem Git-Stand und lädt die Seite per SFTP hoch (WinSCP). Server und Benutzer kommen aus den Umgebungsvariablen
`ED_SFTP_HOST` und `ED_SFTP_USER`, das Passwort fragt WinSCP beim Verbinden ab.

Stand 26.11.2026: Der Upload auf fedor.it-tools.me war nicht möglich, weil der SFTP-Server im eigenen Ordner keine Dateien
annahm (Fehlercode 4, Diagnose mit `-Diag`). Nach Rückmeldung des Lehrenden erfolgt die Abgabe über dieses Repository
(Testfall M-07 im Testprotokoll).
