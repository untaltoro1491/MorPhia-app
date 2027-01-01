// Genera la parte web de la app Android a partir de ../index.html.
// index.html sigue siendo la única fuente de la lógica del negocio: aquí solo se
// cambian las librerías de internet por copias locales, la sincronización por una
// versión que funciona sin conexión, y se agrega la capa visual (web/liquid.*).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { LABELS, STRINGS } from './web/labels.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'android/app/src/main/assets/www');
const nm = (p) => join(here, 'node_modules', p);
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'vendor'), { recursive: true });

let html = readFileSync(join(here, '../index.html'), 'utf8');

// Un cambio estructural que no se encuentra rompería la app: se detiene el build.
function must(pattern, replacement, what) {
  if (!html.match(pattern)) throw new Error(`No se encontró en index.html: ${what}`);
  html = html.replace(pattern, () => replacement);
}

must(/<link rel="preconnect"[\s\S]*?rel="stylesheet" \/>/, '', 'fuentes de Google');
must(/<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>\s*<script>[\s\S]*?<\/script>/,
  '<link rel="stylesheet" href="app.css" />', 'Tailwind CDN');
const vendor = {
  'JsBarcode.all.min.js': [/https:\/\/[^"]*JsBarcode\.all\.min\.js/, 'jsbarcode/dist/JsBarcode.all.min.js'],
  'html5-qrcode.min.js': [/https:\/\/[^"]*html5-qrcode\.min\.js/, 'html5-qrcode/html5-qrcode.min.js'],
  'jspdf.umd.min.js': [/https:\/\/[^"]*jspdf\.umd\.min\.js/, 'jspdf/dist/jspdf.umd.min.js'],
  'xlsx.full.min.js': [/https:\/\/[^"]*xlsx\.full\.min\.js/, 'xlsx/dist/xlsx.full.min.js'],
};
for (const [file, [re, src]] of Object.entries(vendor)) {
  must(re, `vendor/${file}`, file);
  copyFileSync(nm(src), join(out, 'vendor', file));
}

// La configuración de Firebase se toma de index.html para no duplicarla.
const cfg = html.match(/const firebaseConfig = (\{[\s\S]*?\});/);
if (!cfg) throw new Error('No se encontró firebaseConfig en index.html');
must(/<script type="module">[\s\S]*?<\/script>/,
  `<script>window.MORPHIA_FIREBASE = ${cfg[1]};</script>\n  <script src="sync.js"></script>`, 'módulo de Firebase');
must(/<style>[\s\S]*?<\/style>/, '', 'estilos originales');
must(/viewport" content="[^"]*"/,
  'viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"', 'viewport');
must(/<\/body>/, '  <script src="liquid.js"></script>\n</body>', '</body>');

// Textos: de MAYÚSCULAS técnicas a frases normales. Si uno ya no existe, solo avisa.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const [from, to] of LABELS) {
  const re = new RegExp(`(>\\s*)${esc(from)}(\\s*<)`, 'g');
  if (!re.test(html)) { console.warn('aviso: texto no encontrado ->', from); continue; }
  html = html.replace(re, (_, a, b) => a + to + b);
}

// Textos que viven en placeholders y dentro del JavaScript.
for (const [from, to] of STRINGS) {
  if (!html.includes(from)) { console.warn('aviso: texto no encontrado ->', from); continue; }
  html = html.replaceAll(from, to);
}
html = html.replace(/(<option value="[^"]*"(?: data-price="0")?>)-- (.*?) --(?=<)/g, '$1$2');

const left = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
if (left.length) throw new Error('Quedan recursos de internet: ' + left.join(', '));

writeFileSync(join(out, 'index.html'), html);
copyFileSync(join(here, 'web/liquid.js'), join(out, 'liquid.js'));
for (const s of ['latin', 'latin-ext']) {
  copyFileSync(nm(`@fontsource-variable/inter/files/inter-${s}-wght-normal.woff2`), join(out, `vendor/inter-${s}.woff2`));
}
await build({ entryPoints: [join(here, 'web/sync.js')], outfile: join(out, 'sync.js'), bundle: true, minify: true, format: 'iife', target: 'chrome90', logLevel: 'warning' });
execFileSync(process.execPath, [nm('tailwindcss/lib/cli.js'), '-c', join(here, 'web/tailwind.config.cjs'), '-i', join(here, 'web/liquid.css'), '-o', join(out, 'app.css'), '--minify'], { cwd: here, stdio: ['ignore', 'ignore', 'inherit'] });
console.log('Web lista en', out);
