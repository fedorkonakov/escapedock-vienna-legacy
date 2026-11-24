/*
  softwaretest.js: Testzentrale auf softwaretest.html
  Führt die automatischen Tests aus qa-tests.js im Browser aus und zeigt das Ergebnis
  so, dass es ohne Vorwissen lesbar ist: Gesamtergebnis, die fünf Schritte vom
  Requirement zur Verbesserung, Requirements mit Ampel, Findings und Screenshots.
  Die vollständigen Tabellen (Format der Testprotokoll-Vorlage) stehen eingeklappt darunter.
*/
import { el, setStatus, toast } from './main.js';
import { fetchJSON } from './data.js';
import { TESTS, Blocked } from './qa-tests.js';

const $ = (s) => document.querySelector(s);
const RESULT_KEY = 'escapedock.qa.last';
const STATE_TEXT = { pass: 'PASS', fail: 'FAIL', blocked: 'BLOCKED', open: 'offen', run: 'läuft' };
const REQ_TEXT = { pass: 'erfüllt', fail: 'nicht erfüllt', blocked: 'teilweise prüfbar', open: 'offen', run: 'wird geprüft' };

let requirements = [], manual = [], findings = [];
let results = loadResults();
let running = false;

function loadResults() {
  try { return JSON.parse(localStorage.getItem(RESULT_KEY)) || null; } catch { return null; }
}
const manualState = (m) => (m.status || 'offen').toLowerCase() === 'offen' ? 'open' : m.status.toLowerCase();
const autoState = (id) => results?.tests?.[id]?.status || (running ? 'run' : 'open');
const stateOf = (id) => id.startsWith('A-') ? autoState(id) : manualState(manual.find((m) => m.id === id) || {});
const chip = (state, text = STATE_TEXT[state]) => el('span', { class: `state ${state}` }, text);

/* ---------- Gesamtergebnis oben ---------- */
function renderSummary() {
  const list = Object.values(results?.tests || {});
  const n = (s) => list.filter((r) => r.status === s).length;
  const total = TESTS.length;
  const done = list.length;
  const pass = n('pass'), fail = n('fail'), blocked = n('blocked');
  $('[data-score]').textContent = pass;
  $('[data-score-of]').textContent = `von ${total}`;
  $('[data-score-label]').textContent = running ? `automatischen Tests bestanden, Lauf bei ${done} von ${total}` : 'automatischen Tests bestanden';
  $('.qa-score').classList.toggle('has-fail', fail > 0);
  const w = (k, v) => { $(`[data-bar="${k}"]`).style.width = `${(v / total) * 100}%`; };
  w('pass', pass); w('fail', fail); w('blocked', blocked); w('run', running ? 1 : 0);
  $('[data-n="pass"]').textContent = pass;
  $('[data-n="fail"]').textContent = fail;
  $('[data-n="blocked"]').textContent = blocked;
  $('[data-qa-meta]').textContent = results?.finishedAt
    ? `Letzter Lauf: ${new Date(results.finishedAt).toLocaleString('de-AT')}, ${results.browser}, Fenster ${results.viewport}, Dauer ${(results.ms / 1000).toFixed(1)} s, Adresse ${results.host}`
    : running ? 'Tests laufen gerade.' : 'In diesem Browser wurde noch kein Testlauf gemacht.';
  renderFlow();
}

/* ---------- Fünf Schritte wie auf der Folie ---------- */
function renderFlow() {
  const autoPass = Object.values(results?.tests || {}).filter((r) => r.status === 'pass').length;
  const manualPass = manual.filter((m) => manualState(m) === 'pass').length;
  const cases = TESTS.length + manual.length;
  const fixed = findings.filter((f) => f.status === 'behoben').length;
  $('[data-flow="req"]').textContent = requirements.length;
  $('[data-flow="cases"]').textContent = cases;
  $('[data-flow-sub="cases"]').textContent = `${TESTS.length} automatisch, ${manual.length} von Hand`;
  $('[data-flow="pass"]').textContent = autoPass + manualPass;
  $('[data-flow-sub="pass"]').textContent = `von ${cases} Testfällen bestanden`;
  $('[data-flow="findings"]').textContent = findings.length;
  $('[data-flow="fixed"]').textContent = fixed;
}

