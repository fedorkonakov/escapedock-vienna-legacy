/*
  booking-ui.js: Buchungsstrecke auf buchen.html
  Raum wählen, Tag und freie Startzeit wählen, Gruppe und Kontakt angeben, prüfen, reservieren.
  Die Regeln (Verfügbarkeit, Validierung, Preis, Buchungsnummer) kommen aus booking-core.js.
*/
import { reduceMotion, picture, el, meter, setStatus, toast } from './main.js';
import { loadRooms, loadSchedule, loadPrices, loadHolidays } from './data.js';
import {
  viennaNow, addDays, slotsFor, slotStatus, daySummary, validateBooking, priceFor,
  bookingId, formatDateDE, formatEUR, isISODate, holidaySet
} from './booking-core.js';
import { readBookings, addBooking, cancelBooking, saveDraft, readDraft, clearDraft } from './store.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const form = $('[data-form]');
const formStatus = $('[data-form-status]');
const panels = $$('[data-step]', form);
const tabs = $$('[data-step-tab]');
const confirmBox = $('[data-confirm]');

let rooms = [], schedule, prices, holidays = [], holidayNames = new Map();
const state = { step: 1, room: null, date: null, time: null, players: 4, name: '', email: '', phone: '', consent: false, month: null };
let submitting = false;

const ctx = () => ({ schedule, holidays, bookings: readBookings(), now: viennaNow(), rooms, prices });
const currentRoom = () => rooms.find((r) => r.id === state.room) || null;

/* ---------- Fehler anzeigen ---------- */
function showErrors(errors, fields) {
  for (const f of fields) {
    const msg = errors[f] || '';
    const box = $(`[data-error="${f}"]`, form);
    if (box) box.textContent = msg;
    const input = form.elements[f];
    if (input && input.setAttribute && !(input instanceof RadioNodeList)) {
      msg ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
    }
  }
  return fields.filter((f) => errors[f]);
}
function focusFirstInvalid(fields) {
  const f = fields[0];
  if (!f) return;
  const target = f === 'room' ? $('[data-room-options] input', form)
    : f === 'date' ? $('[data-cal-grid] button:not([disabled])', form)
    : f === 'time' ? ($('[data-slots] input:not([disabled])', form) || $('[data-cal-grid] [aria-pressed="true"]', form))
    : form.elements[f];
  target?.focus?.();
}

