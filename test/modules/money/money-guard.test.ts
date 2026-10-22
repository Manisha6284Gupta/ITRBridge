// Guard (AGENTS.md red-line): money paths never touch floats. The one
// permitted Number() is toPaise's range-checked paise bridge.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const MONEY_SRC = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../src/modules/money',
);

describe('money paths', () => {
  it('never parse or format money through floats', () => {
    const sources = readdirSync(MONEY_SRC).filter((file) => file.endsWith('.ts'));
    expect(sources.length).toBeGreaterThan(0);

    for (const file of sources) {
      const text = readFileSync(join(MONEY_SRC, file), 'utf8');
      expect(text, `${file} uses parseFloat`).not.toMatch(/\bparseFloat\b/);
      expect(text, `${file} rounds through toFixed`).not.toMatch(/\.toFixed\s*\(/);
      const outsideBridge = text
        .split(/\r?\n/)
        .filter((line) => line.trim() !== 'return Number(units);')
        .join('\n');
      expect(
        outsideBridge,
        `${file} uses Number(...) outside the guarded paise bridge`,
      ).not.toMatch(/\bNumber\s*\(/);
    }
  });
});
