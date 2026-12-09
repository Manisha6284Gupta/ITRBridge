import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copy, resolveCopy } from '../../../src/ui/session/copy';
import { renderCopyTypes } from '../../../scripts/gen-copy-types.mjs';

const ROOT = process.cwd();
const COPY_JSON = join(ROOT, 'data/ui/copy.en.json');
const TYPES_FILE = join(ROOT, 'src/ui/session/copy.types.ts');
const table: Record<string, string> = JSON.parse(readFileSync(COPY_JSON, 'utf8'));
const defined = new Set(Object.keys(table));

type Source = { path: string; text: string };

function walk(dir: string, extensions: string[]): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, extensions));
    else if (extensions.some((extension) => full.endsWith(extension))) out.push(full);
  }
  return out;
}

function load(files: string[]): Source[] {
  return files.map((path) => ({ path, text: readFileSync(path, 'utf8') }));
}

export function findUsedKeys(sources: Source[]): string[] {
  const keys: string[] = [];
  for (const source of sources) {
    const pattern = /\b(?:copy|useCopy)\(\s*(['"`])([^'"`]+)\1/g;
    for (const match of source.text.matchAll(pattern)) keys.push(match[2]);
  }
  return keys;
}

export function stripExpressions(source: string): string {
  let out = '';
  let depth = 0;
  let quote: string | null = null;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (depth === 0) {
      out += char;
      if (char === '{') depth = 1;
      continue;
    }
    if (quote !== null) {
      if (char === quote && source[index - 1] !== '\\') quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '{') {
      depth += 1;
      continue;
    }
    if (char === '}') {
      depth -= 1;
      if (depth === 0) out += char;
    }
  }
  return out;
}

const TEXT_NODE = />([^<>{}]+)</g;
const CODE_HINT = /[=!&|;()"'`]/;

export function findBareText(sources: Source[]): string[] {
  const hits: string[] = [];
  for (const source of sources) {
    for (const match of stripExpressions(source.text).matchAll(TEXT_NODE)) {
      const text = match[1].trim();
      if (!text) continue;
      if (!/[0-9\p{L}]/u.test(text)) continue;
      if (CODE_HINT.test(text)) continue;
      hits.push(`${relative(ROOT, source.path)}: ${text}`);
    }
  }
  return hits;
}

const JSX_DIRS = [join(ROOT, 'src/ui/scenes'), join(ROOT, 'src/ui/components')];
const jsxSources = load(walk(JSX_DIRS[0], ['.tsx']).concat(walk(JSX_DIRS[1], ['.tsx'])));
const uiSources = load(
  walk(join(ROOT, 'src/ui'), ['.ts', '.tsx']).filter((path) => !path.endsWith('copy.types.ts')),
);

describe('gate A — used copy keys are defined', () => {
  it('finds the keys a component asks for', () => {
    const sources = [{ path: 'x.tsx', text: `<p>{copy('app.name')}</p><i>{useCopy("action.back")}</i>` }];
    expect(findUsedKeys(sources)).toEqual(['app.name', 'action.back']);
  });

  it('is live on the real UI sources (active from Task 12 on)', () => {
    expect(uiSources.length).toBeGreaterThan(0);
    expect(jsxSources.length).toBeGreaterThan(0);
    expect(findUsedKeys(uiSources).length).toBeGreaterThan(0);
  });

  it('every literal key in src/ui/ exists in the deck', () => {
    const used = findUsedKeys(uiSources);
    for (const key of used) expect(defined.has(key), `missing copy key ${key}`).toBe(true);
  });
});

describe('gate B — no bare user-facing text in JSX', () => {
  it('flags prose and digits', () => {
    expect(findBareText([{ path: 'x.tsx', text: '<p>Download now</p>' }])).toHaveLength(1);
    expect(findBareText([{ path: 'x.tsx', text: '<p>12</p>' }])).toHaveLength(1);
  });

  it('allows punctuation and expressions', () => {
    expect(findBareText([{ path: 'x.tsx', text: '<p>{copy(\'app.name\')}</p><p>·</p><p>—</p>' }])).toEqual(
      [],
    );
  });

  it('ignores brace expressions, strings inside them and comparisons', () => {
    const clean = [
      {
        path: 'x.tsx',
        text: `<p>{flag ? 'Download' : 'Skip'}</p>{a > b && c < d ? null : <b>{'x'}</b>}`,
      },
    ];
    expect(findBareText(clean)).toEqual([]);
  });

  it('distinguishes "nothing to scan" from "scanned and clean"', () => {
    const gate = (sources: Source[]) => ({ active: sources.length > 0, violations: findBareText(sources) });
    expect(gate([]).active).toBe(false);
    expect(gate([{ path: 'x.tsx', text: "<p>{copy('app.name')}</p>" }]).active).toBe(true);
  });

  it('leaves the real scene/component sources clean', () => {
    expect(jsxSources.length).toBeGreaterThan(0);
    expect(findBareText(jsxSources)).toEqual([]);
  });
});

describe('resolveCopy', () => {
  it('returns the string for a defined key', () => {
    expect(resolveCopy(table, 'app.name')).toBe('ITRBridge');
  });

  it('interpolates every placeholder', () => {
    expect(resolveCopy(table, 'a11y.theme.toggle', { theme: 'dark' })).toBe('Switch to dark theme');
  });

  it('throws on an unknown key', () => {
    expect(() => resolveCopy(table, 'nope.not.here')).toThrow(/unknown copy key/);
  });

  it('throws when a placeholder has no value', () => {
    expect(() => resolveCopy(table, 'a11y.theme.toggle')).toThrow(/needs \{theme\}/);
  });

  it('refuses an unknown key at compile time', () => {
    // @ts-expect-error an unknown copy key must not typecheck
    expect(() => copy('not.a.key')).toThrow();
  });
});

describe('copy deck', () => {
  it('uses dotted camelCase keys with trimmed non-empty values', () => {
    for (const [key, value] of Object.entries(table)) {
      expect(key, key).toMatch(/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/);
      expect(typeof value, key).toBe('string');
      expect(value.trim(), key).toBe(value);
      expect(value.length, key).toBeGreaterThan(0);
    }
  });

  it('spells out what the HRA rent limit means', () => {
    expect(table['section.insight.hra']).toContain('rent paid minus 10% of basic+DA');
  });

  it('keeps the generated types in sync with the deck', () => {
    const generated = readFileSync(TYPES_FILE, 'utf8').replace(/\r\n/g, '\n');
    expect(generated).toBe(renderCopyTypes(table));
  });
});
