// Task 10: Form 16 (Part A + Part B) parser over the pdf.js text layer.
// Layouts differ between TRACES and payroll generators, so extraction is
// anchor-driven: find the printed label cell, then read the money in its
// column/row. A missing required field throws (never a guessed total); a
// missing optional section (Part A TDS/quarterly salary) is a loud warning.
import { toPaise } from '../money/money';
import type { Form16Summary } from '../types';
import { NormalizeError } from './io/errors';

interface Cell {
  x: number;
  text: string;
}

interface Line {
  page: number;
  y: number;
  cells: Cell[];
}

/** How many rows below a label its value may sit (split label cells). */
const MAX_DOWN = 4;

async function readLines(buf: ArrayBuffer): Promise<Line[]> {
  // The legacy build runs in Node (tests) and browsers alike; the main entry
  // assumes DOM globals at import time.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  const lines: Line[] = [];
  for (let pageNo = 1; pageNo <= doc.numPages; pageNo += 1) {
    const page = await doc.getPage(pageNo);
    const content = await page.getTextContent();
    const byY = new Map<number, Cell[]>();
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const text = item.str.trim();
      if (text === '') continue;
      const x = item.transform[4];
      const y = item.transform[5];
      // Same printed row: y within a small tolerance (rounding noise).
      const key = [...byY.keys()].find((known) => Math.abs(known - y) <= 3) ?? y;
      byY.set(key, [...(byY.get(key) ?? []), { x, text }]);
    }
    for (const [y, cells] of byY) {
      cells.sort((a, b) => a.x - b.x);
      lines.push({ page: pageNo, y, cells });
    }
  }
  lines.sort((a, b) => a.page - b.page || b.y - a.y);
  return lines;
}

const MONEY = /^-?[\d,]+(?:\.\d{1,2})?$/;
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
const AY_RE = /^(20\d{2})-(\d{2})$/;

const isMoney = (text: string): boolean => MONEY.test(text) && /\d/.test(text);
const moneyPaise = (text: string): number => toPaise(text);
const joined = (line: Line): string => line.cells.map((cell) => cell.text).join(' ');
const nearest = (cells: Cell[], x: number): Cell =>
  [...cells].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];

function labelLine(lines: Line[], pattern: RegExp): { index: number; label: Cell } | null {
  for (const [index, line] of lines.entries()) {
    const label = line.cells.find((cell) => pattern.test(cell.text));
    if (label) return { index, label };
  }
  return null;
}

/** The employer's printed name: the first text row under its label, left column. */
function employerName(lines: Line[]): string {
  const hit = labelLine(lines, /name and address of the employer/i);
  if (!hit) throw new NormalizeError('Form 16: the employer name label was not found.');
  const page = lines[hit.index].page;
  for (let i = hit.index + 1; i < Math.min(lines.length, hit.index + 1 + MAX_DOWN); i += 1) {
    if (lines[i].page !== page) break;
    const candidate = lines[i].cells.find(
      (cell) => Math.abs(cell.x - hit.label.x) < 120 && /[A-Za-z]{3}/.test(cell.text) && !/^xxxx/i.test(cell.text),
    );
    if (candidate) return candidate.text;
  }
  throw new NormalizeError('Form 16: the employer name could not be read.');
}

/** Employee (deductee) PAN: the PAN-format token in the employee label's column. */
function employeePan(lines: Line[]): string {
  const hit = labelLine(lines, /pan of the employee/i);
  if (!hit) throw new NormalizeError('Form 16: the employee PAN label was not found.');
  const page = lines[hit.index].page;
  for (let i = hit.index + 1; i < Math.min(lines.length, hit.index + 1 + MAX_DOWN); i += 1) {
    if (lines[i].page !== page) break;
    const pans = lines[i].cells.filter((cell) => PAN_RE.test(cell.text.replace(/\s/g, '')));
    if (pans.length > 0) return nearest(pans, hit.label.x).text.replace(/\s/g, '');
  }
  throw new NormalizeError('Form 16: the employee PAN could not be read.');
}

/** Financial year from the certificate's Assessment Year (AY 2022-23 → 2021-22). */
function financialYear(lines: Line[]): string {
  const hit = labelLine(lines, /assessment year/i);
  if (!hit) throw new NormalizeError('Form 16: the Assessment Year label was not found.');
  const page = lines[hit.index].page;
  for (let i = hit.index + 1; i < Math.min(lines.length, hit.index + 1 + MAX_DOWN); i += 1) {
    if (lines[i].page !== page) break;
    const values = lines[i].cells.filter((cell) => AY_RE.test(cell.text));
    if (values.length > 0) {
      const ay = Number(AY_RE.exec(nearest(values, hit.label.x).text)![1]);
      return `${ay - 1}-${String(ay).slice(2)}`;
    }
  }
  throw new NormalizeError('Form 16: the Assessment Year could not be read.');
}

