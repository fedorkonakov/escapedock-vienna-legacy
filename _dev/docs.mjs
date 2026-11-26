// Erzeugt docs/DOKUMENTATION.md aus den Daten des Testcenters, damit die Dokumentation
// auch ohne lokalen Server lesbar ist (zum Beispiel direkt auf GitHub).
// Aufruf im Ordner legacy/:  node _dev/docs.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const req = json('data/requirements.json');
const manual = json('data/testprotokoll.json').tests;
const findings = json('data/findings.json').findings;

// Die 36 automatischen Tests stehen als Objekte in js/qa-tests.js. Gelesen werden nur die Textfelder.
const src = readFileSync('js/qa-tests.js', 'utf8');
const str = "'((?:[^'\\\\]|\\\\.)*)'";
const re = new RegExp(`id: '(A-\\d+)',\\s*req: '([^']+)',\\s*cat: '([^']+)',\\s*title: ${str},\\s*pre: ${str},\\s*steps: ${str},\\s*expected: ${str}`, 'g');
const unq = (s) => s.replace(/\\'/g, "'");
const auto = [...src.matchAll(re)].map((m) => ({ id: m[1], req: m[2], cat: m[3], title: unq(m[4]), pre: unq(m[5]), steps: unq(m[6]), expected: unq(m[7]) }));
if (auto.length !== 36) throw new Error(`Erwartet 36 automatische Tests, gefunden ${auto.length}`);

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const evidence = (list) => (list || []).map((e) => (e.href ? `[${e.label}](../${e.href})` : e.label)).join(', ') || 'keine';

const out = [];
out.push('# Dokumentation der Legacy-Website');
out.push('');
out.push(`Projekt: ${req.project}. Grundlage: ${req.basis}`);
out.push('');
out.push('Diese Datei wird mit `node _dev/docs.mjs` aus `data/requirements.json`, `data/testprotokoll.json`, `data/findings.json` und `js/qa-tests.js` erzeugt. Die interaktive Fassung mit Testlauf im Browser ist `softwaretest.html`.');
out.push('');
out.push('## Inhalt');
out.push('');
out.push('1. [Requirements](#1-requirements)');
out.push('2. [Automatische Tests](#2-automatische-tests)');
out.push('3. [Manuelles Testprotokoll](#3-manuelles-testprotokoll)');
out.push('4. [Findings](#4-findings)');
out.push('');

out.push('## 1. Requirements');
out.push('');
out.push(table(['ID', 'Requirement', 'Beschreibung', 'Quelle', 'Tests'], req.requirements.map((r) => [r.id, r.title, r.text, r.source, r.tests.join(', ')])));
out.push('');

out.push('## 2. Automatische Tests');
out.push('');
out.push('Die Tests laufen in `softwaretest.html` im Browser. Sie laden die Seiten in unsichtbaren iframes und prüfen sie wie ein Mensch. Ergebnis eines Laufs: [Screenshot](../evidence/a-lauf-2-ergebnis.webp).');
out.push('');
out.push(table(['ID', 'Req.', 'Bereich', 'Test', 'Vorbedingung', 'Schritte', 'Erwartet'], auto.map((t) => [t.id, t.req, t.cat, t.title, t.pre, t.steps, t.expected])));
out.push('');

out.push('## 3. Manuelles Testprotokoll');
out.push('');
out.push(table(['ID', 'Req.', 'Test', 'Status'], manual.map((m) => [m.id, m.req, m.title, m.status])));
out.push('');
for (const m of manual) {
  out.push(`### ${m.id}: ${m.title}`);
  out.push('');
  out.push(`- Requirement: ${m.req}, Bereich: ${m.cat}`);
  out.push(`- Vorbedingung: ${m.pre}`);
  out.push(`- Schritte: ${m.steps}`);
  out.push(`- Erwartet: ${m.expected}`);
  out.push(`- Tatsächlich: ${m.actual}`);
  out.push(`- Status: ${m.status}`);
  out.push(`- Nachweise: ${evidence(m.evidence)}`);
  out.push('');
}

out.push('## 4. Findings');
out.push('');
out.push(table(['ID', 'Finding', 'Schwere', 'Status'], findings.map((f) => [f.id, f.title, f.severity, f.status])));
out.push('');
for (const f of findings) {
  out.push(`### ${f.id}: ${f.title}`);
  out.push('');
  out.push(`- Schwere: ${f.severity}, Status: ${f.status}, gefunden am ${f.date} (${f.found})`);
  out.push(`- Beobachtung: ${f.observed}`);
  out.push(`- Ursache: ${f.cause}`);
  out.push(`- Behebung: ${f.fix}`);
  out.push(`- Nachtest: ${f.retest}`);
  out.push('');
}

mkdirSync('docs', { recursive: true });
writeFileSync('docs/DOKUMENTATION.md', out.join('\n'));
console.log(`docs/DOKUMENTATION.md: ${req.requirements.length} Requirements, ${auto.length} automatische Tests, ${manual.length} manuelle Tests, ${findings.length} Findings`);
