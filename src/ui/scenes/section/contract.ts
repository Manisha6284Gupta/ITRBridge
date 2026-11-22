import type { ManualAnswers } from '../../session/answers';
import type { CopyKey } from '../../session/copy.types';
import type { JourneySectionState } from '../../session/journey';
import type { SectionField, SectionId, SectionSpec } from '../../session/sections';

/** A section answer: a plain value, or a list of rows for a repeating block. */
export type SectionValue = string | number | undefined | Array<Record<string, unknown>>;

/** The other answers under the same journey point, so the person can move between them. */
export interface SectionSteps {
  labelKey: CopyKey;
  items: Array<{
    id: SectionId;
    labelKey: CopyKey;
    state: JourneySectionState;
    current: boolean;
  }>;
  onOpen: (id: SectionId) => void;
}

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
  /** The other answers under the same point, shown as a small strip above the fields. */
  steps?: SectionSteps;
}
