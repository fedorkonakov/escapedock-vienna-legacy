# Dokumentation der Legacy-Website

Projekt: EscapeDock Vienna, Legacy-Website. Grundlage: Legacy-Projekt laut LV-Unterlagen (HTML/CSS, JavaScript, REST/JSON, Git, Deployment, integrierter Softwaretest) und die gemeinsamen Qualitäts-Requirements GEN-01 bis GEN-10 des Kurses, auf die Legacy-Seite übertragen.

Diese Datei wird mit `node _dev/docs.mjs` aus `data/requirements.json`, `data/testprotokoll.json`, `data/findings.json` und `js/qa-tests.js` erzeugt. Die interaktive Fassung mit Testlauf im Browser ist `softwaretest.html`.

## Inhalt

1. [Requirements](#1-requirements)
2. [Automatische Tests](#2-automatische-tests)
3. [Manuelles Testprotokoll](#3-manuelles-testprotokoll)
4. [Findings](#4-findings)

## 1. Requirements

| ID | Requirement | Beschreibung | Quelle | Tests |
|---|---|---|---|---|
| L-01 | Struktur und Semantik | Jede Seite hat lang, Titel, Beschreibung, genau eine h1, Landmarks (header, nav, main, footer) und eine Überschriftenfolge ohne Sprünge. | HTML/CSS, GEN-04 | A-01, A-02, A-03 |
| L-02 | Responsive Layout | Bei 375 px, 768 px und 1440 px Breite gibt es kein horizontales Scrollen; Spalten stapeln sich auf dem Smartphone. | HTML/CSS, GEN-01 | A-04, A-05, M-04 |
| L-03 | Navigation und Orientierung | Alle internen Links funktionieren, der Skip-Link ist das erste Fokusziel, das mobile Menü meldet seinen Zustand. Der Weg zur Buchung ist von jeder Seite aus sichtbar. | GEN-02 | A-06, A-07, A-08, M-01 |
| L-04 | Räume aus JSON | Mindestens zwei Räume mit Beschreibung, Schwierigkeitsgrad und Bild werden per fetch() aus data/rooms.json geladen und dargestellt. Laden und Fehler sind sichtbar. | REST/JSON, USE-01 | A-09, A-10, A-11, A-12, A-13 |
| L-05 | Live-Daten über REST-APIs | Wetter (Open-Meteo) und Feiertage (Nager.Date) werden live per fetch() geladen, aber erst nach Zustimmung. Ohne Zustimmung gibt es keine Anfrage an fremde Server. | REST/JSON, GEN-07 | A-14, A-15, A-16 |
| L-06 | Slot buchen | Besucher wählen Raum, Datum und eine freie Startzeit und legen eine Reservierung an. | Interaktion und DOM, USE-02 | A-17, A-26, M-02 |
| L-07 | Belegung berücksichtigen | Belegte, gesperrte und vergangene Startzeiten werden nicht als frei angeboten. Ein Slot gehört immer zum gewählten Raum. Doppelbuchung ist nicht möglich. | USE-03 | A-18, A-19, A-20, A-21, A-26 |
| L-08 | Formulare und Validierung | Pflichtfelder, ungültige E-Mail, Telefon und Gruppengröße außerhalb der Raumgrenzen werden mit konkreter Meldung am Feld abgefangen. | GEN-05 | A-22, A-23, A-24, M-03 |
| L-09 | Bestätigung | Nach Abschluss erscheint eine Bestätigung mit Buchungsnummer, Raum, Tag, Uhrzeit, Personen und Preis. Die Reservierung ist unter Meine Reservierungen sichtbar und stornierbar. | USE-04 | A-25, A-26, M-02 |
| L-10 | Barrierefreiheit | Alle Bilder haben alt, alle Felder ein Label, alle Bedienelemente einen Namen. Die ganze Buchung geht nur mit Tastatur, der Fokus ist sichtbar. | GEN-03, GEN-04 | A-27, A-28, A-29, M-01, M-05 |
| L-11 | Impressum, Datenschutz, keine Cookies | Impressum und Datenschutzerklärung sind von jeder Seite erreichbar. Die Seite setzt keine Cookies. | GEN-06, GEN-07 | A-30, A-31 |
| L-12 | Technische Qualität | HTTPS auf der Subdomain, eigene 404-Seite, keine JavaScript-Fehler, kein Bild über 300 KB. | GEN-08, GEN-09, GEN-10 | A-32, A-33, A-34, A-35, M-06 |
| L-13 | Git und Deployment | Die Entwicklung ist in Git nachvollziehbar, der finale Stand ist mit einem Tag gekennzeichnet und auf fedor.it-tools.me veröffentlicht. | Git, Deployment | A-36, M-07 |

## 2. Automatische Tests

Die Tests laufen in `softwaretest.html` im Browser. Sie laden die Seiten in unsichtbaren iframes und prüfen sie wie ein Mensch. Ergebnis eines Laufs: [Screenshot](../evidence/a-lauf-2-ergebnis.webp).

| ID | Req. | Bereich | Test | Vorbedingung | Schritte | Erwartet |
|---|---|---|---|---|---|---|
| A-01 | L-01 | Struktur | Kopfdaten und genau eine h1 pro Seite | Alle sechs Seiten erreichbar | Jede Seite laden, lang, title, meta description und Anzahl h1 prüfen | lang="de-AT", Titel und Beschreibung vorhanden, genau eine h1 |
| A-02 | L-01 | Struktur | Überschriften ohne übersprungene Ebene | Seiten vollständig gerendert (auch per JS erzeugte Inhalte) | Alle h1 bis h6 in Dokumentreihenfolge lesen, Sprünge nach unten suchen | Keine Ebene wird übersprungen (z. B. kein h1 direkt gefolgt von h3) |
| A-03 | L-01 | Struktur | Landmarks header, nav, main, footer | Alle Seiten erreichbar | Je Seite nach header, nav[aria-label], main#main und footer suchen | Alle vier Landmarks vorhanden, main hat id="main" |
| A-04 | L-02 | Responsive | Kein horizontales Scrollen bei 375 px | Ansicht 375 x 812 | Seiten in 375 px breitem Rahmen laden, scrollWidth mit Breite vergleichen | scrollWidth ≤ 375 auf allen Seiten |
| A-05 | L-02 | Responsive | Kein horizontales Scrollen bei 768 px | Ansicht 768 x 1024 | Wie A-04 mit 768 px | scrollWidth ≤ 768 auf allen Seiten |
| A-06 | L-03 | Navigation | Alle internen Links und Sprungziele funktionieren | Alle Seiten erreichbar | Alle a[href] sammeln, interne Ziele per fetch() abrufen, Anker im Zieldokument suchen | Jedes interne Ziel antwortet mit 200, jeder Anker existiert |
| A-07 | L-03 | Navigation | Skip-Link ist das erste Fokusziel | Startseite geladen | Erstes fokussierbares Element im DOM bestimmen | a.skip-link mit href="#main" |
| A-08 | L-03 | Navigation | Mobiles Menü meldet seinen Zustand | Ansicht 375 px | Menü-Knopf klicken, aria-expanded und Sichtbarkeit der Navigation prüfen, Escape drücken | aria-expanded wechselt false → true → false, Navigation wird sichtbar und wieder versteckt |
| A-09 | L-04 | Daten | rooms.json: mindestens zwei vollständige Räume | data/rooms.json erreichbar | Datei per fetch() laden, Pflichtfelder je Raum prüfen | ≥ 2 Räume mit id, name, story, difficulty 1 bis 5, minPlayers ≤ maxPlayers, image, alt |
| A-10 | L-04 | Daten | Alle Raumbilder existieren in allen Größen | rooms.json geladen | Für jedes Bild alle WebP-Varianten abrufen | Jede Variante antwortet mit 200 und Typ image/webp |
| A-11 | L-04 | Daten | Zeitplan und Preise sind konsistent | schedule.json und prices.json erreichbar | Slot-Format, Sortierung und Preise für 2 bis 6 Personen prüfen | Alle Slots HH:MM aufsteigend, für jede Gruppengröße 2 bis 6 ein Preis |
| A-12 | L-04 | Daten | Startseite zeigt alle Räume aus der JSON-Datei | Startseite | Startseite laden, gerenderte Raumkarten zählen, Statuszeile lesen | Anzahl Karten = Anzahl Räume, Status meldet Erfolg |
| A-13 | L-04 | Daten | Fehlerfall: Datei fehlt | Keine | fetchJSON() mit einer nicht existierenden Datei aufrufen | DataError mit Status 404 und verständlicher Meldung statt Absturz |
| A-14 | L-05 | API | Open-Meteo liefert das Wetter in Wien | Live-Daten erlaubt | GET api.open-meteo.com/v1/forecast für Wien | Status 200, current.temperature_2m ist eine Zahl |
| A-15 | L-05 | API | Nager.Date liefert österreichische Feiertage | Live-Daten erlaubt | GET date.nager.at/api/v3/PublicHolidays/{Jahr}/AT | Liste enthält den Nationalfeiertag am 26. Oktober |
| A-16 | L-05 | API | Ohne Zustimmung keine Anfrage an fremde Server | Einwilligung auf "abgelehnt" gesetzt | Startseite laden, alle Netzwerk-Ressourcen auf fremde Hosts prüfen, Einwilligung danach zurücksetzen | 0 Anfragen an Open-Meteo, Nager.Date oder andere fremde Hosts |
| A-17 | L-06 | Logik | Startzeiten je Wochentag, Feiertag und Schließtag | schedule.json geladen | slotsFor() für Samstag, Montag, einen Feiertag und den 24.12. aufrufen | Samstag 10 Slots, Montag 6, Feiertag wie Sonntag (8), 24.12. keine |
| A-18 | L-07 | Logik | Belegter Slot gilt nur für seinen Raum | Eine Testbuchung im Speicher (nur im Test) | Slot in Raum A buchen, Status in Raum A und Raum B abfragen | Raum A: belegt, Raum B: frei (sofern dort nicht simuliert belegt) |
| A-19 | L-07 | Logik | Gesperrter Slot (Wartung) ist nicht buchbar | Sperre in schedule.json: Schleuse dienstags 14:30 | Status für Schleuse am nächsten Dienstag 14:30 abfragen und Buchung validieren | Status blocked mit Grund, Validierung lehnt ab |
| A-20 | L-07 | Logik | Vergangene und zu weit entfernte Termine | Keine | Status für gestern, heute 00:00 (Vorlaufzeit) und heute + 91 Tage abfragen | past, past bzw. invalid, out-of-range |
| A-21 | L-07 | Logik | Simulierte Auslastung ist stabil | occupancy in schedule.json | Belegung für 200 Kombinationen zweimal berechnen, Quote messen | Beide Durchläufe identisch, Quote zwischen 15 und 60 % |
| A-22 | L-08 | Validierung | Leeres Formular wird vollständig abgefangen | Keine | validateBooking({}) aufrufen | Fehler für Raum, Datum, Startzeit, Personen, Name, E-Mail, Datenschutz |
| A-23 | L-08 | Validierung | Grenzwerte Gruppengröße je Raum | Gültiger Termin in der Zukunft | Schleuse mit 2, 3, 6, 7 Personen und Frachtraum 7 mit 5 und 6 validieren | Schleuse: 2 und 7 abgelehnt, 3 und 6 ok; Frachtraum 7: 5 ok, 6 abgelehnt |
| A-24 | L-08 | Validierung | E-Mail, Telefon und Name | Keine | Gültige und ungültige Werte validieren | a@b, test@, Telefon mit Buchstaben, Name mit Ziffern abgelehnt; name@domain.at, +43 1 234 56 78 akzeptiert |
| A-25 | L-09 | Logik | Buchungsnummer: Format und Eindeutigkeit | Keine | 500 Nummern für denselben Tag erzeugen | Alle im Format ED-JJMMTT-XXXX, keine doppelt |
| A-26 | L-06 | Ende-zu-Ende | Buchung durchklicken, Dreifachklick, danach belegt | Eigene Reservierungen werden gesichert und nach dem Test wiederhergestellt | buchen.html laden, Café wählen, ersten freien Tag und Slot anklicken, Daten eingeben, Absenden dreimal klicken, Bestätigung prüfen, Seite neu laden, denselben Slot prüfen | Genau eine Reservierung mit gültiger Nummer, Bestätigung sichtbar, Slot danach "belegt" und nicht wählbar |
| A-27 | L-10 | Barrierefreiheit | Jedes Bild hat ein alt-Attribut | Seiten gerendert | Alle img ohne alt-Attribut suchen; inhaltstragende Bilder auf leeres alt prüfen | Kein img ohne alt; Bilder außerhalb von aria-hidden-Bereichen haben einen Text |
| A-28 | L-10 | Barrierefreiheit | Jedes Formularfeld hat ein Label | Seiten gerendert | Für alle input, select, textarea den zugänglichen Namen bestimmen (label, aria-label, aria-labelledby) | Kein Feld ohne Namen |
| A-29 | L-10 | Barrierefreiheit | Buttons und Links haben einen Namen | Seiten gerendert | Für alle a und button Text oder aria-label prüfen | Kein Bedienelement ohne Namen |
| A-30 | L-11 | Recht | Impressum und Datenschutz von jeder Seite erreichbar | Alle Seiten | Im Footer jeder Seite nach Links auf impressum.html und datenschutz.html suchen | Beide Links auf allen Seiten |
| A-31 | L-11 | Recht | Keine Cookies | Alle Seiten wurden in diesem Testlauf geladen | document.cookie lesen | Leer |
| A-32 | L-12 | Technik | HTTPS auf der Subdomain | Aufruf über fedor.it-tools.me | location.protocol prüfen | https: |
| A-33 | L-12 | Technik | Eigene 404-Seite | Keine | Nicht existierende Adresse abrufen | Status 404 und eigene Seite mit Link zur Startseite |
| A-34 | L-12 | Technik | Kein geladenes Bild über 300 KB | Startseite und Räume-Seite bei 1440 px | Alle tatsächlich geladenen Bilder (currentSrc) abrufen und Größe messen | Jedes Bild ≤ 300 KB |
| A-35 | L-12 | Technik | Keine JavaScript-Fehler beim Laden | Fehlersammler in main.js aktiv | Jede Seite laden und window.__edErrors auslesen | Keine Fehler |
| A-36 | L-13 | Git | Ausgelieferter Stand ist ein Git-Commit | data/version.json beim Deployment erzeugt | version.json laden, Commit-Hash und Tag prüfen | Commit-Hash mit 7 Zeichen, Tag des finalen Stands gesetzt |

## 3. Manuelles Testprotokoll

| ID | Req. | Test | Status |
|---|---|---|---|
| M-01 | L-10 | Buchung nur mit der Tastatur | PASS |
| M-02 | L-06 | Buchung und Storno im zweiten Browser | PASS |
| M-03 | L-08 | Unvollständige Reservierung | PASS |
| M-04 | L-02 | Darstellung bei 375, 768 und 1440 px | PASS |
| M-05 | L-10 | Accessibility-Baum der Buchung | PASS |
| M-06 | L-12 | Console und Network ohne Fehler | PASS |
| M-07 | L-13 | Live auf fedor.it-tools.me | BLOCKED |

### M-01: Buchung nur mit der Tastatur

- Requirement: L-10, Bereich: Tastatur
- Vorbedingung: Startseite, Maus nicht benutzen
- Schritte: Tab zum Skip-Link, Enter. Tab durch die Navigation zu Raum buchen. Raum mit Pfeiltasten wählen, Weiter. Im Kalender mit Pfeiltasten einen Tag, Enter. Startzeit mit Pfeiltasten. Formular ausfüllen, Leertaste für die Checkbox, Enter auf Prüfen und Reservieren. Escape im mobilen Menü.
- Erwartet: Jedes Element erreichbar, Fokus immer sichtbar, Reihenfolge logisch, keine Tastaturfalle, Reservierung möglich
- Tatsächlich: Erster Durchgang: alles erreichbar, aber im Kalender war jeder Tag ein eigener Tab-Stopp (F-09). Nach der Behebung: 10 Tabs bis zur Raumwahl, Pfeiltasten wählen Café Morgenrot 1913, Enter öffnet Schritt 2 und setzt den Fokus auf dessen Überschrift, ein Tab in den Kalender, Pfeiltasten, Enter wählt Mi 25.11., ein Tab zu den Startzeiten, Pfeiltaste wählt 19:00, Formular mit Tab und Leertaste, Enter reserviert. Bestätigung ED-261125-6MQ4 bekommt den Fokus. Fokusrahmen überall sichtbar, keine Falle. Escape schließt das mobile Menü (zusätzlich automatisch in A-08).
- Status: PASS
- Nachweise: [Skip-Link mit Fokus](../evidence/m-01-1-skiplink.webp), [Kalendertag mit Fokus](../evidence/m-01-2-kalender-fokus.webp), [Checkbox mit Fokus](../evidence/m-01-3-formular-fokus.webp), [Bestätigung](../evidence/m-01-4-bestaetigung.webp), Chromium 156, 1440 x 900, 23.11.2026 20:23 bis 20:27

### M-02: Buchung und Storno im zweiten Browser

- Requirement: L-06, Bereich: Ende-zu-Ende
- Vorbedingung: Zweiter Browser: Microsoft Edge 158 mit leerem Profil (per Skript tools/edge-m02.mjs gesteuert), erster Browser: Chromium 156 (M-01)
- Schritte: In beiden Browsern: Raum, Tag, freie Startzeit wählen, Daten eingeben, reservieren. Unter Meine Reservierungen stornieren. Denselben Slot erneut aufrufen.
- Erwartet: Bestätigung mit Buchungsnummer in beiden Browsern, nach Storno ist der Slot wieder frei
- Tatsächlich: Edge 158: Frachtraum 7, 23.11.2026 22:00, Bestätigung ED-261123-K4V4. Beim erneuten Aufruf des Tages ist 22:00 deaktiviert mit Namen "22:00 Uhr, belegt". Storno zweistufig (Stornieren, Wirklich stornieren?), danach "22:00 Uhr, frei" und wählbar. Kompletter automatischer Testlauf in Edge: 32 PASS, 0 FAIL, 4 BLOCKED (A-14/A-15 weil Live-Daten im Testprofil abgelehnt, A-32 HTTPS nur live, A-36 Tag erst beim finalen Stand), 23,9 s. Einschränkung: Firefox ist auf dem Testrechner nicht installiert; beide Browser nutzen die Chromium-Engine.
- Status: PASS
- Nachweise: [Edge: Bestätigung](../evidence/m-02-1-edge-bestaetigung.webp), [Edge: nach Storno](../evidence/m-02-2-edge-storniert.webp), [Edge: Testlauf](../evidence/m-02-3-edge-testlauf.webp), Edg/158.0.4370.33 headless, 1280 x 900, 23.11.2026 20:50

### M-03: Unvollständige Reservierung

- Requirement: L-08, Bereich: Formular
- Vorbedingung: Buchung bis Schritt 3, Raum Blackout, 25.11.2026 19:00
- Schritte: Name leer lassen, E-Mail "kein-at-zeichen" eingeben, Checkbox nicht setzen, auf Angaben prüfen klicken.
- Erwartet: Kein Weiterkommen, drei konkrete Meldungen an den Feldern, Fokus springt ins erste fehlerhafte Feld
- Tatsächlich: Kein Weiterkommen. Meldungen an Name, E-Mail (mit Beispiel name@domain.at) und Datenschutz-Checkbox. Fokus im Feld Name.
- Status: PASS
- Nachweise: [Screenshot M-03](../evidence/m-03-validierung.webp), Chromium 156, 1440 x 900, 23.11.2026 19:59

### M-04: Darstellung bei 375, 768 und 1440 px

- Requirement: L-02, Bereich: Responsive
- Vorbedingung: Responsive-Ansicht im Browser
- Schritte: Startseite, Räume, Buchung bei 375 x 812, 768 x 1024 und 1440 x 900 durchscrollen.
- Erwartet: Keine Überlappung, keine abgeschnittenen Texte, Buttons mindestens 44 px hoch, Menü auf dem Smartphone bedienbar
- Tatsächlich: Erster Durchgang FAIL mit drei Findings: mobiles Menü abgeschnitten (F-10), gequetschte Abschnittsköpfe (F-11), Hero blieb in einem Hintergrund-Tab geschlossen (F-12). Nach den Behebungen: 375 px Startseite, Menü, Räume, Preise und Buchung ohne Überlappung, Buttons in voller Breite und 52 px hoch; 768 px Buchung mit Zusammenfassung über dem Formular; 1440 px siehe M-01. Kein seitliches Scrollen (zusätzlich A-04 und A-05).
- Status: PASS
- Nachweise: [Menü vorher](../evidence/m-04-1-menue-vorher-375.webp), [Menü nachher](../evidence/m-04-2-menue-nachher-375.webp), [Abschnittskopf vorher](../evidence/m-04-3-kopf-vorher-375.webp), [Abschnittskopf nachher](../evidence/m-04-4-kopf-nachher-375.webp), [Hero 375](../evidence/m-04-5-hero-375.webp), [Preise 375](../evidence/m-04-6-preise-375.webp), [Buchung 375](../evidence/m-04-7-buchung-375.webp), [Buchung 768](../evidence/m-04-8-buchung-768.webp), Chromium 156, Geräteansicht 375 x 812 und 768 x 1024, 23.11.2026 20:28 bis 20:36

### M-05: Accessibility-Baum der Buchung

- Requirement: L-10, Bereich: Screenreader
- Vorbedingung: Buchungsseite, Accessibility-Baum des Browsers
- Schritte: Baum für Schritt 1 und 2 lesen: Namen und Rollen von Raum-Auswahl, Kalendertagen, Startzeiten und Statusmeldungen prüfen.
- Erwartet: Räume als Radiogruppe, Tage mit vollem Datum und freien Terminen, belegte Startzeiten als deaktiviert mit Text belegt
- Tatsächlich: Erster Durchgang: Räume als Radiogruppe, Kalendertage mit vollem Datum und Zahl freier Termine ("Dienstag, 24. November, 5 Termine frei"), Statusmeldung als role=status. Aber die Optionen hießen "blackout" bzw. "14:30" ohne Zustand (F-13). Nach der Behebung: "Die Schleuse", "16:00 Uhr, frei", "14:30 Uhr, gesperrt, Wartung der Wassertechnik"; gesperrte und belegte Zeiten sind deaktiviert. Überschriften h1, h2 je Schritt, h3 Kalender.
- Status: PASS
- Nachweise: Accessibility-Baum aus dem Browser-Werkzeug, buchen.html?raum=schleuse, Dienstag 24.11.2026 gewählt, Chromium 156, 1440 x 900, 23.11.2026 20:40

### M-06: Console und Network ohne Fehler

- Requirement: L-12, Bereich: Technik
- Vorbedingung: DevTools geöffnet, Cache deaktiviert
- Schritte: Alle Seiten laden, Console auf Fehler und Network auf Status 4xx/5xx prüfen.
- Erwartet: Keine Fehler in der Console, kein fehlgeschlagener Request
- Tatsächlich: Erster Durchgang: InvalidStateError aus abgebrochenen Seitenübergängen (F-14). Nach der Behebung in frischem Tab: index, raeume, nach 0,3 s buchen, impressum, datenschutz, raeume. Console leer, 89 Requests, alle 200. Hinweis: softwaretest.html ruft in A-13 und A-33 absichtlich nicht existierende Adressen auf; die zwei 404 dort sind Teil des Tests.
- Status: PASS
- Nachweise: Console- und Network-Protokoll des Browser-Werkzeugs, Tab 2, Chromium 156, 1440 x 900, 23.11.2026 20:44

### M-07: Live auf fedor.it-tools.me

- Requirement: L-13, Bereich: Deployment
- Vorbedingung: Upload per SFTP abgeschlossen
- Schritte: https://fedor.it-tools.me/ öffnen, alle Seiten aufrufen, Footer-Version mit git log vergleichen, Softwaretest live ausführen.
- Erwartet: HTTPS ohne Warnung, Footer zeigt den getaggten Commit, A-32 und A-36 PASS
- Tatsächlich: Nicht durchführbar: Der SFTP-Server nahm am 24.11.2026 im eigenen Ordner keine Dateien und keine Ordner an (Fehlercode 4 "Failure", geprüft mit _dev/deploy.ps1 -Diag). Laut Rückmeldung des Lehrenden vom 26.11.2026 erfolgt die Abgabe über das GitHub-Repository, ein Deployment auf der Subdomain ist nicht mehr erforderlich.
- Status: BLOCKED
- Nachweise: keine

## 4. Findings

| ID | Finding | Schwere | Status |
|---|---|---|---|
| F-01 | Hero-Überschrift drückt die Buttons unter den sichtbaren Bereich | mittel | behoben |
| F-02 | Umlaut-Punkte in Großbuchstaben abgeschnitten | mittel | behoben |
| F-03 | Öffnungszeiten brechen in der Karte um | niedrig | behoben |
| F-04 | Fehlende Datei data/version.json erzeugt auf jeder Seite einen 404 | niedrig | behoben |
| F-05 | Raumbilder wurden doppelt geladen | mittel | behoben |
| F-06 | Kalender über 900 px hoch | niedrig | behoben |
| F-07 | Buchungsseite springt von h1 direkt auf h3 | mittel | behoben |
| F-08 | Datenschutzseite bei 375 px breiter als der Bildschirm | hoch | behoben |
| F-09 | Kalender kostet bis zu 31 Tab-Drücke | mittel | behoben |
| F-10 | Mobiles Menü auf Header-Höhe abgeschnitten | hoch | behoben |
| F-11 | Abschnittsköpfe auf dem Smartphone gequetscht | mittel | behoben |
| F-12 | Eingangsanimation blieb geschlossen, wenn der Tab im Hintergrund lud | mittel | behoben |
| F-13 | Startzeiten ohne Zustand im Namen | mittel | behoben |
| F-14 | Konsolenfehler bei schnellem Seitenwechsel | niedrig | behoben |

### F-01: Hero-Überschrift drückt die Buttons unter den sichtbaren Bereich

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Visuelle Prüfung bei 1440 x 900 (Vorbereitung M-04))
- Beobachtung: Die vierzeilige h1 war bei 1440 x 900 über 550 px hoch; Buchen-Button und Live-Zeile lagen unter dem Falz.
- Ursache: Schriftgröße nur an der Breite (vw) ausgerichtet, nicht an der Höhe des Fensters.
- Behebung: Größe mit clamp(3rem, min(1rem + 5.6vw, 12.5svh), 7.6rem) auch an die Höhe gebunden, Zeilen auf drei reduziert.
- Nachtest: Bei 1440 x 900 sind Überschrift, Text, beide Buttons und die Live-Zeile im ersten Bildschirm. Enthalten in Commit 45bd861.

### F-02: Umlaut-Punkte in Großbuchstaben abgeschnitten

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Visuelle Prüfung der Startseite)
- Beobachtung: "Vier Räume" und "Gebaut für Getreide" wurden als RAUME und FUR angezeigt.
- Ursache: Die Zeilen-Animation blendet über overflow: hidden ein; bei line-height 0.9 lagen die Punkte über Ä und Ü außerhalb der Zeilenbox.
- Behebung: Zeilenbox oben um 0.16em erweitert und mit negativem Margin ausgeglichen, Layout bleibt gleich.
- Nachtest: RÄUME und FÜR vollständig sichtbar. Enthalten in Commit a2fde4f.

### F-03: Öffnungszeiten brechen in der Karte um

- Schwere: niedrig, Status: behoben, gefunden am 23.11.2026 (Visuelle Prüfung des Abschnitts Anfahrt bei 1440 px)
- Beobachtung: "14:00 bis 23:30" stand in zwei Zeilen, die Tabelle wirkte unruhig.
- Ursache: Schmale dritte Spalte, Zeitangabe ohne white-space: nowrap.
- Behebung: Zeitspalte mit nowrap und kleinerer Monospace-Schrift.
- Nachtest: Alle Zeilen einzeilig bei 1440 und 1024 px. Enthalten in Commit 45bd861.

### F-04: Fehlende Datei data/version.json erzeugt auf jeder Seite einen 404

- Schwere: niedrig, Status: behoben, gefunden am 23.11.2026 (Network-Tab im Browser (Vorbereitung M-06))
- Beobachtung: GET data/version.json antwortete auf allen Seiten mit 404, die Konsole zeigte einen Fehler.
- Ursache: Die Versionszeile im Footer lädt die Datei, sie war aber noch nicht erzeugt.
- Behebung: _dev/version.mjs schreibt die Datei aus dem Git-Stand (Commit, Tag, Datum) vor jedem Upload; die Datei ist bewusst nicht im Repository.
- Nachtest: Kein 404 mehr, Footer zeigt Version, Commit und Datum. Test A-36 prüft die Datei.

### F-05: Raumbilder wurden doppelt geladen

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Network-Tab, Räume-Seite)
- Beobachtung: Für jedes Raumbild erschien zuerst ein abgebrochener Request (ERR_ABORTED) auf die 1024er-Datei, dann der richtige Request.
- Ursache: Die Hilfsfunktion picture() setzte src vor srcset und sizes. Der Browser startete den Download sofort und verwarf ihn danach.
- Behebung: Reihenfolge geändert: loading, sizes, srcset, erst dann src.
- Nachtest: Je Bild genau ein Request in passender Größe (z. B. 640 px in der Buchungsauswahl).

### F-06: Kalender über 900 px hoch

- Schwere: niedrig, Status: behoben, gefunden am 23.11.2026 (Visuelle Prüfung Buchung Schritt 2 bei 1440 px)
- Beobachtung: Die Tage waren quadratisch und bis zu 120 px hoch; die Startzeiten lagen weit unter dem Falz.
- Ursache: aspect-ratio: 1 bei breiter Formularspalte.
- Behebung: Feste Höhe mit clamp(46px, 4.6vw, 58px), mindestens 44 px Tippfläche bleiben.
- Nachtest: Kalender und Startzeiten passen gemeinsam auf einen Bildschirm bei 1440 x 900.

### F-07: Buchungsseite springt von h1 direkt auf h3

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Automatischer Test A-02, erster Testlauf)
- Beobachtung: A-02 FAIL: buchen.html: h1 → h3 ("November 2026"). Screenreader-Nutzer springen über die Überschriften und verlieren die Ebene der Schritte.
- Ursache: Die Schritt-Titel waren nur legend-Texte ohne Überschrift, die Kalender-Überschrift war h3.
- Behebung: Jeder Schritt-Titel ist jetzt ein h2 innerhalb der legend (erlaubt laut HTML-Spezifikation). Das dekorative Bild der Zusammenfassung ist aria-hidden. Commit 591e2db.
- Nachtest: A-02 im zweiten Lauf PASS: Überschriftenfolge auf allen Seiten ohne Sprung.

