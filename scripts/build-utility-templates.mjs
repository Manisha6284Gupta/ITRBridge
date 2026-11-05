// Builds the AY 2026-27 utility field maps from the official 1.2.5 Mac package.
// The package carries the maps as `staticMapITR*` constructors in its embedded
// program; this script evaluates only those `new Map([...])` literals, never
// the rest of the program. It then adds the paths the map leaves out and the
// 2026 schema requires (the 80G donation rows and the clause-iv/7 details).
//
// Usage:
//   node scripts/build-utility-templates.mjs <path-to-ITDe-Filing-2026-Setup-1.2.5>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const source = process.argv[2];
const outDir = process.argv[3] ?? 'data/cbdt/templates';
if (!source) {
  console.error('usage: node scripts/build-utility-templates.mjs <embedded program> [out dir]');
  process.exit(1);
}

const text = readFileSync(source, 'latin1');

class RecordingMap {
  constructor(entries) {
    this.entries = entries ?? [];
  }
}

function expressionAt(start) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (quote !== null) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error('unbalanced expression');
}

function plain(value) {
  if (!(value instanceof RecordingMap)) return value;
  const out = {};
  for (const [key, item] of value.entries) out[key] = plain(item);
  return out;
}

const definitions = new Map();
for (const match of text.matchAll(/const (staticMapITR\d+[A-Za-z0-9_]*)\s*=\s*new Map\(/g)) {
  const name = match[1];
  if (definitions.has(name)) continue;
  const at = text.indexOf(`const ${name} = `);
  const start = at + `const ${name} = `.length;
  const expression = expressionAt(start);
  definitions.set(name, plain(vm.runInNewContext(expression, { Map: RecordingMap }, { timeout: 5000 })));
}

const forms = {
  1: { schema: 'ITR-1_2026_Main_V1.1.json' },
  2: { schema: 'ITR-2_2026_Main_V1.2.json' },
  3: { schema: 'ITR-3_2026_Main_V1.1.json' },
  4: { schema: 'ITR-4_2026_Main_V1.1.json' },
};

function resolve(node, schema) {
  let current = node;
  while (current?.$ref) {
    const name = current.$ref.split('/').pop();
    current = schema.definitions[name];
  }
  return current;
}

function leafPaths(node, schema, prefix) {
  const out = [];
  const resolved = resolve(node, schema);
  if (!resolved || typeof resolved !== 'object') return out;
  if (resolved.items) return leafPaths(resolved.items, schema, prefix);
  if (!resolved.properties) {
    out.push(prefix);
    return out;
  }
  for (const [key, value] of Object.entries(resolved.properties)) {
    out.push(...leafPaths(value, schema, `${prefix}${prefix ? '.' : ''}${key}`));
  }
  return out;
}

function addSchemaGaps(form, schema) {
  const added = [];

  // The utility has one 80G donation row; the schema has four buckets.
  const schedule80g = schema.definitions?.Schedule80G;
  if (schedule80g?.properties) {
    for (const [bucket, node] of Object.entries(schedule80g.properties)) {
      const rows = resolve(node, schema)?.properties?.DoneeWithPan;
      if (!rows) continue;
      for (const field of leafPaths(rows, schema, '')) {
        added.push(`ITR.ITR${form}.Schedule80G.${bucket}.DoneeWithPan.${field}`);
      }
    }
  }

  // The utility keeps the clause-iv/7 array under a mixed-case UI key; the
  // schema path is lower case.
  const clause = schema.definitions?.clauseiv7provisio139iType;
  if (clause?.properties) {
    for (const field of Object.keys(clause.properties)) {
      added.push(`ITR.ITR${form}.PartA_GEN1.FilingStatus.clauseiv7provisio139iDtls.${field}`);
    }
  }

  return added;
}

function requiredLeaves(schema, form) {
  const required = new Set();
  const walk = (node, path, isRequired) => {
    const resolved = resolve(node, schema);
    if (!resolved || typeof resolved !== 'object') return;
    if (resolved.items) return walk(resolved.items, path, isRequired);
    for (const branch of resolved.oneOf ?? resolved.anyOf ?? []) walk(branch, path, isRequired);
    if (resolved.properties) {
      for (const [key, child] of Object.entries(resolved.properties)) {
        walk(child, `${path}.${key}`, isRequired || (resolved.required ?? []).includes(key));
      }
      return;
    }
    if (isRequired) required.add(path);
  };
  walk({ $ref: `#/definitions/ITR${form}` }, `ITR.ITR${form}`, true);
  return required;
}

mkdirSync(outDir, { recursive: true });

for (const [form, meta] of Object.entries(forms)) {
  const template = new Map();
  for (const [name, definition] of definitions) {
    if (!name.startsWith(`staticMapITR${form}`)) continue;
    for (const [key, entry] of Object.entries(definition)) {
      const tag = entry?.JSONTag;
      if (typeof tag !== 'string' || tag === '' || tag.startsWith('NA')) continue;
      let path;
      if (tag.includes('.')) path = tag;
      else {
        const parts = key.split('.');
        parts[parts.length - 1] = tag;
        path = parts.join('.');
      }
      path = path.replace(/^PartB_TI(?=\.|$)/, 'PartB-TI');
      template.set(`${key}`, `ITR.ITR${form}.${path}`);
    }
  }

  const schema = JSON.parse(readFileSync(join('data/cbdt', meta.schema), 'utf8'));
  for (const path of addSchemaGaps(form, schema)) template.set(`schema.${path}`, path);

  const sorted = Object.fromEntries([...template.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const file = join(outDir, `uploaditr${form}_2026.json`);
  writeFileSync(file, `${JSON.stringify(sorted)}\n`, 'utf8');

  const mapped = new Set(Object.values(sorted));
  const totals = new Set(
    JSON.parse(readFileSync('data/cbdt/templates/totals-ok.json', 'utf8')),
  );
  const missing = [...requiredLeaves(schema, form)]
    .filter((path) => !mapped.has(path) && !totals.has(path))
    .sort();
  console.log(`ITR-${form}: ${Object.keys(sorted).length} mapped paths, ${missing.length} required paths missing`);
  if (missing.length) {
    for (const path of missing) console.error(`  ${path}`);
    process.exitCode = 1;
  }
}