/* ---------- Schritte ---------- */
function goTo(step, { focus = true } = {}) {
  state.step = step;
  panels.forEach((p) => { p.hidden = Number(p.dataset.step) !== step; });
  tabs.forEach((t) => {
    const n = Number(t.dataset.stepTab);
    t.toggleAttribute('aria-current', n === step);
    if (n === step) t.setAttribute('aria-current', 'step');
    t.classList.toggle('is-done', n < step);
  });
  if (step === 4) renderReview();
  if (focus) {
    const title = $(`[data-step="${step}"] .step-title`, form);
    title?.focus({ preventScroll: true });
    const top = $('.stepper').getBoundingClientRect().top + window.scrollY - 100;
    window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  persist();
}

function validateStep(step) {
  const v = validateBooking({ ...state }, ctx());
  const fields = { 1: ['room'], 2: ['date', 'time'], 3: ['players', 'name', 'email', 'phone', 'consent'] }[step] || [];
  const bad = showErrors(v.errors, fields);
  if (bad.length) focusFirstInvalid(bad);
  return bad.length === 0;
}

form.addEventListener('click', (e) => {
  if (e.target.closest('[data-next]')) {
    if (validateStep(state.step)) goTo(state.step + 1);
  } else if (e.target.closest('[data-back]')) {
    goTo(Math.max(1, state.step - 1));
  }
});

/* ---------- Schritt 1: Räume ---------- */
function renderRooms() {
  const host = $('[data-room-options]', form);
  host.replaceChildren(...rooms.map((room) => {
    // Name kommt explizit aus dem Raumnamen (F-13), Eckdaten als Beschreibung
    const input = el('input', { type: 'radio', name: 'room', value: room.id, 'aria-label': room.name, 'aria-describedby': `ro-${room.id}-meta` });
    if (state.room === room.id) input.checked = true;
    return el('label', { class: 'room-option', 'data-spotlight': '' },
      input,
      el('span', { class: 'ro-media media', 'aria-hidden': 'true' }, picture(room.image, '', { sizes: '200px' })),
      el('span', { class: 'ro-body' },
        el('span', { class: 'ro-name', id: `ro-${room.id}-name` }, room.name),
        el('span', { class: 'ro-tag' }, room.tagline),
        el('span', { class: 'ro-meta', id: `ro-${room.id}-meta` }, meter(room.difficulty, room.difficultyLabel), el('span', { class: 'chip' }, `${room.minPlayers} bis ${room.maxPlayers} Personen`))),
      el('span', { class: 'ro-check', 'aria-hidden': 'true' }));
  }));
}
form.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'room') {
    state.room = t.value;
    showErrors({}, ['room']);
    const room = currentRoom();
    state.players = Math.min(room.maxPlayers, Math.max(room.minPlayers, Number(state.players) || room.minPlayers));
    if (state.date && state.time && slotStatus(ctx(), room.id, state.date, state.time).state !== 'free') {
      state.time = null;
      toast(`Die gewählte Startzeit ist in ${room.name} nicht frei. Bitte wählt eine neue.`);
    }
    syncPlayers();
    renderCalendar();
    renderSlots();
    updateSummary();
    persist();
  } else if (t.name === 'time') {
    state.time = t.value;
    showErrors({}, ['time']);
    updateSummary();
    persist();
  } else if (t.name === 'consent') {
    state.consent = t.checked;
    if (t.checked) showErrors({}, ['consent']);
    persist();
  }
});

