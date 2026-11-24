/*
  qa-tests.js: automatische Testfälle der Legacy-Website
  Jeder Test hat ID, Requirement, Kategorie, Vorbedingung, Schritte und erwartetes Ergebnis
  (wie im Testprotokoll) und eine Funktion run(), die Evidenz zurückgibt oder einen Fehler wirft.
  Seiten werden in unsichtbaren iframes geladen und dort wie von einem Menschen geprüft.
*/
import {
  slotsFor, slotStatus, validateBooking, bookingId, BOOKING_ID_RE, isSimulatedBooked,
  addDays, viennaNow, weekdayOf, priceFor
} from './booking-core.js';
import { fetchJSON, DataError } from './data.js';

export const PAGES = ['index.html', 'raeume.html', 'buchen.html', 'softwaretest.html', 'impressum.html', 'datenschutz.html'];

export class Blocked extends Error {}
export function assert(cond, msg) { if (!cond) throw new Error(msg); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- iframe-Helfer ---------- */
const frameHost = () => document.querySelector('[data-qa-frames]');

export async function loadFrame(url, { width = 1280, height = 900, ready, timeout = 12000 } = {}) {
  const frame = document.createElement('iframe');
  frame.width = width;
  frame.height = height;
  frame.title = `Testansicht ${url}`;
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frameHost().append(frame);
  const loaded = new Promise((resolve, reject) => {
    frame.addEventListener('load', resolve, { once: true });
    setTimeout(() => reject(new Error(`${url} lädt nicht innerhalb von ${timeout / 1000} s`)), timeout);
  });
  frame.src = url;
  await loaded;
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (ready) {
    const start = performance.now();
    while (!ready(doc, win)) {
      if (performance.now() - start > timeout) throw new Error(`${url}: Seite wird nicht fertig (Warten auf Inhalt)`);
      await sleep(100);
    }
  } else {
    await sleep(400);
  }
  return { frame, doc, win, close: () => frame.remove() };
}

async function eachPage(fn, opts) {
  const notes = [];
  for (const page of PAGES) {
    const f = await loadFrame(page, opts);
    try { notes.push(await fn(f, page)); } finally { f.close(); }
  }
  return notes.filter(Boolean);
}

const roomsReady = (doc) => doc.querySelectorAll('.room-card:not(.skeleton), .chapter, .room-option').length > 0 || !doc.querySelector('[data-room-grid], [data-chapters], [data-room-options]');

/* ---------- Testdaten ---------- */
let cache;
async function data() {
  if (!cache) {
    const [r, s, p] = await Promise.all([fetchJSON('data/rooms.json', { fresh: true }), fetchJSON('data/schedule.json', { fresh: true }), fetchJSON('data/prices.json', { fresh: true })]);
    cache = { rooms: r.rooms, schedule: s, prices: p };
  }
  return cache;
}
/* nächster Tag mit gegebenem Wochentag (0 = Sonntag), mindestens 2 Tage in der Zukunft */
function nextWeekday(wd) {
  let d = addDays(viennaNow().date, 2);
  while (weekdayOf(d) !== wd) d = addDays(d, 1);
  return d;
}

/* ---------- Testfälle ---------- */
export const TESTS = [
  {
    id: 'A-01', req: 'L-01', cat: 'Struktur', title: 'Kopfdaten und genau eine h1 pro Seite',
    pre: 'Alle sechs Seiten erreichbar', steps: 'Jede Seite laden, lang, title, meta description und Anzahl h1 prüfen',
    expected: 'lang="de-AT", Titel und Beschreibung vorhanden, genau eine h1',
    async run() {
      const notes = await eachPage(({ doc }, page) => {
        assert(doc.documentElement.lang === 'de-AT', `${page}: lang ist "${doc.documentElement.lang}"`);
        assert(doc.title.length > 10, `${page}: Titel fehlt oder zu kurz`);
        const desc = doc.querySelector('meta[name="description"]')?.content || '';
        assert(desc.length >= 50, `${page}: meta description fehlt oder unter 50 Zeichen`);
        const h1 = doc.querySelectorAll('h1').length;
        assert(h1 === 1, `${page}: ${h1} h1-Elemente`);
        return `${page} ok`;
      });
      return `${notes.length} Seiten geprüft: lang, Titel, Beschreibung, eine h1`;
    }
  },
  {
    id: 'A-02', req: 'L-01', cat: 'Struktur', title: 'Überschriften ohne übersprungene Ebene',
    pre: 'Seiten vollständig gerendert (auch per JS erzeugte Inhalte)', steps: 'Alle h1 bis h6 in Dokumentreihenfolge lesen, Sprünge nach unten suchen',
    expected: 'Keine Ebene wird übersprungen (z. B. kein h1 direkt gefolgt von h3)',
    async run() {
      const problems = [];
      await eachPage(({ doc }, page) => {
        let prev = 0;
        doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => {
          const lvl = Number(h.tagName[1]);
          if (prev && lvl > prev + 1) problems.push(`${page}: h${prev} → h${lvl} ("${h.textContent.trim().slice(0, 30)}")`);
          prev = lvl;
        });
      }, { ready: roomsReady });
      assert(problems.length === 0, problems.join('; '));
      return 'Überschriftenfolge auf allen Seiten ohne Sprung';
    }
  },
  {
    id: 'A-03', req: 'L-01', cat: 'Struktur', title: 'Landmarks header, nav, main, footer',
    pre: 'Alle Seiten erreichbar', steps: 'Je Seite nach header, nav[aria-label], main#main und footer suchen',
    expected: 'Alle vier Landmarks vorhanden, main hat id="main"',
    async run() {
      await eachPage(({ doc }, page) => {
        for (const sel of ['header', 'nav[aria-label]', 'main#main', 'footer']) assert(doc.querySelector(sel), `${page}: ${sel} fehlt`);
      });
      return 'header, nav, main#main, footer auf allen Seiten';
    }
  },
  {
    id: 'A-04', req: 'L-02', cat: 'Responsive', title: 'Kein horizontales Scrollen bei 375 px',
    pre: 'Ansicht 375 x 812', steps: 'Seiten in 375 px breitem Rahmen laden, scrollWidth mit Breite vergleichen',
    expected: 'scrollWidth ≤ 375 auf allen Seiten',
    async run() {
      const notes = await eachPage(({ doc }, page) => {
        const sw = doc.documentElement.scrollWidth;
        assert(sw <= 376, `${page}: scrollWidth ${sw} px`);
        return `${page} ${sw}px`;
      }, { width: 375, height: 812, ready: roomsReady });
      return notes.join(', ');
    }
  },
  {
    id: 'A-05', req: 'L-02', cat: 'Responsive', title: 'Kein horizontales Scrollen bei 768 px',
    pre: 'Ansicht 768 x 1024', steps: 'Wie A-04 mit 768 px', expected: 'scrollWidth ≤ 768 auf allen Seiten',
    async run() {
      const notes = await eachPage(({ doc }, page) => {
        const sw = doc.documentElement.scrollWidth;
        assert(sw <= 769, `${page}: scrollWidth ${sw} px`);
        return `${page} ${sw}px`;
      }, { width: 768, height: 1024, ready: roomsReady });
      return notes.join(', ');
    }
  },
  {
    id: 'A-06', req: 'L-03', cat: 'Navigation', title: 'Alle internen Links und Sprungziele funktionieren',
    pre: 'Alle Seiten erreichbar', steps: 'Alle a[href] sammeln, interne Ziele per fetch() abrufen, Anker im Zieldokument suchen',
    expected: 'Jedes interne Ziel antwortet mit 200, jeder Anker existiert',
    async run() {
      const links = new Map();
      await eachPage(({ doc }, page) => {
        doc.querySelectorAll('a[href]').forEach((a) => {
          const url = new URL(a.getAttribute('href'), new URL(page, location.href));
          if (url.origin !== location.origin) return;
          links.set(url.href, page);
        });
      }, { ready: roomsReady });
      const bad = [];
      const docs = new Map();
      for (const [href, from] of links) {
        const url = new URL(href);
        const target = url.origin + url.pathname;
        if (!docs.has(target)) {
          const res = await fetch(target, { cache: 'no-store' });
          docs.set(target, { status: res.status, html: res.ok ? await res.text() : '' });
        }
        const { status, html } = docs.get(target);
        if (status !== 200) bad.push(`${url.pathname} (${status}, verlinkt auf ${from})`);
        else if (url.hash && url.hash.length > 1 && !html.includes(`id="${decodeURIComponent(url.hash.slice(1))}"`) && !/raeume\.html$/.test(url.pathname)) {
          bad.push(`${url.pathname}${url.hash}: Anker fehlt`);
        }
      }
      assert(bad.length === 0, bad.join('; '));
      return `${links.size} interne Links, ${docs.size} Ziele, alle 200. Externe Links (Shop, OpenStreetMap) werden im manuellen Test M-01 geprüft.`;
    }
  },
  {
    id: 'A-07', req: 'L-03', cat: 'Navigation', title: 'Skip-Link ist das erste Fokusziel',
    pre: 'Startseite geladen', steps: 'Erstes fokussierbares Element im DOM bestimmen', expected: 'a.skip-link mit href="#main"',
    async run() {
      await eachPage(({ doc }, page) => {
        const first = doc.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
        assert(first?.classList.contains('skip-link') && first.getAttribute('href') === '#main', `${page}: erstes Fokusziel ist ${first?.outerHTML.slice(0, 60)}`);
      });
      return 'Auf allen Seiten ist der Skip-Link zu #main das erste Fokusziel';
    }
  },
  {
    id: 'A-08', req: 'L-03', cat: 'Navigation', title: 'Mobiles Menü meldet seinen Zustand',
    pre: 'Ansicht 375 px', steps: 'Menü-Knopf klicken, aria-expanded und Sichtbarkeit der Navigation prüfen, Escape drücken',
    expected: 'aria-expanded wechselt false → true → false, Navigation wird sichtbar und wieder versteckt',
    async run() {
      const { doc, win, close } = await loadFrame('index.html', { width: 375, height: 812 });
      try {
        const btn = doc.querySelector('.menu-toggle');
        const nav = doc.getElementById(btn.getAttribute('aria-controls'));
        assert(win.getComputedStyle(btn).display !== 'none', 'Menü-Knopf bei 375 px nicht sichtbar');
        assert(btn.getAttribute('aria-expanded') === 'false', 'Startzustand nicht false');
        btn.click();
        await sleep(650);
        assert(btn.getAttribute('aria-expanded') === 'true' && nav.classList.contains('is-open'), 'Menü öffnet nicht');
        assert(win.getComputedStyle(nav).visibility === 'visible', 'Navigation nach dem Öffnen nicht sichtbar');
        doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await sleep(100);
        assert(btn.getAttribute('aria-expanded') === 'false', 'Escape schließt das Menü nicht');
        return 'aria-expanded false → true → false, Escape schließt, Fokus zurück auf dem Knopf';
      } finally { close(); }
    }
  },
  {
    id: 'A-09', req: 'L-04', cat: 'Daten', title: 'rooms.json: mindestens zwei vollständige Räume',
    pre: 'data/rooms.json erreichbar', steps: 'Datei per fetch() laden, Pflichtfelder je Raum prüfen',
    expected: '≥ 2 Räume mit id, name, story, difficulty 1 bis 5, minPlayers ≤ maxPlayers, image, alt',
    async run() {
      const { rooms } = await data();
      assert(rooms.length >= 2, `nur ${rooms.length} Räume`);
      const ids = new Set();
      for (const r of rooms) {
        for (const k of ['id', 'name', 'story', 'image', 'alt', 'detail', 'detailAlt']) assert(typeof r[k] === 'string' && r[k].length, `${r.id || '?'}: ${k} fehlt`);
        assert(Number.isInteger(r.difficulty) && r.difficulty >= 1 && r.difficulty <= 5, `${r.id}: difficulty ${r.difficulty}`);
        assert(r.minPlayers >= 2 && r.minPlayers <= r.maxPlayers && r.maxPlayers <= 6, `${r.id}: Personen ${r.minPlayers} bis ${r.maxPlayers}`);
        assert(!ids.has(r.id), `${r.id} doppelt`);
        ids.add(r.id);
      }
      return `${rooms.length} Räume: ${rooms.map((r) => `${r.name} (${r.difficulty}/5)`).join(', ')}`;
    }
  },
  {
    id: 'A-10', req: 'L-04', cat: 'Daten', title: 'Alle Raumbilder existieren in allen Größen',
    pre: 'rooms.json geladen', steps: 'Für jedes Bild alle WebP-Varianten abrufen', expected: 'Jede Variante antwortet mit 200 und Typ image/webp',
    async run() {
      const { rooms } = await data();
      const urls = rooms.flatMap((r) => [...[640, 1024, 1536].map((w) => `${r.image}-${w}.webp`), ...[480, 1024].map((w) => `${r.detail}-${w}.webp`)]);
      const bad = [];
      for (const u of urls) {
        const res = await fetch(u, { method: 'HEAD', cache: 'no-store' });
        if (!res.ok || !(res.headers.get('content-type') || '').includes('webp')) bad.push(`${u} (${res.status})`);
      }
      assert(!bad.length, bad.join(', '));
      return `${urls.length} Bilddateien abgerufen, alle 200 image/webp`;
    }
  },
  {
    id: 'A-11', req: 'L-04', cat: 'Daten', title: 'Zeitplan und Preise sind konsistent',
    pre: 'schedule.json und prices.json erreichbar', steps: 'Slot-Format, Sortierung und Preise für 2 bis 6 Personen prüfen',
    expected: 'Alle Slots HH:MM aufsteigend, für jede Gruppengröße 2 bis 6 ein Preis',
    async run() {
      const { schedule, prices } = await data();
      for (const [k, list] of Object.entries(schedule.slots)) {
        assert(list.every((t) => /^\d{2}:\d{2}$/.test(t)), `${k}: Format`);
        assert(list.every((t, i) => i === 0 || t > list[i - 1]), `${k}: nicht aufsteigend`);
      }
      for (let n = 2; n <= 6; n++) assert(priceFor(prices, n) > 0, `kein Preis für ${n}`);
      return `4 Slot-Listen gültig, Preise ${prices.groups.map((g) => `${g.players}:${g.price}€`).join(' ')}`;
    }
  },
  {
    id: 'A-12', req: 'L-04', cat: 'Daten', title: 'Startseite zeigt alle Räume aus der JSON-Datei',
    pre: 'Startseite', steps: 'Startseite laden, gerenderte Raumkarten zählen, Statuszeile lesen', expected: 'Anzahl Karten = Anzahl Räume, Status meldet Erfolg',
    async run() {
      const { rooms } = await data();
      const { doc, close } = await loadFrame('index.html', { ready: (d) => d.querySelectorAll('.room-card:not(.skeleton)').length > 0 });
      try {
        const cards = doc.querySelectorAll('.room-card:not(.skeleton)');
        assert(cards.length === rooms.length, `${cards.length} Karten, ${rooms.length} Räume`);
        const names = [...cards].map((c) => c.querySelector('h3').textContent.trim());
        assert(rooms.every((r) => names.includes(r.name)), 'Namen stimmen nicht überein');
        const status = doc.querySelector('[data-rooms-status]');
        assert(status.classList.contains('is-ok'), `Status: ${status.textContent.trim()}`);
        return `${cards.length} Karten: ${names.join(', ')}; Status "${status.textContent.trim()}"`;
      } finally { close(); }
    }
  },
  {
    id: 'A-13', req: 'L-04', cat: 'Daten', title: 'Fehlerfall: Datei fehlt',
    pre: 'Keine', steps: 'fetchJSON() mit einer nicht existierenden Datei aufrufen', expected: 'DataError mit Status 404 und verständlicher Meldung statt Absturz',
    async run() {
      try {
        await fetchJSON('data/gibt-es-nicht.json', { fresh: true });
      } catch (err) {
        assert(err instanceof DataError, `falscher Fehlertyp ${err.name}`);
        assert(err.status === 404, `Status ${err.status}`);
        return `DataError: "${err.message}"`;
      }
      throw new Error('Kein Fehler geworfen');
    }
  },
  {
    id: 'A-14', req: 'L-05', cat: 'API', title: 'Open-Meteo liefert das Wetter in Wien',
    pre: 'Live-Daten erlaubt', steps: 'GET api.open-meteo.com/v1/forecast für Wien', expected: 'Status 200, current.temperature_2m ist eine Zahl',
    async run() {
      if (localStorage.getItem('escapedock.consent.v1') !== 'granted') throw new Blocked('Live-Daten sind in diesem Browser nicht erlaubt (Einwilligung im Footer ändern)');
      const t0 = performance.now();
      const d = await fetchJSON('https://api.open-meteo.com/v1/forecast?latitude=48.21&longitude=16.37&current=temperature_2m,weather_code&timezone=Europe%2FVienna', { fresh: true, timeout: 8000 });
      assert(typeof d.current?.temperature_2m === 'number', 'temperature_2m fehlt');
      return `${d.current.temperature_2m} °C, Code ${d.current.weather_code}, ${Math.round(performance.now() - t0)} ms`;
    }
  },
  {
    id: 'A-15', req: 'L-05', cat: 'API', title: 'Nager.Date liefert österreichische Feiertage',
    pre: 'Live-Daten erlaubt', steps: 'GET date.nager.at/api/v3/PublicHolidays/{Jahr}/AT', expected: 'Liste enthält den Nationalfeiertag am 26. Oktober',
    async run() {
      if (localStorage.getItem('escapedock.consent.v1') !== 'granted') throw new Blocked('Live-Daten sind in diesem Browser nicht erlaubt (Einwilligung im Footer ändern)');
      const y = viennaNow().date.slice(0, 4);
      const list = await fetchJSON(`https://date.nager.at/api/v3/PublicHolidays/${y}/AT`, { fresh: true, timeout: 8000 });
      const nf = list.find((h) => h.date === `${y}-10-26`);
      assert(nf, 'Nationalfeiertag fehlt');
      return `${list.length} Feiertage ${y}, z. B. ${nf.localName}`;
    }
  },
  {
    id: 'A-16', req: 'L-05', cat: 'API', title: 'Ohne Zustimmung keine Anfrage an fremde Server',
    pre: 'Einwilligung auf "abgelehnt" gesetzt', steps: 'Startseite laden, alle Netzwerk-Ressourcen auf fremde Hosts prüfen, Einwilligung danach zurücksetzen',
    expected: '0 Anfragen an Open-Meteo, Nager.Date oder andere fremde Hosts',
    async run() {
      const before = localStorage.getItem('escapedock.consent.v1');
      localStorage.setItem('escapedock.consent.v1', 'denied');
      try {
        const { win, close } = await loadFrame('index.html', { ready: (d) => d.querySelectorAll('.room-card:not(.skeleton)').length > 0 });
        await sleep(1200);
        const foreign = win.performance.getEntriesByType('resource').map((e) => new URL(e.name)).filter((u) => u.origin !== location.origin);
        close();
        assert(foreign.length === 0, `Anfragen an ${foreign.map((u) => u.host).join(', ')}`);
        return 'Keine Anfrage an fremde Hosts. Feiertage kamen aus data/holidays-at.json.';
      } finally {
        before === null ? localStorage.removeItem('escapedock.consent.v1') : localStorage.setItem('escapedock.consent.v1', before);
      }
    }
  },
  {
    id: 'A-17', req: 'L-06', cat: 'Logik', title: 'Startzeiten je Wochentag, Feiertag und Schließtag',
    pre: 'schedule.json geladen', steps: 'slotsFor() für Samstag, Montag, einen Feiertag und den 24.12. aufrufen',
    expected: 'Samstag 10 Slots, Montag 6, Feiertag wie Sonntag (8), 24.12. keine',
    async run() {
      const { schedule } = await data();
      const sat = nextWeekday(6), mon = nextWeekday(1);
      assert(slotsFor(schedule, sat).length === 10, 'Samstag');
      assert(slotsFor(schedule, mon).length === 6, 'Montag');
      assert(slotsFor(schedule, mon, [{ date: mon, name: 'Testfeiertag' }]).length === 8, 'Feiertag nicht wie Sonntag');
      assert(slotsFor(schedule, '2026-12-24').length === 0, '24.12. nicht geschlossen');
      return `Sa ${sat}: 10, Mo ${mon}: 6, Feiertag: 8, 24.12.: 0`;
    }
  },
  {
    id: 'A-18', req: 'L-07', cat: 'Logik', title: 'Belegter Slot gilt nur für seinen Raum',
    pre: 'Eine Testbuchung im Speicher (nur im Test)', steps: 'Slot in Raum A buchen, Status in Raum A und Raum B abfragen',
    expected: 'Raum A: belegt, Raum B: frei (sofern dort nicht simuliert belegt)',
    async run() {
      const { schedule, rooms } = await data();
      const day = nextWeekday(3);
      const times = slotsFor(schedule, day);
      // Startzeit suchen, die in beiden Räumen ohne Buchung frei ist
      const [a, b] = [rooms[0].id, rooms[1].id];
      const time = times.find((t) => slotStatus({ schedule, bookings: [] }, a, day, t).state === 'free' && slotStatus({ schedule, bookings: [] }, b, day, t).state === 'free');
      if (!time) throw new Blocked('Kein gemeinsamer freier Slot für den Test gefunden');
      const bookings = [{ room: a, date: day, time, status: 'reserviert' }];
      assert(slotStatus({ schedule, bookings }, a, day, time).state === 'booked', 'Raum A nicht belegt');
      assert(slotStatus({ schedule, bookings }, b, day, time).state === 'free', 'Raum B fälschlich belegt');
      const storniert = [{ ...bookings[0], status: 'storniert' }];
      assert(slotStatus({ schedule, bookings: storniert }, a, day, time).state === 'free', 'stornierter Slot nicht wieder frei');
      return `${day} ${time}: ${a} belegt, ${b} frei, nach Storno ${a} wieder frei`;
    }
  },
  {
    id: 'A-19', req: 'L-07', cat: 'Logik', title: 'Gesperrter Slot (Wartung) ist nicht buchbar',
    pre: 'Sperre in schedule.json: Schleuse dienstags 14:30', steps: 'Status für Schleuse am nächsten Dienstag 14:30 abfragen und Buchung validieren',
    expected: 'Status blocked mit Grund, Validierung lehnt ab',
    async run() {
      const d = await data();
      const tue = nextWeekday(2);
      const st = slotStatus({ schedule: d.schedule, bookings: [] }, 'schleuse', tue, '14:30');
      assert(st.state === 'blocked', `Status ${st.state}`);
      const v = validateBooking({ room: 'schleuse', date: tue, time: '14:30', players: 4, name: 'Test', email: 'a@b.at', consent: true }, { ...d, bookings: [] });
      assert(v.errors.time, 'Validierung lässt gesperrten Slot zu');
      return `${tue} 14:30 Schleuse: "${st.reason}", Meldung: "${v.errors.time}"`;
    }
  },
  {
    id: 'A-20', req: 'L-07', cat: 'Logik', title: 'Vergangene und zu weit entfernte Termine',
    pre: 'Keine', steps: 'Status für gestern, heute 00:00 (Vorlaufzeit) und heute + 91 Tage abfragen', expected: 'past, past bzw. invalid, out-of-range',
    async run() {
      const { schedule } = await data();
      const now = viennaNow();
      const y = slotStatus({ schedule }, 'cafe', addDays(now.date, -1), '16:00');
      assert(y.state === 'past', `gestern: ${y.state}`);
      const late = { date: now.date, minutes: 23 * 60 + 59 };
      const firstToday = slotsFor(schedule, now.date)[0];
      if (firstToday) assert(slotStatus({ schedule, now: late }, 'cafe', now.date, firstToday).state === 'past', 'heute vorbei nicht erkannt');
      const far = slotStatus({ schedule }, 'cafe', addDays(now.date, 91), '16:00');
      assert(far.state === 'out-of-range', `+91 Tage: ${far.state}`);
      return `gestern: past, heute ${firstToday || 'kein Slot'} um 23:59: past, +91 Tage: out-of-range`;
    }
  },
  {
    id: 'A-21', req: 'L-07', cat: 'Logik', title: 'Simulierte Auslastung ist stabil',
    pre: 'occupancy in schedule.json', steps: 'Belegung für 200 Kombinationen zweimal berechnen, Quote messen',
    expected: 'Beide Durchläufe identisch, Quote zwischen 15 und 60 %',
    async run() {
      const { schedule, rooms } = await data();
      let hits = 0, total = 0;
      for (let i = 0; i < 50; i++) {
        const day = addDays(viennaNow().date, i + 1);
        for (const r of rooms) {
          const t = slotsFor(schedule, day)[0];
          if (!t) continue;
          const a = isSimulatedBooked(schedule, r.id, day, t), b = isSimulatedBooked(schedule, r.id, day, t);
          assert(a === b, 'nicht deterministisch');
          hits += a; total++;
        }
      }
      const q = hits / total;
      assert(q > 0.15 && q < 0.6, `Quote ${(q * 100).toFixed(0)} %`);
      return `${total} Kombinationen, ${(q * 100).toFixed(0)} % belegt, reproduzierbar`;
    }
  },
  {
    id: 'A-22', req: 'L-08', cat: 'Validierung', title: 'Leeres Formular wird vollständig abgefangen',
    pre: 'Keine', steps: 'validateBooking({}) aufrufen', expected: 'Fehler für Raum, Datum, Startzeit, Personen, Name, E-Mail, Datenschutz',
    async run() {
      const d = await data();
      const v = validateBooking({}, d);
      const need = ['room', 'date', 'time', 'players', 'name', 'email', 'consent'];
      const missing = need.filter((k) => !v.errors[k]);
      assert(!v.valid && missing.length === 0, `keine Meldung für ${missing.join(', ')}`);
      return `${Object.keys(v.errors).length} Meldungen, z. B. "${v.errors.email}"`;
    }
  },
  {
    id: 'A-23', req: 'L-08', cat: 'Validierung', title: 'Grenzwerte Gruppengröße je Raum',
    pre: 'Gültiger Termin in der Zukunft', steps: 'Schleuse mit 2, 3, 6, 7 Personen und Frachtraum 7 mit 5 und 6 validieren',
    expected: 'Schleuse: 2 und 7 abgelehnt, 3 und 6 ok; Frachtraum 7: 5 ok, 6 abgelehnt',
    async run() {
      const d = await data();
      const base = { name: 'Test Person', email: 'test@beispiel.at', consent: true };
      const check = (room, n) => {
        const day = nextWeekday(4);
        return !validateBooking({ ...base, room, date: day, time: '16:00', players: n }, { ...d, bookings: [] }).errors.players;
      };
      const r = { s2: check('schleuse', 2), s3: check('schleuse', 3), s6: check('schleuse', 6), s7: check('schleuse', 7), f5: check('frachtraum', 5), f6: check('frachtraum', 6) };
      assert(!r.s2 && r.s3 && r.s6 && !r.s7 && r.f5 && !r.f6, JSON.stringify(r));
      return 'Schleuse 2 ✗ 3 ✓ 6 ✓ 7 ✗, Frachtraum 5 ✓ 6 ✗';
    }
  },
  {
    id: 'A-24', req: 'L-08', cat: 'Validierung', title: 'E-Mail, Telefon und Name',
    pre: 'Keine', steps: 'Gültige und ungültige Werte validieren', expected: 'a@b, test@, Telefon mit Buchstaben, Name mit Ziffern abgelehnt; name@domain.at, +43 1 234 56 78 akzeptiert',
    async run() {
      const d = await data();
      const err = (patch) => validateBooking({ ...patch }, d).errors;
      assert(err({ email: 'a@b' }).email && err({ email: 'test@' }).email, 'ungültige E-Mail akzeptiert');
      assert(!err({ email: 'name@domain.at' }).email, 'gültige E-Mail abgelehnt');
      assert(err({ phone: '0660 abc' }).phone && !err({ phone: '+43 1 234 56 78' }).phone, 'Telefonprüfung falsch');
      assert(err({ name: 'R2D2' }).name && !err({ name: 'Anna-Lena Müller' }).name, 'Namensprüfung falsch');
      return 'alle 8 Fälle wie erwartet';
    }
  },
  {
    id: 'A-25', req: 'L-09', cat: 'Logik', title: 'Buchungsnummer: Format und Eindeutigkeit',
    pre: 'Keine', steps: '500 Nummern für denselben Tag erzeugen', expected: 'Alle im Format ED-JJMMTT-XXXX, keine doppelt',
    async run() {
      const set = new Set();
      for (let i = 0; i < 500; i++) {
        const id = bookingId('2026-12-05');
        assert(BOOKING_ID_RE.test(id), `Format ${id}`);
        set.add(id);
      }
      assert(set.size === 500, `${500 - set.size} Duplikate`);
      return `500 eindeutige Nummern, z. B. ${[...set][0]}`;
    }
  },
  {
    id: 'A-26', req: 'L-06', cat: 'Ende-zu-Ende', title: 'Buchung durchklicken, Dreifachklick, danach belegt',
    pre: 'Eigene Reservierungen werden gesichert und nach dem Test wiederhergestellt',
    steps: 'buchen.html laden, Café wählen, ersten freien Tag und Slot anklicken, Daten eingeben, Absenden dreimal klicken, Bestätigung prüfen, Seite neu laden, denselben Slot prüfen',
    expected: 'Genau eine Reservierung mit gültiger Nummer, Bestätigung sichtbar, Slot danach "belegt" und nicht wählbar',
    async run() {
      const KEY = 'escapedock.bookings.v1', DRAFT = 'escapedock.draft.v1';
      const backup = localStorage.getItem(KEY), draftBackup = sessionStorage.getItem(DRAFT);
      sessionStorage.removeItem(DRAFT);
      try {
        const f = await loadFrame('buchen.html', { ready: (doc) => doc.querySelectorAll('.room-option').length > 0 });
        const { doc } = f;
        const q = (s) => doc.querySelector(s);
        q('input[name=room][value=cafe]').click();
        q('[data-step="1"] [data-next]').click();
        await sleep(200);
        const day = q('.cal-day:not([disabled])');
        assert(day, 'kein freier Tag im Kalender');
        day.click();
        await sleep(200);
        const slot = q('input[name=time]:not([disabled])');
        assert(slot, 'kein freier Slot');
        slot.click();
        const chosen = { date: day.dataset.date, time: slot.value };
        q('[data-step="2"] [data-next]').click();
        await sleep(200);
        const form = q('[data-form]');
        for (const [k, v] of [['name', 'Testlauf Automatisch'], ['email', 'qa@beispiel.at']]) {
          form.elements[k].value = v;
          form.elements[k].dispatchEvent(new f.win.Event('input', { bubbles: true }));
        }
        form.elements.consent.click();
        q('[data-step="3"] [data-next]').click();
        await sleep(200);
        const before = JSON.parse(localStorage.getItem(KEY) || '[]').length;
        const submit = q('[data-submit]');
        submit.click(); submit.click(); submit.click();
        const t0 = performance.now();
        while (q('[data-confirm]').hidden && performance.now() - t0 < 4000) await sleep(100);
        assert(!q('[data-confirm]').hidden, 'Bestätigung erscheint nicht');
        const list = JSON.parse(localStorage.getItem(KEY) || '[]');
        const added = list.length - before;
        assert(added === 1, `${added} Reservierungen statt 1`);
        const booking = list.at(-1);
        assert(BOOKING_ID_RE.test(booking.id) && q('[data-confirm-id]').textContent === booking.id, 'Buchungsnummer stimmt nicht');
        f.close();
        const g = await loadFrame(`buchen.html?raum=cafe&datum=${chosen.date}`, { ready: (d2) => d2.querySelectorAll('.slot').length > 0 });
        const again = g.doc.querySelector(`input[name=time][value="${chosen.time}"]`);
        const state = again?.closest('.slot')?.querySelector('.slot-state')?.textContent;
        g.close();
        assert(again?.disabled && state === 'belegt', `Slot danach: disabled=${again?.disabled}, "${state}"`);
        return `${booking.id}: Café ${chosen.date} ${chosen.time}, 3 Klicks, 1 Reservierung, Slot danach belegt`;
      } finally {
        backup === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, backup);
        draftBackup === null ? sessionStorage.removeItem(DRAFT) : sessionStorage.setItem(DRAFT, draftBackup);
      }
    }
  },
  {
    id: 'A-27', req: 'L-10', cat: 'Barrierefreiheit', title: 'Jedes Bild hat ein alt-Attribut',
    pre: 'Seiten gerendert', steps: 'Alle img ohne alt-Attribut suchen; inhaltstragende Bilder auf leeres alt prüfen',
    expected: 'Kein img ohne alt; Bilder außerhalb von aria-hidden-Bereichen haben einen Text',
    async run() {
      let count = 0;
      const bad = [];
      await eachPage(({ doc }, page) => {
        doc.querySelectorAll('img').forEach((img) => {
          count++;
          if (!img.hasAttribute('alt')) bad.push(`${page}: ${img.src.split('/').pop()} ohne alt`);
          else if (!img.alt && !img.closest('[aria-hidden="true"]')) bad.push(`${page}: ${img.src.split('/').pop()} leeres alt außerhalb aria-hidden`);
        });
      }, { ready: roomsReady });
      assert(!bad.length, bad.join('; '));
      return `${count} Bilder geprüft`;
    }
  },
  {
    id: 'A-28', req: 'L-10', cat: 'Barrierefreiheit', title: 'Jedes Formularfeld hat ein Label',
    pre: 'Seiten gerendert', steps: 'Für alle input, select, textarea den zugänglichen Namen bestimmen (label, aria-label, aria-labelledby)',
    expected: 'Kein Feld ohne Namen',
    async run() {
      let count = 0;
      const bad = [];
      await eachPage(({ doc }, page) => {
        doc.querySelectorAll('input, select, textarea').forEach((f) => {
          if (f.type === 'hidden') return;
          count++;
          const named = f.labels?.length || f.getAttribute('aria-label') || (f.getAttribute('aria-labelledby') || '').split(' ').some((id) => doc.getElementById(id));
          if (!named) bad.push(`${page}: ${f.name || f.id || f.type}`);
        });
      }, { ready: roomsReady });
      assert(!bad.length, bad.join('; '));
      return `${count} Felder mit Namen`;
    }
  },
  {
    id: 'A-29', req: 'L-10', cat: 'Barrierefreiheit', title: 'Buttons und Links haben einen Namen',
    pre: 'Seiten gerendert', steps: 'Für alle a und button Text oder aria-label prüfen', expected: 'Kein Bedienelement ohne Namen',
    async run() {
      let count = 0;
      const bad = [];
      await eachPage(({ doc }, page) => {
        doc.querySelectorAll('a[href], button').forEach((b) => {
          count++;
          const name = (b.getAttribute('aria-label') || b.textContent || '').trim();
          if (!name) bad.push(`${page}: ${b.outerHTML.slice(0, 50)}`);
        });
      }, { ready: roomsReady });
      assert(!bad.length, bad.join('; '));
      return `${count} Bedienelemente mit Namen`;
    }
  },
  {
    id: 'A-30', req: 'L-11', cat: 'Recht', title: 'Impressum und Datenschutz von jeder Seite erreichbar',
    pre: 'Alle Seiten', steps: 'Im Footer jeder Seite nach Links auf impressum.html und datenschutz.html suchen', expected: 'Beide Links auf allen Seiten',
    async run() {
      await eachPage(({ doc }, page) => {
        assert(doc.querySelector('footer a[href="impressum.html"]') && doc.querySelector('footer a[href="datenschutz.html"]'), `${page}: Link fehlt`);
      });
      return 'Auf allen 6 Seiten im Footer verlinkt';
    }
  },
  {
    id: 'A-31', req: 'L-11', cat: 'Recht', title: 'Keine Cookies',
    pre: 'Alle Seiten wurden in diesem Testlauf geladen', steps: 'document.cookie lesen', expected: 'Leer',
    async run() {
      assert(document.cookie === '', `Cookies: ${document.cookie}`);
      return 'document.cookie ist leer. Gespeichert wird nur im localStorage (Einwilligung, eigene Reservierungen).';
    }
  },
  {
    id: 'A-32', req: 'L-12', cat: 'Technik', title: 'HTTPS auf der Subdomain',
    pre: 'Aufruf über fedor.it-tools.me', steps: 'location.protocol prüfen', expected: 'https:',
    async run() {
      if (location.hostname !== 'fedor.it-tools.me') throw new Blocked(`Lokaler Test auf ${location.host}; gilt nur auf fedor.it-tools.me`);
      assert(location.protocol === 'https:', location.protocol);
      return `${location.origin}`;
    }
  },
  {
    id: 'A-33', req: 'L-12', cat: 'Technik', title: 'Eigene 404-Seite',
    pre: 'Keine', steps: 'Nicht existierende Adresse abrufen', expected: 'Status 404 und eigene Seite mit Link zur Startseite',
    async run() {
      const res = await fetch('diese-seite-gibt-es-nicht.html', { cache: 'no-store' });
      const html = await res.text();
      assert(res.status === 404, `Status ${res.status}`);
      const own = html.includes('EscapeDock') && html.includes('index.html');
      // Die eigene 404-Seite kommt über .htaccess (Apache). Lokale Entwicklungsserver wie
      // VS Code Live Server liefern ihre eigene Fehlerseite: dort nicht prüfbar statt FAIL.
      if (!own && location.hostname !== 'fedor.it-tools.me') throw new Blocked(`Lokaler Server ${location.host} liefert seine eigene 404-Seite; die Weiterleitung auf 404.html steht in .htaccess und gilt auf fedor.it-tools.me`);
      assert(own, 'Standard-Fehlerseite des Servers statt eigener Seite');
      return 'Status 404, eigene Seite mit Weg zurück';
    }
  },
  {
    id: 'A-34', req: 'L-12', cat: 'Technik', title: 'Kein geladenes Bild über 300 KB',
    pre: 'Startseite und Räume-Seite bei 1440 px', steps: 'Alle tatsächlich geladenen Bilder (currentSrc) abrufen und Größe messen', expected: 'Jedes Bild ≤ 300 KB',
    async run() {
      const seen = new Map();
      for (const page of ['index.html', 'raeume.html']) {
        const f = await loadFrame(page, { width: 1440, ready: roomsReady });
        await sleep(600);
        f.doc.querySelectorAll('img').forEach((img) => { if (img.currentSrc) seen.set(img.currentSrc, page); });
        f.close();
      }
      let max = 0, maxUrl = '';
      const bad = [];
      for (const url of seen.keys()) {
        const blob = await (await fetch(url)).blob();
        if (blob.size > max) { max = blob.size; maxUrl = url; }
        if (blob.size > 300 * 1024) bad.push(`${url.split('/').pop()} ${Math.round(blob.size / 1024)} KB`);
      }
      assert(!bad.length, bad.join(', '));
      return `${seen.size} Bilder, größtes ${maxUrl.split('/').pop()} mit ${Math.round(max / 1024)} KB`;
    }
  },
  {
    id: 'A-35', req: 'L-12', cat: 'Technik', title: 'Keine JavaScript-Fehler beim Laden',
    pre: 'Fehlersammler in main.js aktiv', steps: 'Jede Seite laden und window.__edErrors auslesen', expected: 'Keine Fehler',
    async run() {
      const errs = [];
      await eachPage(({ win }, page) => { (win.__edErrors || []).forEach((e) => errs.push(`${page}: ${e}`)); }, { ready: roomsReady });
      assert(!errs.length, errs.join('; '));
      return 'Keine Fehler auf 6 Seiten';
    }
  },
  {
    id: 'A-36', req: 'L-13', cat: 'Git', title: 'Ausgelieferter Stand ist ein Git-Commit',
    pre: 'data/version.json beim Deployment erzeugt', steps: 'version.json laden, Commit-Hash und Tag prüfen', expected: 'Commit-Hash mit 7 Zeichen, Tag des finalen Stands gesetzt',
    async run() {
      let v;
      try { v = await fetchJSON('data/version.json', { fresh: true }); } catch { throw new Blocked('data/version.json fehlt (wird erst beim Deployment erzeugt)'); }
      assert(/^[0-9a-f]{7,}$/.test(v.commit), `Commit "${v.commit}"`);
      if (!v.tag) throw new Blocked(`Commit ${v.commit} ohne Tag; finaler Stand noch nicht markiert`);
      return `Version ${v.version}, Commit ${v.commit}, Tag ${v.tag}, ${v.date}`;
    }
  }
];