### F-08: Datenschutzseite bei 375 px breiter als der Bildschirm

- Schwere: hoch, Status: behoben, gefunden am 23.11.2026 (Automatischer Test A-04, erster Testlauf)
- Beobachtung: A-04 FAIL: datenschutz.html: scrollWidth 385 px bei 375 px Breite. Die ganze Seite ließ sich seitlich verschieben.
- Ursache: Die Überschrift DATENSCHUTZERKLÄRUNG ist ein einziges langes Wort in Großbuchstaben und war breiter als die Spalte.
- Behebung: Überschriften trennen jetzt deutsche Wörter automatisch (hyphens: auto mit lang="de-AT", overflow-wrap: break-word); die h1 der Rechtsseiten ist auf dem Smartphone kleiner. Commit 591e2db.
- Nachtest: A-04 im zweiten Lauf PASS: alle sechs Seiten 356 px breit (375 px Rahmen abzüglich Scrollbalken).

### F-09: Kalender kostet bis zu 31 Tab-Drücke

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Manueller Tastaturtest M-01)
- Beobachtung: Jeder Kalendertag war ein eigener Tab-Stopp. Wer nur mit Tastatur bucht, musste durch alle Tage des Monats tabben, um zu den Startzeiten zu kommen.
- Ursache: Alle Tage waren normale Buttons mit tabindex 0.
- Behebung: Roving tabindex: nur der gewählte oder erste freie Tag ist per Tab erreichbar, Pfeiltasten, Pos1 und Ende wandern zwischen freien Tagen und überspringen gesperrte. Commit b6a85dd.
- Nachtest: M-01 wiederholt: vom Monatsknopf ein Tab in den Kalender, zwei Pfeiltasten, Enter, ein Tab zu den Startzeiten.

