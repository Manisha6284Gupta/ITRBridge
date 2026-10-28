import type { FilingFile, FilingOutcome } from '../../session/runFiling';

export type RunFiles = (files: FilingFile[]) => Promise<FilingOutcome>;

export interface DropHeroProps {
  onNext: () => void;
  /** Injected in tests; the scene defaults to the real worker runner. */
  run?: RunFiles;
}
