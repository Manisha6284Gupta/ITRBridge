import type { DocumentRead } from '../../session/documents';
import type { DocumentKind } from '../../session/record';
import type { Need } from './needs';

export interface StartProps {
  onPapers: () => void;
  onEmpty: () => void;
  /** Read and store one paper the app can read. Absent in tests that do not upload. */
  onUpload?: (kind: DocumentKind, file: File) => Promise<DocumentRead>;
  /** The kinds already stored; their chip says so and offers no second upload. */
  added?: readonly DocumentKind[];
}
