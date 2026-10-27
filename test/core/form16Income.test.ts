// Task 24: the Form 16 -> NormalizedIncome bridge. Salary is the certificate's
// gross less the both-regime retirement exemptions; salary TDS stays with the
// salary plugin (never double-credited); line 7(a)/7(b) are surfaced as facts,
// never added to a head. An unreadable exemption split is a typed refusal.
import { describe, expect, it } from 'vitest';
import { mapForm16Income, mapForm16Set } from '../../src/core/form16Income';
import { aggregateForm16 } from '../../src/core/form16Set';
import { IncomeError } from '../../src/core/income';
import type { Form16Summary } from '../../src/modules/types';

const summary = (overrides: Partial<Form16Summary> = {}): Form16Summary => ({
  employerName: 'ACME LTD',
  employerTan: 'HYDD01619C',
  pan: 'ABCDE1234F',
  fy: '2025-26',
  grossSalary: 120_000_000,
  salary17_1: 120_000_000,
  basicSalary: 120_000_000,
  perquisites17_2: 0,
  profits17_3: 0,
  exemptTotal: 0,
  exemptRetirement: 0,
  stdDedCalculated: 5_000_000,
  tds: 0,
  deductionsOld: {},
  salaryByQuarter: [],
  warnings: [],
  ...overrides,
});

describe('mapForm16Income', () => {
  it('bridges the salary heads and keeps salary TDS out of the income', () => {
    const result = mapForm16Income(summary({
      grossSalary: 255_798_300,
      exemptTotal: 20_015_000,
      exemptRetirement: 18_015_000,
      exemptAllowances: 2_000_000,
      professionalTax: 240_000,
      employerNps: 1_000_000,
      entertainmentAllowance: 100_000,
      natureOfEmployment: 'CGOV',
      deductionsOld: { '80c': 15_000_000, '80d': 0, '80tta_ttb': 1_000_000 },
      tds: 5_000_000,
    }));

    expect(result.income).toEqual({
      salary: 237_783_300,
      salaryExemptAllowances: 2_000_000,
      professionalTax: 240_000,
      employerNps: 1_000_000,
      entertainmentAllowance16ii: 100_000,
      deductionsOld: { '80c': 15_000_000, '80tta_ttb': 1_000_000 },
    });
    expect(result.warnings).toEqual([]);
  });

  it('throws FORM16_UNUSABLE when the retirement-exemption split is missing', () => {
    const result = () => mapForm16Income(summary({ exemptRetirement: undefined }));
    expect(result).toThrow(IncomeError);
    expect(result).toThrow(/FORM16_UNUSABLE|retirement/i);
  });

  it('throws when the retirement exemption exceeds gross salary', () => {
    expect(() => mapForm16Income(summary({
      grossSalary: 1_000_000,
      exemptRetirement: 2_000_000,
    }))).toThrow(IncomeError);
  });

  it('surfaces line 7(a)/7(b) as reported facts, never as a head', () => {
    const result = mapForm16Income(summary({
      reportedHouseProperty: 12_000_000,
      reportedOtherSources: 0,
    }));

    expect(result.reported).toEqual({ houseProperty: 12_000_000, otherSources: 0 });
    expect(result.income).not.toHaveProperty('houseProperty');
    expect(result.income).not.toHaveProperty('otherIncome');
    expect(result.warnings).toEqual([
      expect.stringMatching(/house-property.*₹120000|₹120000.*house-property/i),
    ]);
  });

  it('aggregates multiple employers without double-crediting TDS', () => {
    const result = mapForm16Set(aggregateForm16([
      summary({ reportedHouseProperty: 1_000_000, tds: 2_000_000 }),
      summary({
        employerName: 'BETA LTD',
        employerTan: 'MUMM11122A',
        grossSalary: 80_000_000,
        salary17_1: 80_000_000,
        basicSalary: 80_000_000,
        tds: 1_000_000,
        reportedOtherSources: 500_000,
      }),
    ]));

    expect(result.income.salary).toBe(200_000_000);
    expect(result.reported).toEqual({ houseProperty: 1_000_000, otherSources: 500_000 });
    expect(result.income).not.toHaveProperty('tds');
  });

  it('warns when the printed section-10 total differs from the split', () => {
    const result = mapForm16Income(summary({ exemptTotal: 5_000_000 }));
    expect(result.warnings.some((warning) => /section-10 total/i.test(warning))).toBe(true);
  });

  it('says nothing about zero line-7 amounts', () => {
    const result = mapForm16Income(summary({ reportedHouseProperty: 0, reportedOtherSources: 0 }));
    expect(result.reported).toEqual({ houseProperty: 0, otherSources: 0 });
    expect(result.warnings).toEqual([]);
  });
});
