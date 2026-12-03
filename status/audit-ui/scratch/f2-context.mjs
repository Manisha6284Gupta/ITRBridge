import { readFileSync } from 'node:fs';
const s = JSON.parse(readFileSync('data/cbdt/ITR-3_2026_Main_V1.1.json', 'utf8'));
const t = JSON.stringify(s);
const i = t.indexOf('"CodeAD"');
console.log(t.slice(i - 800, i + 300));
