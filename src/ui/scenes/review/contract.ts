import type { FormKey } from '../_contract';
import type { FormReasonCode } from '../../../modules/engine/gates';
import type { CopyKey } from '../../session/copy.types';
import { headsFor } from '../../session/heads';
import type { SectionId } from '../../session/sections';
import type { ReviewLedgerVM } from '../../session/vm';

/**
 * Chapters exist only for heads this form actually composes, in manifest order, and only
 * when they carry rows. A chapter for a head the form does not have is dropped rather than
 * rendered with a label nobody can trace back to a schedule.
 */
export function orderChapters(form: FormKey, chapters: ReviewLedgerVM[]): ReviewLedgerVM[] {
  const heads = headsFor(form);
  const rank = new Map(heads.map((head, index) => [head, index]));

  return chapters
    .filter((chapter) => chapter.rows.length > 0 && rank.has(chapter.head))
    .sort((a, b) => (rank.get(a.head) ?? 0) - (rank.get(b.head) ?? 0));
}

export interface PausedSection {
  id: SectionId;
  labelKey: CopyKey;
}

export interface ReviewProps {
  form: FormKey;
  chapters: ReviewLedgerVM[];
  /** The engine's own reason codes for this form. Optional so existing callers compile unchanged. */
  reasons?: FormReasonCode[];
  /** The runner owns the fix path; the row id is all it needs. */
  onEdit: (rowId: string) => void;
  /** Sections the facts paused: kept in the record, absent from the return. */
  paused?: PausedSection[];
  onOpenSection?: (id: SectionId) => void;
  onBack?: () => void;
  /** The difference from the previous compile, in paise; absent when there is nothing to say. */
  taxChangePaise?: number | null;
}
