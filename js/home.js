/*
  home.js: Startseite
  Hero mit Tiefenebenen, Partikel, Räume aus rooms.json, nächster freier Termin,
  Zündschnur im Ablauf, Preisrechner, Öffnungszeiten und Live-Daten.
*/
import { reduceMotion, observeReveals, picture, el, meter, setStatus } from './main.js';
import { loadRooms, loadSchedule, loadPrices, loadHolidays, loadWeather, weatherLine, liveAllowed } from './data.js';
import { viennaNow, nextFreeSlot, addDays, formatDateDE, formatEUR, weekdayOf, daySummary, holidaySet } from './booking-core.js';
import { readBookings } from './store.js';

const hero = document.querySelector('[data-hero]');

/* ---------- 1. Tor öffnen, dann Überschrift ---------- */
let heroOpened = false;
function openHero() {
  if (!hero || heroOpened) return;
  heroOpened = true;
  hero.classList.add('is-open');
  const reveal = () => hero.querySelectorAll('[data-split], [data-reveal]').forEach((n) => n.classList.add('is-in'));
  if (reduceMotion) { reveal(); return; }
  setTimeout(reveal, 520);
  setTimeout(() => hero.querySelector('.hero-door')?.classList.add('is-gone'), 2000);
}
const heroImg = hero?.querySelector('.layer-bg img');
if (heroImg && !heroImg.complete) {
  heroImg.addEventListener('load', openHero, { once: true });
  heroImg.addEventListener('error', openHero, { once: true });
  setTimeout(openHero, 900); // spätestens jetzt, auch bei langsamer Verbindung
} else {
  requestAnimationFrame(openHero);
  setTimeout(openHero, 250); // falls requestAnimationFrame im Hintergrund-Tab pausiert
}

/* ---------- 2. Tiefe: Maus und Scroll bewegen die Ebenen unterschiedlich stark ---------- */
const layers = hero ? [...hero.querySelectorAll('[data-depth]')] : [];
let pointer = { x: 0, y: 0 };
let eased = { x: 0, y: 0 };
let heroVisible = true;
let rafId = 0;

function renderDepth() {
  rafId = 0;
  eased.x += (pointer.x - eased.x) * 0.06;
  eased.y += (pointer.y - eased.y) * 0.06;
  const sy = Math.min(window.scrollY, window.innerHeight * 1.2);
  for (const layer of layers) {
    const d = Number(layer.dataset.depth);
    const s = Number(layer.dataset.scroll || 0);
    const x = -eased.x * d * 600;
    const y = -eased.y * d * 380 + sy * s;
    layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
  }
  if (Math.abs(pointer.x - eased.x) > 0.0005 || Math.abs(pointer.y - eased.y) > 0.0005) queueDepth();
}
function queueDepth() { if (!rafId && heroVisible) rafId = requestAnimationFrame(renderDepth); }

if (hero && !reduceMotion) {
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX / window.innerWidth - 0.5;
    pointer.y = e.clientY / window.innerHeight - 0.5;
    queueDepth();
  }, { passive: true });
  window.addEventListener('scroll', queueDepth, { passive: true });
  new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; if (heroVisible) queueDepth(); }).observe(hero);
  queueDepth();
}

/* ---------- 3. Partikel: Staub und Niesel im Licht der Tür ---------- */
const canvas = hero?.querySelector('[data-particles]');
if (canvas && !reduceMotion) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, parts = [], running = false;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(140, (w * h) / 11000));
    parts = Array.from({ length: count }, () => spawn(true));
  };
  const spawn = (anywhere) => {
    const rain = Math.random() < 0.35;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: rain ? 0.6 : Math.random() * 1.6 + 0.4,
      vx: rain ? -0.6 : (Math.random() - 0.5) * 0.25,
      vy: rain ? 5 + Math.random() * 3 : Math.random() * 0.25 + 0.05,
      rain,
      a: Math.random() * 0.5 + 0.2,
      t: Math.random() * Math.PI * 2
    };
  };
  const doorX = () => w * 0.88, doorY = () => h * 0.5;
  const frame = () => {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.t += 0.01;
      p.x += p.vx + (p.rain ? 0 : Math.sin(p.t) * 0.15);
      p.y += p.vy;
      if (p.y > h + 10 || p.x < -10 || p.x > w + 10) Object.assign(p, spawn(false));
      // Partikel nahe der Tür leuchten warm, weiter weg kühl
      const dist = Math.hypot(p.x - doorX(), p.y - doorY()) / (w * 0.5);
      const warm = Math.max(0, 1 - dist);
      const alpha = p.a * (0.35 + warm * 0.9);
      const col = warm > 0.25 ? `rgba(255, ${Math.round(180 + warm * 40)}, 120, ${alpha})` : `rgba(190, 220, 222, ${alpha * 0.6})`;
      if (p.rain) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 3, p.y - p.vy * 3);
        ctx.stroke();
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  };
  resize();
  window.addEventListener('resize', resize);
  new IntersectionObserver(([entry]) => {
    const wasRunning = running;
    running = entry.isIntersecting && !document.hidden;
    if (running && !wasRunning) requestAnimationFrame(frame);
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    const wasRunning = running;
    running = !document.hidden;
    if (running && !wasRunning) requestAnimationFrame(frame);
  });
}

