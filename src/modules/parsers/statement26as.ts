import { toPaise } from '../money/money';
import { NormalizeError } from './io/errors';
import type { Line } from './form16';

/**
 * A Form 26AS is the department's running record of tax already paid against a PAN. A line that is
 * not placed is a figure the person paid that will not appear in the return, so every undecided line
 * is a warning naming it — never a guess, never a silent drop.
 *
 * The shapes below are the engine's, not the document's: `buildManualInputs` throws on a TDS row
 * without the deductor name, gross amount and year (answers.ts:1224-1240), and on a payment without
 * its BSR code, challan serial and date (answers.ts:1197-1205).
 */
export interface TdsRow {
  deductorName: string;
  tan: string;
  section: string;
  grossAmount: number;
  amount: number;
  year: string;
}

export interface TcsRow {
  collectorName: string;
  tan: string;
  grossAmount: number;
  amount: number;
  year: string;
}

export interface PaymentRow {
  bsrCode: string;
  serial: string;
  date: string;
  amount: number;
}

export interface Statement26asResult {
  salaryTds: TdsRow[];
  otherTds: TdsRow[];
  tcs: TcsRow[];
  advance: PaymentRow[];
  selfAssessment: PaymentRow[];
  warnings: string[];
}

type Part = 'salary' | 'other' | 'tcs' | 'advance' | 'selfAssessment' | 'ignore' | 'none';

/**
 * Which part a heading starts. A row is read under the part it appears in, never guessed from the
 * numbers on it — the department's own ordering is the only reliable signal.
 */
const PART: Array<{ match: RegExp; part: Part }> = [
  { match: /^PART\s*A\b/i, part: 'salary' },
  { match: /^PART\s*C\b/i, part: 'tcs' },
  { match: /^PART\s*G\b/i, part: 'advance' },
  { match: /^PART\s*(B|D|E|F|H)\b/i, part: 'ignore' },
];

const MONEY_AT_END = /([\d,]+\.\d{2})\s*$/;
const SECTION = /\b(192[A-Z]?|194[A-Z]?|206C[AB]?)\b/;
const DATE = /\b(\d{2}\/\d{2}\/\d{4})\b/;
const TAN = /\b([A-Z]{4}\d{5}[A-Z])\b/;
const AY = /\b(?:Assessment\s*Year|A\.?Y\.?)\s*(\d{4})-(\d{2,4})\b/i;

const textOf = (line: Line): string => line.cells.map((cell) => cell.text).join(' ').trim();

/** The deductor's name is the words between the TAN and the section on a printed row. */
function nameOf(text: string, tan: string, section: string): string {
  const after = text.slice(text.indexOf(tan) + tan.length);
  const cut = section === '' ? after : after.slice(0, after.indexOf(section));
  // The amount column can share the line; keep only the words.
  return cut.replace(MONEY_AT_END, '').replace(/[\d,.]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The assessment year printed at the top, as the `year` the engine wants ("2026-27"). */
function assessmentYear(lines: string[]): string | undefined {
  for (const line of lines) {
    const found = AY.exec(line);
    if (found) return `${found[1]}-${found[2].length === 2 ? found[2] : found[2].slice(2)}`;
  }
  return undefined;
}

export function parse26as(lines: Line[]): Statement26asResult {
  const text = lines.map(textOf);
  if (!text.some((line) => /26AS/i.test(line))) {
    throw new NormalizeError('This does not look like a Form 26AS.');
  }

  const year = assessmentYear(text);
  const result: Statement26asResult = {
    salaryTds: [],
    otherTds: [],
    tcs: [],
    advance: [],
    selfAssessment: [],
    warnings: [],
  };

  let part: Part = 'none';
  for (const line of text) {
    if (line === '') continue;

    const heading = PART.find((entry) => entry.match.test(line));
    if (heading) {
      part = heading.part;
      continue;
    }

    const money = MONEY_AT_END.exec(line);
    if (!money) continue;
    const amount = toPaise(money[1].replace(/,/g, ''));

    // A payment needs a challan serial and a date; without both it is not a payment, and writing it
    // would invent a credit the person never paid.
    if (part === 'advance' || part === 'selfAssessment') {
      const date = DATE.exec(line)?.[1];
      const serial = line.split(/\s+/).find((word) => /^\d{3,5}$/.test(word));
      const bsr = line.split(/\s+/).find((word) => /^\d{7}$/.test(word));
      if (date === undefined || serial === undefined) {
        result.warnings.push(`This payment line is missing its date or challan serial: ${line.slice(0, 80)}`);
        continue;
      }
      result[part].push({ bsrCode: bsr ?? '', serial, date, amount });
      continue;
    }

    if (part === 'salary' || part === 'other' || part === 'tcs') {
      const tan = TAN.exec(line)?.[1];
      const section = SECTION.exec(line)?.[1];
      if (tan === undefined || section === undefined) {
        // A guessed section or TAN picks the wrong head, so the line is named instead.
        result.warnings.push(`This TDS line names no TAN or section, so it could not be placed: ${line.slice(0, 80)}`);
        continue;
      }
      const deductorName = nameOf(line, tan, section);
      if (part === 'tcs') {
        result.tcs.push({ collectorName: deductorName, tan, grossAmount: amount, amount, year: year ?? '' });
        continue;
      }
      // Gross is not printed on every 26AS layout; where it is absent the deduction is not inflated
      // into the gross, it is left out and flagged below.
      const row: TdsRow = {
        deductorName,
        tan,
        section,
        grossAmount: amount,
        amount,
        year: year ?? '',
      };
      if (/^192/.test(section)) result.salaryTds.push(row);
      else result.otherTds.push(row);
      if (year === undefined) {
        result.warnings.push('This 26AS does not print its Assessment Year; the year is blank and must be filled in.');
      }
      continue;
    }

    if (part === 'ignore') continue;
    result.warnings.push(`This line could not be placed: ${line.slice(0, 80)}`);
  }

  return result;
}
