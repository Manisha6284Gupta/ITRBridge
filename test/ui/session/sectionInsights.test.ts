import { describe, expect, it } from 'vitest';
import {
  businessInsight,
  houseInsight,
  salaryInsight,
  savingsInsights,
} from '../../../src/ui/session/sectionInsights';

describe('section insights', () => {
  it('checks gross salary against its three parts and computes the HRA least-of-three', () => {
    const insight = salaryInsight({
      salaryRows: [
        { grossSalary: 1_200_000, salary17_1: 1_000_000, perquisites17_2: 100_000, profits17_3: 100_000 },
      ],
      hraReceived: 'yes',
      hraActual: 300_000,
      hraRent: 400_000,
      hraPlace: '1',
      basicPlusDa: 800_000,
    });
    expect(insight).toMatchObject({ gross: 1_200_000, parts: 1_200_000, difference: 0 });
    expect(insight?.hra).toMatchObject({
      actual: 300_000,
      rentHeadroom: 320_000,
      percentLimit: 400_000,
      exempt: 300_000,
    });
    expect(insight.hra?.warnings).toContain(
      'HRA worksheet: rent paid (₹4,000) is more than the HRA you received (₹3,000) - the exemption cannot be more than the HRA you received.',
    );
  });

  it('keeps deduction caps and the 80G cash limit in paise', () => {
    const insight = savingsInsights({
      savings80C: 1_600_000,
      savings80Ccd1b: 600_000,
      savings80D: 300_000,
      savings80DSenior: 'N',
      savings80DParents: 600_000,
      savings80DParentsSenior: 'Y',
      donations: [{ cash: 250_000 }, { cash: 100_000 }],
    });
    expect(insight.c).toEqual({ used: 1_600_000, cap: 15_000_000 });
    expect(insight.ccd1b).toEqual({ used: 600_000, cap: 5_000_000 });
    expect(insight.dSelf).toEqual({ used: 300_000, cap: 2_500_000 });
    expect(insight.dParents).toEqual({ used: 600_000, cap: 5_000_000 });
    expect(insight.donationCash).toBe(350_000);
    expect(insight.donationCashCap).toBe(200_000);
  });

  it('applies ownership share and the correct self-occupied cap in the insight', () => {
    const insight = houseInsight({
      house: [
        { type: 'let_out', rent: 1_000_000, municipalTaxes: 100_000, interestPaid: 200_000, share: 50 },
        { type: 'self_occupied', rent: 0, municipalTaxes: 0, interestPaid: 2_500_000, loanPurpose: 'other' },
      ],
    });
    expect(insight).toMatchObject({
      nav: 450_000,
      standardDeduction: 135_000,
      selfOccupiedInterest: 2_500_000,
      selfOccupiedCap: 3_000_000,
    });

    expect(houseInsight({
      house: [
        { type: 'self_occupied', interestPaid: 1, loanPurpose: 'buy' },
        { type: 'self_occupied', interestPaid: 1, loanPurpose: 'other' },
      ],
    }).selfOccupiedCap).toBeNull();
    expect(houseInsight({
      house: [{ type: 'self_occupied', interestPaid: 1 }],
    }).selfOccupiedCap).toBeNull();
  });

  it('uses the statutory presumptive minimum for 44AD and 44ADA', () => {
    expect(
      businessInsight({ businessKind: '44AD', businessTurnover: 1_000_000, businessCash: 200_000 }),
    ).toMatchObject({ minimumProfit: 64_000 });
    expect(
      businessInsight({ businessKind: '44ADA', businessTurnover: 1_000_000, businessCash: 0 }),
    ).toMatchObject({ minimumProfit: 500_000 });
  });
});
