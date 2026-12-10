// Task 14C: AIS extraction (CSV / decrypted JSON / PDF text). AIS is
// taxpayer-specific and login-gated; there is no public filled sample yet
// (D26). The reader is deliberately conservative: it recognises common
// description/value columns and keyword-classifies them, skips TDS/TCS rows,
// and reports anything it cannot read. The user confirms every row.
import { toPaise } from '../money/money';
import { OCR_CONFIRM_WARNING, readLinesDetailed, type Line } from './form16';
import { NormalizeError } from './io/errors';
import type { OtherSourcesNature, OtherSourcesRow } from '../types';

export interface AisResult {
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

/** Keyword classification for AIS/bank descriptions. TDS/TCS are not income. */
export function classifyOtherSource(description: string): OtherSourcesNature | null {
  if (/tax deducted|tax collected|\btds\b|\btcs\b/i.test(description)) return null;
  if (/dividend/i.test(description)) return 'DIV';
  if (/savings|saving bank|savings account/i.test(description)) return 'SAV';
  if (/fixed deposit|term deposit|time deposit|recurring deposit|\bdeposit\b/i.test(description)) return 'IFD';
  if (/family pension|\bpension\b/i.test(description)) return 'FAP';
  if (/refund/i.test(description)) return 'TAX';
  return 'OTH';
}

const splitCsvLine = (line: string): string[] => {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
};

/** An ISO date (or one a browser Date accepts) in a row record, if the field name says it is one. */
const rowDate = (record: Record<string, unknown>): string | undefined => {
  const dates: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (!/date|payout|received/i.test(key)) continue;
    if (typeof value !== 'string') continue;
    const iso = asIsoDate(value.trim());
    if (iso !== undefined) dates.push(iso);
  }
  if (dates.length === 0) return undefined;
  // Several date-like keys (a from/to period plus a payout date) do not name one
  // fact; a wrong pick would bucket the dividend into the wrong quarter, so the
  // row stays undated and the loud manual-review path asks for the date.
  return dates.length === 1 ? dates[0] : undefined;
};

/** A dd/mm/yyyy or yyyy-mm-dd cell as ISO; anything else is not a date. */
const asIsoDate = (text: string): string | undefined => {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return text;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return undefined;
};

export function aisFromCsv(text: string): AisResult {
  const warnings: string[] = [];
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '').map(splitCsvLine);
  let header: { description: number; value: number } | null = null;
  for (const cells of lines) {
    const lower = cells.map((cell) => cell.toLowerCase());
    const description = lower.findIndex((cell) => /description|category|nature/.test(cell));
    const value = lower.findIndex((cell) => /value|amount/.test(cell));
    if (description >= 0 && value >= 0) {
      header = { description, value };
      break;
    }
  }
  if (!header) {
    return { rows: [], warnings: ['AIS CSV: description/value columns were not found - use manual entry.'] };
  }
  const dateAt = csvDateColumn(lines);
  const rows: OtherSourcesRow[] = [];
  for (const cells of lines) {
    const description = (cells[header.description] ?? '').trim();
    const valueText = (cells[header.value] ?? '').trim();
    if (description === '' || !isMoney(valueText)) continue;
    if (/total/i.test(description)) continue;
    const nature = classifyOtherSource(description);
    if (!nature) continue;
    const amount = money(valueText);
    if (amount === undefined || amount === 0) continue;
    const receivedOn = dateAt >= 0 ? asIsoDate((cells[dateAt] ?? '').trim()) : undefined;
    rows.push({ nature, amount, description, source: 'ais', ...(receivedOn !== undefined ? { receivedOn } : {}) });
  }
  if (rows.length === 0) warnings.push('AIS CSV: no income rows could be read - confirm manually.');
  return { rows, warnings };
}

/** A date column in the CSV header, if any. Real AIS exports rarely carry one. */
const csvDateColumn = (lines: string[][]): number => {
  // Only the header line (the one that carried description/value) qualifies;
  // scanning data rows could mistake "date of deduction" prose for a column.
  const lower = lines[0].map((cell) => cell.toLowerCase());
  return lower.findIndex((cell) => /date/.test(cell));
};

const firstString = (record: Record<string, unknown>, pattern: RegExp): string | undefined => {
  for (const [key, value] of Object.entries(record)) {
    if (pattern.test(key) && typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return undefined;
};

const firstValue = (record: Record<string, unknown>, pattern: RegExp): unknown => {
  for (const [key, value] of Object.entries(record)) {
    if (pattern.test(key) && (typeof value === 'string' || typeof value === 'number')) return value;
  }
  return undefined;
};

export function aisFromJson(input: unknown): AisResult {
  const warnings: string[] = [];
  const rows: OtherSourcesRow[] = [];
  const seen = new Set<unknown>();

  const visit = (value: unknown): void => {
    if (value === null || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    const record = value as Record<string, unknown>;
    const description = firstString(record, /description|category|nature/i);
    const rawValue = firstValue(record, /value|amount/i);
    if (description && rawValue !== undefined) {
      const amount = money(String(rawValue));
      const nature = classifyOtherSource(description);
      if (nature && amount !== undefined && amount > 0) {
        // A genuine payout date travels with the row when the source carries one;
        // no date is ever inferred or fabricated (FIX-07).
        const receivedOn = rowDate(record);
        rows.push({ nature, amount, description, source: 'ais', ...(receivedOn !== undefined ? { receivedOn } : {}) });
        return;
      }
    }
    Object.values(record).forEach(visit);
  };
  visit(input);
  if (rows.length === 0) warnings.push('AIS JSON: no income rows could be read - confirm manually.');
  else warnings.push('AIS JSON: values were read from description/value fields - confirm every row.');
  return { rows, warnings };
}

export function aisFromLines(lines: Line[]): AisResult {
  const warnings: string[] = [];
  const rows: OtherSourcesRow[] = [];
  for (const line of lines) {
    const text = line.cells.map((cell) => cell.text).join(' ');
    if (!/interest|dividend|pension|refund/i.test(text)) continue;
    if (/total/i.test(text)) continue;
    const amountCell = [...line.cells].reverse().find((cell) => isMoney(cell.text));
    if (!amountCell) continue;
    const nature = classifyOtherSource(text);
    if (!nature) continue;
    const amount = money(amountCell.text);
    if (amount === undefined || amount === 0) continue;
    rows.push({ nature, amount, description: text, source: 'ais' });
  }
  if (rows.length === 0) warnings.push('AIS PDF: no income rows could be read - use manual entry.');
  else warnings.push('AIS PDF: rows were read - confirm every row.');
  return { rows, warnings };
}

export async function parseAisPdf(buf: ArrayBuffer): Promise<AisResult> {
  try {
    const detailed = await readLinesDetailed(buf);
    const result = aisFromLines(detailed.lines);
    if (detailed.viaOcr && result.rows.length > 0) result.warnings.push(OCR_CONFIRM_WARNING);
    return result;
  } catch (error) {
    if (error instanceof NormalizeError) throw error;
    throw new NormalizeError('AIS: the PDF could not be read.');
  }
}
