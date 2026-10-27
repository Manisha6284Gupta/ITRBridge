// Task 16: capGains plugin. ITR-1/4 write the aggregate LTCG112A node;
// ITR-2/3 write ISIN-wise Schedule 112A plus Schedule CG (111A/112). Tax
// math stays in Task 6; this test pins the form-facing totals and rows.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { BrokerRow, Fragments, NormalizedIncome } from '../../../src/modules/types';
import { capGains } from '../../../src/sections/capGains';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));

const row = (overrides: Partial<BrokerRow> = {}): BrokerRow => ({
  symbol: 'INFY',
  segment: 'EQ_DELIVERY',
  qty: '10',
  buy_value: '10000.00',
  sell_value: '15000.00',
  brokerage: '10.00',
  taxes: '5.00',
  pnl: '4985.00',
  isin: 'INE009A01021',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
  ...overrides,
});

const st = row({
  symbol: 'TCS',
  isin: 'INE467B01029',
  buy_value: '4000.00',
  sell_value: '5000.00',
  buyDate: '2025-01-01',
  sellDate: '2025-06-01',
  brokerage: '5.00',
  taxes: '5.00',
});
const lt1 = row({ qty: '10', buy_value: '10000.00', sell_value: '15000.00' });
const lt2 = row({ qty: '10', buy_value: '18000.00', sell_value: '20000.00', brokerage: '15.00', taxes: '5.00' });
const other = row({
  symbol: 'UNLISTED',
  segment: 'OTHER',
  assetClass: 'UNLISTED_SHARES',
  isin: undefined,
  buy_value: '25000.00',
  sell_value: '30000.00',
  buyDate: '2024-01-01',
  sellDate: '2026-03-20',
  brokerage: '20.00',
  taxes: '10.00',
});

