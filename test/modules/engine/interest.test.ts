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
      for (const regime of ['new', 'old'] as const) {
        const tax = gl.expected[regime].tax as Record<string, number>;
        const interest = gl.expected[regime].interest_and_fees as Record<string, number>;
        const r = computeInterest({
          dueDate: utc(inp.due_date as string),
          filingDate: utc(inp.filing_date as string),
          taxDue: paise(tax.total_tax_liability),
          tds: paise(((taxes.tds as number) ?? 0) + ((taxes.tcs as number) ?? 0)),
          advanceTax,
          selfAssess,
          age: (inp.age_category === 'senior' ? 60 : inp.age_category === 'super_senior' ? 80 : 18) as 18 | 60 | 80,
          presumptive,
          hasBusinessIncome: business > 0,
        });
        expect(r, `${gl.id} ${regime}`).toEqual({
          a234: paise(interest['234A']),
          b234: paise(interest['234B']),
          c234: paise(interest['234C']),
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
    age: 18 as const,
    presumptive: false,
    hasBusinessIncome: false,
  };

  it('filed on the due date with the full amount paid as advance → all zero', () => {
    const r = computeInterest({ ...base, advanceTax: [{ date: utc('2025-06-10'), amount: 20_000_000 }] });
    expect(r).toMatchObject({ a234: 0, b234: 0, c234: 0 });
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
