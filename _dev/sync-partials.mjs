// Kopiert Header und Footer aus _dev/ in alle HTML-Seiten (klassische Multi-Page-Site
// ohne Server-Includes). Setzt aria-current für die aktive Seite.
// Aufruf im Ordner legacy/:  node _dev/sync-partials.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const header = readFileSync('_dev/header.html', 'utf8').trim();
const footer = readFileSync('_dev/footer.html', 'utf8').trim();
const pages = readdirSync('.').filter((f) => f.endsWith('.html'));

for (const file of pages) {
  let html = readFileSync(file, 'utf8');
  let h = header;
  // aktiven Menüpunkt markieren (nur echte Seiten, keine Anker)
  h = h.replace(new RegExp(`(<li><a href="${file}")>`), '$1 aria-current="page">');
  if (file === 'softwaretest.html') h = h.replaceAll('class="btn btn-test btn-sm header-test" href="softwaretest.html"', 'class="btn btn-test btn-sm header-test" href="softwaretest.html" aria-current="page"').replace('<a class="btn btn-test" href="softwaretest.html">', '<a class="btn btn-test" href="softwaretest.html" aria-current="page">');
  if (file === 'buchen.html') h = h.replace('class="btn btn-primary btn-sm header-cta" href="buchen.html"', 'class="btn btn-primary btn-sm header-cta" href="buchen.html" aria-current="page"');
  html = html.replace(/<!-- @header -->[\s\S]*?<!-- \/@header -->/, `<!-- @header -->\n${h}\n<!-- /@header -->`);
  html = html.replace(/<!-- @footer -->[\s\S]*?<!-- \/@footer -->/, `<!-- @footer -->\n${footer}\n<!-- /@footer -->`);
  writeFileSync(file, html);
  console.log('synced', file);
}
