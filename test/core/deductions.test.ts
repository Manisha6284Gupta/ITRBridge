// Task 15: deduction caps — engine-supported keys, both regimes, age split.
import { describe, expect, it } from 'vitest';
import { normalizeDeductions } from '../../src/core/deductions';
import type { NormalizedIncome } from '../../src/modules/types';

const income = (overrides: Partial<NormalizedIncome> = {}): NormalizedIncome => ({
  salary: 0,
  dividend: 0,
  otherIncome: 0,
  houseProperty: 0,
  housePropertyNew: 0,
  deductionsOld: {
    '80c': 20_000_000,
    '80ccd_1b': 6_000_000,
    '80d': 12_000_000,
    '80e': 3_000_000,
    '80g': 4_000_000,
    '80tta_ttb': 1_200_000,
  },
  specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
  agricultural: 0,
  employerNps: 2_000_000,
  basicPlusDa: 10_000_000,
  bflLoss: 0,
  capitalLossBf: 0,
  presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  ...overrides,
});

describe('normalizeDeductions', () => {
  it('caps the old-regime claims and keeps allowed <= claimed', () => {
    const result = normalizeDeductions(income(), 'old', 18);
    expect(result.claims.Section80C).toBe(20_000_000);
    expect(result.allowed.Section80C).toBe(15_000_000);
    expect(result.allowed.Section80CCD1B).toBe(5_000_000);
    expect(result.allowed.Section80D).toBe(10_000_000);
    expect(result.allowed.Section80E).toBe(3_000_000);
    expect(result.allowed.Section80G).toBe(4_000_000);
    expect(result.allowed.Section80TTA).toBe(1_000_000);
    expect(result.allowed.Section80CCDEmployer).toBe(1_000_000); // 10% of basic+DA old
    expect(result.allowed.TotalChapVIADeductions).toBe(39_000_000);
  });

  it('uses the 80TTB cap for a senior', () => {
    const result = normalizeDeductions(income(), 'old', 60);
    expect(result.allowed.Section80TTA).toBe(0);
    expect(result.allowed.Section80TTB).toBe(1_200_000);
  });

  it('keeps only employer NPS on the new side', () => {
    const result = normalizeDeductions(income(), 'new', 60);
    expect(result.claims.Section80C).toBe(0);
    expect(result.allowed.Section80D).toBe(0);
    expect(result.allowed.Section80CCDEmployer).toBe(1_400_000); // 14% of basic+DA new
    expect(result.allowed.TotalChapVIADeductions).toBe(1_400_000);
  });

  it('requires age when an 80TTA/80TTB claim exists', () => {
    expect(() => normalizeDeductions(income(), 'old')).toThrow(/age/i);
  });

  it('warns that a generic "other" claim has no specific field', () => {
    const result = normalizeDeductions(income({ deductionsOld: { other: 1_000_000 } }), 'old', 18);
    expect(result.warnings.some((warning) => /other/i.test(warning))).toBe(true);
  });
});
