import { beforeAll, describe, expect, it } from 'vitest';
import { compilePipeline, type PipelineResult } from '../../../../src/core/orchestrator';
import { UNAUDITED_234I } from '../../../../src/core/explain';
import { readTotals } from '../../../../src/core/readTotals';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs } from '../../../../src/ui/session/answers';
import { toReviewLedger } from '../../../../src/ui/session/ledger';
import type { ReviewRow } from '../../../../src/ui/session/vm';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

const TODAY = '2026-07-01';

const smallSale = {
  name: 'Infosys Limited',
  qty: '10',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
  buyValue: 20_000_000,
  sellValue: 25_000_000,
  charges: 0,
};

const bigSale = { ...smallSale, sellValue: 50_000_000 };

const ANSWERS = {
  ...COMPLETE_ANSWERS,
  tenIea: 'N' as const,
  otherIncome: 500_000,
  dividend: 200_000,
  savings80C: 25_000_000,
  savingsInterest: 100_000,
  savings80D: 300_000,
  savings80DSenior: 'N' as const,
  advanceTax: 50_000,
  advanceTaxBsr: '0001234',
  advanceTaxSerial: '1',
  advanceTaxDate: '2025-03-01',
  tdsRows: [{
    deductorName: 'HDFC Bank',
    deductorTan: 'MUMA12345B',
    section: '94A',
    grossAmount: 2_000_000,
    tdsAmount: 20_000,
    year: '2025-26',
  }],
  tcsRows: [{
    collectorName: 'ABC Ltd',
    collectorTan: 'MUMA12345C',
    grossAmount: 2_000_000,
    tcsAmount: 30_000,
    year: '2025-26',
  }],
  house: [
    {
      type: 'let_out' as const,
      rent: 2_000_000,
      municipalTaxes: 100_000,
      interestPaid: 500_000,
      addrDetail: '1 Road',
      city: 'Pune',
      state: 'Maharashtra',
      share: 100,
    },
  ],
};

let one: PipelineResult;
let two: PipelineResult;

beforeAll(async () => {
  one = await compilePipeline(
    buildManualInputs({ ...ANSWERS, shareSales: [smallSale] }, TODAY),
    ALL_PLUGINS,
  );
  two = await compilePipeline(
    buildManualInputs({ ...ANSWERS, shareSales: [bigSale] }, TODAY),
    ALL_PLUGINS,
  );
  expect(one.forms.old.form).toBe('ITR-1');
  expect(two.forms.old.form).toBe('ITR-2');
}, 60_000);

const chapter = (result: PipelineResult, head: string): ReviewRow[] =>
  toReviewLedger(result, 'old').find((entry) => entry.head === head)?.rows ?? [];

const byId = (rows: ReviewRow[], id: string): ReviewRow | undefined =>
  rows.find((row) => row.id === id);

const root = (result: PipelineResult): Record<string, any> =>
  (result.forms.old.json as any).ITR[result.forms.old.form.replace('-', '')];

