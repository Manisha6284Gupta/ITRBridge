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
    throw new Error(`readTotals: the form has no ${path} block.`);
  }
  return value as AnyRec;
}

function paise(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`readTotals: ${path} is not a rupee amount (${String(value)}).`);
  }
  const converted = Math.round(value * 100);
  if (Math.abs(converted - value * 100) > 1e-6) {
    throw new Error(`readTotals: ${path} carries sub-paise rupees (${value}).`);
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

  const totalPaid = paise(breakup.TotalTaxesPaid ?? 0, `${paths.paid}.TaxesPaid.TotalTaxesPaid`);
  const parts = {
    tds: paise(breakup.TDS ?? 0, `${paths.paid}.TaxesPaid.TDS`),
    tcs: paise(breakup.TCS ?? 0, `${paths.paid}.TaxesPaid.TCS`),
    advance: paise(breakup.AdvanceTax ?? 0, `${paths.paid}.TaxesPaid.AdvanceTax`),
    selfAssessment: paise(
      breakup.SelfAssessmentTax ?? 0,
      `${paths.paid}.TaxesPaid.SelfAssessmentTax`,
    ),
  };
  const sum = parts.tds + parts.tcs + parts.advance + parts.selfAssessment;
  if (sum !== totalPaid) {
    throw new Error(
      `readTotals: ${paths.paid}.TaxesPaid totals ${totalPaid} paise but its parts sum to ${sum}.`,
    );
  }

  return {
    totalPaid,
    taxAndInterest: paise(tax[paths.liability] ?? 0, `${paths.tax}.${paths.liability}`),
    refundOrPayable:
      paise(refund.RefundDue ?? 0, `${paths.refund}.RefundDue`) -
      paise(paid.BalTaxPayable ?? 0, `${paths.paid}.BalTaxPayable`),
    ...parts,
  };
}
