// Savings: one row per section claimed, showing the amount the form allows, and a cap flag when
// the claim was higher. The form keeps the claim and the allowed amount in two blocks.
import type { FormKey } from '../../scenes/_contract';
import type { CopyKey } from '../copy.types';
import type { Chapter } from './context';
import { amount, at, row } from './read';
import type { ReviewRow } from '../vm';

const SECTIONS: Array<[string, CopyKey]> = [
  ['Section80C', 'ledger.sec80c'],
  ['Section80CCD1B', 'ledger.sec80ccd1b'],
  ['Section80CCDEmployeeOrSE', 'ledger.sec80ccd1'],
  ['Section80CCDEmployer', 'ledger.sec80ccd2'],
  ['Section80D', 'ledger.sec80d'],
  ['Section80DD', 'ledger.sec80dd'],
  ['Section80DDB', 'ledger.sec80ddb'],
  ['Section80E', 'ledger.sec80e'],
  ['Section80EE', 'ledger.sec80ee'],
  ['Section80EEA', 'ledger.sec80eea'],
  ['Section80EEB', 'ledger.sec80eeb'],
  ['Section80G', 'ledger.sec80g'],
  ['Section80GGA', 'ledger.sec80gga'],
  ['Section80GGC', 'ledger.sec80ggc'],
  ['Section80U', 'ledger.sec80u'],
  ['Section80TTA', 'ledger.sec80tta'],
  ['Section80TTB', 'ledger.sec80ttb'],
];

function read(root: unknown, form: FormKey): ReviewRow[] {
  const blockPath = form === 'ITR-2' || form === 'ITR-3'
    ? 'ScheduleVIA'
    : form === 'ITR-1'
      ? 'ITR1_IncomeDeductions'
      : 'IncomeDeductions';
  const block = at(root, blockPath);
  if (block === undefined) return [];

  const claimed = at(block, 'UsrDeductUndChapVIA');
  const allowed = at(block, 'DeductUndChapVIA');
  if (claimed === undefined || allowed === undefined) return [];

  const rows: ReviewRow[] = [];
  for (const [field, labelKey] of SECTIONS) {
    const allowedPaise = amount(allowed, field) ?? 0;
    const claimedPaise = amount(claimed, field) ?? 0;
    if (allowedPaise > 0) {
      rows.push(
        row(`deductions.${field}`, labelKey, allowedPaise, claimedPaise > allowedPaise
          ? { flags: ['deduction_cap_applied'] }
          : undefined),
      );
    }
  }

  const total = amount(allowed, 'TotalChapVIADeductions') ?? 0;
  if (total > 0) rows.push(row('deductions.total', 'ledger.totalDeductions', total));
  return rows;
}

export const savings: Chapter = { head: 'deductions', titleKey: 'chapter.deductions', read };
