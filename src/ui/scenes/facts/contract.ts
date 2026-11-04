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
 * The answers that stop this filing here. A carried-forward loss is one: ITR-1 and ITR-4 cannot
 * record it, and the ITR-2 that can is not built in this app yet. Warning and then compiling anyway
 * would name a form the law does not allow, so the screen stops instead of guessing.
 */
export function factsStop(facts: FilingFacts): CopyKey | null {
  if (facts.carriedLoss === true) return 'facts.stop.loss';
  return null;
}
