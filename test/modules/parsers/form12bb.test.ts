// Task 14B: Form 12BB parsing. Layout comes from the official blank form;
// value extraction is pinned with synthetic lines because no filled public
// sample exists yet (D26). Unreadable values warn, never guess.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseForm12bb, form12bbFromLines } from '../../../src/modules/parsers/form12bb';
import type { Line } from '../../../src/modules/parsers/form16';

const HERE = dirname(fileURLToPath(import.meta.url));
const BLANK = join(HERE, '../../fixtures/documents/form12bb_blank.pdf');

const line = (y: number, cells: Array<[number, string]>): Line => ({
  page: 1,
  y,
  cells: cells.map(([x, text]) => ({ x, text })),
});

const load = (name: string): ArrayBuffer => {
  const buf = readFileSync(name);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
};

describe('form12bbFromLines', () => {
  it('reads rent and home-loan interest from the amount column', () => {
    const lines: Line[] = [
      line(30, [[30, 'Sl No.'], [300, 'Amount'], [360, '(Rs.)']]),
      line(20, [[30, 'Rent paid to the landlord'], [300, '12,000.00']]),
      line(10, [[30, 'Interest payable/paid to the lender'], [300, '25,000.00']]),
    ];
    expect(form12bbFromLines(lines)).toEqual({
      rentPaid: 1_200_000,
      homeLoanInterest: 2_500_000,
      warnings: [],
    });
  });

  it('does not mistake table numbers for amounts', () => {
    const lines: Line[] = [
      line(30, [[30, 'Sl No.'], [300, 'Amount'], [360, '(Rs.)']]),
      line(20, [[30, '(1)'], [100, 'Rent paid to the landlord']]),
    ];
    const result = form12bbFromLines(lines);
    expect(result.rentPaid).toBeUndefined();
    expect(result.warnings.some((warning) => /rent paid/i.test(warning))).toBe(true);
  });

  it('reads the blank official form as "needs confirmation", not as zero', async () => {
    if (!existsSync(BLANK)) return;
    const result = await parseForm12bb(load(BLANK));
    expect(result.rentPaid).toBeUndefined();
    expect(result.homeLoanInterest).toBeUndefined();
    expect(result.warnings.some((warning) => /rent paid/i.test(warning))).toBe(true);
  });
});
