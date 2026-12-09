// Task 19: business-presumptive plugin — 44AD/44ADA columns inside ITR-3's
// PARTA_PL (plus the Schedule BP current-year set-off block) and ITR-4's
// ScheduleBP; the unselected section and the 44AE block stay at defaults.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { compilePipeline } from '../../../src/core/orchestrator';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { EngineError } from '../../../src/modules/engine/errors';
import { toRupees } from '../../../src/modules/money/money';
import type {
  Form16Summary,
  Fragments,
  IdentityFrag,
  NormalizedIncome,
  PresumptiveIncome,
} from '../../../src/modules/types';
import { businessPresumptive } from '../../../src/sections/businessPresumptive';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));

type Form = 'ITR-3' | 'ITR-4';

const income = (presumptive: Partial<PresumptiveIncome> = {}): NormalizedIncome & { fragments: Fragments } => ({
  ...assembleIncome({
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
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0, ...presumptive },
  }),
  fragments: {},
});

const formRoot = (form: Form): Record<string, any> => {
  const schema = form === 'ITR-3' ? itr3Schema : itr4Schema;
  const skeleton = buildSkeleton(schema, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([businessPresumptive]);

const AD44 = {
  applicable: true,
  section: '44AD' as const,
  turnover: 30_000_000,
  cashShare: 1_000_000,
  profit: 1_820_000,
  businessName: 'Acme Traders',
  businessNatureCode: '09022',
  // Hand-typed no-accounts balance sheet (paise), deliberately not derived
  // from turnover, cash or profit.
  noBooksSundryDebtors: 20_000,
  noBooksSundryCreditors: 15_000,
  noBooksStockInTrade: 100_000,
  noBooksCashBalance: 5_000,
};

const ADA44 = {
  applicable: true,
  section: '44ADA' as const,
  turnover: 5_000_000,
  cashShare: 500_000,
  profit: 2_500_000,
  businessName: 'Acme Software',
  businessNatureCode: '14001',
  noBooksSundryDebtors: 10_000,
  noBooksSundryCreditors: 5_000,
  noBooksStockInTrade: 0,
  noBooksCashBalance: 50_000,
};

// P3.1 profile (rupees): turnover 80,00,000, cash 5,00,000, profit 8,00,000.
const P31_AD = {
  applicable: true,
  section: '44AD' as const,
  turnover: 800_000_000,
  cashShare: 50_000_000,
  profit: 80_000_000,
  businessName: 'Rao Traders',
  businessNatureCode: '09023',
  noBooksSundryDebtors: 100_000,
  noBooksSundryCreditors: 50_000,
  noBooksStockInTrade: 200_000,
  noBooksCashBalance: 25_000,
};

// P3.2 profile (rupees): turnover 40,00,000, cash 0, profit 20,00,000.
const P32_ADA = {
  applicable: true,
  section: '44ADA' as const,
  turnover: 400_000_000,
  cashShare: 0,
  profit: 200_000_000,
  businessName: 'Joshi Design Studio',
  businessNatureCode: '16013',
  noBooksSundryDebtors: 0,
  noBooksSundryCreditors: 0,
  noBooksStockInTrade: 0,
  noBooksCashBalance: 40_000,
};

const expectBpChain = (form: Record<string, any>, rupees: number, section: '44AD' | '44ADA'): void => {
  const bp = form.ITR3ScheduleBP.BusinessIncOthThanSpec;
  expect(bp.ProfBfrTaxPL).toBe(rupees);
  expect(bp.ProfitLossInclRefrdSec.ProfitLossUs44AD).toBe(section === '44AD' ? rupees : 0);
  expect(bp.ProfitLossInclRefrdSec.ProfitLossUs44ADA).toBe(section === '44ADA' ? rupees : 0);
  expect(bp.DeemedProfitBusUs.Section44AD).toBe(section === '44AD' ? rupees : 0);
  expect(bp.DeemedProfitBusUs.Section44ADA).toBe(section === '44ADA' ? rupees : 0);
  expect(bp.DeemedProfitBusUs.TotDeemedProfitBusUs).toBe(rupees);
  expect(bp.NetPLAftAdjBusOthThanSpec).toBe(rupees);
  expect(bp.IncomeOtherThanRule).toBe(rupees);
  expect(form.ITR3ScheduleBP.IncChrgUnHdProftGain).toBe(rupees);
};

const identityFrag = (): IdentityFrag => ({
  pan: 'ABCPE1234F',
  name: { first: 'RAVI', middle: 'K', last: 'SHARMA' },
  dob: '1990-01-15',
  mobile: '9876543210',
  email: 'ravi@example.com',
  address: {
    residenceNo: '12',
    localityOrArea: 'KOTHRUD',
    cityOrTownOrDistrict: 'PUNE',
    stateCode: '27',
    countryCode: '91',
    pinCode: '411038',
  },
  banks: [{
    bankName: 'HDFC BANK',
    accountNumber: '1234567890',
    ifsc: 'HDFC0001234',
    accountType: 'SB',
    useForRefund: true,
  }],
});

const salarySummary = (): Form16Summary => ({
  employerName: 'ACME LTD',
  employerTan: 'HYDD01619C',
  pan: 'ABCPE1234F',
  fy: '2025-26',
  grossSalary: 120_000_000,
  salary17_1: 120_000_000,
  basicSalary: 120_000_000,
  perquisites17_2: 0,
  profits17_3: 0,
  exemptTotal: 0,
  exemptRetirement: 0,
  stdDedCalculated: 5_000_000,
  deductionsOld: {},
  salaryByQuarter: [],
  warnings: [],
  tds: 5_000_000,
  employerAddress: {
    addrDetail: 'ACME HOUSE',
    cityOrTownOrDistrict: 'HYDERABAD',
    stateCode: '36',
  },
  natureOfEmployment: 'PE',
});

const cgRow = {
  symbol: 'INFY',
  segment: 'EQ_DELIVERY' as const,
  qty: '10',
  buy_value: '100000.00',
  sell_value: '150000.00',
  brokerage: '0.00',
  taxes: '0.00',
  pnl: '50000.00',
  isin: 'INE009A01021',
  // Short-term sale (Jan→Sep 2025) blocks ITR-4, so the gate selects ITR-3.
  buyDate: '2025-01-01',
  sellDate: '2025-09-10',
};

describe('businessPresumptive.map — ITR-4', () => {
  it('fills the 44AD block and leaves 44ADA/44AE at their skeleton defaults', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    const result = registry.apply('businessPresumptive', 'ITR-4', income(AD44), form, { regime: 'new' });

    expect(form.ScheduleBP.PersumptiveInc44AD).toMatchObject({
      GrsTotalTrnOver: toRupees(30_000_000),
      GrsTrnOverBank: toRupees(29_000_000),
      GrsTotalTrnOverInCash: toRupees(1_000_000),
      GrsTrnOverAnyOthMode: 0,
      PersumptiveInc44AD6Per: toRupees(1_740_000),
      PersumptiveInc44AD8Per: toRupees(80_000),
      TotPersumptiveInc44AD: toRupees(1_820_000),
    });
    expect(form.ScheduleBP.PersumptiveInc44ADA).toEqual(fresh.ScheduleBP.PersumptiveInc44ADA);
    expect(form.ScheduleBP.PersumptiveInc44AE).toEqual(fresh.ScheduleBP.PersumptiveInc44AE);
    expect(form.ScheduleBP.GoodsDtlsUs44AE).toEqual([]);
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 1_820_000 });
    expect(result.leftovers.some((entry) => /bank receipts/i.test(entry))).toBe(true);
    expect(result.leftovers.some((entry) => /business name/i.test(entry))).toBe(false);
    expect(form.ScheduleBP.NatOfBus44AD).toEqual([
      { NameOfBusiness: 'Acme Traders', CodeAD: '09022' },
    ]);
  });

  it('fills the 44ADA block and leaves 44AD untouched', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    registry.apply('businessPresumptive', 'ITR-4', income(ADA44), form, { regime: 'new' });

    expect(form.ScheduleBP.PersumptiveInc44ADA).toMatchObject({
      GrsReceipt: toRupees(5_000_000),
      GrsTrnOverBank44ADA: toRupees(4_500_000),
      GrsTotalTrnOverInCash44ADA: toRupees(500_000),
      GrsTrnOverAnyOthMode44ADA: 0,
      TotPersumptiveInc44ADA: toRupees(2_500_000),
    });
    expect(form.ScheduleBP.PersumptiveInc44AD).toEqual(fresh.ScheduleBP.PersumptiveInc44AD);
  });
});

