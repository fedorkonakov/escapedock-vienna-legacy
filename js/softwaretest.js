/*
  softwaretest.js: Testzentrale auf softwaretest.html
  Zeigt Requirements, führt die automatischen Tests aus qa-tests.js im Browser aus,
  zeigt das manuelle Testprotokoll und die Findings und exportiert alles als CSV.
*/
import { el, setStatus, toast } from './main.js';
import { fetchJSON } from './data.js';
import { TESTS, Blocked } from './qa-tests.js';

const $ = (s) => document.querySelector(s);
const RESULT_KEY = 'escapedock.qa.last';
const STATUS_TEXT = { pass: 'PASS', fail: 'FAIL', blocked: 'BLOCKED', run: 'läuft', open: 'offen' };

let requirements = [], manual = [], findings = [];
let results = loadResults();
let running = false;

function loadResults() {
  try { return JSON.parse(localStorage.getItem(RESULT_KEY)) || null; } catch { return null; }
}
function badge(status) { return el('span', { class: `badge ${status}` }, STATUS_TEXT[status] || status); }

/* ---------- Requirements ---------- */
function reqStatus(req) {
  const states = req.tests.map((id) => {
    if (id.startsWith('A-')) return results?.tests?.[id]?.status || 'open';
    return (manual.find((m) => m.id === id)?.status || 'offen').toLowerCase();
  });
  if (states.some((s) => s === 'fail')) return 'fail';
  if (states.every((s) => s === 'pass')) return 'pass';
  if (states.some((s) => s === 'open' || s === 'offen')) return 'open';
  return 'blocked';
}
function renderRequirements() {
  $('[data-reqs]').replaceChildren(...requirements.map((r) => {
    const st = reqStatus(r);
    return el('article', { class: 'panel req-card', id: r.id },
      el('span', { class: 'req-id' }, `${r.id}, Quelle: ${r.source}`),
      el('h3', {}, r.title),
      el('p', {}, r.text),
      el('div', { class: 'req-foot' }, badge(st === 'pass' ? 'pass' : st), ...r.tests.map((t) => el('a', { class: 'chip', href: `#${t}` }, t))));
  }));
}

/* ---------- Automatische Tests ---------- */
function testRow(t) {
  const r = results?.tests?.[t.id];
  const status = r?.status || 'open';
  return el('tr', { id: t.id, 'data-test-row': t.id },
    el('td', { class: 'id' }, t.id),
    el('td', {}, el('a', { href: `#${t.req}` }, t.req)),
    el('td', {}, t.cat),
    el('td', {}, el('strong', {}, t.title), el('br'), el('span', { class: 'muted' }, t.steps)),
    el('td', {}, t.expected),
    el('td', { class: 'evidence', 'data-evidence': '' }, r ? r.evidence : 'noch nicht ausgeführt'),
    el('td', { 'data-status': '' }, badge(status)),
    el('td', { class: 'mono', 'data-ms': '' }, r ? `${r.ms} ms` : ''));
}
function renderTests() {
  $('[data-tests]').replaceChildren(...TESTS.map(testRow));
}
function renderBoard() {
  const list = Object.values(results?.tests || {});
  const count = (s) => list.filter((r) => r.status === s).length;
  const total = TESTS.length;
  const set = (sel, n) => {
    const box = $(sel);
    box.querySelector('.num').textContent = n;
    box.style.setProperty('--w', `${total ? (n / total) * 100 : 0}%`);
  };
  set('[data-stat="total"]', total);
  set('[data-stat="pass"]', count('pass'));
  set('[data-stat="fail"]', count('fail'));
  set('[data-stat="blocked"]', count('blocked'));
  const meta = $('[data-qa-meta]');
  meta.textContent = results
    ? `Letzter Lauf: ${new Date(results.finishedAt).toLocaleString('de-AT')} auf ${results.host}, ${results.browser}, Fenster ${results.viewport}, Dauer ${(results.ms / 1000).toFixed(1)} s`
    : 'Noch kein Lauf in diesem Browser.';
}

function browserName() {
  const ua = navigator.userAgent;
  const m = ua.match(/(Edg|OPR|Firefox|Chrome|Safari)\/(\d+)/);
  const names = { Edg: 'Edge', OPR: 'Opera', Firefox: 'Firefox', Chrome: 'Chrome', Safari: 'Safari' };
  return m ? `${names[m[1]]} ${m[2]}` : ua;
}

