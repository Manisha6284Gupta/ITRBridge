// Task 10: Form 16 parser. Fixtures are real, publicly hosted sample
// certificates (founder-approved internet sourcing; never generated):
// - cleartax_sample.pdf: Deloitte sample, Part A + Part B, AY 2022-23
// - traces_partb_sample.pdf: TRACES Part B only, AY 2019-20
// Tests are skip-guarded on file presence so the suite stays green without them.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseForm16, readLines, chapterVia, section10, otherEmployerSalary, entertainmentAllowance16ii, type Line } from '../../../src/modules/parsers/form16';
import type { Form16Summary } from '../../../src/modules/types';
import { parse26as } from '../../../src/modules/parsers/statement26as';
import { parseDeductionProof } from '../../../src/modules/parsers/deductionProof';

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
      employerTan: 'HYDD01619C',
      employerAddressText: expect.stringContaining('HYDERABAD'),
      otherEmployerSalary: 0,
      pan: 'ATOPM4017E',
      fy: '2021-22',
      grossSalary: 255_798_300,
      salary17_1: 255_798_300,
      perquisites17_2: 0,
      profits17_3: 0,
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
    expect(summary.section10Items).toEqual([{ code: '10(13A)', amount: 18_015_000 }]);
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
      employerTan: 'MUMM11122A',
      employerAddressText: expect.stringContaining('MUMBAI'),
      otherEmployerSalary: 0,
      pan: 'BYMPS1122K',
      fy: '2018-19',
      grossSalary: 310_760_000,
      salary17_1: 310_760_000,
      perquisites17_2: 0,
      profits17_3: 0,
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
    expect(summary.section10Items).toEqual([
      { code: '10(5)', amount: 9_600_000 },
      { code: '10(10)', amount: 139_448_100 },
      { code: '10(10AA)', amount: 30_000_000 },
    ]);
    expect(summary.deductionsOld).toEqual({ '80c': 5_613_900 });
    expect(summary.tds).toBeUndefined();
    expect(summary.salaryByQuarter).toEqual([]);
    expect(summary.warnings.some((warning) => /Part A/i.test(warning))).toBe(true);
    // 2(g) "other exemptions" are classified as old-regime allowances -> flagged.
    expect(summary.warnings.some((warning) => /old-regime allowances/i.test(warning))).toBe(true);
    // No section-10 / Chapter VI-A drift warnings: the line items reconcile.
    expect(summary.warnings.some((warning) => /do not match/i.test(warning))).toBe(false);
  });
});

describe('layout extraction — synthetic line tests (drift branches)', () => {
  const line = (y: number, cells: Array<[number, string]>): Line => ({
    page: 1,
    y,
    cells: cells.map(([x, text]) => ({ x, text })),
  });

  it('flags section-10 drift against the printed total', () => {
    const lines: Line[] = [
      line(10, [[30, '(h)'], [58, 'Total amount of exemption claimed under section 10'], [500, '101.00']]),
      line(9, [[30, '(a)'], [58, 'Travel concession or assistance'], [420, '10.00']]),
      line(8, [[30, '(b)'], [58, 'Death-cum-retirement gratuity'], [420, '20.00']]),
      line(7, [[30, '(c)'], [58, 'Commuted value of pension'], [420, '0.00']]),
      line(6, [[30, '(d)'], [58, 'Cash equivalent of leave salary encashment'], [420, '30.00']]),
      line(5, [[30, '(e)'], [58, 'House rent allowance'], [420, '0.00']]),
      line(4, [[30, '(g)'], [58, 'Total amount of any other exemption under section 10'], [420, '40.00']]),
    ];
    const warnings: string[] = [];
    section10(lines, warnings);
    expect(warnings.some((warning) => /do not match/.test(warning))).toBe(true);
  });

  it('warns that 2(g) exemptions are treated as old-regime allowances', () => {
    const lines: Line[] = [
      line(10, [[30, '(h)'], [58, 'Total amount of exemption claimed under section 10'], [500, '40.00']]),
      line(9, [[30, '(a)'], [58, 'Travel concession or assistance'], [420, '0.00']]),
      line(8, [[30, '(b)'], [58, 'Death-cum-retirement gratuity'], [420, '0.00']]),
      line(7, [[30, '(c)'], [58, 'Commuted value of pension'], [420, '0.00']]),
      line(6, [[30, '(d)'], [58, 'Cash equivalent of leave salary encashment'], [420, '0.00']]),
      line(5, [[30, '(e)'], [58, 'House rent allowance'], [420, '0.00']]),
      line(4, [[30, '(g)'], [58, 'Total amount of any other exemption under section 10'], [420, '40.00']]),
    ];
    const warnings: string[] = [];
    section10(lines, warnings);
    expect(warnings.some((warning) => /old-regime allowances/.test(warning))).toBe(true);
  });

  it('reads 80E education-loan interest into the Chapter VI-A claims', () => {
    const lines: Line[] = [
      line(10, [[30, '(h)'], [58, 'Deduction in respect of interest on loan taken for higher']]),
      line(9, [[30, ''], [58, 'education']]),
      line(8, [[420, '25000.00']]),
    ];
    expect(chapterVia(lines)).toEqual({ '80e': 2_500_000 });
  });

  it('keeps 80CCD(1) separate from the 80C/80CCC bucket', () => {
    const lines: Line[] = [
      line(10, [[58, 'Life insurance premia'], [420, '1000.00']]),
      line(9, [[58, 'Contribution by taxpayer to pension scheme'], [420, '500.00']]),
      line(8, [[58, 'Certain pension funds'], [420, '250.00']]),
    ];
    expect(chapterVia(lines)).toEqual({ '80c': 125_000, '80ccd_1': 50_000 });
  });

  it('reads the section 16(ii) entertainment allowance', () => {
    const lines: Line[] = [
      line(9, [[58, 'Entertainment allowance under section 16(ii)'], [420, '5000.00']]),
    ];
    expect(entertainmentAllowance16ii(lines)).toBe(500_000);
  });

  it('reads 80DD and 80GGC labels into their claims', () => {
    const lines: Line[] = [
      line(10, [[58, 'Maintenance including medical treatment of a dependent'], [420, '75000.00']]),
      line(9, [[58, 'Contribution to political parties'], [420, '10000.00']]),
    ];
    expect(chapterVia(lines)).toEqual({ '80dd': 7_500_000, '80ggc': 1_000_000 });
  });

  it('treats omitted zero retirement lines as 0 when the printed total closes', () => {
    const lines: Line[] = [
      line(10, [[30, '(h)'], [58, 'Total amount of exemption claimed under section 10'], [500, '40.00']]),
      line(9, [[30, '(a)'], [58, 'Travel concession or assistance'], [420, '0.00']]),
      line(8, [[30, '(e)'], [58, 'House rent allowance'], [420, '0.00']]),
      line(7, [[30, '(g)'], [58, 'Total amount of any other exemption under section 10'], [420, '40.00']]),
    ];
    const warnings: string[] = [];
    const result = section10(lines, warnings);
    expect(result.retirement).toBe(0);
    expect(result.allowances).toBe(4_000);
    expect(warnings.some((warning) => /not printed/.test(warning))).toBe(true);
  });

  it('reads a letter-spaced 2(f) label and flags disagreement with 2(g)', () => {
    const lines: Line[] = [
      line(10, [[30, '(h)'], [58, 'Total amount of exemption claimed under section 10'], [500, '40.00']]),
      line(9, [[58, 'A m o u n t of any other exemption under section 10'], [420, '30.00']]),
      line(8, [[30, '(g)'], [58, 'Total amount of any other exemption under section 10'], [420, '40.00']]),
    ];
    const warnings: string[] = [];
    section10(lines, warnings);
    expect(warnings.some((warning) => /2\(f\).*2\(g\)/.test(warning))).toBe(true);
  });

  it('reports salary from other employer(s) on line 1(e)', () => {
    const lines: Line[] = [
      line(9, [[58, 'Reported total amount of salary received from other employer(s)'], [420, '12,000.00']]),
    ];
    expect(otherEmployerSalary(lines)).toBe(1_200_000);
  });
});

