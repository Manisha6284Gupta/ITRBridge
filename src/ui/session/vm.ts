import type { LayerResult, PipelineResult } from '../../core/orchestrator';
import type { CheckReport } from '../../core/checks';
import type { SourceAlert } from '../../core/sourceReconciliation';
import type { ExplanationRef, ExplainSource } from '../../modules/types';
import type { CopyKey } from './copy.types';

export type Regime = 'old' | 'new';

/** The UI's view of a core explanation; aliases keep the source unions from drifting. */
export type WhyRef = ExplanationRef;
export type WhySource = ExplainSource;

export interface IslandVM {
  regime: Regime;
  form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4';
  taxPaise: number;
  totalIncomePaise: number;
}

export interface RegimeCard {
  regime: Regime;
  taxPaise: number;
  totalIncomePaise: number;
  reasonCode: string;
}

export interface RegimeVM {
  cards: RegimeCard[];
  recommended: { regime: Regime; reasonCode: string };
}

export interface GuideVM {
  fileName: string;
  l1: LayerResult;
  l2: LayerResult;
  l3: LayerResult;
  /** What the engine actually checked, and what it wrote then dropped (§6.5). */
  checks: CheckReport;
  warnings: string[];
  /** D12 cross-source mismatches: both values with their sources, never a block. */
  alerts: SourceAlert[];
  /** Prefill rows the mapper refused or could not place; never dropped silently. */
  prefillErrors: string[];
  prefillUnknownKeys: string[];
}

export interface ReviewRow {
  id: string;
  labelKey: CopyKey;
  paise?: number;
  text?: string;
  source?: string;
  state: 'sealed' | 'unsealed' | 'ask';
  /** The rule that produced this figure; absent when no honest write-up exists. */
  explanation?: WhyRef;
  /** A caveat that must show even when no write-up exists for the figure. */
  flags?: string[];
  /** A row whose meaning is a pair of dates (112A): both are shown, never one. */
  dates?: { acquired: string; transferred: string };
}

export interface ReviewLedgerVM {
  head: string;
  chapter: string;
  rows: ReviewRow[];
}

export function toIslandVM(result: PipelineResult, regime: Regime): IslandVM {
  const side = result.forms[regime];
  // P1.1-02: the rail must show the same written-form total the header shows
  // (tax + interest + fees), never the engine's pre-fee total beside it.
  // A compiled side without a read-back cannot be estimated — refuse loudly.
  if (!side.paid) {
    throw new Error(
      'Island estimate: the return totals were never read back from the written form.',
    );
  }
  return {
    regime,
    form: side.form,
    taxPaise: side.paid.taxAndInterest,
    totalIncomePaise: side.totals.taxableTotal,
  };
}

export function toRegimeVM(result: PipelineResult): RegimeVM {
  const card = (regime: Regime): RegimeCard => ({
    regime,
    taxPaise: result.forms[regime].totals.total,
    totalIncomePaise: result.forms[regime].totals.taxableTotal,
    reasonCode: result.recommended.regime === regime ? result.recommended.reasonCode : '',
  });
  return {
    cards: [card('old'), card('new')],
    recommended: { regime: result.recommended.regime, reasonCode: result.recommended.reasonCode },
  };
}

/** L3 now compares against the AY-2026 utility map; its verdict is shown like L1 and L2. */
export function toGuideVM(result: PipelineResult, regime: Regime, fileName: string): GuideVM {
  const side = result.forms[regime];
  return {
    fileName,
    l1: side.runs.L1,
    l2: side.runs.L2,
    l3: side.runs.L3,
    checks: result.checks,
    warnings: [...new Set([...side.warnings, ...result.warnings])],
    alerts: result.alerts,
    prefillErrors: result.prefill.errors,
    prefillUnknownKeys: result.prefill.unknownKeys,
  };
}

/** An `ask` row is never sealed by a set — an unsure row has to be answered. */
export function applySeals(rows: ReviewRow[], sealedRows: string[]): ReviewRow[] {
  return rows.map((row) =>
    row.state === 'ask'
      ? row
      : { ...row, state: sealedRows.includes(row.id) ? 'sealed' : 'unsealed' },
  );
}
