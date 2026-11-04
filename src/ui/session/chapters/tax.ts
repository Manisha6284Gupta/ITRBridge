// Tax this year: the figures the form computes, plus the total and the balance from readTotals.
import { UNAUDITED_234I } from '../../../core/explain';
import type { FormKey } from '../../scenes/_contract';
import type { Chapter } from './context';
import { amount, at, record, row } from './read';
import type { ReviewRow } from '../vm';

interface TaxPaths {
  root: string;
  before: string;
  rebate: string;
  cess: string;
  interest?: string;
}

const pathsFor = (form: FormKey): TaxPaths => {
  if (form === 'ITR-2') {
    return {
      root: 'PartB_TTI.ComputationOfTaxLiability',
      before: 'TaxPayableOnTI.TaxPayableOnTotInc',
      rebate: 'Rebate87A',
      cess: 'EducationCess',
      interest: 'IntrstPay.TotalIntrstPay',
    };
  }
  if (form === 'ITR-3') {
    return {
      root: 'PartB_TTI.ComputationOfTaxLiability',
      before: 'TaxPayableOnTI.TaxPayableOnTotInc',
      rebate: 'TaxPayableOnTI.Rebate87A',
      cess: 'TaxPayableOnTI.EducationCess',
      interest: 'IntrstPay.TotalIntrstPay',
    };
  }
  return {
    root: form === 'ITR-1' ? 'ITR1_TaxComputation' : 'TaxComputation',
    before: 'TotalTaxPayable',
    rebate: 'Rebate87A',
    cess: 'EducationCess',
    interest: form === 'ITR-1' ? 'TotalIntrstPay' : undefined,
  };
};

/** ITR-4 has the interest parts but no single total field; add the parts the form wrote. */
function itr4Interest(tax: Record<string, any>): number | undefined {
  const parts = [
    'IntrstPay.IntrstPayUs234A',
    'IntrstPay.IntrstPayUs234B',
    'IntrstPay.IntrstPayUs234C',
    'IntrstPay.LateFilingFee234F',
  ].map((path) => amount(tax, path));
  if (parts.every((value) => value === undefined)) return undefined;
  return parts.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

function read(root: unknown, form: FormKey, ctx: Parameters<Chapter['read']>[2]): ReviewRow[] {
  const paths = pathsFor(form);
  const tax = record(at(root, paths.root), paths.root);
  const rows: ReviewRow[] = [];

  const before = amount(tax, paths.before);
  if (before !== undefined) rows.push(row('tax.beforeRebate', 'ledger.taxBeforeRebate', before));

  const rebate = amount(tax, paths.rebate) ?? 0;
  if (rebate > 0) rows.push(row('tax.rebate', 'ledger.rebate87a', rebate));

  const cess = amount(tax, paths.cess) ?? 0;
  if (cess > 0) rows.push(row('tax.cess', 'ledger.cess', cess));

  const interest = form === 'ITR-4'
    ? itr4Interest(tax)
    : paths.interest === undefined
      ? undefined
      : amount(tax, paths.interest);
  if (interest !== undefined && interest > 0) {
    rows.push(row('tax.interest', 'ledger.interestOnTax', interest));
  }

  rows.push(
    row('tax.total', 'ledger.totalTax', ctx.totals.taxAndInterest, { flags: [UNAUDITED_234I] }),
  );
  rows.push(
    row('tax.refundOrPayable', 'ledger.refundOrPayable', ctx.totals.refundOrPayable, {
      explanation: ctx.refFor('refundOrPayable'),
    }),
  );
  return rows;
}

export const tax: Chapter = { head: 'taxes', titleKey: 'chapter.tax', read };
