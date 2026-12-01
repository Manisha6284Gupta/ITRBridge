import type { ReactNode } from 'react';
import type { FormKey } from '../_contract';
import type { ManualAnswers } from '../../session/answers';
import type { SectionIssue } from '../../session/checks';
import type { CopyKey } from '../../session/copy.types';
import type { JourneySectionState } from '../../session/journey';
import type { SectionField, SectionId, SectionSpec } from '../../session/sections';
import type { AnswerProposal, AnswerSource } from '../../session/store';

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
  onChange: (id: SectionField['id'], value: SectionValue, path?: string) => void;
  onNext: () => void;
  /** The likely form, so fields it does not carry stay out of the way; null keeps every field. */
  form?: FormKey | null;
  /** Where each seeded answer came from, keyed by answer path. */
  sources?: Record<string, AnswerSource>;
  /** A paper value that disagrees with an answer; nothing changes until Use this. */
  proposals?: AnswerProposal[];
  onUseProposal?: (path: string, value: unknown) => void;
  onDismissProposal?: (path: string) => void;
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
  /** A Fix these deep link: open the owning group and focus this answer path. */
  focusField?: string;
  /** Content that belongs to the same page, shown between the heading and the fields. */
  intro?: ReactNode;
  /** The cross-field rules of this section, reading the whole answer set. */
  checkIssues?: () => SectionIssue[];
  /** Blocks the single Continue action while another part of the page is incomplete. */
  continueDisabled?: boolean;
  continueHint?: CopyKey;
  /** About you can present the same section under a group heading. */
  titleKey?: CopyKey;
  backLabel?: CopyKey;
  continueLabel?: CopyKey;
  /** A short completion line under the section heading. */
  status?: ReactNode;
  /** A refund makes the optional bank card required. */
  bankRequired?: boolean;
  /** The house section points back to the About you count that decides its cards. */
  onEditHouses?: () => void;
}
