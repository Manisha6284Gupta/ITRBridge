import type { FilingOutcome } from '../../session/runFiling';

export interface ManualReviewVM {
  code: string;
  reasons: string[];
  warnings: string[];
}

/** A runner error envelope is already the shape this scene needs: code, reasons, warnings. */
export function toManualReviewVM(
  outcome: Extract<FilingOutcome, { status: 'error' }>,
): ManualReviewVM {
  return {
    code: outcome.code,
    reasons: [...outcome.reasons],
    warnings: [...outcome.warnings],
  };
}

export interface ManualReviewProps {
  reasons: string[];
  /** Back to the questions, keeping the answers. */
  onBack: () => void;
  /** Wipe and start over. */
  onRestart: () => void;
  /** Reload the page after a load or worker failure; absent when a reload would not help. */
  onReload?: () => void;
}
