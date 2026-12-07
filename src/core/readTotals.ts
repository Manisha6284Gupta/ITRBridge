// The single owner of the return's own totals. Everything is read back from the
// WRITTEN form (rupees on the grid, converted to paise here) — never recomputed
// from TaxResult, which has no paid/refund field and would drift from the file.
import type { FormKey } from '../sections/_contract';
import { assertMoney } from '../modules/money/money';

export interface FormTotals {
  totalPaid: number;
  taxAndInterest: number;
  /** Positive = refund due, negative = payable. */
  refundOrPayable: number;
  tds: number;
  tcs: number;
  advance: number;
  selfAssessment: number;
}

export class FormTotalsError extends Error {
  constructor(
    public code: 'FORM_TOTALS_MISSING' | 'FORM_TOTALS_MISMATCH',
    message: string,
  ) {
    super(message);
    this.name = 'FormTotalsError';
  }
}

type AnyRec = Record<string, any>;

const PATHS: Record<FormKey, { tax: string; paid: string; refund: string; liability: string }> = {
  'ITR-1': {
    tax: 'ITR1_TaxComputation',
    paid: 'TaxPaid',
    refund: 'Refund',
    liability: 'TotTaxPlusIntrstPay',
  },
  'ITR-2': {
    tax: 'PartB_TTI.ComputationOfTaxLiability',
    paid: 'PartB_TTI.TaxPaid',
    refund: 'PartB_TTI.Refund',
    liability: 'AggregateTaxInterestLiability',
  },
  'ITR-3': {
    tax: 'PartB_TTI.ComputationOfTaxLiability',
    paid: 'PartB_TTI.TaxPaid',
    refund: 'PartB_TTI.Refund',
    liability: 'AggregateTaxInterestLiability',
  },
  'ITR-4': {
    tax: 'TaxComputation',
    paid: 'TaxPaid',
    refund: 'Refund',
    liability: 'TotTaxPlusIntrstPay',
  },
};

function block(root: AnyRec, path: string): AnyRec {
  const value = path
    .split('.')
    .reduce<unknown>((node, key) => (node as AnyRec | undefined)?.[key], root);
  if (value === undefined || value === null || typeof value !== 'object') {
    throw new FormTotalsError('FORM_TOTALS_MISSING', `readTotals: the form has no ${path} block.`);
  }
  return value as AnyRec;
}

function required(source: AnyRec, key: string, path: string): unknown {
  if (!(key in source)) {
    throw new FormTotalsError('FORM_TOTALS_MISSING', `readTotals: the form has no ${path}.`);
  }
  return source[key];
}

function paise(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `readTotals: ${path} is not a rupee amount (${String(value)}).`,
    );
  }
  const converted = Math.round(value * 100);
  if (Math.abs(converted - value * 100) > 1e-6) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `readTotals: ${path} carries sub-paise rupees (${value}).`,
    );
  }
  assertMoney(converted, path);
  return converted;
}

export function readTotals(form: FormKey, root: AnyRec): FormTotals {
  const paths = PATHS[form];
  const tax = block(root, paths.tax);
  const paid = block(root, paths.paid);
  const breakup = block(paid, 'TaxesPaid');
  const refund = block(root, paths.refund);

  const totalPaid = paise(required(breakup, 'TotalTaxesPaid', `${paths.paid}.TaxesPaid.TotalTaxesPaid`), `${paths.paid}.TaxesPaid.TotalTaxesPaid`);
  // ITR-3's TaxesPaid parts are schema-optional with default 0 (ITR-1/2/4
  // require them), so the D45 pruner drops them from the compiled form when
  // they are 0: absent on ITR-3 means 0. A present value is still checked,
  // and the parts-vs-total sum check below still catches a non-zero total
  // whose parts were dropped or invented.
  const part = (key: 'TDS' | 'TCS' | 'AdvanceTax' | 'SelfAssessmentTax'): number => {
    const path = `${paths.paid}.TaxesPaid.${key}`;
    if (form === 'ITR-3' && !(key in breakup)) return 0;
    return paise(required(breakup, key, path), path);
  };
  const parts = {
    tds: part('TDS'),
    tcs: part('TCS'),
    advance: part('AdvanceTax'),
    selfAssessment: part('SelfAssessmentTax'),
  };
  const sum = parts.tds + parts.tcs + parts.advance + parts.selfAssessment;
  if (sum !== totalPaid) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `readTotals: ${paths.paid}.TaxesPaid totals ${totalPaid} paise but its parts sum to ${sum}.`,
    );
  }

  return {
    totalPaid,
    taxAndInterest: paise(required(tax, paths.liability, `${paths.tax}.${paths.liability}`), `${paths.tax}.${paths.liability}`),
    refundOrPayable:
      paise(required(refund, 'RefundDue', `${paths.refund}.RefundDue`), `${paths.refund}.RefundDue`) -
      // BalTaxPayable is optional in the ITR-2/ITR-3 TaxPaid schema (required: ["TaxesPaid"], default 0); the pruner only removes it when the writer computed exactly 0, so absent means 0.
      ('BalTaxPayable' in paid ? paise(paid['BalTaxPayable'], `${paths.paid}.BalTaxPayable`) : 0),
    ...parts,
  };
}