describe('businessPresumptive.map — ITR-3', () => {
  it('fills the 44AD columns in PARTA_PL and the Schedule BP set-off block', () => {
    const form = formRoot('ITR-3');
    const fresh = formRoot('ITR-3');
    const result = registry.apply('businessPresumptive', 'ITR-3', income(AD44), form, { regime: 'new' });

    expect(form.PARTA_PL.PersumptiveInc44AD).toMatchObject({
      GrsTrnOverOrReceipt: toRupees(30_000_000),
      GrsTrnOverBank: toRupees(29_000_000),
      GrsTotalTrnOverInCash: toRupees(1_000_000),
      GrsTrnOverAnyOthMode: 0,
      PersumptiveInc44AD6Per: toRupees(1_740_000),
      PersumptiveInc44AD8Per: toRupees(80_000),
      TotPersumptiveInc44AD: toRupees(1_820_000),
    });
    expect(form.ITR3ScheduleBP.BusSetoffCurrYr).toMatchObject({
      LossSetOffOnBusLoss: 0,
      TotLossSetOffOnBus: 0,
      LossRemainSetOffOnBus: 0,
    });
    expect(form.ITR3ScheduleBP.BusSetoffCurrYr.SpeculativeInc)
      .toEqual(fresh.ITR3ScheduleBP.BusSetoffCurrYr.SpeculativeInc);
    expect(form.PARTA_PL.PersumptiveInc44ADA).toEqual(fresh.PARTA_PL.PersumptiveInc44ADA);
    expect(form.PARTA_PL.NatOfBus44AE).toEqual([]);
    expect(form.PARTA_PL.GoodsDtlsUs44AE).toEqual([]);
    expect(form.PARTA_PL.TotalNumOfMonths).toBe(0);
    expect(form.PARTA_PL.TotalPrsumptvIncUs44E).toBe(0);
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 1_820_000 });
    expect(form.PARTA_PL.NatOfBus44AD).toEqual([
      { NameOfBusiness: 'Acme Traders', CodeAD: '09022' },
    ]);
    expect(form.PartA_GEN2.NatOfBus.NatureOfBusiness).toEqual([
      { Code: '09022', TradeName1: 'Acme Traders' },
    ]);
  });

  it('fills the 44ADA columns in PARTA_PL and leaves 44AD untouched', () => {
    const form = formRoot('ITR-3');
    const fresh = formRoot('ITR-3');
    registry.apply('businessPresumptive', 'ITR-3', income(ADA44), form, { regime: 'new' });

    expect(form.PARTA_PL.PersumptiveInc44ADA).toMatchObject({
      GrsReceipt: toRupees(5_000_000),
      GrsTrnOverBank44ADA: toRupees(4_500_000),
      GrsTotalTrnOverInCash44ADA: toRupees(500_000),
      GrsTrnOverAnyOthMode44ADA: 0,
      TotPersumptiveInc44ADA: toRupees(2_500_000),
    });
    expect(form.PARTA_PL.PersumptiveInc44AD).toEqual(fresh.PARTA_PL.PersumptiveInc44AD);
  });

  it('writes the no-accounts balance sheet from the four hand-typed figures', () => {
    const form = formRoot('ITR-3');
    registry.apply('businessPresumptive', 'ITR-3', income(AD44), form, { regime: 'new' });

    expect(form.PARTA_BS.NoBooksOfAccBS).toEqual({
      TotSundryDbtAmt: toRupees(20_000),
      TotSundryCrdAmt: toRupees(15_000),
      TotStkInTradAmt: toRupees(100_000),
      CashBalAmt: toRupees(5_000),
    });
  });

  it('keeps a typed zero and refuses a blank no-accounts figure', () => {
    const form = formRoot('ITR-3');
    registry.apply(
      'businessPresumptive', 'ITR-3',
      income({ ...AD44, noBooksCashBalance: 0 }), form, { regime: 'new' },
    );
    expect(form.PARTA_BS.NoBooksOfAccBS.CashBalAmt).toBe(0);
    expect(form.PARTA_BS.NoBooksOfAccBS.TotStkInTradAmt).toBe(toRupees(100_000));

    const blank = { ...AD44, noBooksStockInTrade: undefined };
    expect(() =>
      registry.apply('businessPresumptive', 'ITR-3', income(blank), formRoot('ITR-3'), { regime: 'new' }),
    ).toThrow(/stock in trade/i);
    expect(() =>
      registry.apply('businessPresumptive', 'ITR-3', income(blank), formRoot('ITR-3'), { regime: 'new' }),
    ).toThrow(/balance sheet/i);
  });

  it('declares PARTA_BS in its ITR-3 schemaRef permit', () => {
    expect(businessPresumptive.schemaRef['ITR-3']).toContain('PARTA_BS');
  });
});

