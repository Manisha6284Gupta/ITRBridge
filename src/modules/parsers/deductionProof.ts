import { toPaise } from '../money/money';
import type { Line } from './form16';

/**
 * The smallest useful read of an 80C or 80D receipt: which section it names, and the amount on it.
 *
 * A wrong guess here changes the tax, so this reader never guesses a section, never sums across
 * receipts, and never merges two receipts into one row. Each receipt is reported as it was read, and
 * an unreadable one becomes a warning instead of a figure.
 */
export interface ProofResult {
  section: '80C' | '80D' | '80CCD' | 'unknown';
  amount?: number;
  warnings: string[];
  /** The page the receipt was on. One receipt is one page. */
  page: number;
}

/**
 * 80CCD is matched before 80C, or "Section 80CCD(1B)" would read as 80C and land on the wrong cap.
 * A bare `80D` must not match inside `80DDB` either, hence the word boundary.
 */
const SECTION: Array<{ match: RegExp; section: ProofResult['section'] }> = [
  { match: /80\s*CCD/i, section: '80CCD' },
  { match: /80\s*DDB/i, section: 'unknown' },
  { match: /\b80\s*D\b/i, section: '80D' },
  { match: /\b80\s*C\b/i, section: '80C' },
];

const MONEY = /([\d,]+\.\d{2})/;

const textOf = (line: Line): string => line.cells.map((cell) => cell.text).join(' ').trim();

/** One receipt per page: the page is the only boundary a scanned collection of receipts gives. */
function pages(lines: Line[]): Map<number, string[]> {
  const byPage = new Map<number, string[]>();
  for (const line of lines) {
    const text = textOf(line);
    if (text === '') continue;
    byPage.set(line.page, [...(byPage.get(line.page) ?? []), text]);
  }
  return byPage;
}

export function parseDeductionProof(lines: Line[]): ProofResult[] {
  const results: ProofResult[] = [];

  for (const [page, texts] of pages(lines)) {
    const found = SECTION.filter((entry) => texts.some((text) => entry.match.test(text)));
    const named = [...new Set(found.map((entry) => entry.section))];

    // Two different sections on one page is two receipts printed together, or one receipt that says
    // both. Either way a single figure would be wrong, so it is named rather than merged.
    if (named.length > 1) {
      results.push({
        section: 'unknown',
        warnings: [
          `This page names more than one section (${named.join(', ')}). Read the receipt and enter the figure yourself.`,
        ],
        page,
      });
      continue;
    }

    const section = named[0] ?? 'unknown';

    let amount: number | undefined;
    for (const text of texts) {
      const hit = MONEY.exec(text);
      if (hit) amount = toPaise(hit[1].replace(/,/g, ''));
    }

    if (section === 'unknown') {
      results.push({
        section,
        warnings: [
          'This receipt does not say which section it belongs to, so we cannot tell which saving it is.',
        ],
        page,
      });
      continue;
    }

    if (amount === undefined) {
      results.push({
        section,
        warnings: ['This receipt names a section but carries no readable amount — type the figure.'],
        page,
      });
      continue;
    }

    results.push({ section, amount, warnings: [], page });
  }

  return results;
}
