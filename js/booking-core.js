/*
  booking-core.js
  Reine Buchungslogik ohne DOM. Wird von buchen.html und vom Softwaretest
  (softwaretest.html) importiert, damit dieselben Funktionen geprüft werden,
  die auch die Seite benutzt.
*/

export const TZ = 'Europe/Vienna';

/* ---------- Zeit und Datum ---------- */

export function parseTime(hhmm) {
  if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return NaN;
  const [h, m] = hhmm.split(':').map(Number);
  if (h > 23 || m > 59) return NaN;
  return h * 60 + m;
}

export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function weekdayOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  const toUTC = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

/* Aktuelles Datum und Uhrzeit in Wien, unabhängig von der Zeitzone des Geräts. */
export function viennaNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute'))
  };
}

/* ---------- Zeitplan ---------- */

export function holidaySet(holidays) {
  return new Set((holidays || []).map((h) => h.date));
}

export function slotsFor(schedule, iso, holidays = []) {
  if (!isISODate(iso)) return [];
  if ((schedule.closedDates || []).includes(iso)) return [];
  const set = holidays instanceof Set ? holidays : holidaySet(holidays);
  const wd = weekdayOf(iso);
  if (set.has(iso) || wd === 0) return [...schedule.slots.sunday];
  if (wd === 6) return [...schedule.slots.saturday];
  if (wd === 5) return [...schedule.slots.friday];
  return [...schedule.slots.weekday];
}

/* FNV-1a: kleiner, deterministischer Hash für die simulierte Auslastung. */
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function isSimulatedBooked(schedule, roomId, iso, time) {
  const occ = schedule.occupancy;
  if (!occ) return false;
  const wd = weekdayOf(iso);
  const rate = wd === 5 || wd === 6 ? occ.weekendRate : occ.rate;
  return (hash(`${roomId}|${iso}|${time}`) % 1000) / 1000 < rate;
}

export function blockedReason(schedule, roomId, iso, time) {
  const wd = weekdayOf(iso);
  const hit = (schedule.blocked || []).find(
    (b) => b.room === roomId && b.time === time && (b.date ? b.date === iso : b.weekday === wd)
  );
  return hit ? hit.reason : null;
}

/*
  Status eines Slots. Reihenfolge ist wichtig: was nicht existiert oder
  vorbei ist, wird nie als frei angeboten.
*/
export function slotStatus(ctx, roomId, iso, time) {
  const { schedule, holidays = [], bookings = [], now = viennaNow() } = ctx;
  if (!isISODate(iso)) return { state: 'invalid', reason: 'Ungültiges Datum' };
  const offset = daysBetween(now.date, iso);
  if (offset < 0) return { state: 'past', reason: 'Dieser Tag liegt in der Vergangenheit' };
  if (offset > schedule.bookingHorizonDays) {
    return { state: 'out-of-range', reason: `Buchungen sind bis ${schedule.bookingHorizonDays} Tage im Voraus möglich` };
  }
  const slots = slotsFor(schedule, iso, holidays);
  if (slots.length === 0) return { state: 'closed', reason: 'An diesem Tag ist geschlossen' };
  if (!slots.includes(time)) return { state: 'invalid', reason: 'Diese Startzeit gibt es an diesem Tag nicht' };
  if (offset === 0 && parseTime(time) <= now.minutes + (schedule.leadTimeMinutes || 0)) {
    return { state: 'past', reason: 'Diese Startzeit ist schon vorbei oder zu knapp' };
  }
  const blocked = blockedReason(schedule, roomId, iso, time);
  if (blocked) return { state: 'blocked', reason: blocked };
  if (bookings.some((b) => b.room === roomId && b.date === iso && b.time === time && b.status !== 'storniert')) {
    return { state: 'booked', reason: 'Schon reserviert' };
  }
  if (isSimulatedBooked(schedule, roomId, iso, time)) return { state: 'booked', reason: 'Schon reserviert' };
  return { state: 'free', reason: '' };
}