/* ---------- Requirements mit Ampel ---------- */
function reqState(req) {
  const states = req.tests.map(stateOf);
  if (states.includes('fail')) return 'fail';
  if (states.includes('run')) return 'run';
  if (states.every((s) => s === 'pass')) return 'pass';
  if (states.includes('open')) return 'open';
  return 'blocked';
}
function checkItem(id) {
  if (id.startsWith('A-')) {
    const t = TESTS.find((x) => x.id === id);
    const r = results?.tests?.[id];
    const st = autoState(id);
    return el('li', { class: st },
      el('span', { class: 'mark', 'aria-hidden': 'true' }, st === 'pass' ? '✓' : st === 'fail' ? '✗' : '!'),
      el('span', { class: 'cid' }, id),
      el('span', { class: 'ctext' }, el('strong', {}, `${t.title} (automatisch)`), el('span', {}, r ? r.evidence : `Erwartet: ${t.expected}`)),
      chip(st));
  }
  const m = manual.find((x) => x.id === id);
  const st = manualState(m);
  const proof = (m.evidence || []).find((e) => e.href);
  return el('li', { class: st },
    el('span', { class: 'mark', 'aria-hidden': 'true' }, st === 'pass' ? '✓' : st === 'fail' ? '✗' : '!'),
    el('span', { class: 'cid' }, id),
    el('span', { class: 'ctext' }, el('strong', {}, `${m.title} (von Hand)`),
      el('span', {}, m.actual, proof ? ' ' : null, proof ? el('a', { href: proof.href, target: '_blank', rel: 'noopener' }, 'Screenshot') : null)),
    chip(st));
}
function renderRequirements() {
  const host = $('[data-reqs]');
  const open = new Set([...host.querySelectorAll('details[open]')].map((d) => d.id));
  host.replaceChildren(...requirements.map((r) => {
    const st = reqState(r);
    const autoCount = r.tests.filter((t) => t.startsWith('A-')).length;
    const manCount = r.tests.length - autoCount;
    const d = el('details', { class: 'qa-row', id: r.id },
      el('summary', {},
        el('span', { class: 'rid' }, r.id),
        el('span', { class: 'rname' }, r.title, el('small', {}, `Quelle: ${r.source}`)),
        el('span', { class: 'rcount' }, `${autoCount} automatisch${manCount ? `, ${manCount} von Hand` : ''}`),
        chip(st, REQ_TEXT[st])),
      el('div', { class: 'rbody' }, el('p', {}, r.text), el('ul', { class: 'checks' }, ...r.tests.map(checkItem))));
    if (open.has(r.id)) d.open = true;
    return d;
  }));
}

/* ---------- Findings ---------- */
function renderFindings() {
  const fixed = findings.filter((f) => f.status === 'behoben').length;
  $('[data-findings-summary]').textContent = `Beim Testen wurden ${findings.length} Fehler gefunden. ${fixed} davon sind behoben, jeweils mit eigenem Git-Commit und wiederholtem Test.`;
  $('[data-findings]').replaceChildren(...findings.map((f) => el('details', { class: 'qa-row fx', id: f.id },
    el('summary', {},
      el('span', { class: 'rid' }, f.id),
      el('span', { class: 'rname' }, f.title, el('small', {}, `Gefunden: ${f.found}`)),
      el('span', { class: 'rcount' }, `Schwere: ${f.severity}`),
      chip(f.status === 'behoben' ? 'pass' : 'fail', f.status === 'behoben' ? 'behoben' : 'offen')),
    el('div', { class: 'rbody' }, el('dl', {},
      el('dt', {}, 'Beobachtung'), el('dd', {}, f.observed),
      el('dt', {}, 'Ursache'), el('dd', {}, f.cause),
      el('dt', {}, 'Verbesserung'), el('dd', {}, f.fix),
      el('dt', {}, 'Nachtest'), el('dd', {}, f.retest))))));
}

