// Task 14C: bank/FD certificate reader — text-layer rows, totals and TDS
// skipped, every amount confirmed.
import { describe, expect, it } from 'vitest';
import { bankInterestFromLines } from '../../../src/modules/parsers/bankInterest';
import type { Line } from '../../../src/modules/parsers/form16';

const line = (y: number, cells: Array<[number, string]>): Line => ({
  page: 1,
  y,
  cells: cells.map(([x, text]) => ({ x, text })),
});

describe('bankInterestFromLines', () => {
  it('reads savings, FD and refund interest while skipping totals and TDS', () => {
    const lines: Line[] = [
      line(40, [[30, 'Savings bank interest'], [300, '5,000.00']]),
      line(30, [[30, 'Interest on fixed deposit'], [300, '12,000.00']]),
      line(20, [[30, 'Interest on income tax refund'], [300, '500.00']]),
      line(10, [[30, 'Total interest'], [300, '17,500.00']]),
      line(5, [[30, 'TDS on interest'], [300, '1,000.00']]),
    ];
    const result = bankInterestFromLines(lines);
    expect(result.rows).toEqual([
      { nature: 'SAV', amount: 500_000, description: 'Savings bank interest 5,000.00', source: 'bank' },
      { nature: 'IFD', amount: 1_200_000, description: 'Interest on fixed deposit 12,000.00', source: 'bank' },
      { nature: 'TAX', amount: 50_000, description: 'Interest on income tax refund 500.00', source: 'bank' },
    ]);
    expect(result.warnings.some((warning) => /confirm every amount/i.test(warning))).toBe(true);
  });

  it('falls back loudly when no interest row is readable', () => {
    const result = bankInterestFromLines([line(10, [[30, 'Statement of account']])]);
    expect(result.rows).toEqual([]);
    expect(result.warnings.some((warning) => /enter the amounts manually/i.test(warning))).toBe(true);
  });
});
