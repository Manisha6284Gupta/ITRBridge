import { describe, expect, it } from 'vitest';
import {
  CASH_SHARE_MAX_BP,
  CAP_HP_LOSS_SETOFF,
  CESS_BP,
  CG,
  GATE_LIMITS,
  INTEREST_234,
  NEW_REGIME_SLABS_AY26,
  OLD_REGIME_SLABS,
  PREVIOUS_YEAR_END,
  PRESUMPTIVE_CAPS,
  PRESUMPTIVE_MIN_BP,
  RATE_80G_BP,
  REBATE87A_NEW,
  REBATE87A_OLD,
  SECTION_LABELS_FY26,
  STD_DED_NEW,
  STD_DED_OLD,
  SURCHARGE_NEW,
  SURCHARGE_OLD,
} from '../../../src/modules/engine/constants';

describe('new-regime slabs (AY 2026-27)', () => {
  it('matches the notified table in paise', () => {
    expect(NEW_REGIME_SLABS_AY26).toEqual([
      { upto: 40_000_000, rateBp: 0 },
      { upto: 80_000_000, rateBp: 500 },
      { upto: 120_000_000, rateBp: 1000 },
      { upto: 160_000_000, rateBp: 1500 },
      { upto: 200_000_000, rateBp: 2000 },
      { upto: 240_000_000, rateBp: 2500 },
      { upto: null, rateBp: 3000 },
    ]);
  });

  it('is monotonic ascending, ends with null, and keeps integer basis-points', () => {
    const thresholds = NEW_REGIME_SLABS_AY26.slice(0, -1).map((slab) => slab.upto as number);
    expect(thresholds).toEqual([...thresholds].sort((a, b) => a - b));
    expect(new Set(thresholds).size).toBe(thresholds.length);
    expect(NEW_REGIME_SLABS_AY26.at(-1)?.upto).toBeNull();
    for (const slab of NEW_REGIME_SLABS_AY26) {
      expect(Number.isInteger(slab.rateBp)).toBe(true);
      expect(slab.rateBp).toBeGreaterThanOrEqual(0);
      expect(slab.rateBp).toBeLessThanOrEqual(10_000);
    }
  });
});

describe('old-regime slabs', () => {
  it('uses the age-based exemption tables in paise', () => {
    expect(OLD_REGIME_SLABS[18]).toEqual([
      { upto: 25_000_000, rateBp: 0 },
      { upto: 50_000_000, rateBp: 500 },
      { upto: 100_000_000, rateBp: 2000 },
      { upto: null, rateBp: 3000 },
    ]);
    expect(OLD_REGIME_SLABS[60]).toEqual([
      { upto: 30_000_000, rateBp: 0 },
      { upto: 50_000_000, rateBp: 500 },
      { upto: 100_000_000, rateBp: 2000 },
      { upto: null, rateBp: 3000 },
    ]);
    expect(OLD_REGIME_SLABS[80]).toEqual([
      { upto: 50_000_000, rateBp: 0 },
      { upto: 100_000_000, rateBp: 2000 },
      { upto: null, rateBp: 3000 },
    ]);
  });
});

describe('standard deductions and 87A rebates', () => {
  it('pins the standard deductions in paise', () => {
    expect(STD_DED_NEW).toBe(7_500_000);
    expect(STD_DED_OLD).toBe(5_000_000);
  });

  it('pins the 87A income thresholds and caps', () => {
    expect(REBATE87A_NEW).toEqual({ incomeLe: 120_000_000, max: 6_000_000 });
    expect(REBATE87A_OLD).toEqual({ incomeLe: 50_000_000, max: 1_250_000 });
  });
});

describe('surcharge and cess', () => {
  it('starts at ₹50L, ₹1Cr and ₹2Cr (new regime capped at 25%)', () => {
    expect(SURCHARGE_NEW).toEqual([
      [500_000_000, 1000],
      [1_000_000_000, 1500],
      [2_000_000_000, 2500],
    ]);
  });

  it('adds the old-regime 37% band above ₹5Cr', () => {
    expect(SURCHARGE_OLD).toEqual([
      [500_000_000, 1000],
      [1_000_000_000, 1500],
      [2_000_000_000, 2500],
      [5_000_000_000, 3700],
    ]);
  });

  it('keeps the cess at 4% in basis-points', () => {
    expect(CESS_BP).toBe(400);
  });
});