/* ---------- 4. Räume aus rooms.json ---------- */
const grid = document.querySelector('[data-room-grid]');
const roomsStatus = document.querySelector('[data-rooms-status]');

function roomCard(room) {
  const media = el('div', { class: 'media' }, picture(room.image, room.alt, { sizes: '(max-width: 760px) 100vw, 50vw' }));
  return el('article', { class: 'room-card', 'data-spotlight': '', 'data-reveal': '' },
    media,
    el('span', { class: 'room-nr', 'aria-hidden': 'true' }, room.nr),
    room.accessible ? el('span', { class: 'chip chip-amber chip-access' }, 'barrierefrei') : null,
    el('h3', {}, el('a', { class: 'room-link', href: `raeume.html#${room.id}` }, room.name)),
    el('p', { class: 'tagline' }, room.tagline),
    el('div', { class: 'room-meta' },
      meter(room.difficulty, room.difficultyLabel),
      el('ul', { class: 'facts', 'aria-label': 'Eckdaten' },
        el('li', { class: 'chip' }, `${room.minPlayers} bis ${room.maxPlayers} Personen`),
        el('li', { class: 'chip' }, `ab ${room.minAge} Jahren`),
        el('li', { class: 'chip' }, `${room.duration} Min.`))),
    el('span', { class: 'room-more', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' })
  );
}

async function renderRooms() {
  if (!grid) return [];
  grid.setAttribute('aria-busy', 'true');
  setStatus(roomsStatus, 'loading', 'Räume werden aus rooms.json geladen');
  try {
    const rooms = await loadRooms();
    if (!rooms.length) throw new Error('Keine Räume in der Datei');
    grid.replaceChildren(...rooms.map(roomCard));
    observeReveals(grid);
    setStatus(roomsStatus, 'ok', `${rooms.length} Räume aus data/rooms.json geladen`);
    return rooms;
  } catch (err) {
    grid.replaceChildren();
    setStatus(roomsStatus, 'error', `Räume konnten nicht geladen werden (${err.message}).`);
    const retry = el('button', { class: 'btn btn-ghost btn-sm retry', type: 'button' }, 'Nochmal versuchen');
    retry.addEventListener('click', renderRooms, { once: true });
    roomsStatus.append(retry);
    return [];
  } finally {
    grid.setAttribute('aria-busy', 'false');
  }
}

/* ---------- 5. Nächster freier Termin, Live-Panel, Öffnungszeiten ---------- */
async function renderAvailability(rooms) {
  const nextEl = document.querySelector('[data-next-slot]');
  const todayEl = document.querySelector('[data-live-today]');
  const holEl = document.querySelector('[data-live-holiday]');
  const srcEl = document.querySelector('[data-live-source]');
  try {
    const now = viennaNow();
    const [schedule, hol] = await Promise.all([loadSchedule(), loadHolidays([Number(now.date.slice(0, 4)), Number(now.date.slice(0, 4)) + 1])]);
    const ctx = { schedule, holidays: hol.holidays, bookings: readBookings(), now };
    const next = rooms.length ? nextFreeSlot(ctx, rooms) : null;
    if (nextEl) {
      if (next) {
        const day = next.date === now.date ? 'Heute' : next.date === addDays(now.date, 1) ? 'Morgen' : formatDateDE(next.date, { weekday: 'long', day: 'numeric', month: 'long' });
        const a = el('a', { href: `buchen.html?raum=${next.room.id}&datum=${next.date}&zeit=${next.time}` }, `${day}, ${next.time} Uhr, ${next.room.name}`);
        nextEl.replaceChildren(a);
      } else {
        nextEl.textContent = 'In den nächsten zwei Wochen ist alles voll.';
      }
    }
    if (todayEl) {
      const free = rooms.reduce((sum, r) => sum + daySummary(ctx, r.id, now.date).free, 0);
      todayEl.textContent = free === 0 ? 'Heute ist nichts mehr frei.' : `${free} ${free === 1 ? 'Termin' : 'Termine'} in ${rooms.length} Räumen`;
    }
    if (holEl) {
      const upcoming = hol.holidays.filter((h) => h.date >= now.date).sort((a, b) => a.date.localeCompare(b.date))[0];
      holEl.textContent = upcoming ? `${upcoming.name}, ${formatDateDE(upcoming.date, { weekday: 'long', day: 'numeric', month: 'long' })}. Es gelten Sonntagszeiten.` : 'Keiner in Sicht.';
    }
    if (srcEl) srcEl.textContent = `Feiertage: ${hol.source}. Termine: data/schedule.json.`;
    highlightToday(now, holidaySet(hol.holidays));
  } catch (err) {
    if (nextEl) nextEl.textContent = 'Termine gerade nicht abrufbar.';
    if (todayEl) todayEl.textContent = 'Nicht abrufbar.';
    console.error(err);
  }
}

function highlightToday(now, holidays) {
  const wd = holidays.has(now.date) ? 0 : weekdayOf(now.date);
  document.querySelectorAll('[data-hours] tr').forEach((tr) => {
    const days = tr.dataset.days.split(',').map(Number);
    tr.classList.toggle('is-today', days.includes(wd));
  });
}

async function renderWeather() {
  const box = document.querySelector('[data-weather-box]');
  const heroWeather = document.querySelector('[data-weather]');
  const panelWeather = document.querySelector('[data-live-weather]');
  if (!liveAllowed()) {
    if (box) box.hidden = true;
    if (panelWeather) panelWeather.textContent = 'Live-Daten sind aus. Unten im Footer lassen sie sich einschalten.';
    return;
  }
  try {
    const w = await loadWeather();
    if (box) box.hidden = false;
    if (heroWeather) heroWeather.textContent = `${w.temp} °C, ${w.text}`;
    if (panelWeather) panelWeather.textContent = weatherLine(w);
  } catch (err) {
    if (box) box.hidden = true;
    if (panelWeather) panelWeather.textContent = `Wetter nicht abrufbar (${err.message}).`;
  }
}

/* ---------- 6. Zündschnur und Bild-Aufdecken (nur innerhalb ihrer Abschnitte) ---------- */
const fuseSection = document.querySelector('[data-fuse]');
const fuse = fuseSection?.querySelector('.fuse');
const clipPhoto = document.querySelector('[data-clip-reveal]');
const closingBg = document.querySelector('[data-scroll-section]');
function onScrollMoments() {
  const vh = window.innerHeight;
  if (fuse) {
    const r = fuseSection.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height * 0.75)));
    fuse.style.setProperty('--p', p.toFixed(3));
  }
  if (clipPhoto) {
    const r = clipPhoto.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.8)));
    clipPhoto.style.setProperty('--clip', `${(18 * (1 - p)).toFixed(2)}%`);
  }
  if (closingBg) {
    const r = closingBg.parentElement.getBoundingClientRect();
    const p = (r.top + r.height / 2 - vh / 2) / vh;
    closingBg.style.transform = `translate3d(0, ${(p * Number(closingBg.dataset.scrollSection) * vh).toFixed(1)}px, 0)`;
  }
}
if (!reduceMotion) {
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { onScrollMoments(); ticking = false; });
  }, { passive: true });
  onScrollMoments();
} else {
  fuse?.style.setProperty('--p', 1);
  clipPhoto?.style.setProperty('--clip', '0%');
}

