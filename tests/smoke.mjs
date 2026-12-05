/* Smoke test — no dependencies. Run: node tests/smoke.mjs
   Checks every sidebar destination is registered as a route, every
   imported page module exists, and vendored assets are present. */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
let fail = 0; const ok = m => console.log('  ✓ ' + m); const bad = m => { console.log('  ✗ ' + m); fail++; };

const navPaths = [...read('js/shell.js').matchAll(/path: '([^']+)'/g)].map(m => m[1]);
const pageFiles = [...readdirSync(join(root, 'js/pages')).filter(f => f.endsWith('.js')).map(f => 'js/pages/' + f), ...readdirSync(join(root, 'js/pages/v2')).map(f => 'js/pages/v2/' + f)];
const routes = new Set(); pageFiles.forEach(f => [...read(f).matchAll(/route\('([^']+)'/g)].forEach(m => routes.add(m[1])));
[...read('js/app.js').matchAll(/alias\('([^']+)'/g)].forEach(m => routes.add(m[1]));
console.log(`Navigation: ${navPaths.length} items, ${routes.size} registered routes`);
navPaths.forEach(p => routes.has(p) ? null : bad(`menu item "${p}" has no route`));
if (navPaths.every(p => routes.has(p))) ok('every menu item opens a registered screen');
const imports = [...read('js/app.js').matchAll(/import\('(\.\/pages\/[^']+)'\)/g)].map(m => 'js/' + m[1].slice(2));
imports.forEach(f => existsSync(join(root, f)) ? null : bad(`missing module ${f}`)); ok(`${imports.length} page modules imported and present`);
['vendor/chart.umd.min.js', 'vendor/fonts/ibm-plex-sans-latin-400-normal.woff2', 'css/tokens.css', 'favicon.svg', 'index.html'].forEach(f => existsSync(join(root, f)) ? ok(f) : bad(`missing ${f}`));
const html = read('index.html'); /https?:\/\//.test(html.replace(/<!--[\s\S]*?-->/g, '')) ? bad('index.html loads a remote URL (app should run offline)') : ok('index.html has no CDN dependencies');
console.log(fail ? `\n${fail} problem(s) found` : '\nAll smoke checks passed'); process.exit(fail ? 1 : 0);