/* ---------- Schritt 2: Kalender ---------- */
const calGrid = $('[data-cal-grid]', form);
const monthKey = (iso) => iso.slice(0, 7);
function monthBounds() {
  const now = viennaNow();
  return { min: monthKey(now.date), max: monthKey(addDays(now.date, schedule.bookingHorizonDays)) };
}
function shiftMonth(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
function renderCalendar() {
  const c = ctx();
  const { min, max } = monthBounds();
  if (!state.month || state.month < min) state.month = state.date ? monthKey(state.date) : min;
  if (state.month > max) state.month = max;
  const [y, m] = state.month.split('-').map(Number);
  $('[data-cal-title]', form).textContent = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
  $('[data-cal-prev]', form).disabled = state.month <= min;
  $('[data-cal-next]', form).disabled = state.month >= max;

  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Montag zuerst
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(el('span', { class: 'cal-empty', 'aria-hidden': 'true' }));
  const room = currentRoom();
  for (let d = 1; d <= days; d++) {
    const iso = `${state.month}-${String(d).padStart(2, '0')}`;
    const probe = slotStatus(c, room?.id || 'none', iso, '00:00');
    const outOfRange = probe.state === 'past' || probe.state === 'out-of-range';
    const closed = slotsFor(schedule, iso, holidays).length === 0;
    let free = 0;
    if (!outOfRange && !closed && room) free = daySummary(c, room.id, iso).free;
    const level = outOfRange ? 'out' : closed || free === 0 ? 'none' : free <= 2 ? 'few' : 'free';
    const holiday = holidayNames.get(iso);
    const label = `${formatDateDE(iso, { weekday: 'long', day: 'numeric', month: 'long' })}${holiday ? `, Feiertag ${holiday}` : ''}, ${
      outOfRange ? 'nicht buchbar' : closed ? 'geschlossen' : free === 0 ? 'ausgebucht' : `${free} ${free === 1 ? 'Termin' : 'Termine'} frei`}`;
    const btn = el('button', {
      type: 'button', class: `cal-day lv-${level}${iso === c.now.date ? ' is-today' : ''}${holiday ? ' is-holiday' : ''}`,
      'data-date': iso, 'aria-label': label, 'aria-pressed': String(state.date === iso), disabled: level === 'out' || level === 'none'
    }, el('span', { class: 'cal-num' }, d), level === 'free' || level === 'few' ? el('span', { class: 'cal-dots', 'aria-hidden': 'true' }) : null);
    cells.push(btn);
  }
  calGrid.replaceChildren(...cells);
  rovingFocus();
}

/*
  Roving tabindex (F-09): Der Kalender ist nur ein Tab-Stopp. Fokussierbar ist der gewählte Tag,
  sonst der erste freie. Pfeiltasten, Pos1 und Ende wandern zwischen den freien Tagen.
*/
function rovingFocus(target) {
  const enabled = $$('[data-date]:not([disabled])', calGrid);
  const active = target || enabled.find((b) => b.getAttribute('aria-pressed') === 'true') || enabled[0];
  $$('[data-date]', calGrid).forEach((b) => { b.tabIndex = b === active ? 0 : -1; });
  return active;
}
$('[data-cal-prev]', form).addEventListener('click', () => { state.month = shiftMonth(state.month, -1); renderCalendar(); });
$('[data-cal-next]', form).addEventListener('click', () => { state.month = shiftMonth(state.month, 1); renderCalendar(); });
calGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-date]');
  if (!btn || btn.disabled) return;
  selectDate(btn.dataset.date);
});
/* Pfeiltasten im Kalender: springen über gesperrte Tage zum nächsten freien in derselben Richtung */
calGrid.addEventListener('keydown', (e) => {
  const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const btn = e.target.closest('[data-date]');
  if (!btn) return;
  const all = $$('[data-date]', calGrid);
  const enabled = all.filter((b) => !b.disabled);
  let next = null;
  if (e.key === 'Home') next = enabled[0];
  else if (e.key === 'End') next = enabled.at(-1);
  else if (e.key in map) {
    let i = all.indexOf(btn) + map[e.key];
    while (i >= 0 && i < all.length && all[i].disabled) i += map[e.key];
    next = all[i] || null;
  } else return;
  e.preventDefault();
  if (next) { rovingFocus(next); next.focus(); }
});

function selectDate(iso) {
  state.date = iso;
  if (state.time && slotStatus(ctx(), state.room, iso, state.time).state !== 'free') state.time = null;
  showErrors({}, ['date']);
  $$('[data-date]', calGrid).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.date === iso)));
  rovingFocus();
  renderSlots();
  updateSummary();
  persist();
  $('[data-slots-wrap]', form).scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
}

