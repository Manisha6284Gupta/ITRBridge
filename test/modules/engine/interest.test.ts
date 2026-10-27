// Task 7: interest 234A/B/C ported from the oracle's compute_interest_and_fee.
// Integer paise; Rule 119A floors each interest base to ₹100; month counting is
// whole calendar months where any part of a month counts (period starts the day
// after the anchor). Golden sweep is the oracle authority for every case.
import { describe, expect, it } from 'vitest';
import { computeInterest } from '../../../src/modules/engine/interest';
import { loadGolden, paise } from '../../golden/load';

const utc = (s: string): Date => new Date(`${s}T00:00:00Z`);

const golden = loadGolden();

describe('computeInterest — golden sweep vs itr-wala engine 1.3.0', () => {
  for (const gl of golden.cases) {
    it(`matches oracle 234A/B/C for ${gl.id}`, () => {
      const inp = gl.input as Record<string, unknown>;
      const income = (inp.income ?? {}) as Record<string, unknown>;
      const taxes = (inp.taxes_paid ?? {}) as Record<string, unknown>;
      // Oracle single_presumptive_instalment, including its legacy branch.
      const business = (income.business_presumptive_income as number) ?? 0;
      let presumptive = false;
      if (business > 0) {
        if ('presumptive_section' in income) {
          presumptive = income.presumptive_section === '44AD' || income.presumptive_section === '44ADA';
        } else {
          const otherIncome = ((income.salary as Record<string, number> | undefined)?.gross ?? 0)
            + Object.values((income.capital_gains as Record<string, number>) ?? {}).reduce((a, b) => a + b, 0)
            + Object.values((income.other_sources as Record<string, number>) ?? {}).reduce((a, b) => a + b, 0)
            + ((income.house_property as Array<{ rent_received?: number }> | undefined) ?? [])
              .reduce((a, p) => a + (p.rent_received ?? 0), 0);
          presumptive = otherIncome === 0;
        }
      }
      const advanceTax = ((taxes.advance_tax as Array<{ date?: string; amount: number }>) ?? [])
        .map((a) => ({ date: a.date ? utc(a.date) : undefined, amount: paise(a.amount) }));
      const selfAssess = ((taxes.self_assessment as Array<{ date?: string; amount: number }>) ?? [])
        .map((a) => ({ date: a.date ? utc(a.date) : undefined, amount: paise(a.amount) }));
      const specialRateTax = taxes.special_rate_tax === undefined
        ? undefined
        : paise(taxes.special_rate_tax as number);
      const specialRateTaxPaidBy = taxes.special_rate_tax_paid_by
        ? utc(taxes.special_rate_tax_paid_by as string)
        : undefined;
      for (const regime of ['new', 'old'] as const) {
        const tax = gl.expected[regime].tax as Record<string, number>;
        const interest = gl.expected[regime].interest_and_fees as Record<string, number>;
        const r = computeInterest({
          dueDate: utc(inp.due_date as string),
          filingDate: utc(inp.filing_date as string),
          taxDue: paise(tax.total_tax_liability),
          totalIncome: paise(gl.expected[regime].total_income),
          basicExemption: paise(Number(gl.expected[regime].basic_exemption)),
          tds: paise(((taxes.tds as number) ?? 0) + ((taxes.tcs as number) ?? 0)),
          advanceTax,
          selfAssess,
          age: (inp.age_category === 'senior' ? 60 : inp.age_category === 'super_senior' ? 80 : 18) as 18 | 60 | 80,
          presumptive,
          hasBusinessIncome: business > 0,
          specialRateTax,
          specialRateTaxPaidBy,
        });
        expect(r, `${gl.id} ${regime}`).toEqual({
          a234: paise(interest['234A']),
          b234: paise(interest['234B']),
          c234: paise(interest['234C']),
          f234: paise(interest['234F']),
          i234: 0,
          assumptions: gl.expected[regime].interest_and_fees?.assumptions ?? [],
        });
      }
    });
  }
});

