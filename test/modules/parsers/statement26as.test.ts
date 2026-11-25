import { describe, expect, it } from 'vitest';
import { parse26as } from '../../../src/modules/parsers/statement26as';
import type { Line } from '../../../src/modules/parsers/form16';

/**
 * A `Line` is `{ page, y, cells: { x, text }[] }` (form16.ts:13-22) — there is no `text` on the line
 * itself, so the fixtures must carry cells or they do not compile.
 */
const line = (text: string, page = 1): Line => ({ page, y: 0, cells: [{ x: 0, text }] });

const LINES: Line[] = [
  line('FORM 26AS'),
  line('Assessment Year 2026-27'),
  line('PART A - Details of Tax Deducted at Source'),
  line('TAN Name Section TDS Amount'),
  line('AAAA12345B Acme Systems 192B 80000.00'),
  line('BBBB67890C HDFC Bank 194A 2500.00'),
  line('PART C - Details of Tax Collected at Source'),
  line('CCCC11223D Dealer 206C 1500.00'),
  line('PART G - Advance Tax'),
  line('Challan 00123 01/03/2026 40000.00'),
];

describe('parse26as', () => {
  it('separates salary TDS, other TDS, TCS and advance tax', () => {
    const result = parse26as(LINES);

    expect(result.salaryTds).toHaveLength(1);
    expect(result.salaryTds[0].amount).toBe(8_000_000);
    expect(result.otherTds).toHaveLength(1);
    expect(result.otherTds[0].amount).toBe(250_000);
    expect(result.tcs).toHaveLength(1);
    expect(result.advance).toHaveLength(1);
    expect(result.advance[0].amount).toBe(4_000_000);
    expect(result.warnings).toEqual([]);
  });

  it('reads the deductor name and TAN, because the engine refuses a row without them', () => {
    const result = parse26as(LINES);

    expect(result.salaryTds[0].deductorName).toBe('Acme Systems');
    expect(result.salaryTds[0].tan).toBe('AAAA12345B');
    expect(result.salaryTds[0].section).toBe('192B');
    expect(result.otherTds[0].deductorName).toBe('HDFC Bank');
  });

  it('carries the payment date and challan serial an advance-tax row needs', () => {
    const result = parse26as(LINES);

    expect(result.advance[0].date).toBe('01/03/2026');
    expect(result.advance[0].serial).toBe('00123');
  });

  it('names an incomplete payment line rather than inventing a credit', () => {
    // This line sits under PART G, so it is a payment; with no date or challan it is not one, and
    // writing it would invent tax the person never paid.
    const result = parse26as([...LINES, line('TAN Unknown 9999.00')]);

    expect(result.warnings.join(' ')).toMatch(/TAN Unknown 9999\.00/);
    expect(result.advance).toHaveLength(1);
  });

  it('names a line that sits under no part at all', () => {
    const result = parse26as([line('FORM 26AS'), line('Assessment Year 2026-27'), line('Stray line 1200.00')]);

    expect(result.warnings.join(' ')).toMatch(/could not be placed/i);
  });

  it('names a TDS line with no section rather than guessing one', () => {
    // A guessed section picks the wrong TDS head, so the line is a warning, never a row.
    const result = parse26as([
      line('FORM 26AS'),
      line('PART A - Details of Tax Deducted at Source'),
      line('DDDD44556E Some Body 5000.00'),
    ]);

    expect(result.salaryTds).toHaveLength(0);
    expect(result.otherTds).toHaveLength(0);
    expect(result.warnings.join(' ')).toMatch(/section/i);
  });

  it('refuses a document that is not a 26AS', () => {
    expect(() => parse26as([line('some other pdf')])).toThrow(/26as/i);
  });
});
