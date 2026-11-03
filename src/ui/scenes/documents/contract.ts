import type { DocumentRead } from '../../session/documents';
import type { DocumentKind } from '../../session/record';
import type { FilingFile } from '../../session/runFiling';

export interface DocumentsProps {
  kind: DocumentKind;
  /** Injected in tests; the scene imports the real reader lazily. */
  read: (kind: DocumentKind, file: FilingFile) => Promise<DocumentRead>;
  onStored: (slot: unknown) => void;
  onSkip: (how: 'absent' | 'later') => void;
  onDone: () => void;
}
