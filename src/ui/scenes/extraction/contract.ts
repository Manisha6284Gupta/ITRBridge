import type { PipelineResult } from '../../../core/orchestrator';

export type ReceiptGroupKey = 'conflicts' | 'prefill' | 'warnings';

export interface ReceiptTag {
  /** Raw source id; the view maps it to copy and falls back to the raw name. */
  source: string;
  value: string;
}

export interface ReceiptRow {
  id: string;
  label: string;
  tag?: ReceiptTag;
  other?: ReceiptTag;
}

export interface ReceiptGroup {
  key: ReceiptGroupKey;
  rows: ReceiptRow[];
}

export interface ExtractionVM {
  groups: ReceiptGroup[];
  /** Nothing disagreed and nothing was refused — warnings may still exist. */
  clean: boolean;
}

function show(value: string | number): string {
  return typeof value === 'number' ? String(value) : value;
}

/**
 * The receipt only claims what the pipeline recorded: cross-source disagreements, the prefill
 * rows it refused or did not recognise, and the warnings. Everything else would be a guess.
 */
export function toExtractionVM(result: PipelineResult): ExtractionVM {
  const conflicts: ReceiptRow[] = result.alerts.map((alert, index) => ({
    id: `conflict-${index}`,
    label: alert.path,
    tag: { source: alert.used.source, value: show(alert.used.value) },
    other: { source: alert.other.source, value: show(alert.other.value) },
  }));

  const prefill: ReceiptRow[] = [
    ...result.prefill.errors.map((error, index) => ({
      id: `prefill-error-${index}`,
      label: error,
      tag: { source: 'prefill', value: '' },
    })),
    ...result.prefill.unknownKeys.map((key, index) => ({
      id: `prefill-unknown-${index}`,
      label: key,
      tag: { source: 'prefill', value: '' },
    })),
  ];

  const warnings = [
    ...new Set([...result.warnings, ...result.forms.old.warnings, ...result.forms.new.warnings]),
  ].map((warning, index) => ({ id: `warning-${index}`, label: warning }));

  const groups: ReceiptGroup[] = [
    { key: 'conflicts', rows: conflicts },
    { key: 'prefill', rows: prefill },
    { key: 'warnings', rows: warnings },
  ].filter((group) => group.rows.length > 0) as ReceiptGroup[];

  return { groups, clean: conflicts.length === 0 && prefill.length === 0 };
}

export interface ExtractionProps {
  /** The runner maps this to the docGuides scene. */
  onGuides: () => void;
}