### F-10: Mobiles Menü auf Header-Höhe abgeschnitten

- Schwere: hoch, Status: behoben, gefunden am 23.11.2026 (Manueller Responsive-Test M-04 bei 375 px)
- Beobachtung: Nach dem Scrollen zeigte das geöffnete Menü nur die ersten Punkte, darunter schien die Seite durch. Preise, Anfahrt, Softwaretest und Gutscheine waren nicht erreichbar.
- Ursache: Der Header bekommt beim Scrollen backdrop-filter. Ein Element mit backdrop-filter wird zum Bezugsrahmen für position: fixed seiner Kinder, das Menü war dadurch nur so hoch wie der Header.
- Behebung: Hintergrund und Unschärfe liegen jetzt auf ::before des Headers, das Menü-Overlay ist vollflächig und deckend. Commit 8dcea95.
- Nachtest: Menü bei 375 px oben und nach dem Scrollen: alle sechs Punkte und der Buchen-Button sichtbar, Screenshot m-04-2.

### F-11: Abschnittsköpfe auf dem Smartphone gequetscht

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Manueller Responsive-Test M-04 bei 375 px)
- Beobachtung: Überschrift und Einleitung standen auch bei 375 px nebeneinander; die Einleitung brach nach jedem zweiten Wort um.
- Ursache: Das zweispaltige Raster .section-head.split hatte keine Regel für schmale Bildschirme. A-04 erkennt das nicht, weil nichts übersteht.
- Behebung: Unter 860 px stehen Überschrift und Text untereinander. Commit 8dcea95.
- Nachtest: Räume, Preise auf der Startseite bei 375 und 768 px einspaltig, Screenshot m-04-4.

