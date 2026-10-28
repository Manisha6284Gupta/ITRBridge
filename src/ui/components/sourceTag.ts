import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';

/** Known source tags are copy; an unknown source shows its raw name so it is never lost. */
const SOURCE_KEYS: Record<string, CopyKey> = {
  ais: 'source.ais',
  bank: 'source.bank',
  broker: 'source.broker',
  engine: 'source.engine',
  form16: 'source.form16',
  manual: 'source.manual',
  prefill: 'source.prefill',
  summary: 'source.summary',
};

export function sourceTagLabel(source: string): string {
  const key = SOURCE_KEYS[source];
  return key === undefined ? source : copy(key);
}
