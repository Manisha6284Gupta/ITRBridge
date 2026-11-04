// The app's workbook entry point. `brokerStatement` already reads statement-shaped profiles; the
// defect this file pins is that `brokerRowsFromWorkbook` never called it (R9).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { brokerReadFromWorkbook, brokerRowsFromWorkbook } from '../../src/core/orchestrator';
import type { HousePropertyFrag } from '../../src/modules/types';
import { compileSample, form16Summary } from '../fixtures/compile';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/broker');

const fixtureWorkbook = (name: string): XLSX.WorkBook =>
  XLSX.read(readFileSync(join(FIXTURES, name)), { type: 'buffer' });

describe('the app reads a statement-shaped workbook through the statement reader', () => {
  it('reads the Upstox workbook end to end, with dates and ISIN', () => {
    const rows = brokerRowsFromWorkbook(fixtureWorkbook('upstox_pnl.xlsx'));
    expect(rows).toHaveLength(10);
    expect(rows.every((row) => row.isin !== undefined)).toBe(true);
    expect(rows.every((row) => row.buyDate !== undefined && row.sellDate !== undefined)).toBe(true);
  });

  it('reads the Angel One workbook, including the intraday rows that have no dates', () => {
    const rows = brokerRowsFromWorkbook(fixtureWorkbook('angel_pnl.xlsx'));
    expect(rows).toHaveLength(11);
    expect(rows.every((row) => row.isin !== undefined)).toBe(true);
    expect(rows.filter((row) => row.buyDate !== undefined)).toHaveLength(5);
  });

  it('still reads the flat profiles exactly as before', () => {
    expect(brokerRowsFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx'))).toHaveLength(12);
    expect(brokerRowsFromWorkbook(fixtureWorkbook('groww_pnl.xlsx'))).toHaveLength(10);
  });
});

describe('the charges the statement declares are kept, never dropped', () => {
  it('returns eight period charges beside the ten Upstox trades', () => {
    const read = brokerReadFromWorkbook(fixtureWorkbook('upstox_pnl.xlsx'));
    expect(read.rows).toHaveLength(10);
    expect(read.charges).toHaveLength(8);
    // Every charge is a period total with a label and an amount, not a trade.
    expect(read.charges.every((charge) => charge.kind === 'charge')).toBe(true);
    expect(read.charges.every((charge) => charge.label.length > 0)).toBe(true);
  });

  it('reports no charges for a flat profile, which declares none', () => {
    const read = brokerReadFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx'));
    expect(read.rows).toHaveLength(12);
    expect(read.charges).toEqual([]);
  });
});

/** One let-out flat with no rent and a loan interest, so the head is a loss. */
const letOutLoss = (interestPaid: number): HousePropertyFrag => ({
  properties: [
    {
      type: 'let_out',
      address: {
        addrDetail: 'FLAT 2',
        cityOrTownOrDistrict: 'PUNE',
        stateCode: '27',
        countryCode: '91',
        pinCode: 411001,
      },
      owner: 'SE',
      sharePercent: 100,
      rentReceived: 0,
      municipalTaxes: 0,
      interestPaid,
    },
  ],
});

describe('a special-rate figure the manual path cannot write is refused, never dropped', () => {
  it('refuses a manual crypto figure, naming it', async () => {
    // `flattenIncome(..., false)` throws manual `specialPlus` away, so the engine never sees the
    // amount and both checks pass on a return that does not mention it (E4).
    await expect(
      compileSample({
        manual: { specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0, vda: 5_000_000 } },
      }),
    ).rejects.toThrow(/crypto|virtual asset/i);
  });

  it('refuses manual lottery or game-show winnings, naming them', async () => {
    await expect(
      compileSample({
        manual: { specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0, winnings: 5_000_000 } },
      }),
    ).rejects.toThrow(/lottery|game-show/i);
  });

  it('does not refuse a return with no such figure', async () => {
    await expect(compileSample({})).resolves.toBeTruthy();
  });
});

