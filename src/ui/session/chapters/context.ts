import type { FormTotals } from '../../../core/readTotals';
import type { FormKey } from '../../scenes/_contract';
import type { CopyKey } from '../copy.types';
import type { ReviewRow, WhyRef } from '../vm';

export interface ChapterContext {
  /** The totals read once by the ledger; only the paid and tax chapters use them. */
  totals: FormTotals;
  /** The engine's write-up for a figure, when one exists. */
  refFor(ruleId: string): WhyRef | undefined;
}

export interface Chapter {
  /** The form part this chapter reads — a head the form manifest composes. */
  head: string;
  /** The chapter's own title; the ledger keeps no separate title map. */
  titleKey: CopyKey;
  read(root: unknown, form: FormKey, ctx: ChapterContext): ReviewRow[];
}
