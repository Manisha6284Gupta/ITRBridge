// Module-law guard (AGENTS/architecture §3-4). The registry is the single
// composition boundary: it may use the type-only SectionPlugin contract and the
// data-only manifests, never a plugin implementation. Layer math/parsers must
// not reach across into sections/forms/engine, and plugins must not import
// parsers or each other.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

const filesIn = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesIn(join(dir, entry.name))
      : entry.name.endsWith('.ts')
        ? [join(dir, entry.name)]
        : [],
  );

const importsOf = (file: string): string[] =>
  [...readFileSync(join(ROOT, file), 'utf8').matchAll(/from\s+['\"]([^'\"]+)['\"]/g)].map((match) => match[1]);

describe('module law', () => {
  it('engine/core never import a plugin implementation or form logic (registry is the type/data boundary)', () => {
    const files = [...filesIn('src/modules'), ...filesIn('src/core')];
    for (const file of files) {
      const imports = importsOf(file);
      const normalized = file.replace(/\\/g, '/');
      // `_contract` is a type-only coupling point (arch §0.5), not a plugin implementation.
      expect(imports.some((path) => /sections\/(?!_contract)/.test(path)), `${file}`).toBe(false);
      if (normalized.endsWith('src/core/registry.ts')) {
        expect(imports.some((path) => /forms\//.test(path) && !/\.manifest$/.test(path))).toBe(false);
      } else {
        expect(imports.some((path) => /forms\//.test(path)), `${file}`).toBe(false);
      }
    }
  });

  it('parsers never import sections, forms or engine code', () => {
    for (const file of filesIn('src/modules/parsers')) {
      const imports = importsOf(file);
      expect(imports.some((path) => /(sections|forms|engine)\//.test(path)), `${file}`).toBe(false);
    }
  });

  it('plugins never import parsers or another section', () => {
    for (const file of filesIn('src/sections')) {
      const imports = importsOf(file);
      expect(imports.some((path) => /modules\/parsers/.test(path)), `${file}`).toBe(false);
      expect(imports.some((path) => /sections\//.test(path) && !/_contract/.test(path)), `${file}`).toBe(false);
    }
  });
});
