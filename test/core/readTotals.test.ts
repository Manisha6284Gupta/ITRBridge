import { describe, expect, it } from 'vitest';
import { readTotals } from '../../src/core/readTotals';
import { compileSample, form16Summary } from '../fixtures/compile';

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
});
