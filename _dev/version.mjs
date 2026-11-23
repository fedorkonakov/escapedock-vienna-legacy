// Schreibt data/version.json mit dem aktuellen Git-Stand (vor jedem Upload ausführen).
// Aufruf im Ordner legacy/:  node _dev/version.mjs
import { execSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';

const sh = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();
const commit = sh('git rev-parse --short HEAD');
const iso = sh('git log -1 --format=%cI');
const tag = (() => { try { return sh('git describe --tags --exact-match'); } catch { return null; } })();
const pkg = JSON.parse(readFileSync('_dev/release.json', 'utf8'));
const [y, m, d] = iso.slice(0, 10).split('-');
const data = { version: pkg.version, commit, tag, date: `${d}.${m}.${y}`, builtAt: new Date().toISOString() };
writeFileSync('data/version.json', JSON.stringify(data, null, 2) + '\n');
console.log(data);
