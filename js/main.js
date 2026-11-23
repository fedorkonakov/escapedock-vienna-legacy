/*
  main.js: läuft auf jeder Seite.
  Header, mobiles Menü, Einwilligung für Live-Daten, Einblendungen beim Scrollen,
  Lichtkegel auf Karten, Versionszeile im Footer.
*/
import { getConsent, setConsent, fetchJSON } from './data.js';

/* Fehlersammler: der Softwaretest (A-35) liest diese Liste aus */
window.__edErrors = window.__edErrors || [];
window.addEventListener('error', (e) => window.__edErrors.push(e.message || String(e.error)));
window.addEventListener('unhandledrejection', (e) => window.__edErrors.push(String(e.reason?.message || e.reason)));

/*
  Seitenübergänge (View Transitions): Wird während eines Übergangs schon weiter navigiert,
  (pagereveal fängt das Inline-Skript im head ab, weil es vor den Modulen feuert)
  bricht der Browser ihn ab und lehnt dessen Promises ab. Ohne Handler erscheint das als
  "Uncaught (in promise) InvalidStateError" in der Konsole (F-14). Abbruch ist hier gewollt.
*/
const quiet = (vt) => { if (!vt) return; for (const p of [vt.ready, vt.finished, vt.updateCallbackDone]) p?.catch(() => {}); };
window.addEventListener('pageswap', (e) => quiet(e.viewTransition));

export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Header ---------- */
const header = document.querySelector('[data-header]');
const hasHero = !!document.querySelector('[data-hero], .page-hero');
function updateHeader() {
  if (!header) return;
  header.classList.toggle('is-solid', !hasHero || window.scrollY > 24);
}
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

/* ---------- Mobiles Menü ---------- */
const toggle = document.querySelector('.menu-toggle');
const nav = document.getElementById('site-nav');
function setMenu(open) {
  if (!toggle || !nav) return;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.querySelector('.menu-label').textContent = open ? 'Schließen' : 'Menü';
  nav.classList.toggle('is-open', open);
  document.body.classList.toggle('menu-open', open);
  if (open) nav.querySelector('a')?.focus();
}
toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
nav?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    toggle.focus();
  }
});
/* Fokus bleibt im offenen Menü: Tab vom letzten Link springt zurück zum Menü-Knopf */
nav?.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || toggle?.getAttribute('aria-expanded') !== 'true') return;
  const links = [...nav.querySelectorAll('a')];
  if (!e.shiftKey && document.activeElement === links.at(-1)) { e.preventDefault(); toggle.focus(); }
});
window.matchMedia('(min-width: 1021px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });

/* ---------- Toast ---------- */
let toastTimer;
export function toast(message, ms = 4200) {
  const el = document.querySelector('[data-toast]');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), ms);
}

/* ---------- Einwilligung ---------- */
const consentBox = document.querySelector('[data-consent]');
function showConsent() {
  if (!consentBox) return;
  consentBox.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => consentBox.classList.add('is-visible')));
}
function hideConsent() {
  if (!consentBox) return;
  consentBox.classList.remove('is-visible');
  setTimeout(() => { consentBox.hidden = true; }, reduceMotion ? 0 : 600);
}
if (consentBox && !getConsent()) setTimeout(showConsent, 1600);
consentBox?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-consent-choice]');
  if (!btn) return;
  setConsent(btn.dataset.consentChoice);
  hideConsent();
  toast(btn.dataset.consentChoice === 'granted' ? 'Live-Daten sind an. Wetter und Feiertage kommen jetzt direkt von den APIs.' : 'Live-Daten sind aus. Die Seite nutzt nur lokale Daten.');
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-consent-open]')) {
    showConsent();
    consentBox?.querySelector('button')?.focus();
  }
});

/* ---------- Einblenden beim Scrollen (einmalig) ---------- */
export function observeReveals(root = document) {
  const targets = root.querySelectorAll('[data-reveal]:not(.is-in), [data-reveal-split]:not(.is-in)');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    targets.forEach((t) => t.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
  targets.forEach((t) => {
    if (t.closest('[data-hero]')) return; // der Hero blendet nach dem Toröffnen ein
    io.observe(t);
  });
}
/* Überschriften mit Zeilen-Animation brauchen den Index pro Zeile */
document.querySelectorAll('.lines').forEach((h) => h.querySelectorAll('.line').forEach((l, i) => l.style.setProperty('--i', i)));
observeReveals();

/* ---------- Lichtkegel, der dem Zeiger folgt ---------- */
document.addEventListener('pointermove', (e) => {
  const card = e.target.closest?.('[data-spotlight]');
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - r.left}px`);
  card.style.setProperty('--my', `${e.clientY - r.top}px`);
}, { passive: true });

/* ---------- Versionszeile ---------- */
const versionEl = document.querySelector('[data-version]');
if (versionEl) {
  fetchJSON('data/version.json').then((v) => {
    versionEl.textContent = `Legacy-Version ${v.version}, Commit ${v.commit} vom ${v.date}`;
  }).catch(() => { /* Datei fehlt lokal: Standardtext bleibt */ });
}

/* ---------- Hilfsfunktion für responsive Bilder ---------- */
export const WIDTHS = { wide: [640, 1024, 1536], square: [480, 1024], tall: [512, 1024] };
export function picture(base, alt, { kind = 'wide', sizes = '100vw', lazy = true, className = '' } = {}) {
  const widths = WIDTHS[kind];
  const img = document.createElement('img');
  // Reihenfolge wichtig: erst lazy, sizes und srcset, dann src. Sonst lädt der Browser
  // zuerst das src-Bild und bricht es danach für die srcset-Variante wieder ab.
  if (lazy) img.loading = 'lazy';
  img.decoding = 'async';
  img.sizes = sizes;
  img.srcset = widths.map((w) => `${base}-${w}.webp ${w}w`).join(', ');
  img.src = `${base}-${widths[Math.min(1, widths.length - 1)]}.webp`;
  img.alt = alt;
  img.width = kind === 'tall' ? 1024 : (kind === 'square' ? 1024 : 1536);
  img.height = kind === 'wide' ? 1024 : (kind === 'square' ? 1024 : 1536);
  if (className) img.className = className;
  return img;
}

/* ---------- Kleine DOM-Helfer ---------- */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function meter(level, label) {
  return el('span', { class: 'meter' },
    el('span', { class: 'meter-bars', 'aria-hidden': 'true' }, ...[1, 2, 3, 4, 5].map((n) => el('i', { class: n <= level ? 'on' : '' }))),
    el('span', { class: 'meter-label' }, `${label}, ${level} von 5`));
}

export function setStatus(node, state, text) {
  if (!node) return;
  node.classList.remove('is-loading', 'is-ok', 'is-error');
  node.classList.add(`is-${state}`);
  const t = node.querySelector('[data-text]');
  if (t) t.textContent = text; else node.textContent = text;
}