describe('computeInterest — ported behaviour pins', () => {
  const base = {
    dueDate: utc('2026-07-31'),
    filingDate: utc('2026-07-31'),
    taxDue: 20_000_000, // ₹2,00,000
    tds: 0,
    totalIncome: 20_000_000, // ₹2,00,000
    basicExemption: 25_000_000, // ₹2,50,000 old-regime regular
    age: 18 as const,
    presumptive: false,
    hasBusinessIncome: false,
  };

  it('filed on the due date with the full amount paid as advance → all zero', () => {
    const r = computeInterest({ ...base, advanceTax: [{ date: utc('2025-06-10'), amount: 20_000_000 }] });
    expect(r).toMatchObject({ a234: 0, b234: 0, c234: 0, f234: 0 });
  });

  it('234F charges ₹1,000 when a belated return is within ₹5L taxable income', () => {
    const r = computeInterest({
      ...base,
      filingDate: utc('2026-08-31'),
      totalIncome: 50_000_000, // ₹5,00,000
      basicExemption: 25_000_000,
    });
    expect(r.f234).toBe(100_000);
  });

  it('234F charges ₹5,000 above ₹5L and nothing at/below the basic exemption', () => {
    const above = computeInterest({
      ...base,
      filingDate: utc('2026-08-31'),
      totalIncome: 50_000_100,
      basicExemption: 25_000_000,
    });
    expect(above.f234).toBe(500_000);
    const exempt = computeInterest({
      ...base,
      filingDate: utc('2026-08-31'),
      totalIncome: 25_000_000, // exactly the basic exemption
      basicExemption: 25_000_000,
    });
    expect(exempt.f234).toBe(0);
  });

  it('one month late → 234A charges the part month at 1%', () => {
    const r = computeInterest({ ...base, filingDate: utc('2026-08-31') });
    expect(r.a234).toBe(200_000); // ₹2,00,000 × 1% × 1 month
  });

  it('234B stops charging the paid part at its payment date (s.234B(2))', () => {
    const r = computeInterest({
      ...base,
      filingDate: utc('2026-07-28'),
      selfAssess: [{ date: utc('2026-06-10'), amount: 10_000_000 }],
    });
    // ₹2,00,000 × 3 months (Apr 1 → Jun 10) + ₹1,00,000 × 1 month (→ Jul 28).
    expect(r.b234).toBe(700_000);
  });

  it('Rule 119A floors the interest base to ₹100 before applying the rate', () => {
    const r = computeInterest({ ...base, taxDue: 20_009_900, filingDate: utc('2026-08-31') });
    expect(r.a234).toBe(200_000); // base ₹2,00,099 → floored ₹2,00,000
  });

  it('senior with no business: 234A still runs, 234B/234C waived (s.207(2))', () => {
    const r = computeInterest({ ...base, age: 60, filingDate: utc('2026-09-15') });
    expect(r.a234).toBe(400_000); // 2 months × ₹2,00,000 × 1%
    expect(r.b234).toBe(0);
    expect(r.c234).toBe(0);
  });

  it('presumptive filers owe the single 15-Mar instalment (one month of 234C)', () => {
    const r = computeInterest({ ...base, filingDate: utc('2026-07-28'), presumptive: true });
    expect(r.c234).toBe(200_000); // 100% × 1% × 1 month
  });

  it('advance paid outside the FY behaves as self-assessment (not a 234C instalment)', () => {
    const r = computeInterest({
      ...base,
      filingDate: utc('2026-07-28'),
      advanceTax: [{ date: utc('2026-04-10'), amount: 20_000_000 }],
    });
    expect(r.b234).toBe(200_000); // one month on the full balance, then the payment stops it
    expect(r.c234).toBeGreaterThan(0); // quarterly instalments were still missed
    expect(r.assumptions.some((a) => a.includes('dated outside FY 2025-26'))).toBe(true);
  });

  it('rejects non-integer money at the boundary', () => {
    expect(() => computeInterest({ ...base, taxDue: 1.5 })).toThrow(/integer/i);
  });
});

describe('computeInterest — s.234-I revised-return fee (D1)', () => {
  const base = {
    dueDate: utc('2026-07-31'),
    taxDue: 20_000_000, // ₹2,00,000
    tds: 0,
    totalIncome: 20_000_000, // ₹2,00,000
    basicExemption: 25_000_000, // ₹2,50,000 old-regime regular
    age: 18 as const,
    presumptive: false,
    hasBusinessIncome: false,
  };

  it('charges nothing when the return is not marked revised', () => {
    const r = computeInterest({ ...base, filingDate: utc('2027-01-15') });
    expect(r.i234).toBe(0);
  });

  it('charges nothing before the 1 Jan 2027 window opens', () => {
    const r = computeInterest({ ...base, filingDate: utc('2026-12-31'), revisedReturn: true });
    expect(r.i234).toBe(0);
  });

  it('charges ₹1,000 at the window opening when total income is ₹5,00,000', () => {
    const r = computeInterest({
      ...base,
      filingDate: utc('2027-01-01'),
      revisedReturn: true,
      totalIncome: 50_000_000,
    });
    expect(r.i234).toBe(100_000);
  });

  it('charges ₹5,000 one paisa above ₹5,00,000', () => {
    const r = computeInterest({
      ...base,
      filingDate: utc('2027-01-01'),
      revisedReturn: true,
      totalIncome: 50_000_001,
    });
    expect(r.i234).toBe(500_000);
  });

  it('charges the fee on the last day of the window', () => {
    const r = computeInterest({ ...base, filingDate: utc('2027-03-31'), revisedReturn: true });
    expect(r.i234).toBe(100_000);
  });

  it('234F follows the original filing date, not the revision date', () => {
    const timely = computeInterest({
      ...base,
      filingDate: utc('2027-01-15'),
      originalFilingDate: utc('2026-07-31'),
      revisedReturn: true,
    });
    expect(timely.f234).toBe(0);

    const belatedLow = computeInterest({
      ...base,
      filingDate: utc('2027-01-15'),
      originalFilingDate: utc('2026-08-15'),
      revisedReturn: true,
      totalIncome: 30_000_000, // ₹3,00,000
    });
    expect(belatedLow.f234).toBe(100_000);

    const belatedHigh = computeInterest({
      ...base,
      filingDate: utc('2027-01-15'),
      originalFilingDate: utc('2026-08-15'),
      revisedReturn: true,
      totalIncome: 60_000_000, // ₹6,00,000
    });
    expect(belatedHigh.f234).toBe(500_000);
  });
});