/* ---------- Schritt 2: Startzeiten ---------- */
const LABEL = { free: 'frei', booked: 'belegt', blocked: 'gesperrt', past: 'vorbei', closed: 'zu', invalid: 'nicht möglich', 'out-of-range': 'zu früh' };
function renderSlots() {
  const wrap = $('[data-slots-wrap]', form);
  const host = $('[data-slots]', form);
  if (!state.date || !state.room) { wrap.hidden = true; return; }
  wrap.hidden = false;
  const c = ctx();
  const times = slotsFor(schedule, state.date, holidays);
  $('[data-slots-title]', form).textContent = `Startzeiten am ${formatDateDE(state.date, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  host.replaceChildren(...times.map((time) => {
    const st = slotStatus(c, state.room, state.date, time);
    // Uhrzeit und Zustand gehören in den Namen, damit "belegt" mit vorgelesen wird (F-13)
    const stateText = st.state === 'blocked' ? `gesperrt, ${st.reason}` : LABEL[st.state];
    const input = el('input', { type: 'radio', name: 'time', value: time, disabled: st.state !== 'free', 'aria-label': `${time} Uhr, ${stateText}` });
    if (state.time === time && st.state === 'free') input.checked = true;
    return el('label', { class: `slot st-${st.state}` },
      input,
      el('span', { class: 'slot-time' }, time),
      el('span', { class: 'slot-state' }, st.state === 'blocked' ? `gesperrt: ${st.reason}` : LABEL[st.state]));
  }));
}

/* ---------- Schritt 3: Gruppe und Kontakt ---------- */
const playersInput = form.elements.players;
function syncPlayers() {
  const room = currentRoom();
  const min = room?.minPlayers ?? 2, max = room?.maxPlayers ?? 6;
  playersInput.min = min;
  playersInput.max = max;
  playersInput.value = state.players;
  $('[data-players-hint]', form).textContent = room ? `${room.name}: ${min} bis ${max} Personen` : `${min} bis ${max} Personen`;
  $('[data-players-dec]', form).disabled = Number(state.players) <= min;
  $('[data-players-inc]', form).disabled = Number(state.players) >= max;
}
function setPlayers(n) {
  state.players = n;
  syncPlayers();
  const v = validateBooking({ ...state }, ctx());
  showErrors(v.errors, ['players']);
  updateSummary();
  persist();
}
$('[data-players-dec]', form).addEventListener('click', () => setPlayers(Number(state.players) - 1));
$('[data-players-inc]', form).addEventListener('click', () => setPlayers(Number(state.players) + 1));
playersInput.addEventListener('input', () => setPlayers(playersInput.value === '' ? '' : Number(playersInput.value)));
for (const f of ['name', 'email', 'phone']) {
  const input = form.elements[f];
  input.addEventListener('input', () => {
    state[f] = input.value;
    if (input.getAttribute('aria-invalid') === 'true') {
      const v = validateBooking({ ...state }, ctx());
      showErrors(v.errors, [f]);
    }
    persist();
  });
  input.addEventListener('blur', () => {
    if (!input.value) return;
    const v = validateBooking({ ...state }, ctx());
    showErrors(v.errors, [f]);
  });
}

/* ---------- Zusammenfassung ---------- */
function updateSummary() {
  const room = currentRoom();
  const price = priceFor(prices, state.players);
  $('[data-sum="room"]').textContent = room ? room.name : 'noch offen';
  $('[data-sum="date"]').textContent = state.date ? formatDateDE(state.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : 'noch offen';
  $('[data-sum="time"]').textContent = state.time ? `${state.time} Uhr` : 'noch offen';
  $('[data-sum="players"]').textContent = state.players || 'noch offen';
  $('[data-sum="price"]').textContent = price ? formatEUR(price) : 'noch offen';
  const media = $('[data-summary-media]');
  if (room && media.dataset.room !== room.id) {
    media.dataset.room = room.id;
    const img = picture(room.image, '', { sizes: '420px', lazy: false });
    img.classList.add('is-entering');
    media.replaceChildren(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.remove('is-entering')));
  }
}

function reviewRows(data) {
  const room = rooms.find((r) => r.id === data.room);
  return [
    ['Raum', room?.name],
    ['Tag', formatDateDE(data.date)],
    ['Startzeit', `${data.time} Uhr, bitte 15 Minuten vorher da sein`],
    ['Personen', data.players],
    ['Preis', `${formatEUR(priceFor(prices, data.players))}, bezahlt vor Ort`],
    ['Name', data.name],
    ['E-Mail', data.email],
    ['Telefon', data.phone || 'nicht angegeben']
  ].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v))));
}
function renderReview() {
  $('[data-review]', form).replaceChildren(...reviewRows({ ...state, name: state.name.trim(), email: state.email.trim(), phone: state.phone.trim() }));
  $('[data-error-summary]', form).hidden = true;
}

/* ---------- Absenden ---------- */
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (submitting) return; // Doppelklick
  const submitBtn = $('[data-submit]', form);
  const summary = $('[data-error-summary]', form);
  const data = { ...state, name: state.name.trim(), email: state.email.trim(), phone: state.phone.trim(), players: Number(state.players) };
  const v = validateBooking(data, ctx());
  if (!v.valid) {
    summary.hidden = false;
    summary.textContent = `Bitte prüft noch: ${Object.values(v.errors).join(' ')}`;
    return;
  }
  submitting = true;
  submitBtn.disabled = true;
  submitBtn.firstChild.textContent = 'Wird reserviert ';
  await new Promise((r) => setTimeout(r, 450));
  const booking = {
    id: bookingId(data.date), room: data.room, date: data.date, time: data.time, players: data.players,
    price: priceFor(prices, data.players), name: data.name, email: data.email, phone: data.phone,
    status: 'reserviert', createdAt: new Date().toISOString()
  };
  const result = addBooking(booking, (fresh) => slotStatus({ ...ctx(), bookings: fresh }, data.room, data.date, data.time).state === 'free');
  submitting = false;
  submitBtn.disabled = false;
  submitBtn.firstChild.textContent = 'Verbindlich reservieren ';
  if (!result.ok) {
    if (result.reason === 'taken') {
      state.time = null;
      renderSlots();
      goTo(2);
      showErrors({ time: 'Dieser Termin wurde gerade vergeben. Bitte wählt eine andere Startzeit.' }, ['time']);
    } else {
      summary.hidden = false;
      summary.textContent = 'Die Reservierung konnte nicht gespeichert werden. Ist der Speicher des Browsers voll oder gesperrt?';
    }
    return;
  }
  showConfirmation(booking);
});

function ics(b) {
  const room = rooms.find((r) => r.id === b.room);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EscapeDock Vienna//Legacy Demo//DE', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${b.id}@escapedock.example`, `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Vienna:${b.date.replaceAll('-', '')}T${b.time.replace(':', '')}00`, 'DURATION:PT60M',
    `SUMMARY:Escape Room ${room.name} (EscapeDock Vienna)`, 'LOCATION:Freudenauer Hafenstraße\\, 1020 Wien',
    `DESCRIPTION:Buchungsnummer ${b.id}. ${b.players} Personen. Bitte 15 Minuten vorher da sein.`,
    'END:VEVENT', 'END:VCALENDAR'
  ];
  return URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
}