describe('the ledger chapters', () => {
  it('reads salary out of the written form, per employer on ITR-2', () => {
    const salaryOne = chapter(one, 'salary');
    expect(byId(salaryOne, 'salary.gross')?.paise).toBe(120_000_000);
    expect(byId(salaryOne, 'salary.standard')?.paise).toBe(5_000_000);
    expect(byId(salaryOne, 'salary.net')?.paise).toBe(115_000_000);

    const salaryTwo = chapter(two, 'salary');
    expect(byId(salaryTwo, 'salary.employer.0.name')?.text).toBe('Acme Systems');
    expect(byId(salaryTwo, 'salary.employer.0.gross')?.paise).toBe(120_000_000);
    expect(byId(salaryTwo, 'salary.gross')?.paise).toBe(120_000_000);
  });

  it('reads each house property from the house-property schedule', () => {
    for (const result of [one, two]) {
      const rows = chapter(result, 'houseProperty');
      expect(byId(rows, 'house.0.address')?.text).toContain('1 Road');
      expect(byId(rows, 'house.0.rent')?.paise).toBe(2_000_000);
      expect(byId(rows, 'house.0.municipal')?.paise).toBe(100_000);
      expect(byId(rows, 'house.0.interest')?.paise).toBe(500_000);
      expect(byId(rows, 'house.0.net')?.paise).toBe(830_000);
    }
  });

  it('reads each other-income source by its nature', () => {
    const rowsOne = chapter(one, 'otherSources');
    expect(byId(rowsOne, 'other.detail.0')?.paise).toBe(500_000);
    expect(byId(rowsOne, 'other.detail.1')?.paise).toBe(200_000);

    const rowsTwo = chapter(two, 'otherSources');
    expect(byId(rowsTwo, 'other.other')?.paise).toBe(500_000);
    expect(byId(rowsTwo, 'other.dividend')?.paise).toBe(200_000);
  });

  it('reads one row per share on ITR-2 and one total on ITR-1', () => {
    const oneRows = chapter(one, 'capGains');
    expect(byId(oneRows, 'shares.total.sale')?.paise).toBe(25_000_000);
    expect(byId(oneRows, 'shares.total.gain')?.paise).toBe(5_000_000);

    const twoRows = chapter(two, 'capGains');
    expect(byId(twoRows, 'shares.112a.0.name')?.text).toBe('INFY (INE009A01021)');
    expect(byId(twoRows, 'shares.112a.0.sale')?.paise).toBe(50_000_000);
    expect(byId(twoRows, 'shares.112a.0.gain')?.paise).toBe(30_000_000);
  });

  it('shows each deduction allowed, and flags a capped claim', () => {
    for (const result of [one, two]) {
      const rows = chapter(result, 'deductions');
      const eightyC = byId(rows, 'deductions.Section80C');
      expect(eightyC?.paise).toBe(15_000_000);
      expect(eightyC?.flags).toContain('deduction_cap_applied');
      expect(byId(rows, 'deductions.Section80D')?.paise).toBe(300_000);
      expect(byId(rows, 'deductions.Section80D')?.flags).toBeUndefined();
      expect(byId(rows, 'deductions.total')?.paise).toBe(15_400_000);
    }
  });

  it('reads every credit already paid from the tax-paid block', () => {
    for (const result of [one, two]) {
      const rows = chapter(result, 'tdsTcs');
      const totals = readTotals(result.forms.old.form, root(result));
      expect(byId(rows, 'paid.tds')?.paise).toBe(20_000);
      expect(byId(rows, 'paid.tcs')?.paise).toBe(30_000);
      expect(byId(rows, 'paid.advance')?.paise).toBe(50_000);
      expect(byId(rows, 'paid.total')?.paise).toBe(totals.totalPaid);
      expect(byId(rows, 'paid.tds')?.explanation?.ruleId).toBe('tdsCredit');
    }
  });

  it('reads tax this year from the tax computation and its total from readTotals', () => {
    const oneRows = chapter(one, 'taxes');
    const totalsOne = readTotals('ITR-1', root(one));
    expect(byId(oneRows, 'tax.beforeRebate')?.paise).toBe(
      (root(one).ITR1_TaxComputation.TotalTaxPayable as number) * 100,
    );
    expect(byId(oneRows, 'tax.total')?.paise).toBe(totalsOne.taxAndInterest);
    expect(byId(oneRows, 'tax.total')?.flags).toEqual([UNAUDITED_234I]);
    expect(byId(oneRows, 'tax.refundOrPayable')?.paise).toBe(totalsOne.refundOrPayable);
    expect(byId(oneRows, 'tax.refundOrPayable')?.explanation?.ruleId).toBe('refundOrPayable');

    const twoRows = chapter(two, 'taxes');
    const totalsTwo = readTotals('ITR-2', root(two));
    expect(byId(twoRows, 'tax.beforeRebate')?.paise).toBe(
      (root(two).PartB_TTI.ComputationOfTaxLiability.TaxPayableOnTI.TaxPayableOnTotInc as number) * 100,
    );
    expect(byId(twoRows, 'tax.total')?.paise).toBe(totalsTwo.taxAndInterest);
  });

  it('gives every row a deck label and a source', () => {
    for (const result of [one, two]) {
      for (const entry of toReviewLedger(result, 'old')) {
        expect(entry.chapter.trim().length).toBeGreaterThan(0);
        for (const row of entry.rows) {
          expect(row.state).toBe('unsealed');
          expect(row.source).toBe('summary');
          expect(row.labelKey).toMatch(/^ledger\./);
        }
      }
    }
  });

  it('shows no chapter for a figure the form does not carry', () => {
    const heads = toReviewLedger(one, 'old').map((entry) => entry.head);
    // ITR-1 has no share sale here? It does; but no business or loss chapters exist at all.
    expect(heads).not.toContain('businessPresumptive');
    expect(heads).not.toContain('lossoffset');
  });
});
