// Task 14B: Form 12BB / Form 124 parser (employee declaration for HRA,
// home-loan interest and Chapter VI-A). The official blank form is the layout
// anchor; no filled public sample exists yet (D26), so values are read from
// the printed amount column and anything unreadable is a warning, never a guess.
import { toPaise } from '../money/money';
import { OCR_CONFIRM_WARNING, readLinesDetailed, type Line } from './form16';
import { NormalizeError } from './io/errors';

export interface Form12BBSummary {
  /** HRA: rent paid to the landlord, paise. */
  rentPaid?: number;
  /** Home-loan interest payable/paid to the lender, paise. */
  homeLoanInterest?: number;
  warnings: string[];
}

const MONEY = /^\(?-?[\d,]+(?:\.\d{1,2})?\)?$/;
const isMoney = (text: string): boolean => MONEY.test(text) && /\d/.test(text);
const joined = (line: Line): string => line.cells.map((cell) => cell.text).join(' ');

/** x-position of the "Amount (Rs.)" column header, when printed. */
function amountColumnX(lines: Line[]): number | undefined {
  for (const line of lines) {
    const text = joined(line);
    if (!/amount/i.test(text) || !/rs/i.test(text)) continue;
    const amount = line.cells.find((cell) => /amount/i.test(cell.text));
    if (amount) return amount.x;
  }
  return undefined;
}

function amountForLabel(lines: Line[], pattern: RegExp, columnX: number | undefined): number | undefined {
  for (const [index, line] of lines.entries()) {
    if (!line.cells.some((cell) => pattern.test(cell.text))) continue;
    const page = line.page;
    const candidates: Array<{ amount: number; distance: number }> = [];
    for (let i = index; i <= Math.min(lines.length - 1, index + 3); i += 1) {
      if (lines[i].page !== page) break;
      for (const cell of lines[i].cells) {
        if (!isMoney(cell.text)) continue;
        const distance = columnX === undefined ? Math.abs(cell.x - line.cells[0].x - 250) : Math.abs(cell.x - columnX);
        if (distance <= 150) candidates.push({ amount: toPaise(cell.text), distance });
      }
      if (candidates.length > 0) break;
    }
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates[0]?.amount;
  }
  return undefined;
}

export function form12bbFromLines(lines: Line[]): Form12BBSummary {
  const warnings: string[] = [];
  const column = amountColumnX(lines);
  const rentPaid = amountForLabel(lines, /rent paid to the landlord/i, column);
  if (rentPaid === undefined) {
    warnings.push('Form 12BB: rent paid to the landlord could not be read - confirm the declaration.');
  }
  const homeLoanInterest = amountForLabel(lines, /interest payable\/paid to the lender/i, column);
  if (homeLoanInterest === undefined) {
    warnings.push('Form 12BB: home-loan interest could not be read - confirm the declaration.');
  }
  return { rentPaid, homeLoanInterest, warnings };
}

export async function parseForm12bb(buf: ArrayBuffer): Promise<Form12BBSummary> {
  try {
    const detailed = await readLinesDetailed(buf);
    const summary = form12bbFromLines(detailed.lines);
    if (detailed.viaOcr && (summary.rentPaid !== undefined || summary.homeLoanInterest !== undefined)) {
      summary.warnings.push(OCR_CONFIRM_WARNING);
    }
    return summary;
  } catch (error) {
    if (error instanceof NormalizeError) throw error;
    throw new NormalizeError('Form 12BB: the PDF could not be read.');
  }
}
