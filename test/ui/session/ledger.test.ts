import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../src/core/orchestrator';
import { readTotals } from '../../../src/core/readTotals';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { copy } from '../../../src/ui/session/copy';
import { headsFor } from '../../../src/ui/session/heads';
import { toReviewLedger, toReviewSummary } from '../../../src/ui/session/ledger';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { COMPLETE_ANSWERS } from '../../fixtures/answers';

const TODAY = '2026-07-01';

const compiled = async () =>
  compilePipeline(
    buildManualInputs(
      {
        pan: 'ABCPE1234F',
        firstName: 'Ravi',
        lastName: 'Sharma',
        dob: '1990-01-15',
        fatherName: 'Suresh Sharma',
        capacity: 'S',
        place: 'Pune',
        tenIea: 'N',
        employerName: 'Acme Systems Pvt Ltd',
        grossSalary: 120000000,
      },
      TODAY,
    ),
    ALL_PLUGINS,
  );

describe('toReviewLedger', () => {
  it('builds the dashboard summary from the written ledger and engine taxable total', async () => {
    const result = await compiled();
    const ledger = toReviewLedger(result, 'new');
    const summary = toReviewSummary(result, 'new', ledger);
    expect(summary.gross).toBe(120_000_000);
    expect(summary.taxable).toBe(result.forms.new.totals.taxableTotal);
    expect(summary.tax).toBe(ledger.find((chapter) => chapter.head === 'taxes')?.rows.find((row) => row.id === 'tax.total')?.paise);
    expect(summary.paid).toBe(ledger.find((chapter) => chapter.head === 'tdsTcs')?.rows.find((row) => row.id === 'paid.total')?.paise);
  });

  it('reads the figures back from the written form, not from the engine', async () => {
    const result = await compiled();
    const root = (result.forms.new.json as { ITR: Record<string, never> }).ITR.ITR1;
    const totals = readTotals('ITR-1', root);
    const ledger = toReviewLedger(result, 'new');

    const tax = ledger.find((chapter) => chapter.head === 'taxes');
    const paid = ledger.find((chapter) => chapter.head === 'tdsTcs');
    const taxRow = (id: string) => tax?.rows.find((entry) => entry.id === `tax.${id}`);
    const paidRow = (id: string) => paid?.rows.find((entry) => entry.id === `paid.${id}`);

    expect(paidRow('tds')?.paise).toBe(totals.tds);
    expect(paidRow('advance')?.paise).toBe(totals.advance);
    expect(paidRow('total')?.paise).toBe(totals.totalPaid);
    expect(taxRow('total')?.paise).toBe(totals.taxAndInterest);
    expect(taxRow('refundOrPayable')?.paise).toBe(totals.refundOrPayable);
    expect(paidRow('tds')?.explanation?.ruleId).toBe('tdsCredit');
    expect(taxRow('refundOrPayable')?.explanation?.ruleId).toBe('refundOrPayable');
    expect(taxRow('refundOrPayable')?.explanation?.flags).toContain('fee234i_unaudited');
    expect(taxRow('refundOrPayable')?.flags).toBeUndefined();
    expect(taxRow('total')?.explanation).toBeUndefined();
    expect(taxRow('total')?.flags).toEqual(['fee234i_unaudited']);
  });

  it('only builds chapters for heads the form actually composes', async () => {
    const result = await compiled();
    const heads = headsFor(result.forms.new.form);

    for (const chapter of toReviewLedger(result, 'new')) {
      expect(heads).toContain(chapter.head);
    }
  });

  it('leaves every row unsealed, with a deck label', async () => {
    const ledger = toReviewLedger(await compiled(), 'new');
    const rows = ledger.flatMap((chapter) => chapter.rows);

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.state).toBe('unsealed');
      expect(row.source).toBe('summary');
      expect(copy(row.labelKey).trim().length).toBeGreaterThan(0);
    }
    for (const chapter of ledger) expect(chapter.chapter.trim().length).toBeGreaterThan(0);
  });

  it('refuses to invent rows when the form has no totals to read', async () => {
    const result = await compiled();
    const broken = {
      ...result,
      forms: { ...result.forms, new: { ...result.forms.new, json: { ITR: { ITR1: {} } } } },
    };

    expect(() => toReviewLedger(broken, 'new')).toThrow(/readTotals/);
  });

  it('refuses a side that carries no form root at all', async () => {
    const result = await compiled();
    const broken = { ...result, forms: { ...result.forms, new: { ...result.forms.new, json: {} } } };

    expect(() => toReviewLedger(broken, 'new')).toThrow(/no form root/);
  });
});