describe('special-rate income is written to ScheduleSI, and a return above 50 lakh is refused', () => {
  /** Long-term delivery sale: ₹2,00,000 cost, ₹5,00,000 sale, so a ₹3,00,000 112A gain. */
  const longTermGain = () => ({
    symbol: 'INFY',
    segment: 'EQ_DELIVERY' as const,
    qty: '10',
    buy_value: '200000.00',
    sell_value: '500000.00',
    brokerage: '0.00',
    taxes: '0.00',
    pnl: '300000.00',
    isin: 'INE009A01021',
    buyDate: '2024-01-01',
    sellDate: '2025-09-10',
  });

  it('writes ScheduleSI whenever a special rate applies', async () => {
    // E3: the tax and PartB-TI figures were right, but the table saying which section was taxed
    // was absent, and L1 passed because the schedule is optional at the root.
    const result = await compileSample({ brokerRows: [longTermGain()] });
    const root = (result.forms.new.json as { ITR: { ITR2: Record<string, any> } }).ITR.ITR2;

    expect(root.ScheduleSI.SplCodeRateTax).toHaveLength(1);
    expect(root.ScheduleSI.SplCodeRateTax[0]).toMatchObject({
      SecCode: '2A',
      SplRatePercent: 12.5,
      SplRateInc: 300_000,
      SplRateIncTax: 21_875,
    });
    expect(root.ScheduleSI.TotSplRateInc).toBe(300_000);
    expect(root.ScheduleSI.TotSplRateIncTax).toBe(21_875);
  });

  it('records the checks that ran and what was dropped', async () => {
    // §6.5: the screen may say what was checked only if the return carries it. The three layers
    // ran on both sides; nothing that was written was removed before the file was built.
    const result = await compileSample({ brokerRows: [longTermGain()] });
    expect(result.checks.ran).toEqual(['L1', 'L2', 'L3']);
    expect(result.checks.leftOut).toEqual([]);
  });

  it('makes the ScheduleSI rows add up to the tax the file states', async () => {
    // Rupees with paise: ₹1,00,001 of 111A gain (₹20,000.20 tax) and ₹1,25,003 of 112A gain
    // (₹3 taxable, ₹0.375 tax). Rounded apart, the rows lose a rupee that Part B keeps, and the
    // file would state two different totals for the same tax.
    const result = await compileSample({
      form16: [
        form16Summary({
          grossSalary: 100_000_000,
          salary17_1: 100_000_000,
          basicSalary: 100_000_000,
        }),
      ],
      brokerRows: [
        {
          symbol: 'INFY',
          segment: 'EQ_DELIVERY' as const,
          qty: '10',
          buy_value: '100000.00',
          sell_value: '200001.00',
          brokerage: '0.00',
          taxes: '0.00',
          pnl: '100001.00',
          isin: 'INE009A01021',
          buyDate: '2025-01-10',
          sellDate: '2025-08-10',
        },
        {
          symbol: 'TCS',
          segment: 'EQ_DELIVERY' as const,
          qty: '10',
          buy_value: '100000.00',
          sell_value: '225003.00',
          brokerage: '0.00',
          taxes: '0.00',
          pnl: '125003.00',
          isin: 'INE467B01029',
          buyDate: '2024-01-01',
          sellDate: '2025-09-10',
        },
      ],
    });
    const itr2 = (result.forms.new.json as { ITR: { ITR2: Record<string, any> } }).ITR.ITR2;
    const rows = itr2.ScheduleSI.SplCodeRateTax as Array<{ SplRateIncTax: number }>;
    const stated = itr2.PartB_TTI.ComputationOfTaxLiability.TaxPayableOnTI.TaxAtSpecialRates;

    expect(rows.reduce((sum, row) => sum + row.SplRateIncTax, 0)).toBe(stated);
    expect(itr2.ScheduleSI.TotSplRateIncTax).toBe(stated);
  });

  it('refuses a return above ₹50 lakh that has no asset disclosure', async () => {
    // E2: ScheduleAL needs assets and liabilities this app never asks for. Building the file
    // without it produces one the utility is expected to reject, with both checks green.
    await expect(
      compileSample({
        form16: [
          form16Summary({
            grossSalary: 600_000_000,
            salary17_1: 600_000_000,
            basicSalary: 600_000_000,
          }),
        ],
      }),
    ).rejects.toThrow(/asset/i);
  });
});