describe('businessPresumptive.map — refusals and defaults', () => {
  it('leaves the schedules untouched and reports a missing section', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-4',
      income({ applicable: true, turnover: 1_000_000, profit: 80_000, cashShare: 0 }),
      form,
      { regime: 'new' },
    );

    expect(form.ScheduleBP).toEqual(fresh.ScheduleBP);
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 0 });
    expect(result.leftovers.some((entry) => /section/i.test(entry))).toBe(true);
  });

  it('assigns the remainder above the minimums to the 6% component', () => {
    const form = formRoot('ITR-4');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-4',
      income({ ...AD44, profit: 2_000_000 }),
      form,
      { regime: 'new' },
    );

    // ₹800 cash minimum stays; the declared ₹20,000 remainder goes to 6%.
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD8Per).toBe(800);
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD6Per).toBe(19_200);
    expect(form.ScheduleBP.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(20_000);
    expect(result.leftovers.some((entry) => /split/i.test(entry))).toBe(false);
  });

  it('leaves the 6%/8% columns unwritten when the shades are not whole rupees', () => {
    const form = formRoot('ITR-4');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-4',
      income({ ...AD44, turnover: 101_525, cashShare: 625, profit: 6_104 }),
      form,
      { regime: 'new' },
    );

    expect(form.ScheduleBP.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(toRupees(6_104));
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD6Per).toBe(0);
    expect(form.ScheduleBP.PersumptiveInc44AD.PersumptiveInc44AD8Per).toBe(0);
    expect(result.leftovers.some((entry) => /6%|8%|split/i.test(entry))).toBe(true);
  });

  it('refuses a turnover above the form maximum', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, turnover: 3_000_000_100, cashShare: 0, profit: 240_000_000 }),
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/3,00,00,000/);
  });

  it('drops the 44AD cap to ₹2Cr when cash receipts exceed 5%', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, turnover: 2_500_000_000, cashShare: 300_000_000, profit: 200_000_000 }),
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/2,00,00,000/);
  });

  it('applies the ₹50L 44ADA cap when cash receipts exceed 5%', () => {
    // ₹60L turnover with 10% cash is outside 44ADA; the gate sends it to
    // ITR-3, and the plugin must not then write a ₹75L-capped claim.
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-3',
        income({
          applicable: true,
          section: '44ADA',
          turnover: 600_000_000,
          cashShare: 60_000_000,
          profit: 300_000_000,
        }),
        formRoot('ITR-3'),
        { regime: 'new' },
      ),
    ).toThrow(/50,00,000/);
  });

  it('keeps the ₹75L 44ADA cap when cash receipts are within 5%', () => {
    const form = formRoot('ITR-3');
    registry.apply(
      'businessPresumptive',
      'ITR-3',
      income({
        applicable: true,
        section: '44ADA',
        turnover: 600_000_000,
        cashShare: 0,
        profit: 300_000_000,
        noBooksSundryDebtors: 0,
        noBooksSundryCreditors: 0,
        noBooksStockInTrade: 0,
        noBooksCashBalance: 0,
      }),
      form,
      { regime: 'new' },
    );
    expect(form.PARTA_PL.PersumptiveInc44ADA.GrsReceipt).toBe(6_000_000);
  });

  it('refuses a 44ADA claim below the 50% profit floor', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-3',
        income({
          applicable: true,
          section: '44ADA',
          turnover: 600_000_000,
          cashShare: 0,
          profit: 100_000_000, // ₹10,00,000 = 16.7%
        }),
        formRoot('ITR-3'),
        { regime: 'new' },
      ),
    ).toThrow(/below 50%/i);
  });

  it('refuses a 44AD claim below the 6%/8% profit floor', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, profit: 1_000_000 }), // floor is ₹18,20,000
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/statutory floor/i);
  });

  it('refuses cash receipts above the turnover', () => {
    expect(() =>
      registry.apply(
        'businessPresumptive',
        'ITR-4',
        income({ ...AD44, turnover: 1_000_000, cashShare: 1_000_001 }),
        formRoot('ITR-4'),
        { regime: 'new' },
      ),
    ).toThrow(/cash receipts/i);
  });

  it('refuses profit above turnover with a typed error naming both amounts', () => {
    const refuse = (income44: Partial<PresumptiveIncome>): EngineError | undefined => {
      try {
        registry.apply('businessPresumptive', 'ITR-3', income(income44), formRoot('ITR-3'), { regime: 'new' });
      } catch (error) {
        return error as EngineError;
      }
      return undefined;
    };

    // 44AD: ₹10,000 received, ₹11,000 declared profit.
    const ad = refuse({ ...AD44, turnover: 1_000_000, cashShare: 0, profit: 1_100_000 });
    expect(ad).toBeInstanceOf(EngineError);
    expect(ad?.code).toBe('PRESUMPTIVE_PROFIT_OVER_TURNOVER');
    expect(ad?.message).toMatch(/11,000|11000/);
    expect(ad?.message).toMatch(/10,000|10000/);
    // Equal is allowed.
    expect(refuse({ ...AD44, turnover: 1_000_000, cashShare: 0, profit: 1_000_000 })).toBeUndefined();
    // One paise above is refused.
    expect(refuse({ ...AD44, turnover: 1_000_000, cashShare: 0, profit: 1_000_001 })?.code)
      .toBe('PRESUMPTIVE_PROFIT_OVER_TURNOVER');

    // 44ADA: the same maximum applies.
    const ada = refuse({ ...ADA44, turnover: 1_000_000, cashShare: 0, profit: 1_100_000 });
    expect(ada).toBeInstanceOf(EngineError);
    expect(ada?.code).toBe('PRESUMPTIVE_PROFIT_OVER_TURNOVER');
    expect(refuse({ ...ADA44, turnover: 1_000_000, cashShare: 0, profit: 1_000_000 })).toBeUndefined();
    expect(refuse({ ...ADA44, turnover: 1_000_000, cashShare: 0, profit: 1_000_001 })?.code)
      .toBe('PRESUMPTIVE_PROFIT_OVER_TURNOVER');
  });

  it('does nothing when presumptive income is absent', () => {
    const form = formRoot('ITR-4');
    const fresh = formRoot('ITR-4');
    const result = registry.apply('businessPresumptive', 'ITR-4', income(), form, { regime: 'new' });
    expect(form.ScheduleBP).toEqual(fresh.ScheduleBP);
    expect(result.leftovers).toEqual([]);
  });
});

