import type { PipelineResult } from '../../core/orchestrator';
import { UNAUDITED_234I } from '../../core/explain';
import { FormTotalsError, readTotals } from '../../core/readTotals';
import { copy } from './copy';
import type { CopyKey } from './copy.types';
import { headsFor } from './heads';
import type { Regime, ReviewLedgerVM, ReviewRow, WhyRef } from './vm';

const CHAPTER_KEYS: Record<string, CopyKey> = {
  salary: 'chapter.salary',
  deductions: 'chapter.deductions',
  taxes: 'chapter.taxes',
};

/**
 * The ledger is built from the written form's own totals (`readTotals`), never recomputed from
 * the engine, so a row cannot drift from the file that ships. Heads the form does not compose
 * never appear; a form whose totals cannot be read throws rather than showing an empty ledger.
 */
export function toReviewLedger(result: PipelineResult, regime: Regime): ReviewLedgerVM[] {
  const side = result.forms[regime];
  // The compiled json is the utility envelope: { ITR: { ITR1: <form root> } }.
  const root = (side.json as Record<string, any>)?.ITR?.[side.form.replace('-', '')];
  if (root === undefined) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISSING',
      `readTotals: the ${side.form} side has no form root in its json.`,
    );
  }
  const totals = readTotals(side.form, root);
  const heads = headsFor(side.form);

  const refFor = (ruleId: string): WhyRef | undefined =>
    side.explain?.find((ref) => ref.ruleId === ruleId);

  type TaxRowSeed = Pick<ReviewRow, 'id' | 'labelKey' | 'paise'> &
    Partial<Pick<ReviewRow, 'flags' | 'explanation'>>;

  // shortcut: the tax row has no interest-inclusive ref yet; the flag line carries the
  // unaudited 234-I caveat until core emits one.
  // shortcut: the tds ref labels aggregate TDS with the salary source; split the source in
  // core before claiming per-source credit.
  const taxes: ReviewRow[] = (
    [
      {
        id: 'taxes.taxAndInterest',
        labelKey: 'ledger.taxAndInterest',
        paise: totals.taxAndInterest,
        flags: [UNAUDITED_234I],
      },
      {
        id: 'taxes.tds',
        labelKey: 'ledger.tds',
        paise: totals.tds,
        explanation: refFor('tdsCredit'),
      },
      { id: 'taxes.tcs', labelKey: 'ledger.tcs', paise: totals.tcs },
      { id: 'taxes.advance', labelKey: 'ledger.advance', paise: totals.advance },
      { id: 'taxes.selfAssessment', labelKey: 'ledger.selfAssessment', paise: totals.selfAssessment },
      {
        id: 'taxes.refundOrPayable',
        labelKey: 'ledger.refundOrPayable',
        paise: totals.refundOrPayable,
        explanation: refFor('refundOrPayable'),
      },
    ] satisfies TaxRowSeed[]
  ).map((row) => ({ ...row, state: 'unsealed' as const }));

  const chapters: Array<{ head: string; rows: ReviewRow[] }> = [{ head: 'taxes', rows: taxes }];

  return chapters
    .filter((chapter) => chapter.rows.length > 0 && heads.includes(chapter.head))
    .map((chapter) => ({
      head: chapter.head,
      chapter: copy(CHAPTER_KEYS[chapter.head]),
      rows: chapter.rows,
    }));
}
