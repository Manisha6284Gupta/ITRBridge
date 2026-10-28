import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { brotliCompressSync } from 'node:zlib';

const DIST = 'dist';
const BUDGET = 400 * 1024;

const indexHtml = join(DIST, 'index.html');
if (!existsSync(indexHtml)) {
  console.error('dist/index.html is missing — run `npm run build` first');
  process.exit(1);
}

const brotli = (path) => brotliCompressSync(readFileSync(path)).length;

const isFile = (path) => existsSync(path) && statSync(path).isFile();

/**
 * Everything the first paint of `/` actually fetches: scripts and stylesheets linked from the
 * HTML, the island bundles Astro references through `astro-island` attributes, and their static
 * imports — a transitive import is downloaded too, so it must be counted. Page links (`/app`)
 * are not files and are skipped.
 */
const html = readFileSync(indexHtml, 'utf8');
const assets = new Set(
  [...html.matchAll(/(?:src|href|component-url|renderer-url|before-hydration-url)="\/([^"]+)"/g)]
    .map((match) => match[1])
    .filter((asset) => isFile(join(DIST, asset))),
);

const queue = [...assets];
while (queue.length > 0) {
  const asset = queue.shift();
  if (!asset.endsWith('.js')) continue;
  const path = join(DIST, asset);
  if (!existsSync(path)) continue;
  const source = readFileSync(path, 'utf8');
  const dir = dirname(asset);
  for (const match of source.matchAll(/(?:from\s*|import\s*)["'](\.{1,2}\/[^"']+\.js)["']/g)) {
    const resolved = normalize(join(dir, match[1])).replace(/\\/g, '/');
    if (!assets.has(resolved) && existsSync(join(DIST, resolved))) {
      assets.add(resolved);
      queue.push(resolved);
    }
  }
}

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
  const path = join(DIST, asset);
  if (!existsSync(path)) {
    console.error(`referenced asset missing from the build: ${asset}`);
    process.exit(1);
  }
  const bytes = brotli(path);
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
