/*
  rooms.js: Räume-Seite
  Lädt rooms.json, baut pro Raum ein Kapitel, filtert nach Schwierigkeit und Gruppengröße,
  bewegt die Hintergründe leicht beim Scrollen und macht im Raum Blackout den Mauszeiger
  zur Taschenlampe.
*/
import { reduceMotion, observeReveals, picture, el, meter, setStatus } from './main.js';
import { loadRooms } from './data.js';

const host = document.querySelector('[data-chapters]');
const form = document.querySelector('[data-filter]');
const status = document.querySelector('[data-filter-status]');
const empty = document.querySelector('[data-empty]');
let rooms = [];

function chapter(room) {
  const section = el('section', {
    class: 'chapter',
    id: room.id,
    'aria-labelledby': `${room.id}-title`,
    'data-room': room.id,
    'data-flashlight': room.id === 'blackout' ? '' : false
  });
  const bg = el('div', { class: 'chapter-bg', 'aria-hidden': 'true' }, picture(room.image, '', { sizes: '100vw' }));
  const spec = el('dl', { class: 'spec' },
    el('div', {}, el('dt', {}, 'Personen'), el('dd', {}, `${room.minPlayers} bis ${room.maxPlayers}`)),
    el('div', {}, el('dt', {}, 'Alter'), el('dd', {}, `ab ${room.minAge}`)),
    el('div', {}, el('dt', {}, 'Dauer'), el('dd', {}, `${room.duration} Minuten`)),
    el('div', {}, el('dt', {}, 'Zugang'), el('dd', {}, room.accessible ? 'ebenerdig' : 'über Stiegen')));
  const copy = el('div', { class: 'chapter-copy' },
    el('span', { class: 'chapter-nr', 'aria-hidden': 'true', 'data-reveal': '' }, room.nr),
    el('p', { class: 'tagline' }, room.tagline),
    el('h2', { id: `${room.id}-title`, class: 'lines', 'data-split': '', 'data-reveal-split': '' }, el('span', { class: 'line' }, el('span', {}, room.name))),
    meter(room.difficulty, room.difficultyLabel),
    el('p', { class: 'story' }, room.story),
    el('p', { class: 'focus' }, room.focus),
    spec,
    el('div', { class: 'chapter-actions' },
      el('a', { class: 'btn btn-primary', href: `buchen.html?raum=${room.id}` }, `${room.name} buchen `, el('span', { class: 'arrow', 'aria-hidden': 'true' }, '→')),
      el('a', { class: 'btn btn-ghost', href: '#main' }, 'Andere Räume')));
  const detail = el('div', { class: 'media chapter-detail', 'data-reveal': 'develop' },
    picture(room.detail, room.detailAlt, { kind: 'square', sizes: '(max-width: 900px) 300px, 420px' }));
  const side = el('div', { class: 'chapter-side' }, detail);
  section.append(bg, el('div', { class: 'wrap chapter-grid' }, copy, side));
  // Hintergrund trägt Information: als eigenes Bild beschrieben, aber dekorativ eingebunden
  bg.querySelector('img').setAttribute('alt', '');
  return section;
}

function applyFilter() {
  const data = new FormData(form);
  const level = data.get('level');
  const players = Number(data.get('players')) || null;
  let shown = 0;
  for (const room of rooms) {
    const okLevel = level === 'all' || (level === 'easy' ? room.difficulty <= 3 : room.difficulty >= 4);
    const okPlayers = !players || (players >= room.minPlayers && players <= room.maxPlayers);
    const node = document.getElementById(room.id);
    node.hidden = !(okLevel && okPlayers);
    if (!node.hidden) shown++;
  }
  empty.hidden = shown > 0;
  setStatus(status, shown ? 'ok' : 'error', shown === rooms.length ? `Alle ${rooms.length} Räume` : `${shown} von ${rooms.length} Räumen passen`);
  const params = new URLSearchParams(location.search);
  players ? params.set('personen', players) : params.delete('personen');
  level !== 'all' ? params.set('level', level) : params.delete('level');
  history.replaceState(null, '', `${location.pathname}${params.size ? `?${params}` : ''}${location.hash}`);
  queueParallax();
}

form.addEventListener('change', applyFilter);
document.querySelector('[data-filter-reset]')?.addEventListener('click', () => {
  form.reset();
  applyFilter();
  form.querySelector('input')?.focus();
});

/* ---------- Tiefe in den Kapiteln ---------- */
let raf = 0;
function parallax() {
  raf = 0;
  const vh = window.innerHeight;
  document.querySelectorAll('.chapter:not([hidden]) .chapter-bg').forEach((bg) => {
    const r = bg.parentElement.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    const p = (r.top + r.height / 2 - vh / 2) / vh; // -1 .. 1
    bg.style.transform = `translate3d(0, ${(p * vh * 0.12).toFixed(1)}px, 0) scale(1.04)`;
  });
}
function queueParallax() { if (!reduceMotion && !raf) raf = requestAnimationFrame(parallax); }
window.addEventListener('scroll', queueParallax, { passive: true });
window.addEventListener('resize', queueParallax);

/* ---------- Taschenlampe im Raum Blackout ---------- */
function flashlight(section) {
  if (!section) return;
  let target = { x: 0.62, y: 0.42 }, pos = { ...target }, active = false, auto = true, t = 0, raf2 = 0;
  const tick = () => {
    raf2 = 0;
    if (auto) {
      t += 0.012;
      target = { x: 0.6 + Math.cos(t) * 0.22, y: 0.45 + Math.sin(t * 1.7) * 0.18 };
    }
    pos.x += (target.x - pos.x) * 0.12;
    pos.y += (target.y - pos.y) * 0.12;
    section.style.setProperty('--mx', `${(pos.x * 100).toFixed(2)}%`);
    section.style.setProperty('--my', `${(pos.y * 100).toFixed(2)}%`);
    if (active) raf2 = requestAnimationFrame(tick);
  };
  const start = () => { if (!raf2) raf2 = requestAnimationFrame(tick); };
  section.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = section.getBoundingClientRect();
    auto = false;
    target = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  });
  section.addEventListener('pointerleave', () => { auto = true; });
  if (reduceMotion) { section.style.setProperty('--mx', '62%'); section.style.setProperty('--my', '42%'); return; }
  new IntersectionObserver(([entry]) => { active = entry.isIntersecting; if (active) start(); }).observe(section);
}

/* ---------- Start ---------- */
try {
  rooms = await loadRooms();
  host.replaceChildren(...rooms.map(chapter));
  const params = new URLSearchParams(location.search);
  if (params.get('personen')) form.players.value = params.get('personen');
  if (params.get('level')) form.querySelector(`input[value="${params.get('level')}"]`)?.click();
  applyFilter();
  observeReveals(host);
  flashlight(document.querySelector('[data-flashlight]'));
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  queueParallax();
} catch (err) {
  setStatus(status, 'error', `Räume konnten nicht geladen werden (${err.message}).`);
  const retry = el('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Neu laden');
  retry.addEventListener('click', () => location.reload());
  status.append(retry);
}
