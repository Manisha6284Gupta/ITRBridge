import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';

const DIST = 'dist';
const BUDGET = 400 * 1024;

const indexHtml = join(DIST, 'index.html');
if (!existsSync(indexHtml)) {
  console.error('dist/index.html is missing — run `npm run build` first');
  process.exit(1);
}

const brotli = (path) => brotliCompressSync(readFileSync(path)).length;

const html = readFileSync(indexHtml, 'utf8');
const assets = new Set([...html.matchAll(/(?:src|href)="\/(_astro\/[^"]+)"/g)].map((m) => m[1]));

const cssTexts = [html];
for (const asset of assets) {
  if (asset.endsWith('.css')) cssTexts.push(readFileSync(join(DIST, asset), 'utf8'));
}

const fonts = new Set();
for (const css of cssTexts) {
  for (const match of css.matchAll(/url\(\s*['"]?\/(fonts\/[^'")]+)/g)) fonts.add(match[1]);
}

const rows = [];
let total = brotli(indexHtml);
rows.push(['index.html', total]);

for (const asset of assets) {
  const bytes = brotli(join(DIST, asset));
  total += bytes;
  rows.push([asset, bytes]);
}

for (const font of fonts) {
  const path = join(DIST, font);
  if (!existsSync(path)) {
    console.error(`referenced font missing from the build: ${font}`);
    process.exit(1);
  }
  const bytes = brotli(path);
  total += bytes;
  rows.push([font, bytes]);
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
for (const [name, bytes] of rows.sort((a, b) => b[1] - a[1])) {
  console.log(`${kb(bytes).padStart(10)}  ${name}`);
}
console.log(`${kb(total).padStart(10)}  TOTAL for / (budget ${kb(BUDGET)})`);

if (total > BUDGET) {
  console.error(`landing budget exceeded by ${kb(total - BUDGET)}`);
  process.exit(1);
}
