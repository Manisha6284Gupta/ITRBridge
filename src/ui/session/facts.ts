import type { CopyKey } from './copy.types';
import type { FilingFacts } from './record';

/** The derived stop for both income heads at once: the one id the facts alone produce. */
export const BOTH_INCOME_STOP = 'bothIncome';

/**
 * The answers that stop this filing here, each with the sentence §6.1 gives. The derived
 * both-income refusal is checked first: it comes from the two income answers alone, never from a
 * ticked box. Then the seven ticked refusals: they cannot be decided from any document, and a
 * refusal that arrives after the work is the failure §6.1 exists to prevent. A single business
 * head and a carried-forward loss no longer stop here: the business and losses screens ask for
 * their figures. A business that keeps account books is refused there, in plain words.
 *
 * Both business and professional income is refused here. The official ITR-4 form has a 44AD and a
 * 44ADA block, but this version's answers and engine carry one presumptive section, so building
 * would silently drop one head. The refusal is derived from the facts, never a ticked box.
 *
 * An `unsure` answer stops nothing: a guess dressed as a refusal would be worse than the question.
 */
export function factsStop(facts: FilingFacts): { key: CopyKey; stop: string } | null {
  if (facts.business === true && facts.professional === true) {
    return { key: 'facts.stop.bothIncome', stop: BOTH_INCOME_STOP };
  }
  for (const id of facts.stops) {
    const sentence = STOP_SENTENCES[id];
    if (sentence !== undefined) return { key: sentence, stop: id };
  }
  return null;
}

/** The seven refusals, each mapped to the sentence §6.1 gives it. */
const STOP_SENTENCES: Record<string, CopyKey> = {
  residence: 'facts.stop.residence',
  crypto: 'facts.stop.crypto',
  lottery: 'facts.stop.lottery',
  farm: 'facts.stop.farm',
  huf: 'facts.stop.huf',
  foreign: 'facts.stop.foreign',
  debtFund: 'facts.stop.debtFund',
};
