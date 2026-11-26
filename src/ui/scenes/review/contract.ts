import type { FormKey } from '../_contract';
import type { FormReasonCode } from '../../../modules/engine/gates';
import type { CopyKey } from '../../session/copy.types';
import { headsFor } from '../../session/heads';
import type { ReviewSummary } from '../../session/ledger';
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

export interface ReviewAnswer {
  id: SectionId;
  /** The plain line the person gave, e.g. "Acme Systems · ₹12,00,000". */
  label: string;
  /** Already a sentence, e.g. "From your Form 16". */
  source: string;
  onEdit: (id: SectionId) => void;
}

export interface ReviewProps {
  form: FormKey;
  chapters: ReviewLedgerVM[];
  /** The person's own answers, before the computed ledger. */
  summaries?: ReviewAnswer[];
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
  /** Headline figures for the dashboard; absent in small render tests. */
  summary?: ReviewSummary;
  /** Opens the full Old/New analyser from the Regime tab. */
  onCompare?: () => void;
}