/** Part B 1(d): gross salary total — the "(d) Total" row of the Gross Salary block. */
function grossSalaryPaise(lines: Line[]): number {
  const values = new Set<number>();
  for (const line of lines) {
    const hasD = line.cells.some((cell) => cell.text === '(d)');
    const hasTotal = line.cells.some((cell) => /^total$/i.test(cell.text));
    if (!hasD || !hasTotal) continue;
    for (const cell of line.cells) {
      if (isMoney(cell.text)) values.add(moneyPaise(cell.text));
    }
  }
  if (values.size === 0) throw new NormalizeError('Form 16: the gross salary total was not found.');
  if (values.size > 1) {
    throw new NormalizeError(
      `Form 16: the gross salary total is ambiguous (${[...values].join(', ')} paise).`,
    );
  }
  return [...values][0];
}

/** Part B 2(h): total exemption claimed under section 10. */
function exemptAllowancesPaise(lines: Line[]): number {
  for (const [index, line] of lines.entries()) {
    if (!line.cells.some((cell) => cell.text === '(h)')) continue;
    const window = [lines[index - 1], line, lines[index + 1], lines[index + 2]]
      .filter((entry): entry is Line => entry !== undefined)
      .map(joined)
      .join(' ');
    if (!/total amount of exemption claimed under section 10/i.test(window)) continue;
    const amounts = line.cells.filter((cell) => isMoney(cell.text));
    if (amounts.length > 0) return moneyPaise(amounts[amounts.length - 1].text);
  }
  throw new NormalizeError('Form 16: the section 10 exemption total was not found.');
}

/** Part B 16(ia): the standard deduction printed on the certificate. */
function stdDeductionPaise(lines: Line[]): number {
  for (const line of lines) {
    const label = line.cells.find((cell) => /standard deduction under section 16\s*\(ia\)/i.test(cell.text));
    if (!label) continue;
    const amounts = line.cells.filter((cell) => isMoney(cell.text));
    if (amounts.length > 0) return moneyPaise(nearest(amounts, label.x).text);
  }
  throw new NormalizeError('Form 16: the standard deduction was not found.');
}

interface PartA {
  tds?: number;
  salaryByQuarter: number[];
  warnings: string[];
}

/**
 * Part A summary: Q1–Q4 rows carry (amount paid/credited, tax deducted,
 * deposited); the following "Total (Rs.)" row sums them. The printed column
 * order is the assumption; anything else is a warning, not a guess.
 */
function partA(lines: Line[]): PartA {
  const warnings: string[] = [];
  const quarters: number[][] = [];
  let total: number[] | undefined;
  for (const line of lines) {
    if (line.cells.some((cell) => /^Q[1-4]$/.test(cell.text))) {
      quarters.push(line.cells.filter((cell) => isMoney(cell.text)).map((cell) => moneyPaise(cell.text)));
      continue;
    }
    if (quarters.length === 4 && total === undefined && /^total\s*\(Rs\.\)$/i.test(line.cells[0]?.text ?? '')) {
      const amounts = line.cells.filter((cell) => isMoney(cell.text)).map((cell) => moneyPaise(cell.text));
      if (amounts.length >= 3) total = amounts;
    }
  }
  if (quarters.length !== 4 || quarters.some((amounts) => amounts.length < 3) || total === undefined) {
    warnings.push(
      'Part A summary was not found (or not readable): TDS and quarterly salary are unavailable - attach the employer Part A certificate to claim the tax credit.',
    );
    return { salaryByQuarter: [], warnings };
  }
  return {
    tds: total[1],
    salaryByQuarter: quarters.map((amounts) => amounts[0]),
    warnings,
  };
}

/**
 * Parse a Form 16 PDF into the contract summary. `buf` may be the full
 * certificate (Part A + Part B) or a Part B-only annexure; the latter yields
 * no TDS/quarterly salary and a warning.
 */
export async function parseForm16(buf: ArrayBuffer): Promise<Form16Summary> {
  const lines = await readLines(buf);
  const parts = partA(lines);
  const summary: Form16Summary = {
    employerName: employerName(lines),
    pan: employeePan(lines),
    fy: financialYear(lines),
    grossSalary: grossSalaryPaise(lines),
    exemptAllowances: exemptAllowancesPaise(lines),
    stdDedCalculated: stdDeductionPaise(lines),
    salaryByQuarter: parts.salaryByQuarter,
    warnings: parts.warnings,
  };
  if (parts.tds !== undefined) summary.tds = parts.tds;
  const quarterSum = parts.salaryByQuarter.reduce((sum, value) => sum + value, 0);
  if (quartersReadable(parts) && quarterSum !== summary.grossSalary) {
    summary.warnings.push(
      `Part A paid/credited total (${quarterSum} paise) differs from the Part B gross salary (${summary.grossSalary} paise) - confirm the certificate.`,
    );
  }
  return summary;
}

const quartersReadable = (parts: PartA): boolean => parts.salaryByQuarter.length === 4;
