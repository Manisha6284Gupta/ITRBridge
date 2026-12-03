// Read-only probe: walk one schema and print every property whose leaf name matches an argument,
// with its resolved constraints (pattern/maxLength/enum/min/max/type). For the Format-2 audit.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const wanted = new Set(process.argv.slice(3));
const doc = JSON.parse(readFileSync(file, 'utf8'));
const defs = doc.definitions;
const seen = new Set();

function resolve(node) {
  if (node && node.$ref) return defs[node.$ref.split('/').pop()] ?? {};
  return node ?? {};
}

function describe(node) {
  const n = resolve(node);
  const out = {};
  for (const key of ['type', 'pattern', 'maxLength', 'minLength', 'maximum', 'minimum', 'multipleOf', 'format']) {
    if (n[key] !== undefined) out[key] = n[key];
  }
  if (n.enum) out.enum = n.enum.length > 12 ? `enum(${n.enum.length})` : n.enum;
  if (n.description && n.description.length < 120) out.desc = n.description;
  return out;
}

function walk(node, path, defName) {
  const n = resolve(node);
  if (!n || typeof n !== 'object') return;
  if (n.properties) {
    for (const [key, child] of Object.entries(n.properties)) {
      const childPath = path ? `${path}.${key}` : key;
      if (wanted.has(key)) {
        const c = resolve(child);
        console.log(`${defName} :: ${childPath} => ${JSON.stringify(describe(child))}${c.required ? ' [required]' : ''}`);
      }
      walk(child, childPath, defName);
    }
  }
  if (n.items) walk(n.items, `${path}[]`, defName);
  for (const key of ['allOf', 'oneOf', 'anyOf']) {
    if (Array.isArray(n[key])) for (const part of n[key]) walk(part, path, defName);
  }
}

for (const [name, def] of Object.entries(defs)) {
  if (seen.has(name)) continue;
  seen.add(name);
  walk(def, '', name);
}
