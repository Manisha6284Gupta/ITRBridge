// Guard (AGENTS.md red-line): money paths never touch floats. Scans the money
// module AND every consumer that handles paise (engine modules + core) so a
// float cannot creep in outside the one guarded paise bridge.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const SCAN_DIRS = [
  join(ROOT, 'src/modules/money'),
  join(ROOT, 'src/modules/engine'),
  join(ROOT, 'src/core'),
];

// The only permitted Number( calls: the range-checked paise bridge and the
// BigInt-exact ratio rounding in the engine (both convert integers only).
const ALLOWED_NUMBER_LINES = new Set([
  'return Number(units);',
  'return Number((xi * ni + di / 2n) / di);',
]);

describe('money paths', () => {
  it('never parse or format money through floats', () => {
    const files: string[] = [];
    for (const dir of SCAN_DIRS) {
      for (const file of readdirSync(dir)) {
        if (file.endsWith('.ts')) files.push(join(dir, file));
      }
    }
    expect(files.length).toBeGreaterThan(0);

    for (const path of files) {
      const text = readFileSync(path, 'utf8');
      expect(text, `${path} uses parseFloat`).not.toMatch(/\bparseFloat\b/);
      expect(text, `${path} rounds through toFixed`).not.toMatch(/\.toFixed\s*\(/);
      const outsideBridge = text
        .split(/\r?\n/)
        .filter((line) => line.trim() !== '' && !ALLOWED_NUMBER_LINES.has(line.trim()))
        .join('\n');
      expect(
        outsideBridge,
        `${path} uses Number(...) outside the guarded integer bridges`,
      ).not.toMatch(/\bNumber\s*\(/);
    }
  });
});