function showConfirmation(b) {
  clearDraft();
  panels.forEach((p) => { p.hidden = true; });
  tabs.forEach((t) => { t.classList.add('is-done'); t.removeAttribute('aria-current'); });
  $('[data-confirm-id]').textContent = b.id;
  $('[data-confirm-email]').textContent = b.email;
  $('[data-confirm-details]').replaceChildren(...reviewRows(b).slice(0, 5));
  const link = $('[data-ics]');
  link.href = ics(b);
  link.download = `escapedock-${b.id}.ics`;
  confirmBox.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => confirmBox.classList.add('is-open')));
  confirmBox.focus({ preventScroll: true });
  confirmBox.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  setStatus(formStatus, 'ok', `Reserviert: ${b.id}`);
  renderMine();
}

$('[data-again]').addEventListener('click', () => {
  confirmBox.hidden = true;
  confirmBox.classList.remove('is-open');
  Object.assign(state, { date: null, time: null, name: state.name, consent: false });
  form.elements.consent.checked = false;
  renderCalendar();
  renderSlots();
  updateSummary();
  goTo(1);
});

/* ---------- Meine Reservierungen ---------- */
function renderMine() {
  const host = $('[data-mine]');
  const now = viennaNow();
  const list = readBookings().sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  if (!list.length) {
    host.replaceChildren(el('p', { class: 'muted' }, 'In diesem Browser gibt es noch keine Reservierung.'));
    return;
  }
  host.replaceChildren(el('ul', { class: 'mine-list' }, ...list.map((b) => {
    const room = rooms.find((r) => r.id === b.room);
    const cancelled = b.status === 'storniert';
    const past = b.date < now.date;
    const btn = !cancelled && !past ? el('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'data-cancel': b.id, 'aria-label': `Reservierung ${b.id} stornieren` }, 'Stornieren') : null;
    return el('li', { class: `mine-item${cancelled ? ' is-cancelled' : ''}` },
      el('div', { class: 'mine-main' },
        el('strong', {}, room?.name || b.room),
        el('span', {}, `${formatDateDE(b.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}, ${b.time} Uhr, ${b.players} Personen`)),
      el('span', { class: 'mono mine-id' }, b.id),
      el('span', { class: `chip ${cancelled ? '' : 'chip-amber'}` }, cancelled ? 'storniert' : past ? 'vorbei' : 'reserviert'),
      btn);
  })));
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cancel]');
  if (!btn) return;
  if (btn.dataset.armed !== '1') {
    btn.dataset.armed = '1';
    btn.textContent = 'Wirklich stornieren?';
    setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = ''; btn.textContent = 'Stornieren'; } }, 4000);
    return;
  }
  cancelBooking(btn.dataset.cancel);
  toast(`Reservierung ${btn.dataset.cancel} ist storniert. Der Termin ist wieder frei.`);
  renderMine();
  renderCalendar();
  renderSlots();
  $('[data-mine]').querySelector('button')?.focus();
});