// P1.3: the self-occupied case — Old home-loan interest of ₹2,00,000 with no rent.
// The written Old loss must reach the ledger as a negative, unclamped.
describe('toReviewLedger — the self-occupied loss (P1.3)', () => {
  const TIMELY = '2026-07-15';

  const p13 = async () =>
    compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          house: [{
            type: 'self_occupied' as const,
            addrDetail: '7 Hill View',
            city: 'Mumbai',
            state: 'Maharashtra',
            share: 100,
            loanPurpose: 'buy' as const,
          }],
          houseLoans: [{
            property: 1,
            lenderType: 'B' as const,
            lenderName: 'HDFC Bank',
            accountNo: 'HL123456',
            date: '2020-06-01',
            totalLoan: 40_000_000,
            outstanding: 30_000_000,
            interest: 20_000_000,
            qualifiesFor2L: 'yes' as const,
          }],
        },
        TIMELY,
      ),
      ALL_PLUGINS,
    );

  const propertyOf = (result: Awaited<ReturnType<typeof p13>>, regime: 'old' | 'new') => {
    const side = result.forms[regime];
    return ((side.json as any).ITR[side.form.replace('-', '')] as any).ITR1_IncomeDeductions
      .PropertyDetails[0].Rentdetails;
  };

  it('writes the Old loss into the form and reads it back unclamped', async () => {
    const result = await p13();
    expect(result.forms.old.form).toBe('ITR-1');

    expect(propertyOf(result, 'old').IncomeOfHP).toBe(-200_000);
    expect(propertyOf(result, 'old').IntOnBorwCap).toBe(200_000);
    expect(propertyOf(result, 'new').IncomeOfHP).toBe(0);

    const house = toReviewLedger(result, 'old').find((chapter) => chapter.head === 'houseProperty');
    expect(house?.rows.find((row) => row.id === 'house.0.net')?.paise).toBe(-20_000_000);
    expect(house?.rows.find((row) => row.id === 'house.0.interest')?.paise).toBe(20_000_000);
  });

  it('reads the New side at zero for both regime ledgers', async () => {
    const result = await p13();

    for (const regime of ['old', 'new'] as const) {
      const rows = toReviewLedger(result, regime)
        .find((chapter) => chapter.head === 'houseProperty')?.rows ?? [];
      expect(rows.find((row) => row.id === 'house.0.net')?.paise).toBe(
        regime === 'old' ? -20_000_000 : 0,
      );
    }
  });
});