describe('businessPresumptive.map — P3.1-07 P&L and Schedule BP chain (ITR-3)', () => {
  it('P3.1-style 44AD: 760000 + 40000 = 800000, and the BP chain agrees once', () => {
    const form = formRoot('ITR-3');
    const result = registry.apply('businessPresumptive', 'ITR-3', income(P31_AD), form, { regime: 'new' });
    const pl = form.PARTA_PL.PersumptiveInc44AD;

    expect(pl.PersumptiveInc44AD6Per).toBe(760_000);
    expect(pl.PersumptiveInc44AD8Per).toBe(40_000);
    expect(pl.TotPersumptiveInc44AD).toBe(800_000);
    expect(pl.PersumptiveInc44AD6Per + pl.PersumptiveInc44AD8Per).toBe(pl.TotPersumptiveInc44AD);
    expectBpChain(form, 800_000, '44AD');
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 80_000_000 });
    expect(result.leftovers.some((entry) => /split/i.test(entry))).toBe(false);
  });

  it('writes no BP chain when the 44AD split cannot be written in whole rupees (ITR-3)', () => {
    const form = formRoot('ITR-3');
    const result = registry.apply(
      'businessPresumptive',
      'ITR-3',
      income({
        applicable: true,
        section: '44AD',
        turnover: 101_525,
        cashShare: 625,
        profit: 6_104,
        businessName: 'Rao Traders',
        businessNatureCode: '09023',
        noBooksSundryDebtors: 1_000,
        noBooksSundryCreditors: 500,
        noBooksStockInTrade: 2_000,
        noBooksCashBalance: 250,
      }),
      form,
      { regime: 'new' },
    );

    expect(form.PARTA_PL.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(toRupees(6_104));
    expect(form.PARTA_PL.PersumptiveInc44AD.PersumptiveInc44AD6Per).toBe(0);
    expect(form.PARTA_PL.PersumptiveInc44AD.PersumptiveInc44AD8Per).toBe(0);
    expectBpChain(form, 0, '44AD');
    expect(result.leftovers.some((entry) => /split/i.test(entry))).toBe(true);
  });

  it('P3.2-style 44ADA: BP Section44ADA and the chargeable total equal the declared profit', () => {
    const form = formRoot('ITR-3');
    const result = registry.apply('businessPresumptive', 'ITR-3', income(P32_ADA), form, { regime: 'new' });

    expect(form.PARTA_PL.PersumptiveInc44ADA.TotPersumptiveInc44ADA).toBe(2_000_000);
    expectBpChain(form, 2_000_000, '44ADA');
    expect(result.sectionTotals).toEqual({ head: 'businessPresumptive', grossThisSection: 200_000_000 });
  });
});