export function daySummary(ctx, roomId, iso) {
  const slots = slotsFor(ctx.schedule, iso, ctx.holidays);
  const states = slots.map((t) => ({ time: t, ...slotStatus(ctx, roomId, iso, t) }));
  return { slots: states, free: states.filter((s) => s.state === 'free').length };
}

export function nextFreeSlot(ctx, rooms, maxDays = 14) {
  const now = ctx.now || viennaNow();
  for (let i = 0; i <= maxDays; i++) {
    const iso = addDays(now.date, i);
    const slots = slotsFor(ctx.schedule, iso, ctx.holidays);
    for (const time of slots) {
      for (const room of rooms) {
        if (slotStatus({ ...ctx, now }, room.id, iso, time).state === 'free') return { room, date: iso, time };
      }
    }
  }
  return null;
}

/* ---------- Preise ---------- */

export function priceFor(prices, players) {
  const row = prices.groups.find((g) => g.players === Number(players));
  return row ? row.price : null;
}

/* ---------- Validierung ---------- */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^[+0-9][0-9 ()/.-]{5,19}$/;
export const NAME_RE = /^[\p{L}][\p{L} .'-]{1,79}$/u;

export function validateBooking(input, ctx) {
  const { rooms, schedule, prices } = ctx;
  const errors = {};
  const room = rooms.find((r) => r.id === input.room);
  if (!room) errors.room = 'Bitte wählt einen Raum.';

  if (!input.date) errors.date = 'Bitte wählt ein Datum.';
  else if (!isISODate(input.date)) errors.date = 'Das Datum ist ungültig.';

  if (!input.time) errors.time = 'Bitte wählt eine Startzeit.';
  else if (room && isISODate(input.date)) {
    const st = slotStatus(ctx, room.id, input.date, input.time);
    if (st.state !== 'free') errors.time = `Diese Startzeit ist nicht verfügbar: ${st.reason}.`;
  }

  const players = Number(input.players);
  if (!Number.isInteger(players)) errors.players = 'Bitte gebt an, wie viele ihr seid.';
  else if (room && (players < room.minPlayers || players > room.maxPlayers)) {
    errors.players = `${room.name} ist für ${room.minPlayers} bis ${room.maxPlayers} Personen.`;
  } else if (priceFor(prices, players) === null) errors.players = 'Für diese Gruppengröße gibt es keinen Preis.';

  const name = (input.name || '').trim();
  if (!name) errors.name = 'Bitte gebt einen Namen für die Reservierung an.';
  else if (!NAME_RE.test(name)) errors.name = 'Der Name darf nur Buchstaben, Leerzeichen, Punkt, Apostroph und Bindestrich enthalten (2 bis 80 Zeichen).';

  const email = (input.email || '').trim();
  if (!email) errors.email = 'Bitte gebt eine E-Mail-Adresse an, an die die Bestätigung geht.';
  else if (!EMAIL_RE.test(email) || email.length > 120) errors.email = 'Diese E-Mail-Adresse sieht nicht vollständig aus, zum Beispiel name@domain.at.';

  const phone = (input.phone || '').trim();
  if (phone && !PHONE_RE.test(phone)) errors.phone = 'Die Telefonnummer darf nur Ziffern, Leerzeichen und + ( ) / - enthalten.';

  if (input.consent !== true) errors.consent = 'Bitte bestätigt, dass ihr die Datenschutzerklärung gelesen habt.';

  return { valid: Object.keys(errors).length === 0, errors };
}

/* ---------- Buchungsnummer ---------- */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function bookingId(iso, random = cryptoRandom) {
  const ymd = iso.replaceAll('-', '').slice(2);
  let tail = '';
  for (let i = 0; i < 4; i++) tail += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return `ED-${ymd}-${tail}`;
}

function cryptoRandom() {
  if (globalThis.crypto?.getRandomValues) {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return a[0] / 2 ** 32;
  }
  return Math.random();
}

export const BOOKING_ID_RE = /^ED-\d{6}-[A-HJ-NP-Z2-9]{4}$/;

/* ---------- Formatierung ---------- */

export function formatDateDE(iso, opts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('de-AT', { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatEUR(value) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
}