// P3.1-04: the Summary gross KPI and income mix must count every income head,
// business included, once. The P3.1 profile's shape in paise: no salary,
// 44AD business profit 8,00,000, other income 10,000, STCG share gain 49,000.
describe('toReviewSummary — business income (P3.1-04)', () => {
  const TIMELY = '2026-07-15';

  const shareSale = (buyValue: number, sellValue: number, charges: number, buyDate: string) => ({
    name: 'Infosys Limited',
    qty: '100',
    buyDate,
    sellDate: '2026-01-20',
    buyValue,
    sellValue,
    charges,
  });

  const p31 = async () =>
    compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          salaryRows: [],
          otherIncome: 1_000_000,
          shareSales: [shareSale(10_000_000, 15_000_000, 100_000, '2025-09-01')],
          businessKind: '44AD' as const,
          businessName: 'Rao Traders',
          businessNature: '09023',
          businessTurnover: 800_000_000,
          businessCash: 50_000_000,
          businessProfit: 80_000_000,
          noBooksSundryDebtors: 1_000,
          noBooksSundryCreditors: 500,
          noBooksStockInTrade: 2_000,
          noBooksCashBalance: 250,
          tenIea: 'N' as const,
        },
        TIMELY,
      ),
      ALL_PLUGINS,
    );

  const chapterRows = (ledger: ReturnType<typeof toReviewLedger>, head: string) =>
    ledger.find((entry) => entry.head === head)?.rows ?? [];

  it('counts business once in the gross KPI and gives the mix its own segment', async () => {
    const result = await p31();
    expect(result.forms.new.form).toBe('ITR-3');
    const ledger = toReviewLedger(result, 'new');
    const summary = toReviewSummary(result, 'new', ledger);

    expect(chapterRows(ledger, 'businessPresumptive').find((entry) => entry.id === 'business.total')?.paise).toBe(80_000_000);
    expect(chapterRows(ledger, 'otherSources').reduce((sum, entry) => sum + (entry.paise ?? 0), 0)).toBe(1_000_000);
    expect(chapterRows(ledger, 'capGains').find((entry) => entry.id === 'shares.total.gain')?.paise).toBe(4_900_000);

    // Every head once: 8,00,000 business + 49,000 shares + 10,000 other.
    expect(summary.gross).toBe(85_900_000);
    expect(summary.taxable).toBe(result.forms.new.totals.taxableTotal);
  });

  // P3.2-PF04: the same shared path with 44ADA on the old regime.
  it('counts profession income once in the gross KPI (P3.2-PF04 path)', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          salaryRows: [],
          otherIncome: 2_800_000,
          shareSales: [shareSale(20_000_000, 25_100_000, 0, '2025-04-01')],
          businessKind: '44ADA' as const,
          businessName: 'Joshi Design Studio',
          businessNature: '16013',
          businessTurnover: 400_000_000,
          businessCash: 0,
          businessProfit: 200_000_000,
          noBooksSundryDebtors: 1_000,
          noBooksSundryCreditors: 500,
          noBooksStockInTrade: 2_000,
          noBooksCashBalance: 250,
          tenIea: 'Y' as const,
        },
        TIMELY,
      ),
      ALL_PLUGINS,
    );
    expect(result.forms.old.form).toBe('ITR-3');
    const ledger = toReviewLedger(result, 'old');
    const summary = toReviewSummary(result, 'old', ledger);

    expect(chapterRows(ledger, 'businessPresumptive').find((entry) => entry.id === 'business.total')?.paise).toBe(200_000_000);
    // 20,00,000 profession + 51,000 shares + 28,000 other.
    expect(summary.gross).toBe(207_900_000);
    expect(summary.taxable).toBe(result.forms.old.totals.taxableTotal);
  });

  it('leaves a no-business return gross unchanged and shows no business chapter', async () => {
    const result = await compiled();
    const ledger = toReviewLedger(result, 'new');

    expect(ledger.some((entry) => entry.head === 'businessPresumptive')).toBe(false);
    expect(toReviewSummary(result, 'new', ledger).gross).toBe(120_000_000);
  });

  // The pure presumptive-business form: ITR-4 keeps the business head total in
  // its income block, and the aggregate 112A node still feeds the share total.
  it('reads ITR-4 business from the written head total', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          salaryRows: [],
          otherIncome: 1_000_000,
          shareSales: [shareSale(10_000_000, 15_000_000, 100_000, '2024-01-01')],
          businessKind: '44AD' as const,
          businessName: 'Rao Traders',
          businessNature: '09023',
          businessTurnover: 800_000_000,
          businessCash: 50_000_000,
          businessProfit: 80_000_000,
          tenIea: 'N' as const,
        },
        TIMELY,
      ),
      ALL_PLUGINS,
    );
    expect(result.forms.new.form).toBe('ITR-4');
    const ledger = toReviewLedger(result, 'new');
    const summary = toReviewSummary(result, 'new', ledger);

    expect(chapterRows(ledger, 'businessPresumptive').find((entry) => entry.id === 'business.total')?.paise).toBe(80_000_000);
    // 8,00,000 business + 49,000 shares + 10,000 other.
    expect(summary.gross).toBe(85_900_000);
  });
});
