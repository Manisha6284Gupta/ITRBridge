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
  join(ROOT, 'src/sections'),
];

// The only permitted Number( calls: the range-checked paise bridge and the
// BigInt-exact ratio roundings (both convert integers only, after a range
// check or an exact BigInt division).
const ALLOWED_NUMBER_LINES = new Set([
  'return Number(units);',
  'return Number((xi * ni + di / 2n) / di);',
  // classifyCG: 1e-4-₹ FMV per unit (range-checked just above) and its
  // BigInt-exact ×qty /1e6 rounding into paise.
  'fmvPerUnit = Number(units4);',
  'fmvTotal = Number((units4 * BigInt(qty) + 500_000n) / 1_000_000n);',
]);

describe('money paths', () => {
  it('never parse or format money through floats', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(join(dir, entry.name));
        else if (entry.name.endsWith('.ts')) files.push(join(dir, entry.name));
      }
    };
    for (const dir of SCAN_DIRS) walk(dir);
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
