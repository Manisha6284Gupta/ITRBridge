import { readFileSync } from 'node:fs';

const sections = JSON.parse(readFileSync('data/tds-sections.json', 'utf8'));
const paid = JSON.parse(readFileSync('data/ui/sections/paid.en.json', 'utf8'));
const ui = paid.fields.find((f) => f.id === 'tdsRows').fields.find((f) => f.id === 'section').options.map((o) => o.value);
console.log('UI options', ui.length, ui.join(', '));

function findEnums(node, path, out, defs, seen) {
  if (!node || typeof node !== 'object') return;
  if (node.$ref) {
    const name = node.$ref.split('/').pop();
    if (defs[name] && !seen.has(name)) {
      seen.add(name);
      findEnums(defs[name], path, out, defs, seen);
    }
    return;
  }
  if (node.properties) {
    for (const [key, child] of Object.entries(node.properties)) {
      if (key === 'TDSSection' && child.enum) out.push({ path: `${path}.${key}`, enum: child.enum });
      findEnums(child, `${path}.${key}`, out, defs, seen);
    }
  }
  if (node.items) findEnums(node.items, `${path}[]`, out, defs, seen);
}

for (const form of ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4']) {
  const file = `data/cbdt/ITR-${form.slice(4)}_2026_Main_V${form === 'ITR-2' ? '1.2' : '1.1'}.json`;
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const out = [];
  findEnums(doc, '', out, doc.definitions, new Set());
  const key = form.replace('-', '');
  const listed = sections[form] ?? sections[key] ?? [];
  console.log(`### ${form} enums found ${out.length}`);
  for (const hit of out) {
    console.log(`  ${hit.path} (${hit.enum.length})`);
    console.log(`    UI not in schema: ${ui.filter((c) => !hit.enum.includes(c)).join(',') || 'none'}`);
    console.log(`    schema not in data/tds-sections: ${hit.enum.filter((c) => !listed.includes(c)).join(',') || 'none'}`);
    console.log(`    data not in schema: ${listed.filter((c) => !hit.enum.includes(c)).join(',') || 'none'}`);
  }
  console.log(`  data/tds-sections codes ${listed.length}`);
}
