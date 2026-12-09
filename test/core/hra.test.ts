// Task 14B: HRA worksheet math (least-of-three), cross-check only.
import { describe, expect, it } from 'vitest';
import { normalizeHra } from '../../src/core/hra';

const base = {
  actualHra: 24_000_000, // ₹2,40,000
  rentPaid: 30_000_000, // ₹3,00,000
  basic: 50_000_000, // ₹5,00,000
  da: 10_000_000, // ₹1,00,000
};

describe('normalizeHra', () => {
  it('uses the 50% metro limit when the rent headroom is higher', () => {
    const result = normalizeHra({ ...base, placeOfwork: '1' });
    // 10% of 6L = 60k; rent headroom 2.4L; 50% of 6L = 3L -> min(2.4L, 2.4L, 3L)
    expect(result.tenPercent).toBe(6_000_000);
    expect(result.percentLimit).toBe(30_000_000);
    expect(result.exempt).toBe(24_000_000);
  });

  it('uses the 40% non-metro limit', () => {
    const result = normalizeHra({ ...base, placeOfwork: '2' });
    expect(result.percentLimit).toBe(24_000_000);
    expect(result.exempt).toBe(24_000_000);
  });

  it('caps at the rent headroom when rent minus 10% is lower', () => {
    const result = normalizeHra({ ...base, placeOfwork: '1', rentPaid: 10_000_000 });
    // rent 1L - 10% (60k) = 40k -> least is 40k.
    expect(result.exempt).toBe(4_000_000);
  });

  it('returns zero and warns when no rent is entered', () => {
    const result = normalizeHra({ ...base, placeOfwork: '1', rentPaid: 0 });
    expect(result.exempt).toBe(0);
    expect(result.warnings.some((warning) => /no rent/i.test(warning))).toBe(true);
  });

  it('warns when rent paid is more than the HRA received, with both amounts, and keeps the least-of-three', () => {
    const result = normalizeHra({ ...base, placeOfwork: '1' });
    expect(result.exempt).toBe(24_000_000);
    expect(result.warnings).toContain(
      'HRA worksheet: rent paid (₹3,00,000) is more than the HRA you received (₹2,40,000) - the exemption cannot be more than the HRA you received.',
    );
  });

  it('does not warn about rent above HRA when rent is equal or below it', () => {
    const equal = normalizeHra({ ...base, placeOfwork: '1', rentPaid: 24_000_000 });
    expect(equal.exempt).toBe(18_000_000);
    expect(equal.warnings.some((warning) => /more than the HRA you received/.test(warning))).toBe(false);

    const below = normalizeHra({ ...base, placeOfwork: '1', rentPaid: 10_000_000 });
    expect(below.exempt).toBe(4_000_000);
    expect(below.warnings.some((warning) => /more than the HRA you received/.test(warning))).toBe(false);
  });

  it('does not warn about rent above HRA when no HRA was received', () => {
    const result = normalizeHra({ ...base, placeOfwork: '1', actualHra: 0 });
    expect(result.exempt).toBe(0);
    expect(result.warnings.some((warning) => /more than the HRA you received/.test(warning))).toBe(false);
  });

  it('includes commission in the salary base and warns about the Rule 2A condition', () => {
    const r = normalizeHra({
      placeOfwork: '1', actualHra: 100_000, rentPaid: 200_000, basic: 100_000, da: 0, commission: 50_000,
    });
    expect(r.salaryBase).toBe(150_000);
    expect(r.warnings.some((warning) => /fixed percentage of turnover/i.test(warning))).toBe(true);
  });
});
