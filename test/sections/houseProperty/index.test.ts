// Task 14B: house-property plugin — per-property rows for both regimes, the
// schedule total on ITR-2/3, and the income-block total left to core summaries.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, HousePropertyFrag, NormalizedIncome } from '../../../src/modules/types';
import { houseProperty } from '../../../src/sections/houseProperty';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));

const zeroIncome = (): NormalizedIncome =>
  assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const withHouse = (fragment: HousePropertyFrag): NormalizedIncome & { fragments: Fragments } => ({
  ...zeroIncome(),
  fragments: { houseProperty: fragment },
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-4'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const property = (overrides: Partial<HousePropertyFrag['properties'][number]> = {}): HousePropertyFrag['properties'][number] => ({
  type: 'let_out',
  address: {
    addrDetail: '1 Test Road',
    cityOrTownOrDistrict: 'PUNE',
    stateCode: '19',
    countryCode: '91',
    pinCode: 411001,
  },
  owner: 'SE',
  sharePercent: 100,
  rentReceived: 60_000_000, // ₹6,00,000
  municipalTaxes: 2_000_000, // ₹20,000
  interestPaid: 15_000_000, // ₹1,50,000
  ...overrides,
});

const sopLoan = (interest: number): NonNullable<HousePropertyFrag['properties'][number]['loan']> => ({
  lenderType: 'B',
  lenderName: 'HDFC BANK',
  accountNo: 'HL123456',
  date: '2020-04-01',
  totalLoan: 5_000_000_000,
  outstanding: 4_000_000_000,
  interest,
  qualifiesFor2L: true,
});

const registry = registerPlugins([houseProperty]);

describe('houseProperty.map — ITR-1 family', () => {
  it('writes the let-out working on the old side and leaves the income-block total to core', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'houseProperty',
      'ITR-1',
      withHouse({ properties: [property()] }),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /Section 24B/i.test(entry))).toBe(true);
    expect(result.sectionTotals).toEqual({ head: 'houseProperty', grossThisSection: 25_600_000 });

    const row = form.ITR1_IncomeDeductions.PropertyDetails[0];
    expect(row).toMatchObject({
      HPSNo: 1,
      PropertyOwner: 'SE',
      PropCoOwnedFlg: 'NO',
      AsseseeShareProperty: 100,
      ifLetOut: 'L',
      AddressDetailWithZipCode: {
        AddrDetail: '1 Test Road',
        CityOrTownOrDistrict: 'PUNE',
        StateCode: '19',
        CountryCode: '91',
        PinCode: 411001,
      },
    });
    expect(row.Rentdetails).toMatchObject({
      AnnualLetableValue: toRupees(60_000_000),
      LocalTaxes: toRupees(2_000_000),
      TotalUnrealizedAndTax: toRupees(2_000_000),
      BalanceALV: toRupees(58_000_000),
      AnnualOfPropOwned: toRupees(58_000_000),
      ThirtyPercentOfBalance: toRupees(17_400_000),
      IntOnBorwCap: toRupees(15_000_000),
      TotalDeduct: toRupees(32_400_000),
      IncomeOfHP: toRupees(25_600_000),
    });
    // Core summaries owns this income-block field (S5).
    expect(form.ITR1_IncomeDeductions.TotalIncomeChargeableUnHP).toBe(0);
  });

  it('drops the self-occupied interest on the new side', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'houseProperty',
      'ITR-1',
      withHouse({ properties: [property({ type: 'self_occupied', rentReceived: 0, municipalTaxes: 0, interestPaid: 18_000_000, loan: sopLoan(18_000_000) })] }),
      form,
      { regime: 'new' },
    );
    const row = form.ITR1_IncomeDeductions.PropertyDetails[0];
    expect(row.ifLetOut).toBe('S');
    expect(row.Rentdetails.IntOnBorwCap).toBe(0);
    expect(row.Rentdetails.IncomeOfHP).toBe(0);
  });

  it('caps self-occupied interest at ₹2L on the old side', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'houseProperty',
      'ITR-1',
      withHouse({ properties: [property({ type: 'self_occupied', rentReceived: 0, municipalTaxes: 0, interestPaid: 25_000_000, loan: sopLoan(25_000_000) })] }),
      form,
      { regime: 'old' },
    );
    expect(form.ITR1_IncomeDeductions.PropertyDetails[0].Rentdetails.IntOnBorwCap).toBe(toRupees(20_000_000));
    expect(result.leftovers.some((entry) => /₹2,00,000/.test(entry))).toBe(true);
  });

  it('writes nil annual value and no municipal taxes for a self-occupied row', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'houseProperty',
      'ITR-1',
      withHouse({ properties: [property({ type: 'self_occupied', rentReceived: 0, municipalTaxes: 2_000_000, interestPaid: 0 })] }),
      form,
      { regime: 'old' },
    );
    const row = form.ITR1_IncomeDeductions.PropertyDetails[0].Rentdetails;
    expect(row.AnnualLetableValue).toBe(0);
    expect(row.LocalTaxes).toBe(0);
    expect(row.BalanceALV).toBe(0);
  });
});

