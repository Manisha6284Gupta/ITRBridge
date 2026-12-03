// Read-only: print the ITR-3/4 business-code enums and compare with the UI list.
import { readFileSync } from 'node:fs';

const natures = JSON.parse(readFileSync('data/ui/business-natures.en.json', 'utf8'));

function walk(node, path, out, defs) {
  if (!node || typeof node !== 'object') return;
  if (node.$ref) {
    const name = node.$ref.split('/').pop();
    if (defs[name]) walk(defs[name], path, out, defs);
    return;
  }
  if (node.properties) {
    for (const [key, child] of Object.entries(node.properties)) {
      const p = `${path}.${key}`;
      if ((key === 'CodeAD' || key === 'CodeADA' || key === 'Code') && child.enum) {
        out.push({ path: p, count: child.enum.length, enum: child.enum });
      }
      walk(child, p, out, defs);
    }
  }
  if (node.items) walk(node.items, `${path}[]`, out, defs);
  for (const key of ['allOf', 'oneOf', 'anyOf']) {
    if (Array.isArray(node[key])) node[key].forEach((part) => walk(part, path, out, defs));
  }
}

for (const form of ['ITR-3', 'ITR-4']) {
  const file = form === 'ITR-3' ? 'data/cbdt/ITR-3_2026_Main_V1.1.json' : 'data/cbdt/ITR-4_2026_Main_V1.1.json';
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const out = [];
  walk(doc, '', out, doc.definitions ?? {});
  console.log(`### ${form}`);
  for (const hit of out) {
    console.log(hit.path, 'enum', hit.count);
    if (hit.path.includes('44AD') && hit.path.endsWith('CodeAD')) {
      const missing = natures.filter((r) => r.ad && !hit.enum.includes(r.code)).map((r) => r.code);
      console.log('  UI ad codes missing from this enum:', missing.length, missing.slice(0, 5));
    }
    if (hit.path.includes('44ADA') && hit.path.endsWith('CodeADA')) {
      const missing = natures.filter((r) => r.ada && !hit.enum.includes(r.code)).map((r) => r.code);
      console.log('  UI ada codes missing from this enum:', missing.length, missing.slice(0, 5));
    }
  }
}