describe('pdf.js worker configuration', () => {
  it('leaves workerSrc alone in Node, where there is no window and no WorkerGlobalScope', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '';

    await expect(readLines(new ArrayBuffer(8))).rejects.toBeTruthy();

    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe('');
  });

  it('configures workerSrc inside a dedicated worker, which has no window', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '';
    vi.stubGlobal('WorkerGlobalScope', class {});

    await expect(readLines(new ArrayBuffer(8))).rejects.toBeTruthy();

    expect(pdfjs.GlobalWorkerOptions.workerSrc).toMatch(/pdf\.worker\.mjs/);
    vi.unstubAllGlobals();
  });
});

// The synthetic files in test/fixtures/ocr/ were drawn by a script (see its
// README): black text on white, no text layer in the PDF. They prove the
// letter reader (OCR) runs and its words reach the parsers.
const OCR_FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/ocr');
const loadOcr = (name: string): ArrayBuffer => {
  const buf = readFileSync(join(OCR_FIXTURES, name));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
};
const textOf = (lines: Line[]): string => lines.map((l) => l.cells.map((c) => c.text).join(' ')).join('\n');

describe('readLines — synthetic scanned and image input (letter reader / OCR)', () => {
  it('reads a synthetic image-only PDF through OCR into the 26AS parser', async () => {
    const lines = await readLines(loadOcr('synthetic-26as-scanned.pdf'));
    expect(textOf(lines)).toContain('26AS');

    const result = parse26as(lines);
    expect(result.salaryTds).toHaveLength(1);
    expect(result.salaryTds[0].tan).toBe('ABCD12345F');
    expect(result.salaryTds[0].section).toBe('192');
    expect(result.salaryTds[0].amount).toBe(10_000_00);
  }, 60_000);

  it('reads a synthetic standalone image through OCR into the deduction-proof parser', async () => {
    const lines = await readLines(loadOcr('synthetic-deduction-receipt.png'));
    expect(textOf(lines)).toContain('80C');

    const proofs = parseDeductionProof(lines);
    expect(proofs).toHaveLength(1);
    expect(proofs[0].section).toBe('80C');
    expect(proofs[0].amount).toBe(150_000_00);
    expect(proofs[0].identificationNo).toBe('LIC-12345');
  }, 60_000);

  it('keeps the pages apart in a synthetic two-page scanned PDF', async () => {
    const lines = await readLines(loadOcr('synthetic-two-receipts-scanned.pdf'));
    const proofs = parseDeductionProof(lines);

    // One worker per page, printed page numbers restored: page 1 is the 80C
    // receipt, page 2 the 80D — never merged into one figure.
    expect(proofs.map((proof) => [proof.page, proof.section, proof.amount])).toEqual([
      [1, '80C', 100_000_00],
      [2, '80D', 50_000_00],
    ]);
  }, 60_000);
});
