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
}

// One computation shape per form; the IntrstPay block and its field names are
// identical on all four (verified against data/cbdt/), so the fee paths are too.
const pathsFor = (form: FormKey): TaxPaths => {
  if (form === 'ITR-2' || form === 'ITR-3') {
    return {
      root: 'PartB_TTI.ComputationOfTaxLiability',
      before: 'TaxPayableOnTI.TaxPayableOnTotInc',
      rebate: form === 'ITR-3' ? 'TaxPayableOnTI.Rebate87A' : 'Rebate87A',
      cess: form === 'ITR-3' ? 'TaxPayableOnTI.EducationCess' : 'EducationCess',
    };
  }
  return {
    root: form === 'ITR-1' ? 'ITR1_TaxComputation' : 'TaxComputation',
    before: 'TotalTaxPayable',
    rebate: 'Rebate87A',
    cess: 'EducationCess',
  };
};

const INTRST = 'IntrstPay';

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

  // Interest (234A/B/C) and the two fees (234F, 234-I) are separate schema
  // fields (P1.1-03): each shows as its own row, non-zero only. The aggregate
  // TotalIntrstPay is never displayed, so a fee can no longer read as "Interest".
  const interest =
    (amount(tax, `${INTRST}.IntrstPayUs234A`) ?? 0) +
    (amount(tax, `${INTRST}.IntrstPayUs234B`) ?? 0) +
    (amount(tax, `${INTRST}.IntrstPayUs234C`) ?? 0);
  if (interest > 0) rows.push(row('tax.interest234abc', 'ledger.interestOnTax', interest));
  const f234 = amount(tax, `${INTRST}.LateFilingFee234F`) ?? 0;
  if (f234 > 0) rows.push(row('tax.fee234f', 'ledger.lateFilingFee234f', f234));
  const i234 = amount(tax, `${INTRST}.FeeFurnish234I`) ?? 0;
  if (i234 > 0) rows.push(row('tax.fee234i', 'ledger.revisedReturnFee234i', i234));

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
