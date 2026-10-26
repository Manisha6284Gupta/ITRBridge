// Task 23: L3 conformance. The CBDT utility's upload template maps the utility
// UI fields to ITR JSON paths; a compiled leaf missing from that key-tree (and
// not a computed total) may be ignored or rejected on import. Template values
// are either a path, a `$$(type|default|required)$$` path, or a comma-separated
// list. Repeating rows use `Path[childA,childB]` notation, sometimes nested.
import totalsOk from '../../data/cbdt/templates/totals-ok.json';

export interface TemplateL3Error {
  path: string;
  message: string;
}

export interface TemplateL3Result {
  pass: boolean;
  errors: TemplateL3Error[];
}

/** Split on commas that are outside every `[...]` group. */
function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (const char of value) {
    if (char === '[') depth++;
    else if (char === ']') depth--;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** Expand `Rows[a,b]` (and nested groups) into dotted leaf paths. */
function expandTemplatePath(path: string, prefix: string, out: Set<string>): void {
  const open = path.indexOf('[');
  if (open < 0) {
    out.add(prefix + path);
    return;
  }

  let depth = 1;
  let close = open + 1;
  for (; close < path.length && depth > 0; close++) {
    if (path[close] === '[') depth++;
    else if (path[close] === ']') depth--;
  }
  if (depth !== 0) {
    out.add(prefix + path); // malformed bracket: keep the literal key
    return;
  }

  const head = prefix + path.slice(0, open);
  const inner = path.slice(open + 1, close - 1);
  const rest = path.slice(close);
  for (const part of splitTopLevel(inner)) expandTemplatePath(part + rest, `${head}.`, out);
}

function templatePaths(template: object): Set<string> {
  const paths = new Set<string>();
  for (const raw of Object.values(template)) {
    if (typeof raw !== 'string') continue;
    const clean = raw.replace(/\$\$[\s\S]*?\$\$/g, '');
    for (const entry of splitTopLevel(clean)) {
      if (entry) expandTemplatePath(entry, '', paths);
    }
  }
  return paths;
}

/** Leaf paths with row indices removed (`Rows[0].PAN` -> `Rows.PAN`). */
function compiledLeaves(compiled: object): Set<string> {
  const leaves = new Set<string>();
  const walk = (value: unknown, path: string): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item, path);
      return;
    }
    if (value !== null && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        walk(child, path ? `${path}.${key}` : key);
      }
      return;
    }
    if (path) leaves.add(path);
  };
  walk(compiled, '');
  return leaves;
}

const TOTALS_OK = new Set(totalsOk as string[]);

/** Check every compiled leaf against the utility template (or totals-ok). */
export function validateTemplateL3(compiled: object, template: object): TemplateL3Result {
  const mapped = templatePaths(template);
  const errors = [...compiledLeaves(compiled)]
    .filter((path) => !mapped.has(path) && !TOTALS_OK.has(path))
    .sort()
    .map((path) => ({ path, message: 'not in the utility template key-tree' }));
  return { pass: errors.length === 0, errors };
}
