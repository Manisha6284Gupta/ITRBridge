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

// The stop rule belongs to the session layer now: the journey map reads it too, and a scene
// contract is the wrong direction for that import. The facts test keeps its old import here.
export { factsStop } from '../../session/facts';
