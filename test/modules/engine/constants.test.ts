import { describe, expect, it } from 'vitest';
import {
  CESS_BP,
  CG,
  NEW_REGIME_SLABS_AY26,
  OLD_REGIME_SLABS,
  REBATE87A_NEW,
  REBATE87A_OLD,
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
      LTCG112_BP: 1250,
    });
  });
});
