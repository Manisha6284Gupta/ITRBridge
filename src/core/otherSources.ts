// Task 14C: other-sources normalizer (core-owned math). Sums the confirmed
// nature-coded rows, applies the s.57(iia) family-pension deduction per regime,
// and derives the s.80TTA/80TTB split (D10) from savings/FD interest.
// The 80TTA/80TTB split is old-regime only; age comes from the pipeline.
import { CAP_57IIA, CAP_80TTA, CAP_80TTB, CG } from '../modules/engine/constants';
import { assertMoney, toRupees } from '../modules/money/money';
import type { OtherSourcesFrag, OtherSourcesNature } from '../modules/types';

export type OtherSourcesRegime = 'old' | 'new';

const NATURES: ReadonlySet<OtherSourcesNature> = new Set(['SAV', 'IFD', 'TAX', 'FAP', 'DIV', 'OTH']);

export interface OtherSourcesComputation {
  rows: OtherSourcesFrag['rows'];
  savings: number;
  fd: number;
  tax: number;
  dividend: number;
  familyPension: number;
  other: number;
  gross: number;
  familyPensionDeduction: number;
  net: number;
  /** The Sl.No.10 quarterly dividend breakup from real receipt dates, in paise; undated rows stay out. */
  dividendQuarters: number[];
  warnings: string[];
}

/** The five Sl.No.10 receipt windows for AY 2026-27, shared with Schedule CG. */
const OS_QUARTERS = CG.QUARTERS_AY26;

/** Which quarter window an ISO receipt date falls into; outside the year is not silently placed. */
const quarterOf = (iso: string): number | undefined => {
  const at = new Date(`${iso}T00:00:00Z`).getTime();
  if (!Number.isFinite(at)) return undefined;
  for (let index = 0; index < OS_QUARTERS.length; index += 1) {
    const start = new Date(`${OS_QUARTERS[index].start}T00:00:00Z`).getTime();
    const end = new Date(`${OS_QUARTERS[index].end}T23:59:59Z`).getTime();
    if (at >= start && at <= end) return index;
  }
  return undefined;
};

export function normalizeOtherSources(
  frag: OtherSourcesFrag,
  regime: OtherSourcesRegime,
  form?: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4',
): OtherSourcesComputation {
  const warnings: string[] = [];
  const totals: Record<OtherSourcesNature, number> = { SAV: 0, IFD: 0, TAX: 0, FAP: 0, DIV: 0, OTH: 0 };
  const seen = new Set<string>();
  const dividendQuarters = [0, 0, 0, 0, 0];
  let undatedDividend = 0;

  frag.rows.forEach((row, index) => {
    if (!NATURES.has(row.nature)) {
      throw new Error(`Other income row ${index + 1}: unknown nature "${row.nature}".`);
    }
    assertMoney(row.amount, `otherSources.rows[${index}].amount`);
    const key = `${row.nature}|${row.amount}|${row.description ?? ''}`;
    if (seen.has(key)) {
      warnings.push(`Other income row ${index + 1}: duplicate ${row.nature} amount - remove one row.`);
    }
    seen.add(key);
    totals[row.nature] += row.amount;
    // Only the ITR-2/3 schedule carries the Sl.No.10 quarterly breakup, so only
    // there can a missing date make the return inconsistent.
    if (form === 'ITR-2' || form === 'ITR-3') {
      if (row.nature === 'DIV') {
        if (row.receivedOn === undefined) {
          undatedDividend += row.amount;
          return;
        }
        const quarter = quarterOf(row.receivedOn);
        if (quarter === undefined) {
          // A real date outside AY 2026-27 is a fact we cannot place; the amount
          // still reaches the schedule, but the breakup stays short and loud.
          undatedDividend += row.amount;
          return;
        }
        dividendQuarters[quarter] += row.amount;
      }
    }
  });

  if (undatedDividend > 0) {
    warnings.push(
      `Dividend of ₹${toRupees(undatedDividend).toLocaleString('en-IN')} has no receipt date within AY 2026-27, so the Sl.No.10 quarterly breakup falls short of the dividend total - add the receipt date or quarter (manual review).`,
    );
  }

  const gross = Object.values(totals).reduce((sum, value) => sum + value, 0);
  const familyPensionDeduction = totals.FAP > 0
    ? Math.min(Math.round(totals.FAP / 3), CAP_57IIA[regime])
    : 0;
  return {
    rows: frag.rows,
    savings: totals.SAV,
    fd: totals.IFD,
    tax: totals.TAX,
    dividend: totals.DIV,
    familyPension: totals.FAP,
    other: totals.OTH,
    gross,
    familyPensionDeduction,
    net: gross - familyPensionDeduction,
    dividendQuarters,
    warnings,
  };
}

/** s.80TTA (regular) / s.80TTB (senior) split; old regime only. */
export function derive80TtaTtb(
  frag: OtherSourcesFrag,
  age: 18 | 60 | 80,
  regime: OtherSourcesRegime,
  claimed = 0,
): { amount: number; warnings: string[] } {
  if (regime === 'new') return { amount: 0, warnings: [] };
  const totals = normalizeOtherSources(frag, regime);
  const base = age >= 60 ? totals.savings + totals.fd : totals.savings;
  const cap = age >= 60 ? CAP_80TTB : CAP_80TTA;
  // Oracle L271-277: an explicit claim wins, but never above the cap or the base.
  const amount = Math.min(claimed > 0 ? claimed : base, cap, base);
  const warnings = base === 0
    ? ['80TTA/80TTB: no savings/FD interest found - the deduction is zero.']
    : [];
  return { amount, warnings };
}
