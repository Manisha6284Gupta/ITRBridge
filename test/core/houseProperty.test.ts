// Task 14B: HP normalizer pinned to the oracle's house-property golden cases
// and to the statutory edge branches (30% rounding, municipal-tax warning,
// D24 share scaling and loan rows). Task 19E adds the D40 rules: nil self-occupied
// NAV, the aggregate s.24(b) cap, and the user-confirmed loan category.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HousePropertyError, normalizeHouseProperty } from '../../src/core/houseProperty';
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

const property = (raw: OracleProperty, index = 1): HousePropertyFrag['properties'][number] => {
  const row: HousePropertyFrag['properties'][number] = {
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
  };
  if (row.type === 'self_occupied' && row.interestPaid > 0) {
    row.loan = {
      lenderType: 'B',
      lenderName: 'GOLDEN BANK',
      accountNo: `GOLDEN-${index}`,
      date: '2020-04-01',
      totalLoan: row.interestPaid * 10,
      outstanding: row.interestPaid * 5,
      interest: row.interestPaid,
      qualifiesFor2L: true,
    };
  }
  return row;
};

const selfOccupied = (
  interest: number,
  qualifiesFor2L?: boolean,
): HousePropertyFrag['properties'][number] => {
  const row = property({ type: 'self_occupied', rent_received: 0, municipal_taxes: 0, interest_paid: interest });
  delete row.loan;
  if (qualifiesFor2L !== undefined) {
    row.loan = {
      lenderType: 'B',
      lenderName: 'BANK',
      accountNo: 'HL-1',
      date: '2020-04-01',
      totalLoan: interest * 1_000,
      outstanding: interest * 500,
      interest: interest * 100,
      qualifiesFor2L,
    };
  }
  return row;
};

const loan = (interest: number, qualifiesFor2L?: boolean) => ({
  lenderType: 'B' as const,
  lenderName: 'BANK',
  accountNo: `HL-${interest}`,
  date: '2020-04-01',
  totalLoan: interest * 10 * 100,
  outstanding: interest * 5 * 100,
  interest: interest * 100,
  ...(qualifiesFor2L === undefined ? {} : { qualifiesFor2L }),
});

const hpError = (fn: () => unknown): HousePropertyError => {
  try {
    fn();
  } catch (error) {
    if (error instanceof HousePropertyError) return error;
    throw error;
  }
  throw new Error('expected a HousePropertyError');
};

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

  it('matches the golden let-out case when a 50% share is applied to double the amounts', () => {
    const entry = goldenCase('house_property_let_out');
    const raw = entry.input.income.house_property[0];
    const coOwned = property({
      type: 'let_out',
      rent_received: raw.rent_received * 2,
      municipal_taxes: raw.municipal_taxes * 2,
      interest_paid: raw.interest_paid * 2,
    });
    coOwned.sharePercent = 50;
    coOwned.coOwners = [{ name: 'Spouse', sharePercent: 50 }];
    const result = normalizeHouseProperty({ properties: [coOwned] });
    const expected = entry.expected.old.heads.house_property;
    expect(result.old).toBe(expected.income * 100);
    expect(result.properties[0].netOld).toBe(expected.properties[0].income * 100);
  });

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

  it('scales rent, municipal tax and interest to the person’s share', () => {
    const coOwned = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 1_000, interest_paid: 4_000 });
    coOwned.sharePercent = 50;
    coOwned.coOwners = [{ name: 'Spouse', sharePercent: 50 }];
    const result = normalizeHouseProperty({ properties: [coOwned] });
    // ₹5,000 rent − ₹500 municipal = ₹4,500 NAV; 30% = ₹1,350; ₹2,000 interest.
    expect(result.properties[0].rentReceived).toBe(500_000);
    expect(result.properties[0].municipalTaxes).toBe(50_000);
    expect(result.properties[0].interestPaid).toBe(200_000);
    expect(result.properties[0].netOld).toBe(115_000);
  });

  it('refuses a share below 100 with no co-owner rows', () => {
    const coOwned = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 0, interest_paid: 0 });
    coOwned.sharePercent = 50;
    expect(hpError(() => normalizeHouseProperty({ properties: [coOwned] })).code).toBe('HP_COOWNER_MISSING');
  });

  it('refuses co-owner shares that do not add to 100', () => {
    const coOwned = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 0, interest_paid: 0 });
    coOwned.sharePercent = 50;
    coOwned.coOwners = [{ name: 'Spouse', sharePercent: 40 }];
    expect(hpError(() => normalizeHouseProperty({ properties: [coOwned] })).code).toBe('HP_SHARE_TOTAL');
  });

  it('refuses rent not realized instead of dropping it', () => {
    const unrealized = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 0, interest_paid: 0 });
    unrealized.rentNotRealized = 5_000;
    expect(() => normalizeHouseProperty({ properties: [unrealized] })).toThrow(
      /^House property 1: rent not realized is not supported in v1 - use the utility\/CA or adjust the rent\.$/,
    );
  });

  it('refuses arrears of unrealized rent instead of dropping them', () => {
    const inArrears = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 0, interest_paid: 0 });
    inArrears.arrears = 5_000;
    expect(() => normalizeHouseProperty({ properties: [inArrears] })).toThrow(
      /^House property 1: arrears of unrealized rent are not supported in v1 - use the utility\/CA\.$/,
    );
  });
});

