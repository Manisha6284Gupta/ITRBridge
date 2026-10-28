import type { LayerResult, PipelineResult } from '../../core/orchestrator';
import type { SourceAlert } from '../../core/sourceReconciliation';
import type { CopyKey } from './copy.types';

export type Regime = 'old' | 'new';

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
  l3Pending: true;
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
  return {
    regime,
    form: side.form,
    taxPaise: side.totals.total,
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

/** L3 never renders a verdict while D46 is open: the raw run rides along as pending. */
export function toGuideVM(result: PipelineResult, regime: Regime, fileName: string): GuideVM {
  const side = result.forms[regime];
  return {
    fileName,
    l1: side.runs.L1,
    l2: side.runs.L2,
    l3: side.runs.L3,
    l3Pending: true,
    warnings: [...side.warnings, ...result.warnings],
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
