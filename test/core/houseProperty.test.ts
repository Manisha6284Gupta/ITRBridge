// Task 14B: HP normalizer pinned to the oracle's house-property golden cases
// and to the statutory edge branches (30% rounding, municipal-tax warning,
// 100% ownership refusal).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { normalizeHouseProperty } from '../../src/core/houseProperty';
import type { HousePropertyFrag } from '../../src/modules/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const golden = JSON.parse(readFileSync(join(HERE, '../golden/cases.json'), 'utf8'));
const cases = Array.isArray(golden) ? golden : (golden.cases ?? Object.values(golden));

type OracleProperty = {
  type: 'self_occupied' | 'let_out';
  rent_received?: number;
  municipal_taxes?: number;
  interest_paid?: number;
};

const property = (raw: OracleProperty, index = 1): HousePropertyFrag['properties'][number] => ({
  type: raw.type,
  address: {
    addrDetail: `${index} Test Road`,
    cityOrTownOrDistrict: 'PUNE',
    stateCode: '19',
    countryCode: '91',
  },
  owner: 'SE',
  sharePercent: 100,
  rentReceived: (raw.rent_received ?? 0) * 100,
  municipalTaxes: (raw.municipal_taxes ?? 0) * 100,
  interestPaid: (raw.interest_paid ?? 0) * 100,
});

const goldenCase = (id: string): any => cases.find((entry: any) => entry.id === id);

describe('normalizeHouseProperty — oracle-pinned', () => {
  for (const id of ['house_property_self_occupied', 'house_property_let_out', 'hp_loss_setoff_carryforward', 'hp_loss_cap_note']) {
    it(`matches the golden head and per-property income: ${id}`, () => {
      const entry = goldenCase(id);
      const raw = entry.input.income.house_property as OracleProperty[];
      const result = normalizeHouseProperty({ properties: raw.map((item, index) => property(item, index + 1)) });
      const expectedOld = entry.expected.old.heads.house_property;
      const expectedNew = entry.expected.new.heads.house_property;
      expect(result.old).toBe(expectedOld.income * 100);
      expect(result.new).toBe(expectedNew.income * 100);
      expect(result.preClampOld).toBe(
        expectedOld.properties.reduce((sum: number, item: { income: number }) => sum + item.income, 0) * 100,
      );
      expect(result.properties.map((item) => item.netOld)).toEqual(
        expectedOld.properties.map((item: { income: number }) => item.income * 100),
      );
    });
  }

  it('clamps the old head loss at ₹2L but keeps the pre-clamp figure', () => {
    const result = normalizeHouseProperty({
      properties: [property({ type: 'let_out', rent_received: 0, municipal_taxes: 0, interest_paid: 400_000 })],
    });
    expect(result.old).toBe(-20_000_000);
    expect(result.preClampOld).toBe(-40_000_000);
    expect(result.properties[0].netOld).toBe(-40_000_000);
  });
});

describe('normalizeHouseProperty — statutory branches', () => {
  it('rounds the 30% standard deduction to the nearest paise', () => {
    const result = normalizeHouseProperty({
      properties: [property({ type: 'let_out', rent_received: 100.01, municipal_taxes: 0, interest_paid: 0 })],
    });
    // ₹100.01 = 10,001 paise; 30% = 3,000.3 -> 3,000 paise.
    expect(result.properties[0].standardDeduction).toBe(3_000);
    expect(result.properties[0].netOld).toBe(7_001);
  });

  it('warns when municipal taxes exceed rent', () => {
    const result = normalizeHouseProperty({
      properties: [property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 20_000, interest_paid: 0 })],
    });
    expect(result.warnings.some((warning) => /municipal taxes exceed rent/i.test(warning))).toBe(true);
    expect(result.properties[0].nav).toBe(0);
  });

  it('refuses a co-owned share instead of prorating silently', () => {
    const coOwned = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 0, interest_paid: 0 });
    coOwned.sharePercent = 50;
    expect(() => normalizeHouseProperty({ properties: [coOwned] })).toThrow(/100%/);
  });
});