/* ---------- Nachweise ---------- */
function renderShots() {
  const items = manual.flatMap((m) => (m.evidence || []).filter((e) => e.href).map((e) => ({ id: m.id, ...e })));
  $('[data-shots]').replaceChildren(...items.map((e) => el('figure', { class: 'shot' },
    el('a', { href: e.href, target: '_blank', rel: 'noopener' },
      el('img', { src: e.href, alt: `${e.id}: ${e.label}`, loading: 'lazy', decoding: 'async', width: 800, height: 500 })),
    el('figcaption', {}, el('b', {}, e.id), e.label))));
}

/* ---------- Detailtabellen (Vorlage) ---------- */
function testRow(t) {
  const r = results?.tests?.[t.id];
  return el('tr', { id: t.id, 'data-test-row': t.id },
    el('td', { class: 'id' }, t.id),
    el('td', {}, el('a', { href: `#${t.req}` }, t.req)),
    el('td', {}, el('strong', {}, t.title), el('br'), el('span', { class: 'muted' }, `${t.pre}. ${t.steps}`)),
    el('td', {}, t.expected),
    el('td', { class: 'ev', 'data-evidence': '' }, r ? r.evidence : 'noch nicht ausgeführt'),
    el('td', { 'data-status': '' }, chip(r?.status || 'open')));
}
function renderTests() { $('[data-tests]').replaceChildren(...TESTS.map(testRow)); }
function renderManual() {
  $('[data-manual]').replaceChildren(...manual.map((m) => el('tr', { id: m.id },
    el('td', { class: 'id' }, m.id),
    el('td', {}, el('a', { href: `#${m.req}` }, m.req)),
    el('td', {}, el('strong', {}, m.title), el('br'), el('span', { class: 'muted' }, `${m.pre}. ${m.steps}`)),
    el('td', {}, m.expected),
    el('td', { class: 'ev' }, m.actual, ...(m.evidence || []).flatMap((e) => [el('br'), e.href ? el('a', { href: e.href, target: '_blank', rel: 'noopener' }, e.label) : e.label])),
    el('td', {}, chip(manualState(m))))));
}

function renderAll() {
  renderSummary();
  renderRequirements();
  renderTests();
}

/* ---------- Testlauf ---------- */
function browserName() {
  const m = navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|Safari)\/(\d+)/);
  const names = { Edg: 'Edge', OPR: 'Opera', Firefox: 'Firefox', Chrome: 'Chrome', Safari: 'Safari' };
  return m ? `${names[m[1]]} ${m[2]}` : 'unbekannter Browser';
}