const zero = (specialPlus = { stcg111a: 0, ltcg112a: 0, ltcg112: 0 }): NormalizedIncome =>
  assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus,
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const withRows = (
  rows: BrokerRow[],
  specialPlus = { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
): NormalizedIncome & { fragments: Fragments } => ({
  ...zero(specialPlus),
  fragments: { broker: rows },
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([capGains]);

describe('capGains.map — ITR-1/4 aggregate', () => {
  it('writes sale, cost+expenses and the 112A gain aggregate', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const income = withRows([lt1, lt2], { stcg111a: 0, ltcg112a: 697_500, ltcg112: 0 });
    const result = registry.apply('capGains', 'ITR-1', income, form, { regime: 'old' });

    expect(result.leftovers.join(' ')).toMatch(/expense|cost/i);
    expect(result.sectionTotals).toEqual({
      head: 'capGains',
      grossThisSection: 697_500,
      buckets: { stcg111a: 0, ltcg112a: 697_500, ltcg112: 0 },
    });
    expect(form.LTCG112A).toEqual({
      TotSaleCnsdrn: toRupees(3_500_000),
      TotCstAcqisn: toRupees(2_802_500),
      LongCap112A: toRupees(697_500),
    });
  });

  it('derives the ITR-1 aggregate balance from its written rupee components', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'capGains',
      'ITR-1',
      withRows(
        [{ ...lt1, buy_value: '0.50', sell_value: '100.49', brokerage: '0.00', taxes: '0.00' }],
        { stcg111a: 0, ltcg112a: 9_999, ltcg112: 0 },
      ),
      form,
      { regime: 'old' },
    );
    expect(form.LTCG112A.TotSaleCnsdrn).toBe(100);
    expect(form.LTCG112A.TotCstAcqisn).toBe(1);
    expect(form.LTCG112A.LongCap112A).toBe(99);
  });

  it('uses the same aggregate on ITR-4', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply(
      'capGains',
      'ITR-4',
      withRows([lt1], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
      form,
      { regime: 'new' },
    );
    expect(form.LTCG112A.LongCap112A).toBe(toRupees(499_000));
  });

  it('refuses a pre-2018 112A row in the ITR-1/4 aggregate path', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    expect(() =>
      registry.apply(
        'capGains',
        'ITR-1',
        withRows([{ ...lt1, buyDate: '2017-01-01' }], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/31|grandfather|FMV|acquisition/i);
  });

  it('refuses a 112A aggregate above the ₹1.25L ITR-1/4 form limit', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    expect(() =>
      registry.apply(
        'capGains',
        'ITR-1',
        withRows(
          [{ ...lt1, sell_value: '135016.00' }],
          { stcg111a: 0, ltcg112a: 12_500_600, ltcg112: 0 },
        ),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/1,25,000|125000|limit/i);
  });
});

describe('capGains.map — ITR-2/3 schedules', () => {
  it('writes 111A, 112A and 112 rows plus Table F quarter buckets', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const income = withRows([st, lt1, lt2, other], {
      stcg111a: 99_500,
      ltcg112a: 697_500,
      ltcg112: 498_000,
    });
    const result = registry.apply('capGains', 'ITR-2', income, form, { regime: 'old' });

    expect(result.leftovers.join(' ')).toMatch(/taxes|brokerage|STT/i);
    expect(result.sectionTotals).toEqual({
      head: 'capGains',
      grossThisSection: 1_295_000,
      tableF: { stcg20: 0, ltcg12_5: 0 },
      buckets: { stcg111a: 99_500, ltcg112a: 697_500, ltcg112: 498_000 },
    });

    const cg = form.ScheduleCGFor23;
    expect(cg.ShortTermCapGainFor23.EquityMFonSTT).toEqual([
      {
        MFSectionCode: '1A',
        EquityMFonSTTDtls: {
          FullConsideration: toRupees(500_000),
          DeductSec48: {
            AquisitCost: toRupees(400_000),
            ImproveCost: 0,
            ExpOnTrans: toRupees(500),
            TotalDedn: toRupees(400_500),
          },
          BalanceCG: toRupees(99_500),
          LossSec94of7Or94of8: 0,
          CapgainonAssets: toRupees(99_500),
        },
      },
    ]);
    expect(cg.ShortTermCapGainFor23.TotalSTCG).toBe(toRupees(99_500));
    expect(cg.LongTermCapGain23.SaleOfEquityShareUs112A).toEqual({
      BalanceCG: toRupees(697_500),
      DeductionUs54F: 0,
      CapgainonAssets: toRupees(697_500),
    });
    expect(cg.LongTermCapGain23.Proviso112Applicable).toEqual([]);
    expect(cg.LongTermCapGain23.SaleofAssetNADtls.SaleofAssetNA).toMatchObject({
      FullValueConsdRecvUnqshr: 0,
      FairMrktValueUnqshr: 0,
      FullValueConsdSec50CA: 0,
      FullValueConsdOthUnqshr: 0,
      FullConsideration: toRupees(3_000_000),
      BalanceCG: toRupees(498_000),
      CapgainonAssets: toRupees(498_000),
    });
    expect(cg.LongTermCapGain23.TotalLTCG).toBe(toRupees(1_195_500));
    expect(cg.SumOfCGIncm).toBe(toRupees(1_295_000));
    expect(cg.TotScheduleCGFor23).toBe(toRupees(1_295_000));
    expect(cg.IncmFromVDATrnsf).toBe(0);

    expect(cg.AccruOrRecOfCG.ShortTermUnder20Per.DateRange.Upto15Of6).toBe(toRupees(99_500));
    expect(cg.AccruOrRecOfCG.LongTermUnder12_5Per.DateRange.Upto15Of9).toBe(toRupees(697_500));
    expect(cg.AccruOrRecOfCG.LongTermUnder12_5Per.DateRange.Up16Of3To31Of3).toBe(toRupees(498_000));

    const s112a = form.Schedule112A;
    expect(s112a.Schedule112ADtls).toHaveLength(1);
    expect(s112a.Schedule112ADtls[0]).toMatchObject({
      ShareOnOrBefore: 'AE',
      ISINCode: 'INE009A01021',
      ShareUnitName: 'INFY',
      NumSharesUnits: 20,
      SalePricePerShareUnit: 1_750,
      TotSaleValue: toRupees(3_500_000),
      CostAcqWithoutIndx: toRupees(2_800_000),
      AcquisitionCost: 28_000,
      LTCGBeforelowerB1B2: 0,
      FairMktValuePerShareunit: 0,
      TotFairMktValueCapAst: 0,
      ExpExclCnctTransfer: 25,
      TotalDeductions: toRupees(2_802_500),
      Balance: toRupees(697_500),
    });
    expect(s112a.SaleValue112A).toBe(toRupees(3_500_000));
    expect(s112a.CostAcqWithoutIndx112A).toBe(toRupees(2_800_000));
    expect(s112a.AcquisitionCost112A).toBe(toRupees(2_800_000));
    expect(s112a.LTCGBeforelowerB1B2112A).toBe(0);
    expect(s112a.FairMktValueCapAst112A).toBe(0);
    expect(s112a.ExpExclCnctTransfer112A).toBe(toRupees(2_500));
    expect(s112a.Deductions112A).toBe(0);
    expect(s112a.Balance112A).toBe(toRupees(697_500));
    expect(s112a.TotalBalance112A).toBe(toRupees(697_500));

    expect(form.ScheduleVDA.ScheduleVDADtls).toEqual([]);
  });

  it('writes the official 112A grandfathering columns for a pre-2018 row', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'capGains',
      'ITR-2',
      withRows(
        [{ ...lt1, qty: '1', buyDate: '2017-01-01', buy_value: '100.00', sell_value: '200.00', fmv31Jan2018: '150.00' }],
        { stcg111a: 0, ltcg112a: 4_000, ltcg112: 0 },
      ),
      form,
      { regime: 'old' },
    );
    // Official columns: 7 CostAcqWithoutIndx = higher of (8 AcquisitionCost, 9 lower of 6 & 11);
    // 8 = actual cost; 9 = lower of sale (₹200) and total FMV (₹150); 13 = 7 + 12; 14 = 6 − 13.
    expect(form.Schedule112A.Schedule112ADtls[0]).toMatchObject({
      ShareOnOrBefore: 'BE',
      TotSaleValue: 200,
      CostAcqWithoutIndx: 150,
      AcquisitionCost: 100,
      LTCGBeforelowerB1B2: 150,
      FairMktValuePerShareunit: 150,
      TotFairMktValueCapAst: 150,
      ExpExclCnctTransfer: 10,
      TotalDeductions: 160,
      Balance: 40,
    });
    const s112a = form.Schedule112A;
    expect(s112a.CostAcqWithoutIndx112A).toBe(150);
    expect(s112a.AcquisitionCost112A).toBe(100);
    expect(s112a.LTCGBeforelowerB1B2112A).toBe(150);
    expect(s112a.FairMktValueCapAst112A).toBe(150);
    expect(s112a.Balance112A).toBe(40);
  });

  it('splits the same ISIN bought before and after 31-Jan-2018 into BE and AE rows', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const be = {
      ...lt1, qty: '1', buyDate: '2017-01-01', buy_value: '100.00', sell_value: '200.00', fmv31Jan2018: '150.00',
    };
    const ae = { ...lt1, qty: '1', buyDate: '2020-01-01', buy_value: '100.00', sell_value: '200.00' };
    registry.apply(
      'capGains',
      'ITR-2',
      withRows([be, ae], { stcg111a: 0, ltcg112a: 13_000, ltcg112: 0 }),
      form,
      { regime: 'old' },
    );
    const details = form.Schedule112A.Schedule112ADtls;
    expect(details).toHaveLength(2);
    expect(details.map((row: any) => row.ShareOnOrBefore)).toEqual(['BE', 'AE']);
    expect(details[1]).toMatchObject({
      CostAcqWithoutIndx: 100,
      AcquisitionCost: 100,
      LTCGBeforelowerB1B2: 0,
      TotFairMktValueCapAst: 0,
    });
  });

  it('carries a four-decimal 31-Jan-2018 FMV into the 112A total without rounding the unit price', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const fmvRow = {
      ...lt1,
      qty: '10000',
      buyDate: '2017-01-01',
      buy_value: '500000.00',
      sell_value: '2000000.00',
      brokerage: '0.00',
      taxes: '0.00',
      fmv31Jan2018: '123.4567',
    };
    registry.apply(
      'capGains',
      'ITR-2',
      withRows([fmvRow], { stcg111a: 0, ltcg112a: 76_543_300, ltcg112: 0 }),
      form,
      { regime: 'old' },
    );
    expect(form.Schedule112A.Schedule112ADtls[0]).toMatchObject({
      FairMktValuePerShareunit: 123.4567,
      TotFairMktValueCapAst: 1_234_567,
      CostAcqWithoutIndx: 1_234_567,
      AcquisitionCost: 5_00_000,
    });
    expect(form.Schedule112A.FairMktValueCapAst112A).toBe(1_234_567);
  });

  it('derives Schedule 112A totals from the written rupee rows', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const a = row({
      symbol: 'A', isin: 'INE000A01001', qty: '1',
      buy_value: '0.00', sell_value: '100.50', brokerage: '0.00', taxes: '0.00',
    });
    const b = row({
      symbol: 'B', isin: 'INE000B01002', qty: '1',
      buy_value: '0.00', sell_value: '100.50', brokerage: '0.00', taxes: '0.00',
    });
    const result = registry.apply(
      'capGains', 'ITR-2',
      withRows([a, b], { stcg111a: 0, ltcg112a: 20_100, ltcg112: 0 }),
      form, { regime: 'old' },
    );
    expect(form.Schedule112A.Schedule112ADtls.map((d: any) => d.Balance)).toEqual([101, 101]);
    expect(form.Schedule112A.Balance112A).toBe(202);
    expect(form.ScheduleCGFor23.LongTermCapGain23.TotalLTCG).toBe(202);
    expect(result.sectionTotals.grossThisSection).toBe(20_200);
  });

  it('accepts a fractional 112A quantity up to four decimals', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'capGains',
      'ITR-2',
      withRows([{ ...lt1, qty: '10.5' }], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
      form,
      { regime: 'old' },
    );
    expect(form.Schedule112A.Schedule112ADtls[0].NumSharesUnits).toBe(10.5);
  });

  it('derives Table F from BFLA set-off instead of gross CG', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'capGains',
      'ITR-2',
      withRows([st], { stcg111a: 99_500, ltcg112a: 0, ltcg112: 0 }),
      form,
      {
        regime: 'old',
        loss: { cylaBuckets: [], bfla: [{ head: 'STCG20Per', amount: 50_000 }], cfl: [] },
      },
    );
    expect(form.ScheduleCGFor23.AccruOrRecOfCG.ShortTermUnder20Per.DateRange.Upto15Of6).toBe(495);
    expect(form.ScheduleCGFor23.ShortTermCapGainFor23.TotalSTCG).toBe(995);
  });

  it('reduces Table F by the current-year HP loss set off against capital gains', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'capGains',
      'ITR-2',
      withRows([st], { stcg111a: 99_500, ltcg112a: 0, ltcg112: 0 }),
      form,
      {
        regime: 'old',
        engine: {
          hpCurLossSetOff: { old: 30_000, new: 0 },
          hpCurLossSetOffByHead: {
            old: { salary: 0, business: 0, stcgSlab: 0, otherSources: 0, stcg111a: 30_000, ltcg112a: 0, ltcg112: 0 },
            new: { salary: 0, business: 0, stcgSlab: 0, otherSources: 0, stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
          },
        },
      },
    );
    expect(form.ScheduleCGFor23.AccruOrRecOfCG.ShortTermUnder20Per.DateRange.Upto15Of6).toBe(695);
  });

  it('keeps Table F quarter totals on the same rupee grid as the schedule total', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const a = row({
      symbol: 'A', isin: 'INE000A01001', qty: '1',
      buy_value: '0.00', sell_value: '100.40', brokerage: '0.00', taxes: '0.00',
      buyDate: '2025-01-01', sellDate: '2025-06-01',
    });
    const b = row({
      symbol: 'B', isin: 'INE000B01002', qty: '1',
      buy_value: '0.00', sell_value: '100.40', brokerage: '0.00', taxes: '0.00',
      buyDate: '2025-07-01', sellDate: '2025-08-01',
    });
    registry.apply(
      'capGains',
      'ITR-2',
      withRows([a, b], { stcg111a: 20_080, ltcg112a: 0, ltcg112: 0 }),
      form,
      { regime: 'old' },
    );
    const range = form.ScheduleCGFor23.AccruOrRecOfCG.ShortTermUnder20Per.DateRange;
    expect(range.Upto15Of6).toBe(100);
    expect(range.Upto15Of9).toBe(101);
    expect(range.Upto15Of6 + range.Upto15Of9).toBe(
      form.ScheduleCGFor23.ShortTermCapGainFor23.TotalSTCG,
    );
  });

  it('refuses a mixed gain/loss row set instead of writing a contradictory schedule', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    expect(() =>
      registry.apply(
        'capGains',
        'ITR-2',
        withRows(
          [st, { ...lt1, sell_value: '5000.00' }],
          { stcg111a: 99_500, ltcg112a: 0, ltcg112: 0 },
        ),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/loss|manual/i);
  });

  it('reports slab STCG and VDA/winnings when no broker rows exist', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const income = {
      ...zero(),
      stcgSlab: 5_000_000,
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0, vda: 1_000_000 },
      fragments: {},
    };
    const result = registry.apply('capGains', 'ITR-2', income, form, { regime: 'old' });
    expect(result.leftovers.join(' ')).toMatch(/slab|VDA|winnings|manual/i);
  });

  it('writes the ITR-3 variant of the 112A detail row without TotalBalance112A', () => {
    const form = formRoot(itr3Schema, 'ITR-3');
    registry.apply(
      'capGains',
      'ITR-3',
      withRows([lt1], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
      form,
      { regime: 'old' },
    );
    expect(form.Schedule112A.Schedule112ADtls[0].LTCGBeforelower6and11).toBe(0);
    expect(form.Schedule112A.TotalBalance112A).toBeUndefined();
  });

  it('refuses a 112A row without ISIN rather than inventing one', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    expect(() =>
      registry.apply(
        'capGains',
        'ITR-2',
        withRows([{ ...lt1, isin: undefined }], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/ISIN/i);
  });

  it('refuses a pre-31-Jan-2018 112A row without FMV grandfathering data', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    expect(() =>
      registry.apply(
        'capGains',
        'ITR-2',
        withRows([{ ...lt1, buyDate: '2017-01-01' }], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/31|grandfather|FMV/i);
  });

  it('refuses a broker-vs-engine bucket mismatch instead of writing a different schedule', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    expect(() =>
      registry.apply(
        'capGains',
        'ITR-2',
        withRows([st], { stcg111a: 1, ltcg112a: 0, ltcg112: 0 }),
        form,
        { regime: 'old' },
      ),
    ).toThrow(/mismatch|specialPlus|111a/i);
  });

  it('reports VDA/winnings instead of writing a zero VDA field', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const income = {
      ...withRows([lt1], { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0 }),
      specialPlus: { stcg111a: 0, ltcg112a: 499_000, ltcg112: 0, vda: 1_000_000, winnings: 500_000 },
    };
    const result = registry.apply('capGains', 'ITR-2', income, form, { regime: 'old' });
    expect(result.leftovers.join(' ')).toMatch(/VDA|winnings|manual/i);
  });

  it('leaves the form untouched when broker rows are missing but specialPlus is non-zero', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const before = JSON.stringify(form);
    const result = registry.apply(
      'capGains',
      'ITR-2',
      { ...zero({ stcg111a: 99_500, ltcg112a: 0, ltcg112: 0 }), fragments: {} },
      form,
      { regime: 'old' },
    );
    expect(JSON.stringify(form)).toBe(before);
    expect(result.leftovers.join(' ')).toMatch(/capital-gain|broker|missing/i);
  });
});
