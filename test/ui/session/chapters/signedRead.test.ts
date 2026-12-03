import { describe, expect, it } from 'vitest';
import { house } from '../../../../src/ui/session/chapters/house';
import type { Chapter } from '../../../../src/ui/session/chapters/context';
import { amount, signedAmount } from '../../../../src/ui/session/chapters/read';

const read = house.read as Chapter['read'];
const totals = {
  totalPaid: 0,
  taxAndInterest: 0,
  refundOrPayable: 0,
  tds: 0,
  tcs: 0,
  advance: 0,
  selfAssessment: 0,
};
const ctx = { totals, refFor: () => undefined } as Parameters<Chapter['read']>[2];

describe('signedAmount — the signed house-property reader', () => {
  it('converts a negative rupee amount to integer paise', () => {
    expect(signedAmount({ v: -2000 }, 'v')).toBe(-200_000);
  });

  it('returns undefined for an absent value', () => {
    expect(signedAmount({}, 'v')).toBeUndefined();
  });

  it('keeps the sub-paise check', () => {
    expect(() => signedAmount({ v: 12.345 }, 'v')).toThrow(/sub-paise/);
  });

  it('keeps the non-number check', () => {
    expect(() => signedAmount({ v: 'x' }, 'v')).toThrow(/not a rupee amount/);
  });

  it('keeps the safe-integer check through assertMoney', () => {
    expect(() => signedAmount({ v: -(2 ** 53) }, 'v')).toThrow(/integer paise amount/);
  });

  it('keeps the non-negative default on the existing reader', () => {
    expect(() => amount({ v: -1 }, 'v')).toThrow(/not a rupee amount/);
  });
});

describe('the house chapter reader — which fields may carry a loss', () => {
  const rent = (incomeOfHP: number, intOnBorwCap = 0) => ({
    ITR1_IncomeDeductions: {
      PropertyDetails: [{
        AddressDetailWithZipCode: { AddrDetail: '7 Hill View', CityOrTownOrDistrict: 'Mumbai' },
        Rentdetails: {
          AnnualLetableValue: 0,
          LocalTaxes: 0,
          IntOnBorwCap: intOnBorwCap,
          IncomeOfHP: incomeOfHP,
        },
      }],
    },
  });

  it('reads a negative IncomeOfHP as a signed row', () => {
    const rows = read(rent(-200_000), 'ITR-1', ctx);
    expect(rows.find((row) => row.id === 'house.0.net')?.paise).toBe(-20_000_000);
  });

  it('still refuses a negative IntOnBorwCap', () => {
    expect(() => read(rent(-200_000, -500), 'ITR-1', ctx)).toThrow(/IntOnBorwCap/);
  });

  it('still refuses a negative AnnualLetableValue and LocalTaxes', () => {
    expect(() =>
      read({
        ITR1_IncomeDeductions: {
          PropertyDetails: [{
            Rentdetails: { AnnualLetableValue: -1, LocalTaxes: 0, IntOnBorwCap: 0, IncomeOfHP: 0 },
          }],
        },
      }, 'ITR-1', ctx),
    ).toThrow(/AnnualLetableValue/);
    expect(() =>
      read({
        ITR1_IncomeDeductions: {
          PropertyDetails: [{
            Rentdetails: { AnnualLetableValue: 0, LocalTaxes: -1, IntOnBorwCap: 0, IncomeOfHP: 0 },
          }],
        },
      }, 'ITR-1', ctx),
    ).toThrow(/LocalTaxes/);
  });

  it('reads a negative ITR-2 schedule total as signed', () => {
    const property = {
      Rentdetails: { AnnualLetableValue: 0, LocalTaxes: 0, IntOnBorwCap: 0, IncomeOfHP: -200_000 },
    };
    const rows = read(
      { ScheduleHP: { PropertyDetails: [property, { ...property }], TotalIncomeChargeableUnHP: -200_000 } },
      'ITR-2',
      ctx,
    );
    expect(rows.find((row) => row.id === 'house.total')?.paise).toBe(-20_000_000);
  });
});
