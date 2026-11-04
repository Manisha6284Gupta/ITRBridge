import type { ManualAnswers } from '../../session/answers';
import type { SectionField, SectionSpec } from '../../session/sections';

export interface SectionProps {
  spec: SectionSpec;
  /** What the person has already typed; an unanswered field stays absent, never zero. */
  values: Partial<ManualAnswers>;
  onChange: (id: SectionField['id'], value: string | number | undefined) => void;
  onNext: () => void;
}