describe('computeInterest — 234C special-income exception (D43)', () => {
  const args = {
    dueDate: utc('2026-07-31'),
    filingDate: utc('2026-07-28'),
    taxDue: 20_000_000, // ₹2,00,000
    tds: 0,
    totalIncome: 20_000_000,
    basicExemption: 25_000_000,
    age: 18 as const,
    presumptive: false,
    hasBusinessIncome: false,
  };

  it('excludes the special-rate slice when its tax is paid by 31 March', () => {
    const r = computeInterest({
      ...args,
      specialRateTax: 5_000_000, // ₹50,000 of the ₹2,00,000
      specialRateTaxPaidBy: utc('2026-03-31'),
    });
    // Base ₹1,50,000: 15%×3 + 45%×3 + 75%×3 + 100%×1 (months) at 1% = ₹7,575 → ₹7,580.
    expect(r.c234).toBe(758_000);
    expect(r.b234).toBe(800_000); // 234B still runs on the full assessed tax
    expect(r.assumptions.some((a) => a.includes('234C excludes the shortfall attributable to it'))).toBe(true);
    expect(r.assumptions.some((a) => a.includes('does not model income-timing exceptions'))).toBe(false);
  });

  it('keeps the full 234C charge when the payment timing is absent', () => {
    const r = computeInterest({ ...args, specialRateTax: 5_000_000 });
    expect(r.c234).toBe(1_010_000); // 15/45/75/100% of ₹2,00,000 = ₹10,100
    expect(r.assumptions.some((a) => a.includes('does not model income-timing exceptions'))).toBe(true);
  });

  it('keeps the full 234C charge when the tax is paid after FY-end', () => {
    const r = computeInterest({
      ...args,
      specialRateTax: 5_000_000,
      specialRateTaxPaidBy: utc('2026-04-01'),
    });
    expect(r.c234).toBe(1_010_000);
    expect(r.assumptions.some((a) => a.includes('does not model income-timing exceptions'))).toBe(true);
  });

  it('rejects non-integer special-rate tax', () => {
    expect(() => computeInterest({ ...args, specialRateTax: 1.5 })).toThrow(/integer/i);
  });
});

describe('computeInterest — ₹10 output rounding (D43)', () => {
  const base = {
    dueDate: utc('2026-07-31'),
    tds: 0,
    totalIncome: 10_000,
    basicExemption: 0,
    age: 18 as const,
    presumptive: false,
    hasBusinessIncome: false,
  };

  it('rounds 234A half-up: ₹5 → ₹10, ₹4 → ₹0, ₹15 → ₹20', () => {
    expect(computeInterest({ ...base, taxDue: 10_000, filingDate: utc('2026-12-31') }).a234).toBe(1_000);
    expect(computeInterest({ ...base, taxDue: 10_000, filingDate: utc('2026-11-30') }).a234).toBe(0);
    expect(computeInterest({ ...base, taxDue: 30_000, filingDate: utc('2026-12-31') }).a234).toBe(2_000);
  });

  it('rounds a non-multiple 234B to ₹10', () => {
    // ₹2,00,200 × 1% × 3 months = ₹6,006 → ₹6,010.
    expect(computeInterest({ ...base, taxDue: 20_020_000, filingDate: utc('2026-06-15') }).b234).toBe(601_000);
  });

  it('rounds the summed 234C component once, not each checkpoint', () => {
    // ₹10,100: 45 + 135 + 225 + 101 = ₹506 → ₹510.
    expect(computeInterest({ ...base, taxDue: 1_010_000, filingDate: utc('2026-07-28') }).c234).toBe(51_000);
  });
});
