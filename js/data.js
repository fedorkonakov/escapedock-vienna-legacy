/*
  data.js
  fetch()-Helfer für lokale JSON-Dateien und die zwei offenen REST-APIs.
  Jeder Abruf hat ein Timeout, prüft response.ok und wirft verständliche Fehler,
  damit die Oberfläche Laden, Erfolg und Fehler unterscheiden kann.
*/

export class DataError extends Error {
  constructor(message, { url, status } = {}) {
    super(message);
    this.name = 'DataError';
    this.url = url;
    this.status = status;
  }
}

const cache = new Map();

export async function fetchJSON(url, { timeout = 8000, cacheKey = url, fresh = false } = {}) {
  if (!fresh && cache.has(cacheKey)) return cache.get(cacheKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const promise = (async () => {
    let response;
    try {
      response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    } catch (err) {
      const msg = err.name === 'AbortError' ? `Zeitüberschreitung nach ${timeout / 1000} s` : 'Netzwerkfehler';
      throw new DataError(msg, { url });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw new DataError(`Server antwortet mit ${response.status}`, { url, status: response.status });
    try {
      return await response.json();
    } catch {
      throw new DataError('Antwort ist kein gültiges JSON', { url, status: response.status });
    }
  })();
  cache.set(cacheKey, promise);
  promise.catch(() => cache.delete(cacheKey));
  return promise;
}

export const loadRooms = () => fetchJSON('data/rooms.json').then((d) => d.rooms);
export const loadSchedule = () => fetchJSON('data/schedule.json');
export const loadPrices = () => fetchJSON('data/prices.json');
export const loadLocalHolidays = () => fetchJSON('data/holidays-at.json').then((d) => d.holidays);

/* ---------- Einwilligung für externe Live-Daten ---------- */

const CONSENT_KEY = 'escapedock.consent.v1';

export function getConsent() {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}

export function setConsent(value) {
  try { localStorage.setItem(CONSENT_KEY, value); } catch { /* privater Modus */ }
  document.dispatchEvent(new CustomEvent('consentchange', { detail: value }));
}

export const liveAllowed = () => getConsent() === 'granted';

/* ---------- Feiertage: Nager.Date API mit lokaler Ausweichliste ---------- */

export async function loadHolidays(years) {
  const local = await loadLocalHolidays().catch(() => []);
  if (!liveAllowed()) return { holidays: local, source: 'lokal' };
  try {
    const lists = await Promise.all(
      years.map((y) => fetchJSON(`https://date.nager.at/api/v3/PublicHolidays/${y}/AT`, { timeout: 6000 }))
    );
    const live = lists.flat()
      .filter((h) => h.global !== false && (h.types || ['Public']).includes('Public'))
      .map((h) => ({ date: h.date, name: h.localName }));
    return { holidays: live, source: 'Nager.Date API' };
  } catch (err) {
    console.warn('Feiertage live nicht erreichbar, lokale Liste wird verwendet.', err.message);
    return { holidays: local, source: 'lokal (API nicht erreichbar)' };
  }
}

/* ---------- Wetter: Open-Meteo API ---------- */

const WMO = {
  0: 'klar', 1: 'fast klar', 2: 'teils bewölkt', 3: 'bedeckt', 45: 'Nebel', 48: 'Reifnebel',
  51: 'leichter Nieselregen', 53: 'Nieselregen', 55: 'starker Nieselregen', 56: 'gefrierender Niesel', 57: 'gefrierender Niesel',
  61: 'leichter Regen', 63: 'Regen', 65: 'starker Regen', 66: 'gefrierender Regen', 67: 'gefrierender Regen',
  71: 'leichter Schneefall', 73: 'Schneefall', 75: 'starker Schneefall', 77: 'Schneegriesel',
  80: 'Regenschauer', 81: 'Regenschauer', 82: 'heftige Schauer', 85: 'Schneeschauer', 86: 'Schneeschauer',
  95: 'Gewitter', 96: 'Gewitter mit Hagel', 99: 'Gewitter mit Hagel'
};

export async function loadWeather() {
  if (!liveAllowed()) throw new DataError('Live-Daten sind ausgeschaltet');
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=48.21&longitude=16.37'
    + '&current=temperature_2m,weather_code,precipitation,wind_speed_10m,is_day&timezone=Europe%2FVienna';
  const data = await fetchJSON(url, { timeout: 6000 });
  const c = data.current;
  if (!c || typeof c.temperature_2m !== 'number') throw new DataError('Unerwartetes Format der Wetterdaten', { url });
  return {
    temp: Math.round(c.temperature_2m),
    text: WMO[c.weather_code] || 'wechselhaft',
    code: c.weather_code,
    wind: Math.round(c.wind_speed_10m),
    isDay: c.is_day === 1,
    time: c.time
  };
}

export function weatherLine(w) {
  const wet = w.code >= 51 || w.temp <= 3;
  const tail = wet ? 'Drinnen ist es trocken.' : 'Gutes Wetter für einen Abend am Hafen.';
  return `${w.temp} °C, ${w.text}. ${tail}`;
}