### F-12: Eingangsanimation blieb geschlossen, wenn der Tab im Hintergrund lud

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Manueller Responsive-Test M-04 (Seite in einem nicht sichtbaren Tab geladen))
- Beobachtung: Nach 3 Sekunden war der Hero noch schwarz mit der Lichtkante der geschlossenen Tür; der Inhalt erschien erst später.
- Ursache: War das Hero-Bild schon im Cache, wurde das Öffnen nur per requestAnimationFrame ausgelöst. Browser pausieren das in Hintergrund-Tabs.
- Behebung: Zusätzlicher Timer als Rückfall, das Öffnen läuft nur einmal. Tor öffnet außerdem schneller (900 ms statt 1400 ms Wartezeit). Commit 4e97a67.
- Nachtest: Seite im Hintergrund geladen und nach 3 Sekunden angesehen: Hero offen, Überschrift sichtbar, Screenshot m-04-5.

### F-13: Startzeiten ohne Zustand im Namen

- Schwere: mittel, Status: behoben, gefunden am 23.11.2026 (Manueller Test M-05 (Accessibility-Baum der Buchung))
- Beobachtung: Im Accessibility-Baum hießen die Optionen nur "blackout" oder "14:30". Dass 14:30 wegen Wartung gesperrt ist, stand nicht im Namen der Option, nur daneben. Die Datenschutz-Checkbox hieß "on".
- Ursache: Die Namen sollten aus den umschließenden label-Elementen kommen; das Testwerkzeug und manche Screenreader nehmen bei Radio-Buttons aber den value.
- Behebung: Räume bekommen aria-label mit dem Raumnamen, Startzeiten aria-label mit Uhrzeit und Zustand ("14:30 Uhr, gesperrt, Wartung der Wassertechnik"), die Checkbox aria-labelledby auf ihren Text. Das title-Attribut an den Startzeiten ist entfernt. Commit 63b4920.
- Nachtest: M-05 wiederholt: Optionen heißen "Die Schleuse", "16:00 Uhr, frei", "14:30 Uhr, gesperrt, Wartung der Wassertechnik".

### F-14: Konsolenfehler bei schnellem Seitenwechsel

- Schwere: niedrig, Status: behoben, gefunden am 23.11.2026 (Manueller Test M-06 (Console))
- Beobachtung: Drei Mal "Uncaught (in promise) InvalidStateError: Transition was aborted because of invalid state" nach schnellen Klicks zwischen Seiten.
- Ursache: Der Browser bricht einen laufenden Seitenübergang (View Transitions API) ab, wenn schon die nächste Seite geladen wird, und lehnt dessen Promises ab. Niemand hat die Ablehnung behandelt.
- Behebung: Inline-Skript im head jeder Seite fängt pagereveal ab, main.js fängt pageswap ab; die Promises ready, finished und updateCallbackDone bekommen einen leeren catch, weil der Abbruch gewollt ist. Commit 63b4920.
- Nachtest: M-06 in frischem Tab: Startseite, Räume, nach 0,3 s weiter zu Buchen, Impressum, Datenschutz, Räume. Keine Console-Meldung.
