// The six headline figures, each with the semantic inputs that produced it.
// Keys only — core never owns English. `fee234i_unaudited` rides along while
// D1 is PARTIAL so the UI can caveat the fee wherever it reaches a figure.
import type { ExplanationRef, ExplainSource, TaxResult } from '../modules/types';
import type { FormTotals } from './readTotals';

export const UNAUDITED_234I = 'fee234i_unaudited';

export interface ExplainContext {
  tax: TaxResult;
  paid: FormTotals;
  /** Where the salary TDS line came from: a certificate, or the user's own entry. */
  tdsSource: Extract<ExplainSource, 'form16' | 'manual' | 'prefill'>;
}

export function explainSide(ctx: ExplainContext): ExplanationRef[] {
  const { tax, paid } = ctx;
  return [
    {
      ruleId: 'totalIncome',
      inputs: [{ key: 'taxableTotal', valuePaise: tax.taxableTotal, source: 'engine' }],
    },
    {
      // The deductions are carried so the lines add up to `totals.total`:
      // s.87A and the s.89 relief are subtracted, everything else is added.
      ruleId: 'totalTax',
      inputs: [
        { key: 'slabTax', valuePaise: tax.slabTax, source: 'engine' },
        { key: 'specialTaxTotal', valuePaise: tax.specialTaxTotal, source: 'engine' },
        { key: 'surcharge', valuePaise: tax.surcharge, source: 'engine' },
        { key: 'cess', valuePaise: tax.cess, source: 'engine' },
        { key: 'rebate87a', valuePaise: tax.rebate87a, source: 'engine' },
        { key: 'relief89', valuePaise: tax.relief89, source: 'engine' },
      ],
    },
    {
      ruleId: 'rebate87A',
      inputs: [{ key: 'rebate87a', valuePaise: tax.rebate87a, source: 'engine' }],
    },
    {
      ruleId: 'cess',
      inputs: [{ key: 'cess', valuePaise: tax.cess, source: 'engine' }],
    },
    {
      ruleId: 'tdsCredit',
      inputs: [{ key: 'tds', valuePaise: paid.tds, source: ctx.tdsSource }],
    },
    {
      ruleId: 'refundOrPayable',
      inputs: [
        { key: 'totalPaid', valuePaise: paid.totalPaid, source: 'summary' },
        { key: 'taxAndInterest', valuePaise: paid.taxAndInterest, source: 'summary' },
      ],
      flags: [UNAUDITED_234I],
    },
  ];
}
