// The name-to-ISIN lookup the share schedule needs. A person is never asked for a code; the name
// they type or the broker prints is matched here. The list is NSE's equity file, kept with its
// source and date in Research/securities/ (see Docs/ITRBridge-document-sources.md).
import rows from '../../../data/ui/securities.en.json';

export interface Security {
  symbol: string;
  name: string;
  isin: string;
}

export const SECURITIES = rows as Security[];

/** Case, spacing and punctuation do not matter; a trailing Ltd or Limited does not either. */
function normal(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(limited|ltd)$/, '');
}

const BY_NAME = new Map<string, Security>();
for (const row of SECURITIES) {
  const key = normal(row.name);
  if (!BY_NAME.has(key)) BY_NAME.set(key, row);
}
const BY_SYMBOL = new Map(SECURITIES.map((row) => [normal(row.symbol), row]));
const BY_ISIN = new Map(SECURITIES.map((row) => [row.isin.toUpperCase(), row]));

/** A name, the exchange symbol, or the ISIN: all three identify the same security. */
export function lookupSecurity(value: string): Security | undefined {
  return (
    BY_NAME.get(normal(value))
    ?? BY_SYMBOL.get(normal(value))
    ?? BY_ISIN.get(value.trim().toUpperCase())
  );
}
