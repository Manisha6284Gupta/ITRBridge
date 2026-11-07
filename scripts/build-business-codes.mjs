// Builds the business nature list from the official AY 2026-27 form definitions.
// The app shows these descriptions; the code is stored behind the answer, never typed.
import { readFileSync, writeFileSync } from 'node:fs';

const ITR3 = 'data/cbdt/ITR-3_2026_Main_V1.1.json';
const ITR4 = 'data/cbdt/ITR-4_2026_Main_V1.1.json';
const OUT = 'data/ui/business-natures.en.json';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** "01001 - Growing tea , 01002 - Growing coffee" -> Map(code -> description). */
function parse(description) {
  if (typeof description !== 'string' || description.trim() === '') {
    throw new Error('business code description is empty');
  }
  const out = new Map();
  const pattern = /(\d{5})\s*-\s*([\s\S]*?)(?=\s*[;,]\s*\d{5}\s*-|$)/g;
  let match;
  while ((match = pattern.exec(description)) !== null) {
    const code = match[1];
    const text = match[2].trim().replace(/\.$/, '');
    if (text === '') throw new Error(`business code ${code} has no description`);
    if (out.has(code)) throw new Error(`business code ${code} appears twice`);
    out.set(code, text);
  }
  if (out.size === 0) throw new Error('no business codes found');
  return out;
}

const itr3 = read(ITR3);
const itr4 = read(ITR4);

const general = parse(
  itr3.definitions.NatOfBus.properties.NatureOfBusiness.items.properties.Code.description,
);
const ad = parse(itr4.definitions.NatOfBus44AD.properties.CodeAD.description);
const ada = parse(itr4.definitions.NatOfBus44ADA.properties.CodeADA.description);

const rows = [];
for (const [code, description] of general) {
  rows.push({ code, description, ad: ad.has(code), ada: ada.has(code) });
}
for (const [code, description] of [...ad, ...ada]) {
  if (!general.has(code)) {
    rows.push({ code, description, ad: ad.has(code), ada: ada.has(code) });
  }
}
rows.sort((a, b) => a.code.localeCompare(b.code));

writeFileSync(OUT, `${JSON.stringify(rows, null, 2)}\n`);
console.log(`business-natures: ${rows.length} codes (44AD ${ad.size}, 44ADA ${ada.size}) -> ${OUT}`);
