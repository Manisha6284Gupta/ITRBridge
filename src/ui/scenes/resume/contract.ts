import type { CopyKey } from '../../session/copy.types';
import type { JourneyPointState } from '../../session/journey';
import type { SceneId } from '../_contract';

export interface SessionSummary {
  /** How many answers are stored. */
  answered: number;
  /** How many documents are stored, counted across every kind that can hold more than one. */
  documents: number;
  /** The screen the person was on. */
  screen: SceneId;
}

export interface ResumeReadiness {
  done: number;
  open: number;
}

/** One row of the saved-return summary: a step and its current status. */
export interface ResumeStatusRow {
  labelKey: CopyKey;
  state: JourneyPointState;
}

export interface ResumeProps {
  saved: SessionSummary;
  readiness?: ResumeReadiness;
  rows?: ResumeStatusRow[];
  onContinue: () => void;
  onStartNew: () => void;
}
