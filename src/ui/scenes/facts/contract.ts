import type { CopyKey } from '../../session/copy.types';
import type { FilingFacts } from '../../session/record';

export interface FactsProps {
  facts: FilingFacts | null;
  onChange: (facts: FilingFacts) => void;
  onNext: () => void;
}

/**
 * The limits the facts already decide. These are shown on the screen so the person learns the
 * consequence before the work, not after it. An `unsure` answer is deliberately silent: a guess
 * dressed as a refusal would be worse than the question it replaces.
 */
export function formHints(facts: FilingFacts): CopyKey[] {
  const hints: CopyKey[] = [];
  if (facts.house > 2) hints.push('facts.limit.houses');
  return hints;
}

/**
 * The answers that stop this filing here, each with the sentence §6.1 gives. The seven ticked
 * refusals come first: they cannot be decided from any document, and a refusal that arrives after
 * the work is the failure §6.1 exists to prevent. Business income and a carried-forward loss no
 * longer stop here: the business and losses screens ask for their figures. A business that keeps
 * account books is refused there, in plain words.
 *
 * An `unsure` answer stops nothing: a guess dressed as a refusal would be worse than the question.
 */
export function factsStop(facts: FilingFacts): { key: CopyKey; stop: string } | null {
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
