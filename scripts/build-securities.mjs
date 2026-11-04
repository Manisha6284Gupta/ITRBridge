// Rebuilds the name-to-ISIN list from NSE's equity CSV. Run when NSE adds or renames a security:
//   npm run securities:build -- Research/securities/nse-equity.csv
// The source file and its date live in Research/securities/ (see Docs/ITRBridge-document-sources.md).
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2] ?? 'Research/securities/nse-equity.csv';
const lines = readFileSync(input, 'utf8').trim().split(/\r?\n/);
const rows = [];
const seen = new Set();

for (const line of lines.slice(1)) {
  const parts = line.split(',');
  if (parts.length < 8) continue;
  const symbol = parts[0].trim();
  // The company name may itself contain commas; the last six columns are fixed.
  const name = parts.slice(1, parts.length - 6).join(',').trim();
  const isin = parts[parts.length - 2].trim();
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) continue;
  if (seen.has(isin)) continue;
  seen.add(isin);
  rows.push({ symbol, name, isin });
}

rows.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync('data/ui/securities.en.json', `${JSON.stringify(rows, null, 1)}\n`, 'utf8');
console.log(`securities — ${rows.length} rows → data/ui/securities.en.json`);
