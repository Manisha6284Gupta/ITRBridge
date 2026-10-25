// Shared schema/trust-boundary patterns. Data only; plugins and parsers import
// these instead of re-declaring the same regexes.
import schemaPatterns from '../../../data/validation-patterns.json';

export const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const BSR_CODE = /^[0-9]{3}[0-9A-Z]{4}$/;
export const CHALLAN_SERIAL = /^\d{1,5}$/;
export const TAN = new RegExp(`^(?:${schemaPatterns.tan})$`);

/** Real calendar date, not just a matching string. */
export function isRealDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}
