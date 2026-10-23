// Task 10: Form 16 parser. Fixtures are real, publicly hosted sample
// certificates (founder-approved internet sourcing; never generated):
// - cleartax_sample.pdf: Deloitte sample, Part A + Part B, AY 2022-23
// - traces_partb_sample.pdf: TRACES Part B only, AY 2019-20
// Tests are skip-guarded on file presence so the suite stays green without them.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseForm16 } from '../../../src/modules/parsers/form16';
import type { Form16Summary } from '../../../src/modules/types';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/form16');

const load = (name: string): ArrayBuffer => {
  const buf = readFileSync(join(FIXTURES, name));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
};

const CLEARTAX = join(FIXTURES, 'cleartax_sample.pdf');
const TRACES = join(FIXTURES, 'traces_partb_sample.pdf');

describe('parseForm16 — fixture independent', () => {
  it('rejects a buffer that is not a PDF', async () => {
    await expect(parseForm16(new TextEncoder().encode('not a pdf').buffer as ArrayBuffer)).rejects.toThrow();
  });
});

describe.skipIf(!existsSync(CLEARTAX))('parseForm16 — ClearTax sample (Part A + Part B, AY 2022-23)', () => {
  it('reads the certificate fields with paise parity', async () => {
    const summary: Form16Summary = await parseForm16(load('cleartax_sample.pdf'));
    expect(summary).toMatchObject({
      employerName: 'DELOITTE SUPPORT SERVICES INDIA PRIVATE LIMITED',
      pan: 'ATOPM4017E',
      fy: '2021-22',
      grossSalary: 255_798_300,
      exemptTotal: 18_015_000,
      exemptRetirement: 0,
      exemptAllowances: 18_015_000,
      professionalTax: 240_000,
      stdDedCalculated: 5_000_000,
      employerNps: 0,
      reportedHouseProperty: 0,
      reportedOtherSources: 0,
      tds: 48_374_000,
    });
    // HRA is the only section-10 exemption; 80C is the only Chapter VI-A claim.
    expect(summary.deductionsOld).toEqual({ '80c': 15_000_000 });
    expect(summary.salaryByQuarter).toEqual([76_257_800, 57_150_600, 59_246_300, 63_143_600]);
    expect(summary.warnings).toEqual([]);
  });
});

describe.skipIf(!existsSync(TRACES))('parseForm16 — TRACES Part B sample (AY 2019-20)', () => {
  it('reads Part B and reports the missing Part A loudly, never guessing TDS', async () => {
    const summary: Form16Summary = await parseForm16(load('traces_partb_sample.pdf'));
    expect(summary).toMatchObject({
      employerName: 'Skorydov Systems Private Limited',
      pan: 'BYMPS1122K',
      fy: '2018-19',
      grossSalary: 310_760_000,
      exemptTotal: 188_193_300,
      // 2(b) 13,94,481 + 2(d) 3,00,000 retirement; 2(a) 96,000 + 2(g) 91,452 allowances.
      exemptRetirement: 169_448_100,
      exemptAllowances: 18_745_200,
      professionalTax: 80_000,
      stdDedCalculated: 4_000_000,
      employerNps: 0,
      reportedHouseProperty: 0,
      reportedOtherSources: 0,
    });
    expect(summary.deductionsOld).toEqual({ '80c': 5_613_900 });
    expect(summary.tds).toBeUndefined();
    expect(summary.salaryByQuarter).toEqual([]);
    expect(summary.warnings.some((warning) => /Part A/i.test(warning))).toBe(true);
    // No section-10 / Chapter VI-A drift warnings: the line items reconcile.
    expect(summary.warnings.some((warning) => /do not match/i.test(warning))).toBe(false);
  });
});
