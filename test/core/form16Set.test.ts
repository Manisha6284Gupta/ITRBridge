// Task 14A: multi-employer Form 16 aggregation. Separate employer rows stay
// intact; totals are summed once; mixed years and duplicates are loud.
import { describe, expect, it } from 'vitest';
import { aggregateForm16 } from '../../src/core/form16Set';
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
  stdDedCalculated: 5_000_000,
  deductionsOld: {},
  salaryByQuarter: [],
  warnings: [],
  ...overrides,
});

describe('aggregateForm16', () => {
  it('keeps every employer and sums heads, TDS and section-10 items', () => {
    const set = aggregateForm16([
      summary({ tds: 3_000_000, professionalTax: 240_000 }),
      summary({
        employerName: 'BETA LTD',
        employerTan: 'MUMM11122A',
        grossSalary: 80_000_000,
        salary17_1: 80_000_000,
        exemptTotal: 4_000_000,
        exemptAllowances: 4_000_000,
        professionalTax: 0,
        tds: 2_000_000,
        section10Items: [{ code: '10(13A)', amount: 4_000_000 }],
      }),
    ]);
    expect(set.employers).toHaveLength(2);
    expect(set.grossSalary).toBe(200_000_000);
    expect(set.salary17_1).toBe(200_000_000);
    expect(set.exemptAllowances).toBe(4_000_000);
    expect(set.professionalTax).toBe(240_000);
    expect(set.tds).toBe(5_000_000);
    expect(set.section10Items).toEqual([{ code: '10(13A)', amount: 4_000_000 }]);
  });

  it('warns when the same certificate is uploaded twice', () => {
    const set = aggregateForm16([summary(), summary()]);
    expect(set.warnings.some((warning) => /duplicate/i.test(warning))).toBe(true);
  });

  it('warns when line 1(e) reports an employer that is not in the set', () => {
    const set = aggregateForm16([summary({ otherEmployerSalary: 5_000_000 })]);
    expect(set.warnings.some((warning) => /1\(e\)|other employer/i.test(warning))).toBe(true);
  });

  it('throws on mixed financial years instead of aggregating them', () => {
    expect(() => aggregateForm16([summary(), summary({ fy: '2024-25' })])).toThrow(/year/i);
  });

  it('reports a missing salary split instead of summing a partial one', () => {
    const set = aggregateForm16([
      summary(),
      summary({ employerName: 'BETA LTD', employerTan: 'MUMM11122A', salary17_1: undefined }),
    ]);
    expect(set.salary17_1).toBeUndefined();
    expect(set.warnings.some((warning) => /17\(1\)/.test(warning))).toBe(true);
  });

  it('refuses an empty employer set', () => {
    expect(() => aggregateForm16([])).toThrow(/at least one/i);
  });

  it('aggregates s.16(ii) only for government employers and caps at 5,000/20%', () => {
    const set = aggregateForm16([
      summary({ entertainmentAllowance: 300_000, natureOfEmployment: 'CGOV' }),
      summary({
        employerName: 'BETA LTD',
        employerTan: 'MUMM11122A',
        entertainmentAllowance: 300_000,
        natureOfEmployment: 'SGOV',
      }),
    ]);
    expect(set.entertainmentAllowance16iiClaimed).toBe(600_000);
    expect(set.entertainmentAllowance16ii).toBe(500_000);
    expect(set.warnings.some((warning) => /16\(ii\).*capped/i.test(warning))).toBe(true);
  });

  it('drops s.16(ii) claimed by a non-government employer with a loud warning', () => {
    const set = aggregateForm16([summary({ entertainmentAllowance: 100_000, natureOfEmployment: 'PE' })]);
    expect(set.entertainmentAllowance16ii).toBe(0);
    expect(set.warnings.some((warning) => /16\(ii\)/i.test(warning))).toBe(true);
  });

  it('uses basic salary, not 17(1) salary, for the 20% limb', () => {
    const set = aggregateForm16([
      summary({
        entertainmentAllowance: 500_000,
        natureOfEmployment: 'CGOV',
        basicSalary: 2_000_000, // ₹20,000 → 20% = ₹4,000
        salary17_1: 3_000_000, // ₹30,000 → 20% = ₹6,000
      }),
    ]);
    expect(set.entertainmentAllowance16ii).toBe(400_000);
  });

  it('does not apply s.16(ii) when basic salary is unreadable', () => {
    const set = aggregateForm16([
      summary({ entertainmentAllowance: 100_000, natureOfEmployment: 'PSU', basicSalary: undefined }),
    ]);
    expect(set.entertainmentAllowance16ii).toBe(0);
    expect(set.warnings.some((warning) => /basic salary/i.test(warning))).toBe(true);
  });

  it('rejects a non-integer basic salary at the money boundary', () => {
    expect(() => aggregateForm16([summary({ basicSalary: 2_000_000.5 })])).toThrow(/basicSalary/);
  });
});
