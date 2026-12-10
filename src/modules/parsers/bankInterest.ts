// Task 14C: bank/FD interest certificate reader. Bank layouts differ; this
// reader uses the text layer and keyword classification, skips totals/TDS, and
// always asks the user to confirm every row. Unmatched layouts fall back to
// manual entry (no AI/OCR in v1 — D26).
import { toPaise } from '../money/money';
import { OCR_CONFIRM_WARNING, readLinesDetailed, type Line } from './form16';
import { NormalizeError } from './io/errors';
import { classifyOtherSource } from './ais';
import type { OtherSourcesRow } from '../types';

export interface BankInterestResult {
  rows: OtherSourcesRow[];
  warnings: string[];
}

const MONEY = /^\(?-?[\d,]+(?:\.\d{1,2})?\)?$/;
const isMoney = (text: string): boolean => MONEY.test(text) && /\d/.test(text);

const money = (text: string): number | undefined => {
  try {
    return toPaise(text.replace(/[₹,\s]/g, ''));
  } catch {
    return undefined;
  }
};

export function bankInterestFromLines(lines: Line[]): BankInterestResult {
  const rows: OtherSourcesRow[] = [];
  const warnings: string[] = [];
  for (const line of lines) {
    const text = line.cells.map((cell) => cell.text).join(' ');
    if (!/interest/i.test(text)) continue;
    if (/total|cumulative|aggregate|grand total/i.test(text)) continue;
    if (/tax deducted|\btds\b|\btcs\b/i.test(text)) continue;
    const amounts = line.cells.filter((cell) => isMoney(cell.text));
    if (amounts.length === 0) continue;
    const amount = money(amounts[amounts.length - 1].text);
    if (amount === undefined || amount === 0) continue;
    const nature = classifyOtherSource(text) ?? 'OTH';
    rows.push({ nature, amount, description: text, source: 'bank' });
  }
  if (rows.length === 0) {
    warnings.push('Bank interest: no interest rows could be read - enter the amounts manually and confirm.');
  } else {
    warnings.push('Bank interest: rows were read - confirm every amount.');
  }
  return { rows, warnings };
}

export async function parseBankInterestPdf(buf: ArrayBuffer): Promise<BankInterestResult> {
  try {
    const detailed = await readLinesDetailed(buf);
    const result = bankInterestFromLines(detailed.lines);
    if (detailed.viaOcr && result.rows.length > 0) result.warnings.push(OCR_CONFIRM_WARNING);
    return result;
  } catch (error) {
    if (error instanceof NormalizeError) throw error;
    throw new NormalizeError('Bank interest: the PDF could not be read.');
  }
}
