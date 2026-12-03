import { FormTotalsError } from '../../../core/readTotals';
import { assertMoney } from '../../../modules/money/money';
import type { CopyKey } from '../copy.types';
import type { ReviewRow } from '../vm';

export type AnyRec = Record<string, any>;

/** Reads a dotted path; undefined when any part is absent. Arrays are left alone. */
export function at(root: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((node, key) => (node as AnyRec | undefined)?.[key], root);
}

export function record(value: unknown, path: string): AnyRec {
  if (value === undefined || value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new FormTotalsError('FORM_TOTALS_MISSING', `Ledger: the form has no ${path} block.`);
  }
  return value as AnyRec;
}

/** A written rupee amount as integer paise; sub-paise rupees are a form error. */
export function amount(root: unknown, path: string): number | undefined {
  const value = at(root, path);
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `Ledger: ${path} is not a rupee amount (${String(value)}).`,
    );
  }
  const converted = Math.round(value * 100);
  if (Math.abs(converted - value * 100) > 1e-6) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `Ledger: ${path} carries sub-paise rupees (${value}).`,
    );
  }
  assertMoney(converted, path);
  return converted;
}

export function requiredAmount(root: unknown, path: string): number {
  const value = amount(root, path);
  if (value === undefined) {
    throw new FormTotalsError('FORM_TOTALS_MISSING', `Ledger: the form has no ${path}.`);
  }
  return value;
}

/** A written rupee amount that may carry a loss; same checks, minus the floor at zero. */
export function signedAmount(root: unknown, path: string): number | undefined {
  const value = at(root, path);
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `Ledger: ${path} is not a rupee amount (${String(value)}).`,
    );
  }
  const converted = Math.round(value * 100);
  if (Math.abs(converted - value * 100) > 1e-6) {
    throw new FormTotalsError(
      'FORM_TOTALS_MISMATCH',
      `Ledger: ${path} carries sub-paise rupees (${value}).`,
    );
  }
  assertMoney(converted, path, true);
  return converted;
}

export function requiredSignedAmount(root: unknown, path: string): number {
  const value = signedAmount(root, path);
  if (value === undefined) {
    throw new FormTotalsError('FORM_TOTALS_MISSING', `Ledger: the form has no ${path}.`);
  }
  return value;
}

export function text(root: unknown, path: string): string | undefined {
  const value = at(root, path);
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

export function list(root: unknown, path: string): AnyRec[] {
  const value = at(root, path);
  return Array.isArray(value) ? (value as AnyRec[]) : [];
}

export interface RowExtra {
  text?: string;
  flags?: string[];
  explanation?: ReviewRow['explanation'];
  dates?: ReviewRow['dates'];
}

/** Every row is read from the written form, so its source is the return itself. */
export function row(
  id: string,
  labelKey: CopyKey,
  paise?: number,
  extra?: RowExtra,
): ReviewRow {
  return {
    id,
    labelKey,
    state: 'unsealed',
    source: 'summary',
    ...(paise === undefined ? {} : { paise }),
    ...extra,
  };
}