describe('capital-gain rate card', () => {
  it('pins the exemption and special rates', () => {
    expect(CG).toEqual({
      LTCG112A_EXEMPT: 12_500_000,
      LTCG112A_BP: 1250,
      STCG111A_BP: 2000,
      UNLISTED_SHARES_LONG_TERM_MONTHS: 24,
      LTCG112_BP: 1250,
      LISTED_EQUITY_LONG_TERM_MONTHS: 12,
      LTCG112A_GRANDFATHER_CUTOFF: '2018-01-31',
      QUARTERS_AY26: [
        { key: 'Upto15Of6', start: '2025-04-01', end: '2025-06-15' },
        { key: 'Upto15Of9', start: '2025-06-16', end: '2025-09-15' },
        { key: 'Up16Of9To15Of12', start: '2025-09-16', end: '2025-12-15' },
        { key: 'Up16Of12To15Of3', start: '2025-12-16', end: '2026-03-15' },
        { key: 'Up16Of3To31Of3', start: '2026-03-16', end: '2026-03-31' },
      ],
    });
  });
});

describe('warning labels, gates and interest card (data blocks)', () => {
  it('pins the statutory warning labels', () => {
    expect(SECTION_LABELS_FY26).toEqual({
      professionalTax: 's.16(iii)',
      homeLoanCap: 's.24(b)',
      homeLoan: 's.24(b)',
      hpLossCap: 's.71(3A)',
      lossSetoff: 's.71',
      familyPension: 's.57(iia)',
      employerNps: 's.80CCD(2)',
      savings: 's.80C',
      propertyCap: 's.112(1)(a), second proviso',
      stcg: 's.111A',
      otherLtcg: 's.112',
      rebate: 's.87A',
      belated: 's.139(4)',
      regimeElection: 's.115BAC(6)',
      onTimeReturn: 's.139(1)',
      defermentInterest: 's.234C',
      advanceInterest: 's.234B',
      advanceCredits: 's.209',
      advanceTax: 's.211',
      seniorExemption: 's.207(2)',
      salaryRelief: 's.89',
    });
  });

  it('pins the form-gate limits, presumptive caps and profit floors in paise/bp', () => {
    expect(GATE_LIMITS).toEqual({ income50L: 500_000_000, auditTurnover1Cr: 1_000_000_000, agriItrLimit: 500_000 });
    expect(PRESUMPTIVE_CAPS).toEqual({
      ad3cr: 3_000_000_000,
      ad2cr: 2_000_000_000,
      ada75l: 750_000_000,
      ada50l: 500_000_000,
    });
    expect(PRESUMPTIVE_MIN_BP).toEqual({ ad44Cash: 800, ad44Digital: 600, ada44: 5_000 });
    expect(CASH_SHARE_MAX_BP).toBe(500);
    expect(CAP_HP_LOSS_SETOFF).toBe(20_000_000);
  });

  it('pins the interest 234 schedule, rates and 119A step', () => {
    expect(INTEREST_234).toEqual({
      rateBpPerMonth: 100,
      rule119aStep: 10_000,
      advanceTaxMin: 1_000_000,
      advanceRatioBp: 9_000,
      dueYear: 2026,
      fyLabel: '2025-26',
      instalments: [
        { yearOffset: 0, month: 5, day: 15, bp: 1_500, months: 3, safeBp: 1_200 },
        { yearOffset: 0, month: 8, day: 15, bp: 4_500, months: 3, safeBp: 3_600 },
        { yearOffset: 0, month: 11, day: 15, bp: 7_500, months: 3, safeBp: null },
        { yearOffset: 1, month: 2, day: 15, bp: 10_000, months: 1, safeBp: null },
      ],
      presumptiveInstalment: { yearOffset: 1, month: 2, day: 15, bp: 10_000, months: 1, safeBp: null },
      fee234f: { high: 500_000, low: 100_000, incomeCutoff: 50_000_000 },
      fee234i: { windowStart: '2027-01-01', windowEnd: '2027-03-31', low: 100_000, high: 500_000, incomeCutoff: 50_000_000 },
    });
  });

  it('pins the previous-year end the age band is derived at', () => {
    expect(PREVIOUS_YEAR_END).toBe('2026-03-31');
  });

  it('pins the 80G eligible-donation rates in basis-points', () => {
    expect(RATE_80G_BP).toEqual({ '100': 10_000, '50_no_appr': 5_000, '100_appr': 10_000, '50_appr': 5_000 });
  });
});
