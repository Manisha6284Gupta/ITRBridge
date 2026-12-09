import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../src/core/orchestrator';
import { readTotals } from '../../src/core/readTotals';
import { ALL_PLUGINS } from '../../src/forms/plugins';
import { compileSample, form16Summary, identityFrag, verification } from '../fixtures/compile';

type AnyRec = Record<string, any>;

const result = await compileSample();
const itr1 = (result.forms.old.json as AnyRec).ITR.ITR1 as AnyRec;

describe('readTotals - read from the written form', () => {
  it('returns the certificate TDS and the total paid, in paise', () => {
    const totals = readTotals('ITR-1', itr1);

    expect(totals.tds).toBe(form16Summary().tds);
    expect(totals.totalPaid).toBe(totals.tds + totals.tcs + totals.advance + totals.selfAssessment);
  });

  it('ties the refund/payable to the two form blocks', () => {
    const totals = readTotals('ITR-1', itr1);
    const refund = Math.round((itr1.Refund.RefundDue ?? 0) * 100);
    const payable = Math.round((itr1.TaxPaid.BalTaxPayable ?? 0) * 100);

    expect(totals.refundOrPayable).toBe(refund - payable);
    expect(totals.taxAndInterest).toBe(totals.totalPaid - totals.refundOrPayable);
  });

  it('agrees with the side the orchestrator attached', () => {
    expect(result.forms.old.paid).toEqual(readTotals('ITR-1', itr1));
    expect(result.forms.new.paid?.totalPaid).toBe(result.forms.old.paid?.totalPaid);
  });

  it('refuses a paid total that does not match its parts', () => {
    const broken = structuredClone(itr1);
    broken.TaxPaid.TaxesPaid.TotalTaxesPaid = 1;
    expect(() => readTotals('ITR-1', broken)).toThrow(/parts sum/);
  });

  it('refuses a form without the blocks this form should have', () => {
    expect(() => readTotals('ITR-2', itr1)).toThrow(/PartB_TTI/);
  });

  it('refuses a rupee amount it cannot convert exactly', () => {
    const broken = structuredClone(itr1);
    broken.TaxPaid.TaxesPaid.TDS = 1234.567;
    expect(() => readTotals('ITR-1', broken)).toThrow(/sub-paise/);
  });

  it('refuses a renamed or missing total instead of reading it as ₹0', () => {
    const broken = structuredClone(itr1);
    delete broken.ITR1_TaxComputation.TotTaxPlusIntrstPay;
    expect(() => readTotals('ITR-1', broken)).toThrow(/TotTaxPlusIntrstPay/);
  });

  it('reads an absent optional BalTaxPayable as 0 (P2.2 zero-tax regression)', () => {
    // The preserved P2.2 answers shape: the pruner removed the schema-optional
    // BalTaxPayable because the writer computed exactly 0.
    const itr2 = {
      PartB_TTI: {
        ComputationOfTaxLiability: { AggregateTaxInterestLiability: 0 },
        TaxPaid: {
          TaxesPaid: { AdvanceTax: 0, TDS: 0, TCS: 0, SelfAssessmentTax: 0, TotalTaxesPaid: 0 },
        },
        Refund: { RefundDue: 0 },
      },
    };

    const totals = readTotals('ITR-2', itr2);
    expect(totals.totalPaid).toBe(0);
    expect(totals.taxAndInterest).toBe(0);
    expect(totals.refundOrPayable).toBe(0);
  });

  it('reads a present BalTaxPayable as the payable side of refundOrPayable', () => {
    const itr2 = {
      PartB_TTI: {
        ComputationOfTaxLiability: { AggregateTaxInterestLiability: 1200 },
        TaxPaid: {
          TaxesPaid: { AdvanceTax: 0, TDS: 0, TCS: 0, SelfAssessmentTax: 0, TotalTaxesPaid: 0 },
          BalTaxPayable: 1200,
        },
        Refund: { RefundDue: 0 },
      },
    };

    const totals = readTotals('ITR-2', itr2);
    expect(totals.refundOrPayable).toBe(-120_000); // ₹1,200 payable
  });

  // P3.1-01: a real zero-tax-paid ITR-3 return (presumptive income blocks
  // ITR-4, a broker row blocks ITR-1/2 here) compiled through the pipeline.
  // The D45 pruner drops the schema-optional zero parts from the COMPILED
  // form, and the ledger calls readTotals on that compiled form.
  const zeroPaidItr3 = async () => {
    const result = await compilePipeline({
      form16: [form16Summary({
        grossSalary: 400_000_000,
        salary17_1: 400_000_000,
        basicSalary: 400_000_000,
        tds: 0,
      })],
      brokerRows: [{
        symbol: 'INFY',
        segment: 'EQ_DELIVERY' as const,
        qty: '10',
        buy_value: '200000.00',
        sell_value: '250000.00',
        brokerage: '0.00',
        taxes: '0.00',
        pnl: '50000.00',
        isin: 'INE009A01021',
        buyDate: '2025-01-10',
        sellDate: '2025-09-10',
      }],
      manual: {
        presumptive: {
          applicable: true,
          section: '44AD',
          turnover: 50_000_000,
          profit: 4_000_000,
          cashShare: 0,
          noBooksSundryDebtors: 1_000,
          noBooksSundryCreditors: 500,
          noBooksStockInTrade: 2_000,
          noBooksCashBalance: 250,
        },
      },
      manualIdentity: identityFrag(),
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'N' },
      verification,
      today: '2026-07-01',
    }, ALL_PLUGINS);
    expect(result.forms.old.form).toBe('ITR-3');
    return (result.forms.old.json as AnyRec).ITR.ITR3 as AnyRec;
  };

  it('reads a zero-tax-paid compiled ITR-3 form whose optional zero parts were pruned (P3.1-01)', async () => {
    const root = await zeroPaidItr3();

    // Premise: the compiled form really carries only the total, as in the
    // P3.1 run. If the pruner ever stops dropping these, this fails first.
    expect(root.PartB_TTI.TaxPaid.TaxesPaid).toEqual({ TotalTaxesPaid: 0 });

    const totals = readTotals('ITR-3', root);
    expect(totals).toMatchObject({ totalPaid: 0, tds: 0, tcs: 0, advance: 0, selfAssessment: 0 });
    const refund = Math.round((root.PartB_TTI.Refund.RefundDue ?? 0) * 100);
    const payable = Math.round((root.PartB_TTI.TaxPaid.BalTaxPayable ?? 0) * 100);
    expect(totals.refundOrPayable).toBe(refund - payable);
  });

  it('still refuses a form with no TaxesPaid block at all', async () => {
    const broken = structuredClone(await zeroPaidItr3());
    delete broken.PartB_TTI.TaxPaid.TaxesPaid;
    expect(() => readTotals('ITR-3', broken)).toThrow(/TaxesPaid/);
  });

  it('still refuses a present part carrying sub-paise rupees', async () => {
    const broken = structuredClone(await zeroPaidItr3());
    broken.PartB_TTI.TaxPaid.TaxesPaid.TDS = 1234.567;
    expect(() => readTotals('ITR-3', broken)).toThrow(/sub-paise/);
  });

  it('still refuses a missing part on a form whose schema requires it', () => {
    const broken = structuredClone(itr1);
    delete broken.TaxPaid.TaxesPaid.TDS;
    expect(() => readTotals('ITR-1', broken)).toThrow(/TDS/);
  });
});
