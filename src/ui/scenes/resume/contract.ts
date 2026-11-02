import type { SceneId } from '../_contract';

export interface SessionSummary {
  /** How many answers are stored. */
  answered: number;
  /** The screen the person was on. */
  screen: SceneId;
}

export interface ResumeProps {
  saved: SessionSummary;
  onContinue: () => void;
  onStartNew: () => void;
}
