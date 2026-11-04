import type { FormKey } from '../_contract';
import type { FormReasonCode } from '../../../modules/engine/gates';
import { headsFor } from '../../session/heads';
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

export interface ReviewProps {
  form: FormKey;
  chapters: ReviewLedgerVM[];
  /** The engine's own reason codes for this form. Optional so existing callers compile unchanged. */
  reasons?: FormReasonCode[];
  /** The runner owns the fix path; the row id is all it needs. */
  onEdit: (rowId: string) => void;
}