async function runAll() {
  if (running) return;
  running = true;
  const btn = $('[data-run]');
  btn.disabled = true;
  btn.firstChild.textContent = 'Tests laufen ';
  const bar = $('[data-progress]');
  const started = performance.now();
  results = { startedAt: new Date().toISOString(), tests: {} };
  renderTests();
  renderBoard();
  let i = 0;
  for (const t of TESTS) {
    const row = document.querySelector(`[data-test-row="${t.id}"]`);
    row.classList.add('is-running');
    row.querySelector('[data-status]').replaceChildren(badge('run'));
    row.scrollIntoView({ block: 'nearest' });
    const t0 = performance.now();
    let status, evidence;
    try {
      evidence = await Promise.race([t.run(), new Promise((_, rej) => setTimeout(() => rej(new Error('Zeitüberschreitung nach 30 s')), 30000))]);
      status = 'pass';
    } catch (err) {
      status = err instanceof Blocked ? 'blocked' : 'fail';
      evidence = err.message;
    }
    const ms = Math.round(performance.now() - t0);
    results.tests[t.id] = { status, evidence, ms };
    row.classList.remove('is-running');
    row.querySelector('[data-status]').replaceChildren(badge(status));
    row.querySelector('[data-evidence]').textContent = evidence;
    row.querySelector('[data-ms]').textContent = `${ms} ms`;
    bar.style.width = `${(++i / TESTS.length) * 100}%`;
    renderBoard();
  }
  Object.assign(results, {
    finishedAt: new Date().toISOString(), ms: Math.round(performance.now() - started),
    host: location.host, browser: browserName(), viewport: `${innerWidth}x${innerHeight}`
  });
  try { localStorage.setItem(RESULT_KEY, JSON.stringify(results)); } catch { /* voll */ }
  renderBoard();
  renderRequirements();
  running = false;
  btn.disabled = false;
  btn.firstChild.textContent = 'Erneut ausführen ';
  const fails = Object.values(results.tests).filter((r) => r.status === 'fail').length;
  setStatus($('[data-run-status]'), fails ? 'error' : 'ok', fails ? `${fails} Test(s) fehlgeschlagen, Details in der Tabelle` : 'Alle ausgeführten Tests bestanden');
  toast(`Testlauf fertig: ${Object.values(results.tests).filter((r) => r.status === 'pass').length} von ${TESTS.length} bestanden.`);
}

/* ---------- Manuelle Tests ---------- */
function renderManual() {
  $('[data-manual]').replaceChildren(...manual.map((m) => el('tr', { id: m.id },
    el('td', { class: 'id' }, m.id),
    el('td', {}, el('a', { href: `#${m.req}` }, m.req)),
    el('td', {}, el('strong', {}, m.title), el('br'), el('span', { class: 'muted' }, m.pre)),
    el('td', {}, m.steps),
    el('td', {}, m.expected),
    el('td', {}, m.actual),
    el('td', {}, badge((m.status || 'offen').toLowerCase() === 'offen' ? 'open' : m.status.toLowerCase())),
    el('td', { class: 'evidence' }, ...(m.evidence || []).flatMap((e, i) => [i ? el('br') : null, e.href ? el('a', { href: e.href, target: '_blank', rel: 'noopener' }, e.label) : e.label])))));
}

/* ---------- Findings ---------- */
function renderFindings() {
  const open = findings.filter((f) => f.status !== 'behoben').length;
  $('[data-findings-summary]').textContent = `${findings.length} Findings, davon ${findings.length - open} behoben und ${open} offen.`;
  $('[data-findings]').replaceChildren(...findings.map((f) => el('article', { class: 'panel finding', id: f.id },
    el('div', { class: 'finding-head' },
      el('h3', {}, `${f.id}: ${f.title}`),
      el('span', { class: 'req-foot' }, el('span', { class: 'chip' }, `Schwere: ${f.severity}`), badge(f.status === 'behoben' ? 'fixed' : 'open'))),
    el('dl', {},
      el('dt', {}, 'Gefunden'), el('dd', {}, `${f.found}, ${f.date}`),
      el('dt', {}, 'Beobachtung'), el('dd', {}, f.observed),
      el('dt', {}, 'Ursache'), el('dd', {}, f.cause),
      el('dt', {}, 'Verbesserung'), el('dd', {}, f.fix),
      el('dt', {}, 'Nachweis'), el('dd', {}, f.retest)))));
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
  renderRequirements();
  renderTests();
  renderBoard();
  renderManual();
  renderFindings();
  setStatus($('[data-run-status]'), 'ok', `${TESTS.length} automatische Tests, ${manual.length} manuelle Tests, ${requirements.length} Requirements geladen`);
  if (!results) runAll();
} catch (err) {
  setStatus($('[data-run-status]'), 'error', `Testdaten konnten nicht geladen werden (${err.message})`);
}
