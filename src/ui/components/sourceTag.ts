import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';

/**
 * Known source tags are copy; an unknown source shows its raw name so it is never lost. Every name
 * in the engine's `SourceName` is listed, because an unlisted one prints `bankInterest` to a person.
 */
const SOURCE_KEYS: Record<string, CopyKey> = {
  ais: 'source.ais',
  bank: 'source.bank',
  bankInterest: 'source.bank',
  broker: 'source.broker',
  deductions: 'source.deductions',
  engine: 'source.engine',
  form12bb: 'source.form12bb',
  form16: 'source.form16',
  manual: 'source.manual',
  prefill: 'source.prefill',
  summary: 'source.summary',
  '26as': 'source.26as',
};

export function sourceTagLabel(source: string): string {
  const key = SOURCE_KEYS[source];
  return key === undefined ? source : copy(key);
}