/** One let-out flat with rent and no loan interest. */
const letOutRent = (rentReceived: number): HousePropertyFrag => ({
  properties: [
    {
      type: 'let_out',
      address: {
        addrDetail: 'FLAT 3',
        cityOrTownOrDistrict: 'PUNE',
        stateCode: '27',
        countryCode: '91',
        pinCode: 411001,
      },
      owner: 'SE',
      sharePercent: 100,
      rentReceived,
      municipalTaxes: 0,
      interestPaid: 0,
    },
  ],
});

describe('house-property income comes from one input (R7)', () => {
  it('reads the head from the property rows alone, with no typed total', async () => {
    const withHouse = await compileSample({ houseProperty: letOutRent(2_400_000) });
    const without = await compileSample({});

    // ₹24,000 rent less the 30% standard deduction.
    expect(withHouse.forms.old.totals.taxableTotal - without.forms.old.totals.taxableTotal).toBe(
      1_680_000,
    );
  });

  it('refuses a typed total that disagrees with the rows, naming house property', async () => {
    await expect(
      compileSample({ houseProperty: letOutRent(2_400_000), manual: { houseProperty: 1 } }),
    ).rejects.toThrow(/house.?property/i);
  });
});

describe('the form rule sees every loss the return must record', () => {  it('refuses ITR-1 for a carried-forward loss supplied on its own (E5)', async () => {
    // `lossTotals` read only `bfla`, so a `cfl` row reached neither the form rule nor the file.
    const result = await compileSample({
      loss: {
        cylaBuckets: [],
        bfla: [],
        cfl: [{ head: 'LTCG12_5Per', fromAY: '2025-26', amount: 25_000_000, dateOfFiling: '2025-07-31' }],
      },
    });

    expect(result.forms[result.recommended.regime].form).not.toBe('ITR-1');
  });

  it('refuses ITR-1 for the let-out loss left above the ₹2 lakh set-off cap (E6)', async () => {
    // ₹3,32,000 of loss, ₹2,00,000 allowed against salary, ₹1,32,000 must carry forward.
    // `hpCurLoss` is already clamped to ₹2L, so the gate has to see the pre-clamp figure.
    const result = await compileSample({
      houseProperty: letOutLoss(33_200_000),
      manual: { houseProperty: -20_000_000, housePropertyNew: 0 },
      hpCount: 1,
    });

    expect(result.forms[result.recommended.regime].form).not.toBe('ITR-1');

    // And the loss is written, not merely accommodated: ₹1,32,000 above the ₹2L set-off cap.
    const itr2 = (result.forms.old.json as { ITR: { ITR2: Record<string, any> } }).ITR.ITR2;
    expect(itr2.ScheduleCFL.CurrentAYloss.LossSummaryDetail.TotalHPPTILossCF).toBe(132_000);
  });

  it('keeps ITR-1 when the whole let-out loss is set off this year', async () => {
    // The guard against over-refusing: ₹2,00,000 fully absorbed by salary leaves nothing to
    // carry forward, and ITR-1 can record the loss it did set off.
    const result = await compileSample({
      houseProperty: letOutLoss(20_000_000),
      manual: { houseProperty: -20_000_000, housePropertyNew: 0 },
      hpCount: 1,
    });

    expect(result.forms[result.recommended.regime].form).toBe('ITR-1');
  });
});
