// Task 15: deduction caps — engine-supported keys, both regimes, age split.
import { describe, expect, it } from 'vitest';
import { eligible80TtaTtb, normalizeDeductions } from '../../src/core/deductions';
import type { NormalizedIncome } from '../../src/modules/types';
import { EngineError } from '../../src/modules/engine/errors';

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
  employerNpsGovernment: false,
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

  it('derives the same eligible 80TTA/80TTB amount the manual boundary caps to', () => {
    // The one owner of the rule: the boundary (buildManualInputs) and the form
    // writer must derive the same figure from the same age band.
    expect(eligible80TtaTtb(1_200_000, 18)).toBe(1_000_000); // P2.1: ₹12,000 → ₹10,000
    expect(eligible80TtaTtb(6_000_000, 60)).toBe(5_000_000);
    expect(eligible80TtaTtb(800_000, 60)).toBe(800_000);
    expect(eligible80TtaTtb(800_000, 18)).toBe(800_000);
    expect(eligible80TtaTtb(0, 60)).toBe(0);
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

  it('uses the 14% employer-NPS cap for a government employer in the old regime', () => {
    const result = normalizeDeductions(
      income({ employerNpsGovernment: true, employerNps: 2_000_000, basicPlusDa: 10_000_000 }),
      'old',
      18,
    );
    expect(result.allowed.Section80CCDEmployer).toBe(1_400_000);
    expect(result.warnings.some((warning) => /government|category/i.test(warning))).toBe(false);
  });

  it('warns and uses 10% when the old-regime employer category is unknown', () => {
    const result = normalizeDeductions(
      income({ employerNpsGovernment: undefined }),
      'old',
      18,
    );
    expect(result.allowed.Section80CCDEmployer).toBe(1_000_000);
    expect(result.warnings.some((warning) => /government|category/i.test(warning))).toBe(true);
  });

  it('refuses an employer-NPS claim with no basic+DA', () => {
    expect(() => normalizeDeductions(
      income({ employerNps: 1_000_000, basicPlusDa: 0 }),
      'old',
      18,
    )).toThrow(EngineError);
  });

  it('caps 80CCD(1) at 10% of salary inside the 1.5L aggregate', () => {
    const result = normalizeDeductions(
      income({
        salary: 10_000_000,
        deductionsOld: { '80c': 15_000_000, '80ccd_1': 2_000_000 },
      }),
      'old',
      18,
    );
    expect(result.claims.Section80CCDEmployeeOrSE).toBe(2_000_000);
    expect(result.allowed.Section80CCDEmployeeOrSE).toBe(0);
    expect(result.allowed.Section80C).toBe(15_000_000);
  });

  it('caps 80CCD(1) at 10% of salary when the aggregate has room', () => {
    const result = normalizeDeductions(
      income({
        salary: 10_000_000,
        deductionsOld: { '80c': 10_000_000, '80ccd_1': 2_000_000 },
      }),
      'old',
      18,
    );
    expect(result.allowed.Section80C).toBe(10_000_000);
    expect(result.allowed.Section80CCDEmployeeOrSE).toBe(1_000_000);
    expect(result.warnings.some((warning) => /80CCD\(1\)/i.test(warning))).toBe(true);
  });

  it('caps 80CCD(1) at 20% of GTI when there is no salary', () => {
    const result = normalizeDeductions(
      income({
        salary: 0,
        otherIncome: 10_000_000,
        deductionsOld: { '80ccd_1': 3_000_000 },
        employerNps: 0,
        basicPlusDa: 0,
      }),
      'old',
      18,
    );
    expect(result.allowed.Section80CCDEmployeeOrSE).toBe(2_000_000);
  });

  it('caps 80CCD(1) at 10% of basic+DA, not gross salary', () => {
    const result = normalizeDeductions(
      income({
        salary: 10_000_000, // ₹1L gross
        basicPlusDa: 5_000_000, // ₹50k basic+DA
        deductionsOld: { '80c': 10_000_000, '80ccd_1': 2_000_000 },
        employerNps: 0,
      }),
      'old',
      18,
    );
    expect(result.allowed.Section80CCDEmployeeOrSE).toBe(500_000);
  });

  it('refuses an 80CCD(1) salary claim without basic+DA', () => {
    expect(() => normalizeDeductions(
      income({
        salary: 10_000_000,
        basicPlusDa: 0,
        deductionsOld: { '80ccd_1': 2_000_000 },
        employerNps: 0,
      }),
      'old',
      18,
    )).toThrow(/CCD1_BASIC_DA_REQUIRED|basic\+DA/i);
  });

  it('caps 80D by the self and parents tiers when the detail is present', () => {
    const result = normalizeDeductions(
      income({
        deductionsOld: { '80d': 10_000_000 },
        fragments: {
          deductions: {
            section80D: {
              seniorSelfFamily: 'N',
              parentsSenior: 'N',
              eligibleAmount: 0,
              selfFamilyPremium: 5_000_000,
              parentsPremium: 5_000_000,
            },
          },
        },
      }),
      'old',
      18,
    );
    // ₹50k self and ₹50k parents are each capped at ₹25k, not the ₹1L aggregate.
    expect(result.claims.Section80D).toBe(5_000_000);
    expect(result.allowed.Section80D).toBe(5_000_000);
  });

  it('uses the senior tier for 80D', () => {
    const result = normalizeDeductions(
      income({
        deductionsOld: { '80d': 9_000_000 },
        fragments: {
          deductions: {
            section80D: {
              seniorSelfFamily: 'Y',
              parentsSenior: 'N',
              eligibleAmount: 0,
              selfFamilyPremium: 6_000_000,
              parentsPremium: 3_000_000,
            },
          },
        },
      }),
      'old',
      60,
    );
    // ₹60k self capped at ₹50k; ₹30k parents capped at ₹25k.
    expect(result.allowed.Section80D).toBe(7_500_000);
  });

  it('uses the eligible 80G amount, not the gross claim', () => {
    const trust = (category: '50_no_appr' | '100', other: number) => ({
      doneeName: 'Trust',
      doneePan: 'ABCDE1234F',
      address: {
        addrDetail: '1',
        cityOrTownOrDistrict: 'Pune',
        stateCode: '27',
        pinCode: 411001,
      },
      category,
      donationCash: 0,
      donationOther: other,
    });
    const half = normalizeDeductions(
      income({
        deductionsOld: { '80g': 10_000_000 },
        fragments: { deductions: { section80G: [trust('50_no_appr', 10_000_000)] } },
      }),
      'old',
      18,
    );
    expect(half.allowed.Section80G).toBe(5_000_000);

    const full = normalizeDeductions(
      income({
        deductionsOld: { '80g': 10_000_000 },
        fragments: { deductions: { section80G: [trust('100', 10_000_000)] } },
      }),
      'old',
      18,
    );
    expect(full.allowed.Section80G).toBe(10_000_000);
  });

  it('applies the ₹2,000 cash cap per donee PAN before the 80G rate', () => {
    const cash = (amount: number) => ({
      doneeName: 'Trust',
      doneePan: 'ABCDE1234F',
      address: {
        addrDetail: '1',
        cityOrTownOrDistrict: 'Pune',
        stateCode: '27',
        pinCode: 411001,
      },
      category: '100' as const,
      donationCash: amount,
      donationOther: 0,
    });
    const result = normalizeDeductions(
      income({
        deductionsOld: { '80g': 300_000 },
        fragments: { deductions: { section80G: [cash(150_000), cash(150_000)] } },
      }),
      'old',
      18,
    );
    // ₹1,500 + ₹1,500 cash to the same PAN: only the first ₹2,000 is eligible.
    expect(result.allowed.Section80G).toBe(200_000);
  });

  it('caps 80DD/80U/80DDB/80EE/80EEA/80EEB and leaves 80GGC/80GGA uncapped', () => {
    const result = normalizeDeductions(
      income({
        deductionsOld: {
          '80dd': 20_000_000,
          '80u': 10_000_000,
          '80ddb': 12_000_000,
          '80ee': 6_000_000,
          '80eea': 16_000_000,
          '80eeb': 16_000_000,
          '80ggc': 4_000_000,
          '80gga': 5_000_000,
        },
        employerNps: 0,
        basicPlusDa: 0,
      }),
      'old',
      18,
    );
    expect(result.allowed.Section80DD).toBe(12_500_000);
    expect(result.allowed.Section80U).toBe(10_000_000);
    expect(result.allowed.Section80DDB).toBe(10_000_000);
    expect(result.allowed.Section80EE).toBe(5_000_000);
    expect(result.allowed.Section80EEA).toBe(15_000_000);
    expect(result.allowed.Section80EEB).toBe(15_000_000);
    expect(result.allowed.Section80GGC).toBe(4_000_000);
    expect(result.allowed.Section80GGA).toBe(5_000_000);
    expect(result.allowed.TotalChapVIADeductions).toBe(76_500_000);
  });
});
