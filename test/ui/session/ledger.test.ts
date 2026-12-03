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
