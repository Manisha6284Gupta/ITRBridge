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
  /** The policy/document number printed on an 80C receipt; absent when the paper prints none. */
  identificationNo?: string;
  /** The insurer named on an 80D certificate; absent when the paper prints none. */
  insurerName?: string;
  /** The policy number printed on an 80D certificate; absent when the paper prints none. */
  policyNo?: string;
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

/** A plainly labelled number: "Policy No: LIC-1", "Identification Number ABC". Never inferred. */
const NUMBER_LABEL = /(?:identification|policy|document)\s*(?:no|number)\.?\s*[:\-]?\s*(\S+)/i;

/** A plainly labelled insurer: "Insurer Name: Star Health". The colon/dash keeps prose out. */
const INSURER_LABEL = /insurer(?:\s*name)?\s*[:\-]\s*(.+)$/i;

const cleanValue = (value: string): string => value.trim().replace(/[.,;]+$/, '');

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

    // Identifiers are read only when the paper plainly labels them, and only for their own section.
    // A captured word with no digit is prose ("Policy number is not shown"), never a number.
    const labelledNumber = texts
      .map((text) => NUMBER_LABEL.exec(text)?.[1])
      .find((value) => value !== undefined && /\d/.test(value));
    const labelledInsurer = texts
      .map((text) => INSURER_LABEL.exec(text)?.[1])
      .find((value) => value !== undefined);
    const readFields: Pick<ProofResult, 'identificationNo' | 'insurerName' | 'policyNo'> =
      section === '80C'
        ? { ...(labelledNumber === undefined ? {} : { identificationNo: cleanValue(labelledNumber) }) }
        : section === '80D'
          ? {
              ...(labelledInsurer === undefined ? {} : { insurerName: cleanValue(labelledInsurer) }),
              ...(labelledNumber === undefined ? {} : { policyNo: cleanValue(labelledNumber) }),
            }
          : {};

    if (amount === undefined) {
      results.push({
        section,
        ...readFields,
        warnings: ['This receipt names a section but carries no readable amount — type the figure.'],
        page,
      });
      continue;
    }

    results.push({ section, amount, ...readFields, warnings: [], page });
  }

  return results;
}
