import type { Form16Summary } from '../../modules/types';
import type { FormKey } from '../scenes/_contract';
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
 * The shortest form the answers allow, for hiding fields this person will not fill. It is a
 * convenience, not the verdict: the engine chooses the real form at compile. A fact that is still
 * "not sure" returns null, so every field stays visible until the person decides.
 */
export function likelyForm(
  facts: FilingFacts | null,
  documents: DocumentSlots,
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
  if (facts.business === true || facts.professional === true) return 'ITR-3';
  if (facts.carriedLoss === true) return 'ITR-2';
  if (facts.house > 2) return 'ITR-2';
  // A sale needs the capital-gains schedule before its amount is known, so keep the longer form.
  if (facts.shares === true) return 'ITR-2';
  if ((documents.broker?.length ?? 0) > 0) return 'ITR-2';
  if (
    documents.form16?.some(
      (slot) => ((slot.summary as Form16Summary).reportedOtherSources ?? 0) > 0,
    )
  ) {
    return 'ITR-2';
  }
  if (documents.prefill !== undefined && positiveOutside(documents.prefill.raw)) {
    return 'ITR-2';
  }
  return 'ITR-1';
}