async function runAll() {
  if (running) return;
  running = true;
  const btn = $('[data-run]');
  btn.disabled = true;
  btn.firstChild.textContent = 'Tests laufen ';
  setStatus($('[data-run-status]'), 'loading', 'Die Seiten werden geladen und geprüft, das dauert etwa 30 Sekunden.');
  const started = performance.now();
  results = { startedAt: new Date().toISOString(), tests: {} };
  renderAll();
  for (const t of TESTS) {
    const row = document.querySelector(`[data-test-row="${t.id}"]`);
    row?.querySelector('[data-status]').replaceChildren(chip('run'));
    const t0 = performance.now();
    let status, evidence;
    try {
      evidence = await Promise.race([t.run(), new Promise((_, rej) => setTimeout(() => rej(new Error('Zeitüberschreitung nach 30 s')), 30000))]);
      status = 'pass';
    } catch (err) {
      status = err instanceof Blocked ? 'blocked' : 'fail';
      evidence = err.message;
    }
    results.tests[t.id] = { status, evidence, ms: Math.round(performance.now() - t0) };
    if (row) {
      row.querySelector('[data-status]').replaceChildren(chip(status));
      row.querySelector('[data-evidence]').textContent = evidence;
    }
    renderSummary();
    renderRequirements();
  }
  Object.assign(results, {
    finishedAt: new Date().toISOString(), ms: Math.round(performance.now() - started),
    host: location.host, browser: browserName(), viewport: `${innerWidth}x${innerHeight}`
  });
  running = false;
  try { localStorage.setItem(RESULT_KEY, JSON.stringify(results)); } catch { /* Speicher voll */ }
  renderAll();
  btn.disabled = false;
  btn.firstChild.textContent = 'Erneut ausführen ';
  const list = Object.values(results.tests);
  const fails = list.filter((r) => r.status === 'fail').length;
  const blocked = list.filter((r) => r.status === 'blocked').length;
  setStatus($('[data-run-status]'), fails ? 'error' : 'ok',
    fails ? `${fails} Test(s) fehlgeschlagen, Details bei den Requirements` : blocked ? `Keine Fehler. ${blocked} Test(s) hier nicht prüfbar, der Grund steht beim jeweiligen Requirement.` : 'Alle Tests bestanden');
  toast(`Testlauf fertig: ${list.filter((r) => r.status === 'pass').length} von ${TESTS.length} bestanden.`);
}

/* ---------- CSV-Export im Format der Testprotokoll-Vorlage ---------- */
function csv() {
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const head = ['Test-ID', 'Req-ID', 'Kategorie', 'Vorbedingung', 'Testschritte', 'Erwartetes Ergebnis', 'Tatsaechliches Ergebnis', 'Status', 'Evidenz'];
  const rows = TESTS.map((t) => {
    const r = results?.tests?.[t.id];
    return [t.id, t.req, `Automatisch: ${t.cat}`, t.pre, t.steps, t.expected, r?.evidence || 'nicht ausgeführt', (r?.status || 'offen').toUpperCase(),
      r ? `softwaretest.html#${t.id}, ${results.browser}, ${results.viewport}, ${results.finishedAt}` : ''];
  });
  manual.forEach((m) => rows.push([m.id, m.req, `Manuell: ${m.cat}`, m.pre, m.steps, m.expected, m.actual, (m.status || 'offen').toUpperCase(),
    (m.evidence || []).map((e) => e.href || e.label).join(' | ')]));
  return '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}
$('[data-export]').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv;charset=utf-8' }));
  const a = el('a', { href: url, download: `testprotokoll-legacy-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});
$('[data-run]').addEventListener('click', runAll);

/* ---------- Start ---------- */
try {
  const [r, m, f] = await Promise.all([fetchJSON('data/requirements.json'), fetchJSON('data/testprotokoll.json'), fetchJSON('data/findings.json')]);
  requirements = r.requirements;
  manual = m.tests;
  findings = f.findings;
  $('[data-count-auto]').textContent = `${TESTS.length} Testfälle`;
  $('[data-count-manual]').textContent = `${manual.length} Testfälle`;
  renderAll();
  renderManual();
  renderFindings();
  renderShots();
  setStatus($('[data-run-status]'), 'ok', results ? 'Ergebnis des letzten Laufs in diesem Browser. Mit dem Knopf neu prüfen.' : 'Erster Besuch: der Testlauf startet automatisch.');
  if (results) $('[data-run]').firstChild.textContent = 'Erneut ausführen ';
  if (!results) runAll();
  if (location.hash.length > 1) {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.tagName === 'DETAILS') target.open = true;
    target?.closest('details')?.setAttribute('open', '');
    target?.scrollIntoView();
  }
} catch (err) {
  setStatus($('[data-run-status]'), 'error', `Testdaten konnten nicht geladen werden (${err.message})`);
}