describe('normalizeHouseProperty — self-occupied D40 rules', () => {
  it('shares one ₹2,00,000 cap across two purchase/construction loans in input order', () => {
    const result = normalizeHouseProperty({
      properties: [selfOccupied(150_000, true), selfOccupied(100_000, true)],
    });
    expect(result.properties.map((entry) => entry.interestAllowedOld)).toEqual([15_000_000, 5_000_000]);
    expect(result.old).toBe(-20_000_000);
    expect(result.new).toBe(0);
  });

  it('shares one ₹30,000 cap across repair/pre-1999 loans', () => {
    const single = normalizeHouseProperty({ properties: [selfOccupied(100_000, false)] });
    expect(single.properties[0].interestAllowedOld).toBe(3_000_000);
    expect(single.old).toBe(-3_000_000);

    const result = normalizeHouseProperty({
      properties: [selfOccupied(20_000, false), selfOccupied(20_000, false)],
    });
    expect(result.properties.map((entry) => entry.interestAllowedOld)).toEqual([2_000_000, 1_000_000]);
    expect(result.old).toBe(-3_000_000);
  });

  it('refuses interest with no confirmed loan purpose instead of defaulting to ₹2L', () => {
    expect(hpError(() => normalizeHouseProperty({ properties: [selfOccupied(100_000)] })).code).toBe(
      'HP_LOAN_QUALIFICATION_MISSING',
    );
  });

  it('sums several self-occupied loans before applying the ₹2,00,000 cap', () => {
    const row = property({ type: 'self_occupied', rent_received: 0, municipal_taxes: 0, interest_paid: 0 });
    row.loans = [loan(150_000, true), loan(100_000, true)];
    const result = normalizeHouseProperty({ properties: [row] });
    expect(result.properties[0].interestPaid).toBe(25_000_000);
    expect(result.properties[0].loans.map((entry) => entry.interest)).toEqual([15_000_000, 10_000_000]);
    expect(result.properties[0].interestAllowedOld).toBe(20_000_000);
    expect(result.properties[0].netOld).toBe(-20_000_000);
  });

  it('refuses loan rows whose interest does not match the typed total', () => {
    const row = property({ type: 'let_out', rent_received: 10_000, municipal_taxes: 0, interest_paid: 1_000 });
    row.loans = [loan(3_000)];
    expect(hpError(() => normalizeHouseProperty({ properties: [row] })).code).toBe(
      'HP_LOAN_INTEREST_MISMATCH',
    );
  });

  it('refuses mixed loan categories inside one property', () => {
    const row = property({ type: 'self_occupied', rent_received: 0, municipal_taxes: 0, interest_paid: 0 });
    row.loans = [loan(100_000, true), loan(50_000, false)];
    expect(hpError(() => normalizeHouseProperty({ properties: [row] })).code).toBe(
      'HP_LOAN_CATEGORY_MIXED',
    );
  });

  it('refuses mixed loan categories for manual review', () => {
    expect(
      hpError(() =>
        normalizeHouseProperty({ properties: [selfOccupied(100_000, true), selfOccupied(100_000, false)] }),
      ).code,
    ).toBe('HP_LOAN_CATEGORY_MIXED');
  });

  it('refuses rent on a self-occupied property, never taxes it as let-out', () => {
    expect(
      hpError(() =>
        normalizeHouseProperty({
          properties: [property({ type: 'self_occupied', rent_received: 10_000, municipal_taxes: 0, interest_paid: 0 })],
        }),
      ).code,
    ).toBe('HP_SOP_RENT');
  });

  it('ignores municipal taxes when the self-occupied annual value is nil', () => {
    const result = normalizeHouseProperty({
      properties: [property({ type: 'self_occupied', rent_received: 0, municipal_taxes: 5_000, interest_paid: 0 })],
    });
    expect(result.properties[0].nav).toBe(0);
    expect(result.warnings.some((warning) => /municipal taxes/i.test(warning))).toBe(true);
  });

  it('keeps new-regime self-occupied interest at zero', () => {
    const result = normalizeHouseProperty({ properties: [selfOccupied(250_000, true)] });
    expect(result.new).toBe(0);
    expect(result.properties[0].interestAllowedNew).toBe(0);
  });
});
