// Other sources: interest by kind, dividend and family pension, as the form records them.
import type { FormKey } from '../../scenes/_contract';
import type { CopyKey } from '../copy.types';
import type { Chapter } from './context';
import { amount, at, list, row, text } from './read';
import type { ReviewRow } from '../vm';

const NATURES: Record<string, CopyKey> = {
  SAV: 'ledger.savingsInterest',
  IFD: 'ledger.fdInterest',
  TAX: 'ledger.taxRefundInterest',
  FAP: 'ledger.familyPension',
  DIV: 'ledger.dividend',
  OTH: 'ledger.otherIncome',
};

const blockPath = (form: FormKey): string =>
  form === 'ITR-1' ? 'ITR1_IncomeDeductions' : 'IncomeDeductions';

function readAggregate(root: unknown): ReviewRow[] {
  const os = at(root, 'ScheduleOS');
  if (os === undefined) return [];
  const horse = at(os, 'IncOthThanOwnRaceHorse');
  if (horse === undefined) return [];

  const rows: ReviewRow[] = [];
  const add = (id: string, labelKey: CopyKey, path: string): void => {
    const value = amount(horse, path) ?? 0;
    if (value > 0) rows.push(row(id, labelKey, value));
  };
  add('other.savings', 'ledger.savingsInterest', 'IntrstFrmSavingBank');
  add('other.fd', 'ledger.fdInterest', 'IntrstFrmTermDeposit');
  add('other.taxRefund', 'ledger.taxRefundInterest', 'IntrstFrmIncmTaxRefund');
  add('other.dividend', 'ledger.dividend', 'DividendGross');
  add('other.familyPension', 'ledger.familyPension', 'FamilyPension');
  add('other.other', 'ledger.otherIncome', 'AnyOtherIncome');

  const deduction = amount(horse, 'Deductions.DeductionUs57iia') ?? 0;
  if (deduction > 0) {
    rows.push(row('other.familyPensionDeduction', 'ledger.familyPensionDeduction', deduction));
  }
  return rows;
}

function readDetails(root: unknown, form: FormKey): ReviewRow[] {
  const block = at(root, blockPath(form));
  if (block === undefined) return [];

  const rows: ReviewRow[] = [];
  list(block, 'OthersInc.OthersIncDtlsOthSrc').forEach((detail, index) => {
    const nature = text(detail, 'OthSrcNatureDesc');
    const labelKey = nature === undefined ? 'ledger.otherIncome' : NATURES[nature] ?? 'ledger.otherIncome';
    const value = amount(detail, 'OthSrcOthAmount') ?? 0;
    if (value > 0) rows.push(row(`other.detail.${index}`, labelKey, value));
  });

  // A form can carry a total without detail rows; the total is still a figure to check.
  const total = amount(block, 'IncomeOthSrc') ?? 0;
  if (rows.length === 0 && total > 0) rows.push(row('other.total', 'ledger.otherIncome', total));

  const deduction = amount(block, 'DeductionUs57iia') ?? 0;
  if (deduction > 0) {
    rows.push(row('other.familyPensionDeduction', 'ledger.familyPensionDeduction', deduction));
  }
  return rows;
}

function read(root: unknown, form: FormKey): ReviewRow[] {
  return form === 'ITR-2' || form === 'ITR-3' ? readAggregate(root) : readDetails(root, form);
}

export const other: Chapter = { head: 'otherSources', titleKey: 'chapter.other', read };