describe('businessPresumptive — real pipeline (compilePipeline)', () => {
  it('P3.1-style 44AD on ITR-3: BP totals agree with P&L and Part B-TI, counted once', async () => {
    const result = await compilePipeline({
      form16: [salarySummary()],
      brokerRows: [cgRow],
      manual: { presumptive: P31_AD },
      manualIdentity: identityFrag(),
      verification: { fatherName: 'K SHARMA', capacity: 'S', place: 'PUNE' },
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'N' },
      today: '2026-07-01',
    }, ALL_PLUGINS);

    expect(result.forms.old.form).toBe('ITR-3');
    const itr3 = (result.forms.old.json as any).ITR.ITR3;
    const pl = itr3.PARTA_PL.PersumptiveInc44AD;
    expect(pl.PersumptiveInc44AD6Per).toBe(760_000);
    expect(pl.PersumptiveInc44AD8Per).toBe(40_000);
    expect(pl.TotPersumptiveInc44AD).toBe(800_000);
    expectBpChain(itr3, 800_000, '44AD');
    expect(itr3['PartB-TI'].ProfBusGain.TotProfBusGain).toBe(800_000);
    expect(itr3['PartB-TI'].ProfBusGain.ProfGainNoSpecBus).toBe(800_000);
    expect(itr3.ITR3ScheduleBP.IncChrgUnHdProftGain)
      .toBe(itr3['PartB-TI'].ProfBusGain.TotProfBusGain);
  });

  it('P3.2-style 44ADA on ITR-3: BP totals agree with P&L and Part B-TI, counted once', async () => {
    const result = await compilePipeline({
      form16: [salarySummary()],
      brokerRows: [cgRow],
      manual: { presumptive: P32_ADA },
      manualIdentity: identityFrag(),
      verification: { fatherName: 'K SHARMA', capacity: 'S', place: 'PUNE' },
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'Y' },
      today: '2026-07-01',
    }, ALL_PLUGINS);

    expect(result.forms.old.form).toBe('ITR-3');
    const itr3 = (result.forms.old.json as any).ITR.ITR3;
    expect(itr3.PARTA_PL.PersumptiveInc44ADA.TotPersumptiveInc44ADA).toBe(2_000_000);
    expectBpChain(itr3, 2_000_000, '44ADA');
    expect(itr3['PartB-TI'].ProfBusGain.TotProfBusGain).toBe(2_000_000);
    expect(itr3.ITR3ScheduleBP.IncChrgUnHdProftGain)
      .toBe(itr3['PartB-TI'].ProfBusGain.TotProfBusGain);
  });

  const compileP31 = (presumptive: PresumptiveIncome) =>
    compilePipeline({
      form16: [salarySummary()],
      brokerRows: [cgRow],
      manual: { presumptive },
      manualIdentity: identityFrag(),
      verification: { fatherName: 'K SHARMA', capacity: 'S', place: 'PUNE' },
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'N' },
      today: '2026-07-01',
    }, ALL_PLUGINS);

  it('keeps a typed zero in the compiled no-accounts balance sheet (D45)', async () => {
    const result = await compileP31({ ...P31_AD, noBooksStockInTrade: 0 });

    expect(result.forms.old.form).toBe('ITR-3');
    const itr3 = (result.forms.old.json as any).ITR.ITR3;
    expect(itr3.PARTA_BS.NoBooksOfAccBS).toEqual({
      TotSundryDbtAmt: 1_000,
      TotSundryCrdAmt: 500,
      TotStkInTradAmt: 0,
      CashBalAmt: 250,
    });
  });

  it('keeps the no-accounts block when every figure is a typed zero', async () => {
    const result = await compileP31({
      ...P31_AD,
      noBooksSundryDebtors: 0,
      noBooksSundryCreditors: 0,
      noBooksStockInTrade: 0,
      noBooksCashBalance: 0,
    });

    const itr3 = (result.forms.old.json as any).ITR.ITR3;
    expect(itr3.PARTA_BS.NoBooksOfAccBS).toEqual({
      TotSundryDbtAmt: 0,
      TotSundryCrdAmt: 0,
      TotStkInTradAmt: 0,
      CashBalAmt: 0,
    });
  });
});