describe('houseProperty.map — aggregate self-occupied cap', () => {
  it('allocates one cap across rows in input order so the rows sum to the allowed total', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'houseProperty',
      'ITR-2',
      withHouse({
        properties: [
          property({ type: 'self_occupied', rentReceived: 0, municipalTaxes: 0, interestPaid: 15_000_000, loan: sopLoan(15_000_000) }),
          property({ type: 'self_occupied', rentReceived: 0, municipalTaxes: 0, interestPaid: 10_000_000, loan: sopLoan(10_000_000) }),
        ],
      }),
      form,
      { regime: 'old' },
    );
    const rows = form.ScheduleHP.PropertyDetails;
    expect(rows.map((row: any) => row.Rentdetails.IntOnBorwCap)).toEqual([
      toRupees(15_000_000),
      toRupees(5_000_000),
    ]);
    expect(form.ScheduleHP.TotalIncomeChargeableUnHP).toBe(toRupees(-20_000_000));
  });
});

describe('houseProperty.map — ITR-4', () => {
  it('writes the IncomeDeductions property rows', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('houseProperty', 'ITR-4', withHouse({ properties: [property()] }), form, { regime: 'old' });
    expect(form.IncomeDeductions.PropertyDetails).toHaveLength(1);
    expect(form.IncomeDeductions.PropertyDetails[0].Rentdetails.IncomeOfHP).toBe(toRupees(25_600_000));
  });
});

describe('houseProperty.map — ITR-2 family', () => {
  it('writes ScheduleHP rows and the schedule total, not PartB', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('houseProperty', 'ITR-2', withHouse({ properties: [property()] }), form, { regime: 'old' });
    expect(form.ScheduleHP.PropertyDetails).toHaveLength(1);
    expect(form.ScheduleHP.TotalIncomeChargeableUnHP).toBe(toRupees(25_600_000));
  });

  it('writes loan-wise Section 24B detail when supplied', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply(
      'houseProperty',
      'ITR-2',
      withHouse({
        properties: [
          property({
            loan: {
              lenderType: 'B',
              lenderName: 'HDFC BANK',
              accountNo: 'HL123456',
              date: '2020-04-01',
              totalLoan: 5_000_000_000,
              outstanding: 4_000_000_000,
              interest: 15_000_000,
            },
          }),
        ],
      }),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /Section 24B/i.test(entry))).toBe(false);
    expect(form.ScheduleHP.PropertyDetails[0].Rentdetails.Section24B.Section24BDtls).toEqual([
      {
        LoanTknFrom: 'B',
        BankOrInstnName: 'HDFC BANK',
        LoanAccNoOfBankOrInstnRefNo: 'HL123456',
        DateofLoan: '2020-04-01',
        TotalLoanAmt: toRupees(5_000_000_000),
        LoanOutstndngAmt: toRupees(4_000_000_000),
        InterestUs24B: toRupees(15_000_000),
      },
    ]);
  });

  it('does nothing without a house-property fragment', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const before = JSON.stringify(form);
    const result = registry.apply('houseProperty', 'ITR-2', { ...zeroIncome(), fragments: {} }, form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(JSON.stringify(form)).toBe(before);
  });

  it('warns when HP income is present but no property details were supplied', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply(
      'houseProperty',
      'ITR-2',
      { ...zeroIncome(), houseProperty: 1, housePropertyNew: 0, fragments: {} },
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /property details/i.test(entry))).toBe(true);
  });

  it('writes the person’s share and the other co-owner rows', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'houseProperty',
      'ITR-2',
      withHouse({
        properties: [
          property({
            sharePercent: 50,
            coOwners: [{ name: 'SPOUSE', pan: 'ABCDE1234F', sharePercent: 50 }],
          }),
        ],
      }),
      form,
      { regime: 'old' },
    );

    const row = form.ScheduleHP.PropertyDetails[0];
    expect(row.PropCoOwnedFlg).toBe('YES');
    expect(row.AsseseeShareProperty).toBe(50);
    expect(row.CoOwners).toEqual([
      {
        CoOwnersSNo: 1,
        NameCoOwner: 'SPOUSE',
        PAN_CoOwner: 'ABCDE1234F',
        PercentShareProperty: 50,
      },
    ]);
    expect(row.Rentdetails).toMatchObject({
      AnnualLetableValue: toRupees(30_000_000),
      LocalTaxes: toRupees(1_000_000),
      IntOnBorwCap: toRupees(7_500_000),
      IncomeOfHP: toRupees(12_800_000),
    });
    expect(form.ScheduleHP.TotalIncomeChargeableUnHP).toBe(toRupees(12_800_000));
  });

  it('writes every loan row and their total interest', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'houseProperty',
      'ITR-2',
      withHouse({
        properties: [
          property({
            interestPaid: 15_000_000,
            loans: [sopLoan(10_000_000), sopLoan(5_000_000)],
          }),
        ],
      }),
      form,
      { regime: 'old' },
    );

    const rent = form.ScheduleHP.PropertyDetails[0].Rentdetails;
    expect(rent.Section24B.Section24BDtls).toHaveLength(2);
    expect(rent.Section24B.TotalInterestUs24B).toBe(toRupees(15_000_000));
    expect(rent.IntOnBorwCap).toBe(toRupees(15_000_000));
  });

  it('refuses unsupported unrealized rent/arrears instead of silently zeroing them', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    expect(() =>
      registry.apply(
        'houseProperty',
        'ITR-2',
        withHouse({ properties: [property({ rentNotRealized: 1_000_000 })] }),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/rent not realized/i);
    expect(() =>
      registry.apply(
        'houseProperty',
        'ITR-2',
        withHouse({ properties: [property({ arrears: 1_000_000 })] }),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/arrears/i);
  });
});
