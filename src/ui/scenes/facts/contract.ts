import factsJson from '../../../../data/ui/facts.en.json';
import type { CopyKey } from '../../session/copy.types';
import type { JourneySection } from '../../session/journey';
import type { DocumentSlots, FilingFacts } from '../../session/record';

export type FactField = 'business' | 'professional' | 'house' | 'shares' | 'carriedLoss';

export interface FactProposal {
  field: FactField;
  value: boolean | number;
  labelKey: CopyKey;
}

export interface FactsProps {
  facts: FilingFacts | null;
  onChange: (facts: FilingFacts, answeredFacts?: string[]) => void;
  onNext: () => void;
  onBack?: () => void;
  /** The journey cards; a paused one offers Keep or Remove under the questions. */
  sections?: JourneySection[];
  onPause?: (section: JourneySection, action: 'keep' | 'remove') => void;
  /** A fact a document suggests. Nothing changes until the person presses Use this. */
  proposals?: FactProposal[];
  /** Inside About you: no second page heading and no duplicate Continue or Back. */
  embedded?: boolean;
  /** Reports whether all five facts are answered so the one page action can enable. */
  onCompleteChange?: (complete: boolean) => void;
  onProgressChange?: (progress: { answered: number; total: number; unsure: number }) => void;
  /** Exact card answers survive group changes and reloads; defaults do not count. */
  answeredFacts?: string[];
  onAnsweredChange?: (fields: string[]) => void;
  /** Older combined income answers must be split again before the page can continue. */
  reaskIncome?: boolean;
}

const UNLOCKS = (factsJson as { unlocks: Record<string, CopyKey> }).unlocks;

/** The sentence under an answered fact: what it opens, or what stays locked. */
export function unlockKey(field: FactField, facts: FilingFacts): CopyKey {
  if (field === 'house') {
    return UNLOCKS[facts.house > 0 ? 'house.some' : 'house.none'];
  }
  const value = facts[field];
  const suffix = value === 'unsure' ? 'unsure' : value === true ? 'yes' : 'no';
  return UNLOCKS[`${field}.${suffix}`];
}

/** A broker report is proof of share sales; the person still confirms the fact. */
export function proposalFor(documents: DocumentSlots, facts: FilingFacts): FactProposal | null {
  if ((documents.broker?.length ?? 0) > 0 && facts.shares !== true) {
    return { field: 'shares', value: true, labelKey: 'facts.proposal.broker' };
  }
  return null;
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
export { BOTH_INCOME_STOP, factsStop } from '../../session/facts';