/* ---------- Entwurf sichern (Reload, Zurück-Taste) ---------- */
function persist() {
  const { step, room, date, time, players, name, email, phone } = state;
  saveDraft({ step, room, date, time, players, name, email, phone });
}

/* ---------- Start ---------- */
try {
  const now = viennaNow();
  const year = Number(now.date.slice(0, 4));
  [rooms, schedule, prices] = await Promise.all([loadRooms(), loadSchedule(), loadPrices()]);
  const hol = await loadHolidays([year, year + 1]);
  holidays = hol.holidays;
  holidayNames = new Map(holidays.map((h) => [h.date, h.name]));
  holidaySet(holidays);

  const params = new URLSearchParams(location.search);
  const draft = readDraft();
  if ([...params.keys()].length) {
    if (rooms.some((r) => r.id === params.get('raum'))) state.room = params.get('raum');
    if (isISODate(params.get('datum') || '')) { state.date = params.get('datum'); state.month = state.date.slice(0, 7); }
    if (/^\d{2}:\d{2}$/.test(params.get('zeit') || '')) state.time = params.get('zeit');
    if (Number(params.get('personen'))) state.players = Number(params.get('personen'));
  } else if (draft) {
    Object.assign(state, draft);
    if (state.date) state.month = state.date.slice(0, 7);
    for (const f of ['name', 'email', 'phone']) form.elements[f].value = state[f] || '';
    if (draft.room || draft.name) toast('Eure letzten Eingaben sind wiederhergestellt.');
  }
  // Vorbelegte Werte prüfen, nichts Ungültiges übernehmen
  const room = currentRoom();
  if (room) state.players = Math.min(room.maxPlayers, Math.max(room.minPlayers, Number(state.players) || 4));
  if (state.date && state.time && (!room || slotStatus(ctx(), room.id, state.date, state.time).state !== 'free')) state.time = null;

  renderRooms();
  syncPlayers();
  renderCalendar();
  renderSlots();
  updateSummary();
  renderMine();
  setStatus(formStatus, 'ok', `Feiertage: ${hol.source}. Belegung: data/schedule.json und eure Reservierungen.`);
  const startStep = draft && !params.size ? Math.min(draft.step || 1, 3) : state.room ? 2 : 1;
  goTo(startStep, { focus: false });
} catch (err) {
  console.error(err);
  setStatus(formStatus, 'error', `Die Buchung kann gerade nicht geladen werden (${err.message}). Bitte später nochmal versuchen.`);
  panels.forEach((p) => { p.hidden = true; });
}
