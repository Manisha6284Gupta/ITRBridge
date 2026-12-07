import type { PipelineResult } from '../../core/orchestrator';
import { FormTotalsError, readTotals } from '../../core/readTotals';
import { CHAPTERS } from './chapters';
import { copy } from './copy';
import { headsFor } from './heads';
import type { Regime, ReviewLedgerVM } from './vm';

/** Headline figures for the Review dashboard. */
export interface ReviewSummary {
  gross: number;
  deductions: number;
  taxable: number;
  tax: number;
  paid: number;
  refundOrPayable: number;
}

/** The five headline figures, read from the same written form as the ledger rows. */
export function toReviewSummary(
  result: PipelineResult,
  regime: Regime,
  chapters: ReviewLedgerVM[],
): ReviewSummary {
  const rows = chapters.flatMap((chapter) => chapter.rows);
  const value = (id: string): number => rows.find((row) => row.id === id)?.paise ?? 0;
  const other = chapters
    .find((chapter) => chapter.head === 'otherSources')
    ?.rows.filter((row) => row.id !== 'other.familyPensionDeduction')
    .reduce((sum, row) => sum + (row.paise ?? 0), 0) ?? 0;
  return {
    gross: value('salary.gross') + value('house.total') + other + value('shares.total.gain') + value('business.total'),
    deductions: value('deductions.total'),
    taxable: result.forms[regime].totals.taxableTotal,
    tax: value('tax.total'),
    paid: value('paid.total'),
    refundOrPayable: value('tax.refundOrPayable'),
  };
}

/**
 * The ledger is built from the written form itself, never recomputed from the engine, so a row
 * cannot drift from the file that ships. Each chapter owns the paths it reads and its own title.
 * Heads the form does not compose never appear; a form whose totals cannot be read throws rather
 * than showing an empty ledger.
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
  const ctx = {
    totals,
    refFor: (ruleId: string) => side.explain?.find((ref) => ref.ruleId === ruleId),
  };

  return CHAPTERS.map((chapter) => ({
    head: chapter.head,
    chapter: copy(chapter.titleKey),
    rows: chapter.read(root, side.form, ctx),
  })).filter((chapter) => chapter.rows.length > 0 && heads.includes(chapter.head));
}
