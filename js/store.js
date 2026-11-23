/*
  store.js
  Reservierungen dieser Demo liegen im localStorage des Browsers.
  Die Legacy-Seite hat kein eigenes Backend; die echte Buchung mit Admin-Bereich
  läuft auf der WordPress-Seite (Booking Package).
*/

const KEY = 'escapedock.bookings.v1';
const DRAFT_KEY = 'escapedock.draft.v1';

export function readBookings() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeBookings(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

/*
  Speichert nur, wenn der Slot unmittelbar vor dem Schreiben noch frei ist.
  isFree bekommt die frisch gelesene Liste, damit auch ein zweiter Tab
  oder ein Doppelklick keine zweite Reservierung erzeugt.
*/
export function addBooking(booking, isFree) {
  const current = readBookings();
  if (!isFree(current)) return { ok: false, reason: 'taken' };
  current.push(booking);
  try {
    writeBookings(current);
  } catch {
    return { ok: false, reason: 'storage' };
  }
  return { ok: true, booking };
}

export function cancelBooking(id) {
  const list = readBookings();
  const hit = list.find((b) => b.id === id);
  if (!hit) return false;
  hit.status = 'storniert';
  hit.cancelledAt = new Date().toISOString();
  writeBookings(list);
  return true;
}

export function clearBookings() {
  localStorage.removeItem(KEY);
}

export function saveDraft(draft) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* egal */ }
}

export function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || null; } catch { return null; }
}

export function clearDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* egal */ }
}