/* ---------- 7. Preisrechner ---------- */
async function initCalc(rooms) {
  const form = document.querySelector('[data-calc]');
  if (!form) return;
  const input = form.querySelector('input[type=range]');
  const out = form.querySelector('[data-calc-players]');
  const priceEl = form.querySelector('[data-calc-price]');
  const perEl = form.querySelector('[data-calc-per]');
  const roomsEl = form.querySelector('[data-calc-rooms]');
  const book = form.querySelector('[data-calc-book]');
  const rows = document.querySelectorAll('[data-price-table] tbody tr');
  let prices;
  try { prices = await loadPrices(); } catch { return; }
  const update = () => {
    const n = Number(input.value);
    const g = prices.groups.find((x) => x.players === n);
    out.textContent = n;
    input.setAttribute('aria-valuetext', `${n} Personen, ${formatEUR(g.price)}`);
    priceEl.textContent = formatEUR(g.price);
    perEl.textContent = `${formatEUR(Math.round(g.price / n))} pro Person`;
    rows.forEach((tr) => tr.classList.toggle('is-current', Number(tr.cells[0].textContent) === n));
    const fit = rooms.filter((r) => n >= r.minPlayers && n <= r.maxPlayers);
    roomsEl.textContent = fit.length === rooms.length ? 'Passt in alle vier Räume.' : `Passt in ${fit.map((r) => r.name).join(', ')}.`;
    book.href = `buchen.html?personen=${n}`;
    book.firstChild.textContent = `Für ${n} Personen buchen `;
  };
  input.addEventListener('input', update);
  update();
}

/* ---------- Start ---------- */
const rooms = await renderRooms();
renderAvailability(rooms);
renderWeather();
initCalc(rooms);
document.addEventListener('consentchange', () => { renderWeather(); renderAvailability(rooms); });
