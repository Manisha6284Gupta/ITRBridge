import type { FormKey } from '../../scenes/_contract';

export interface VerdictProps {
  form: FormKey;
  /** The engine's own reasons, verbatim. An empty list means it recorded none. */
  reasons: string[];
}
