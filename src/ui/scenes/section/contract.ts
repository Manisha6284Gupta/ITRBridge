import type { ManualAnswers } from '../../session/answers';
import type { CopyKey } from '../../session/copy.types';
import type { SectionField, SectionSpec } from '../../session/sections';

/** A section answer: a plain value, or a list of rows for a repeating block. */
export type SectionValue = string | number | undefined | Array<Record<string, unknown>>;

export interface SectionProps {
  spec: SectionSpec;
  /** What the person has already typed; an unanswered field stays absent, never zero. */
  values: Partial<ManualAnswers>;
  onChange: (id: SectionField['id'], value: SectionValue) => void;
  onNext: () => void;
  /** The way to the screen before this one; absent when there is nothing to go back to. */
  onBack?: () => void;
  /** The card's icon, from the journey data. */
  icon?: string;
  /** The one-line explanation the card shows; a plain disclosure, not a calculation drawer. */
  whyKey?: CopyKey;
  /** Set when a document supplied this section; the header says so. */
  source?: string;
}
