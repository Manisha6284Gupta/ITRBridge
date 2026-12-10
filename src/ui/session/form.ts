import {
  CASH_SHARE_MAX_BP,
  PRESUMPTIVE_CAPS,
  PRESUMPTIVE_MIN_BP,
} from '../../modules/engine/constants';
import type { Form16Summary } from '../../modules/types';
import type { FormKey } from '../scenes/_contract';
import type { ManualAnswers } from './answers';
import type { DocumentSlots, FilingFacts } from './record';

/** Keys whose a positive amount rules out the short forms; a zero schedule does not. */
const OUTSIDE_ITR1 = /(capitalgain|schedulecg|schedulebp|businessincome|presumptive)/i;

function positiveOutside(raw: unknown): boolean {
  if (Array.isArray(raw)) return raw.some((entry) => positiveOutside(entry));
  if (typeof raw !== 'object' || raw === null) return false;
  return Object.entries(raw).some(([key, value]) => {
    if (typeof value === 'number' || typeof value === 'string') {
      const amount = Number(value);
      if (OUTSIDE_ITR1.test(key) && Number.isFinite(amount) && amount > 0) return true;
    }
    return positiveOutside(value);
  });
}

/**
 * True only when the typed presumptive figures fit ITR-4 (the same floor and
 * caps the engine's `selectForm` uses) and none of the facts, papers or
 * answers checked below rules the short form out. Anything unchecked keeps
 * ITR-3, so the ITR-3-only fields stay visible until the figures are really
 * entered.
 */
function presumptiveWithinItr4(
  facts: FilingFacts,
  papersRuleOutShort: boolean,
  answers: Partial<ManualAnswers> | null | undefined,
): boolean {
  if (answers === null || answers === undefined) return false;
  if (
    facts.carriedLoss === true ||
    facts.shares === true ||
    facts.house > 2 ||
    facts.stops.length > 0 ||
    papersRuleOutShort ||
    (answers.losses?.length ?? 0) > 0 ||
    (answers.shareSales?.length ?? 0) > 0 ||
    (answers.houseProperties ?? 0) > 2 ||
    (answers.house?.length ?? 0) > 2
  ) {
    return false;
  }
  const kind = answers.businessKind;
  if (kind !== '44AD' && kind !== '44ADA') return false;
  const turnover = answers.businessTurnover;
  const profit = answers.businessProfit;
  const cash = answers.businessCash ?? 0;
  if (
    typeof turnover !== 'number' ||
    typeof profit !== 'number' ||
    !Number.isFinite(turnover) ||
    !Number.isFinite(profit) ||
    !Number.isFinite(cash) ||
    turnover <= 0 ||
    profit < 0 ||
    cash < 0 ||
    cash > turnover ||
    profit > turnover
  ) {
    return false;
  }
  const cashOk = cash * 10_000 <= turnover * CASH_SHARE_MAX_BP;
  const floorOk = kind === '44AD'
    ? profit * 10_000 >= cash * PRESUMPTIVE_MIN_BP.ad44Cash
      + (turnover - cash) * PRESUMPTIVE_MIN_BP.ad44Digital
    : profit * 10_000 >= turnover * PRESUMPTIVE_MIN_BP.ada44;
  if (!floorOk) return false;
  const cap = kind === '44AD'
    ? cashOk ? PRESUMPTIVE_CAPS.ad3cr : PRESUMPTIVE_CAPS.ad2cr
    : cashOk ? PRESUMPTIVE_CAPS.ada75l : PRESUMPTIVE_CAPS.ada50l;
  return turnover <= cap;
}

/**
 * The shortest form the answers allow, for hiding fields this person will not fill. It is a
 * convenience, not the verdict: the engine chooses the real form at compile. A fact that is still
 * "not sure" returns null, so every field stays visible until the person decides. The typed
 * answers are optional: the runner passes the stored answers, while the facts screen passes
 * none, so a business filer there keeps the cautious ITR-3 prediction.
 */
export function likelyForm(
  facts: FilingFacts | null,
  documents: DocumentSlots,
  answers?: Partial<ManualAnswers> | null,
): FormKey | null {
  if (facts === null) return null;
  if (
    facts.business === 'unsure' ||
    facts.professional === 'unsure' ||
    facts.shares === 'unsure' ||
    facts.carriedLoss === 'unsure'
  ) {
    return null;
  }
  const papersRuleOutShort =
    (documents.broker?.length ?? 0) > 0 ||
    documents.form16?.some(
      (slot) => ((slot.summary as Form16Summary).reportedOtherSources ?? 0) > 0,
    ) === true ||
    (documents.prefill !== undefined && positiveOutside(documents.prefill.raw));
  if (facts.business === true || facts.professional === true) {
    return presumptiveWithinItr4(facts, papersRuleOutShort, answers) ? 'ITR-4' : 'ITR-3';
  }
  if (facts.carriedLoss === true) return 'ITR-2';
  if (facts.house > 2) return 'ITR-2';
  // A sale needs the capital-gains schedule before its amount is known, so keep the longer form.
  if (facts.shares === true) return 'ITR-2';
  if (papersRuleOutShort) return 'ITR-2';
  return 'ITR-1';
}
