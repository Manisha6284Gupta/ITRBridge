import type { ManualAnswers } from '../../session/answers';
import type { SectionField, SectionSpec } from '../../session/sections';

/** A section answer: a plain value, or a list of rows for a repeating block. */
export type SectionValue = string | number | undefined | Array<Record<string, unknown>>;

export interface SectionProps {
  spec: SectionSpec;
  /** What the person has already typed; an unanswered field stays absent, never zero. */
  values: Partial<ManualAnswers>;
  onChange: (id: SectionField['id'], value: SectionValue) => void;
  onNext: () => void;
}
