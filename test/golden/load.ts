// Loads the committed oracle snapshot. The oracle emits whole rupees; tests
// convert to paise exactly once through `paise()` at the assertion boundary.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type OracleRegime = {
  total_income: number;
  tax: { total_tax_liability: number; [key: string]: unknown };
  interest_and_fees?: {
    total_interest_and_fee: number;
    final_payable_or_refund: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

export type OracleResult = {
  engine_version: string;
  new: OracleRegime;
  old: OracleRegime;
  comparison?: {
    new_total: number;
    old_total: number;
    recommended_regime: 'new' | 'old';
    savings: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

export type GoldenCase = {
  id: string;
  note: string;
  today: string;
  input: Record<string, unknown>;
  expected: OracleResult;
};

export type GoldenFile = {
  meta: {
    engine_version: string;
    unit: 'rupees';
    [key: string]: unknown;
  };
  manifest: { id: string; description: string }[];
  cases: GoldenCase[];
};

const FILE = join(dirname(fileURLToPath(import.meta.url)), 'cases.json');

export function loadGolden(): GoldenFile {
  return JSON.parse(readFileSync(FILE, 'utf8')) as GoldenFile;
}

/** Whole rupees from the oracle -> integer paise. */
export function paise(rupees: number): number {
  const value = Math.round(rupees * 100);
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Golden amount ${rupees} exceeds the safe paise range.`);
  }
  return value;
}
