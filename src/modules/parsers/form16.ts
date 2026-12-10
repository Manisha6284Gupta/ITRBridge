// Task 10: Form 16 (Part A + Part B) parser over the pdf.js text layer.
// Layouts differ between TRACES and payroll generators, so extraction is
// anchor-driven: find the printed label cell, then read the money in its
// nearest row (rightmost money cell = the deductible column where a generator
// prints gross + deductible). Part B feeds the engine contract: the section-10
// exemption SPLIT (retirement vs old-regime allowances), s.16(iii), 80CCD(2)
// and the Chapter VI-A claims. Cross-checks against the form's own printed
// totals warn loudly on drift; a missing required field throws. Never a guess.
import { toPaise } from '../money/money';
import type { Form16Summary } from '../types';
import { NormalizeError } from './io/errors';

export interface Cell {
  x: number;
  text: string;
}

export interface Line {
  page: number;
  y: number;
  cells: Cell[];
}

/** How many rows below a label its value may sit (split label cells). */
const MAX_DOWN = 4;

/**
 * Lines from scanned pages: render each wanted page and read it with the
 * letter reader (OCR). Kept separate so the text-layer path below stays
 * exactly as it was for digital PDFs. Coordinates come back in PDF points
 * (the render scale is divided out), because the column tolerances in the
 * parsers below are written in points.
 */
async function scannedPdfLines(buf: ArrayBuffer, wanted: readonly number[]): Promise<Line[]> {
  const { imagesToLines, renderPdfPagesToImages, PDF_RENDER_SCALE } = await import('./ocr');
  const images = await renderPdfPagesToImages(buf, wanted);
  const lines: Line[] = [];
  for (const [index, image] of images.entries()) {
    const pageLines = await imagesToLines(image);
    // The letter reader reports one page; the printed page number is restored here.
    lines.push(
      ...pageLines.map((line) => ({
        page: wanted[index],
        y: line.y / PDF_RENDER_SCALE,
        cells: line.cells.map((cell) => ({ x: cell.x / PDF_RENDER_SCALE, text: cell.text })),
      })),
    );
  }
  return lines;
}

/** The warning every OCR read carries: a misread digit looks exactly like a true one. */
export const OCR_CONFIRM_WARNING = 'Read by letter recognition (OCR) - confirm every figure.';

/** What the lines were read by, so callers can ask for a human check on OCR reads. */
export interface ReadLinesDetailed {
  lines: Line[];
  /** True when any line came from the letter reader instead of a text layer. */
  viaOcr: boolean;
}

export async function readLines(buf: ArrayBuffer): Promise<Line[]> {
  return (await readLinesDetailed(buf)).lines;
}

export async function readLinesDetailed(buf: ArrayBuffer): Promise<ReadLinesDetailed> {
  // A standalone photo or scan never reaches the PDF reader: it goes straight
  // to the letter reader, which returns the same Line shape as the text layer.
  const { isImageBytes, imagesToLines } = await import('./ocr');
  if (isImageBytes(buf)) return { lines: await imagesToLines(buf), viaOcr: true };

  // pdf.js takes ownership of the buffer it is given (it may detach it), and a
  // scanned copy is opened a second time to render its pages — so keep a copy
  // for that before the text layer reads anything.
  const bytesCopy = buf.slice(0);

  // The legacy build runs in Node (tests) and browsers alike; the main entry
  // assumes DOM globals at import time.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // shortcut: the host must serve pdf.worker.mjs alongside the app; the browser
  // build cannot fall back to the Node fake worker. A dedicated worker has no
  // `window`, so the filing worker would never configure pdf.js without this.
  const inWorker = typeof globalThis !== 'undefined' && 'WorkerGlobalScope' in globalThis;
  if ((typeof window !== 'undefined' || inWorker) && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.mjs',
      import.meta.url,
    ).href;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  // Text-layer lines per page, top row first (PDF y grows upwards).
  const digital: Line[][] = [];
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
    const pageLines: Line[] = [];
    for (const [y, cells] of byY) {
      cells.sort((a, b) => a.x - b.x);
      pageLines.push({ page: pageNo, y, cells });
    }
    pageLines.sort((a, b) => b.y - a.y);
    digital.push(pageLines);
  }

  // A page with no text layer is a photographed/scanned page, even when its
  // neighbours are digital. Read exactly those pages with the letter reader
  // and merge them back in page order; a fully digital PDF never reaches this.
  const wanted = digital.flatMap((pageLines, index) => (pageLines.length === 0 ? [index + 1] : []));
  if (wanted.length === 0) {
    return { lines: digital.flat(), viaOcr: false };
  }
  // If reading the scanned pages is impossible here (no canvas, the reader
  // fails), the text-layer result stands exactly as before, so each parser
  // refuses loudly as it always has.
  const scanned = await scannedPdfLines(bytesCopy, wanted).catch(() => [] as Line[]);
  if (scanned.length === 0) {
    return { lines: digital.flat(), viaOcr: false };
  }
  const lines: Line[] = [];
  for (const [index, pageLines] of digital.entries()) {
    lines.push(...pageLines, ...scanned.filter((line) => line.page === index + 1));
  }
  return { lines, viaOcr: true };
}

const MONEY = /^\(?-?[\d,]+(?:\.\d{1,2})?\)?$/;
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
const TAN_RE = /^[A-Z]{4}\d{5}[A-Z]$/;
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

/**
 * Money for a printed row whose label may wrap across cells/lines: the money
 * row nearest the label (±2 lines, same page), rightmost money cell on it
 * (Chapter VI-A prints Gross then Deductible — the deductible is rightmost).
 */
function labelAmount(lines: Line[], pattern: RegExp): number | undefined {
  const hit = labelLine(lines, pattern);
  if (!hit) return undefined;
  return amountNear(lines, hit.index);
}

/** Money on the nearest row to a located label (rightmost money = deductible column). */
function amountNear(lines: Line[], index: number): number | undefined {
  const page = lines[index].page;
  const candidates: Array<{ line: Line; distance: number; below: boolean }> = [];
  for (let i = Math.max(0, index - 2); i <= Math.min(lines.length - 1, index + 2); i += 1) {
    if (lines[i].page !== page) continue;
    if (lines[i].cells.some((cell) => isMoney(cell.text))) {
      candidates.push({ line: lines[i], distance: Math.abs(i - index), below: i > index });
    }
  }
  if (candidates.length === 0) return undefined;
  // Wrapped labels can put the code/amount row below the first label line and
  // an unrelated row above; on an equal distance the row BELOW wins.
  candidates.sort((a, b) => a.distance - b.distance || Number(b.below) - Number(a.below));
  const cells = candidates[0].line.cells
    .filter((cell) => isMoney(cell.text))
    .sort((a, b) => a.x - b.x);
  return moneyPaise(cells[cells.length - 1].text);
}

/**
 * Letter-spaced labels ("A m o u n t of any other exemption") break normal
 * matching; compare whitespace-collapsed lowercase text instead.
 */
function compactLabelAmount(lines: Line[], compactNeedle: string): number | undefined {
  for (const [index, line] of lines.entries()) {
    const cell = line.cells.find((entry) => entry.text.replace(/\s+/g, '').toLowerCase().startsWith(compactNeedle));
    if (cell) return amountNear(lines, index);
  }
  return undefined;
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

/** Employer address as printed (raw lines, left column); mapping to city/state is a user confirmation. */
function employerAddressText(lines: Line[]): string | undefined {
  const hit = labelLine(lines, /name and address of the employer/i);
  if (!hit) return undefined;
  const page = lines[hit.index].page;
  const name = employerName(lines);
  const parts: string[] = [];
  for (let i = hit.index + 1; i < Math.min(lines.length, hit.index + 1 + 10); i += 1) {
    if (lines[i].page !== page) break;
    const text = lines[i].cells
      .filter((cell) => Math.abs(cell.x - hit.label.x) < 240)
      .map((cell) => cell.text)
      .join(' ')
      .trim();
    if (text === '') continue;
    if (/pan of the|tan of the|assessment year|name and address of the employee/i.test(text)) break;
    if (text.includes('@') || !/[A-Za-z]/.test(text)) continue;
    if (text === name || text.startsWith(name) || name.startsWith(text)) continue;
    parts.push(text);
    if (parts.length >= 3) break;
  }
  return parts.length > 0 ? parts.join(', ') : undefined;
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

/** Employer TAN: printed in Part A; absent in a Part-B-only annexure (never inferred). */
function employerTan(lines: Line[]): string | undefined {
  const hit = labelLine(lines, /tan of the deductor|tan of employer/i);
  if (!hit) return undefined;
  const page = lines[hit.index].page;
  for (let i = hit.index; i < Math.min(lines.length, hit.index + 1 + MAX_DOWN); i += 1) {
    if (lines[i].page !== page) break;
    const tans = lines[i].cells.filter((cell) => TAN_RE.test(cell.text.replace(/\s/g, '')));
    if (tans.length > 0) return nearest(tans, hit.label.x).text.replace(/\s/g, '');
  }
  return undefined;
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

/** Part B 2(h): total exemption claimed under section 10 (the printed total). */
function exemptTotalPaise(lines: Line[]): number {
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

interface Section10 {
  /** 2(a) LTA, 2(e) HRA, 2(g) other: old-regime-only allowances. */
  allowances?: number;
  /** 2(b)+2(c)+2(d): gratuity + commuted pension + leave encashment (both regimes). */
  retirement?: number;
  total: number;
  warnings: string[];
  /** Known line items with their statutory code; 2(f)/2(g) has no code and stays out. */
  items: Array<{ code: string; amount: number }>;
}

/**
 * Section 10 split. The engine needs retirement exemptions (both regimes) apart
 * from allowances (old only); a missing part is a warning, never an inference.
 */
export function section10(lines: Line[], warnings: string[]): Section10 {
  const total = exemptTotalPaise(lines);
  const parts = {
    lta: labelAmount(lines, /travel concession or assistance/i),
    gratuity: labelAmount(lines, /death-cum-retirement gratuity/i),
    commuted: labelAmount(lines, /commuted value of pension/i),
    leave: labelAmount(lines, /cash equivalent of leave salary encashment/i),
    hra: labelAmount(lines, /house rent allowance/i),
    // 2(f) is the break-up placeholder; some layouts letter-space the label.
    otherExemption: labelAmount(lines, /^amount of any other exemption/i)
      ?? compactLabelAmount(lines, 'amountofanyotherexemption'),
    other: labelAmount(lines, /total amount of any other exemption under section 10/i),
  };
  const retirementPatterns = {
    gratuity: /death-cum-retirement gratuity/i,
    commuted: /commuted value of pension/i,
    leave: /cash equivalent of leave salary encashment/i,
  } as const;
  const retirementKeys = ['gratuity', 'commuted', 'leave'] as const;
  const labelPrinted = (pattern: RegExp): boolean => labelLine(lines, pattern) !== null;
  const unreadable = retirementKeys.filter(
    (key) => labelPrinted(retirementPatterns[key]) && parts[key] === undefined,
  );
  let retirement: number | undefined;
  if (unreadable.length > 0) {
    warnings.push(
      `Section 10 retirement-exemption line(s) printed but unreadable (${unreadable.join(', ')}) - retirement exemptions stay unavailable; confirm the certificate.`,
    );
  } else if (retirementKeys.some((key) => parts[key] === undefined)) {
    // A layout that omits a zero line: accept 0 only when the printed total closes.
    const allowancesKnown = parts.lta !== undefined && parts.hra !== undefined && parts.other !== undefined;
    const tentative = retirementKeys.reduce<number>((sum, key) => sum + (parts[key] ?? 0), 0);
    const closed = allowancesKnown
      && tentative + (parts.lta as number) + (parts.hra as number) + (parts.other as number) === total;
    if (closed) {
      retirement = tentative;
      warnings.push(
        'Section 10 retirement line(s) not printed - treated as 0 because the printed exemption total closes arithmetically.',
      );
    } else {
      warnings.push(
        'Section 10 retirement-exemption lines (10(10)/10(10A)/10(10AA)) could not all be read - retirement exemptions stay unavailable; confirm the certificate.',
      );
    }
  } else {
    retirement = retirementKeys.reduce<number>((sum, key) => sum + (parts[key] as number), 0);
  }
  let allowances: number | undefined;
  if (retirement !== undefined) {
    allowances = total - retirement;
    if (allowances < 0) {
      warnings.push('Section 10 retirement exemptions exceed the printed exemption total - confirm the certificate.');
      allowances = undefined;
    }
  }
  const all = [parts.lta, parts.hra, parts.other];
  if (all.some((value) => value === undefined)) {
    warnings.push('Section 10 allowance lines (10(5)/10(13A)/other) could not all be read - confirm the certificate.');
  } else if (retirement !== undefined) {
    const composed = (parts.lta as number) + (parts.hra as number) + (parts.other as number) + retirement;
    if (composed !== total) {
      warnings.push(
        `Section 10 line items (${composed} paise) do not match the printed exemption total (${total} paise) - confirm the certificate.`,
      );
    }
  }
  if (parts.otherExemption !== undefined && parts.other !== undefined && parts.otherExemption !== parts.other) {
    warnings.push(
      `Section 10 2(f) (${parts.otherExemption} paise) and 2(g) (${parts.other} paise) disagree - confirm the certificate.`,
    );
  }
  // 10(10C) VRS / 10(14) allowances are both-regime exemptions in law; the
  // "other exemptions" bucket is treated as old-regime allowances like the
  // oracle's exempt_allowances. Flag it so the user can adjust manually.
  if ((parts.other ?? 0) > 0) {
    warnings.push(
      'Other section-10 exemptions are treated as old-regime allowances; if any is a 10(10C)/10(14) exemption, adjust the regimes manually.',
    );
  }
  const items = [
    { code: '10(5)', amount: parts.lta },
    { code: '10(10)', amount: parts.gratuity },
    { code: '10(10A)', amount: parts.commuted },
    { code: '10(10AA)', amount: parts.leave },
    { code: '10(13A)', amount: parts.hra },
  ].filter((item): item is { code: string; amount: number } => item.amount !== undefined && item.amount > 0);
  return { allowances, retirement, total, warnings, items };
}

/**
 * Part A summary: Q1–Q4 rows carry (amount paid/credited, tax deducted,
 * deposited); the following "Total (Rs.)" row sums them. The printed column
 * order is the assumption; anything else is a warning, not a guess.
 */
function partA(lines: Line[]): { tds?: number; salaryByQuarter: number[]; warnings: string[] } {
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
    return {
      salaryByQuarter: [],
      warnings: [
        'Part A summary was not found (or not readable): TDS and quarterly salary are unavailable - attach the employer Part A certificate to claim the tax credit.',
      ],
    };
  }
  return { tds: total[1], salaryByQuarter: quarters.map((amounts) => amounts[0]), warnings: [] };
}

/** Part B 1(e): salary reported from other employer(s) — this parser reads one certificate only. */
export function otherEmployerSalary(lines: Line[]): number | undefined {
  return labelAmount(lines, /reported total amount of salary received from other employer/i);
}

/** Part B 16(ii): entertainment allowance claimed (deductible only for government employers). */
export function entertainmentAllowance16ii(lines: Line[]): number | undefined {
  return labelAmount(lines, /entertainment allowance under section 16\s*\(ii\)/i);
}

/**
 * Chapter VI-A deductible amounts (exported for drift tests). 80C+80CCC share
 * one bucket; 80CCD(1) is kept separate because it has its own 10%-of-salary
 * sub-cap inside the same ₹1.5L aggregate.
 */
export function chapterVia(lines: Line[]): Form16Summary['deductionsOld'] {
  const ded = {
    c80: labelAmount(lines, /life insurance premia/i),
    ccc: labelAmount(lines, /certain pension funds/i),
    ccd1: labelAmount(lines, /contribution by taxpayer to pension scheme/i),
    ccd1b: labelAmount(lines, /notified pension scheme/i),
    d80: labelAmount(lines, /health insurance premia/i),
    dd80: labelAmount(lines, /maintenance including medical treatment of a dependent/i),
    ddb80: labelAmount(lines, /medical treatment.*specified disease/i),
    u80: labelAmount(lines, /deduction in respect of a person with disability/i),
    e80: labelAmount(lines, /interest on loan taken for higher/i),
    ee80: labelAmount(lines, /loan taken for residential house property/i),
    eea80: labelAmount(lines, /affordable residential house property/i),
    eeb80: labelAmount(lines, /electric vehicle/i),
    g80: labelAmount(lines, /donations to certain funds/i),
    gga80: labelAmount(lines, /scientific research|rural development/i),
    ggc80: labelAmount(lines, /political parties/i),
    tta: labelAmount(lines, /interest on deposits in savings account/i),
    other: labelAmount(lines, /total of amount deductible under any other provision/i),
  };
  const deductions: Form16Summary['deductionsOld'] = {};
  const c80Parts = [ded.c80, ded.ccc];
  if (c80Parts.some((value) => value !== undefined)) {
    const sum = c80Parts.reduce<number>((total, value) => total + (value ?? 0), 0);
    if (sum > 0) deductions['80c'] = sum;
  }
  if ((ded.ccd1 ?? 0) > 0) deductions['80ccd_1'] = ded.ccd1;
  if ((ded.ccd1b ?? 0) > 0) deductions['80ccd_1b'] = ded.ccd1b;
  if ((ded.d80 ?? 0) > 0) deductions['80d'] = ded.d80;
  if ((ded.e80 ?? 0) > 0) deductions['80e'] = ded.e80;
  if ((ded.g80 ?? 0) > 0) deductions['80g'] = ded.g80;
  if ((ded.dd80 ?? 0) > 0) deductions['80dd'] = ded.dd80;
  if ((ded.ddb80 ?? 0) > 0) deductions['80ddb'] = ded.ddb80;
  if ((ded.u80 ?? 0) > 0) deductions['80u'] = ded.u80;
  if ((ded.ee80 ?? 0) > 0) deductions['80ee'] = ded.ee80;
  if ((ded.eea80 ?? 0) > 0) deductions['80eea'] = ded.eea80;
  if ((ded.eeb80 ?? 0) > 0) deductions['80eeb'] = ded.eeb80;
  if ((ded.gga80 ?? 0) > 0) deductions['80gga'] = ded.gga80;
  if ((ded.ggc80 ?? 0) > 0) deductions['80ggc'] = ded.ggc80;
  if ((ded.tta ?? 0) > 0) deductions['80tta_ttb'] = ded.tta;
  if ((ded.other ?? 0) > 0) deductions.other = ded.other;
  return deductions;
}

/**
 * Parse a Form 16 PDF into the contract summary. `buf` may be the full
 * certificate (Part A + Part B) or a Part B-only annexure; the latter yields
 * no TDS/quarterly salary and a warning. Part B line items are cross-checked
 * against the form's own printed totals; drift is a warning, never silence.
 */
export async function parseForm16(buf: ArrayBuffer): Promise<Form16Summary> {
  const { lines, viaOcr } = await readLinesDetailed(buf);
  const warnings: string[] = viaOcr ? [OCR_CONFIRM_WARNING] : [];

  const section10Result = section10(lines, warnings);
  const partsA = partA(lines);
  warnings.push(...partsA.warnings);

  const professionalTax = labelAmount(lines, /tax on employment under section 16\s*\(iii\)/i);
  if (professionalTax === undefined) {
    warnings.push('Section 16(iii) professional tax could not be read - confirm the certificate.');
  }
  const entertainment = entertainmentAllowance16ii(lines);
  const employerNps = labelAmount(lines, /contribution by employer to pension/i);
  if (employerNps === undefined) {
    warnings.push('Section 80CCD(2) employer NPS could not be read - confirm the certificate.');
  }

  const grossSalary = grossSalaryPaise(lines);
  const salary17_1 = labelAmount(lines, /salary as per provisions contained in section 17\s*\(1\)/i);
  const perquisites17_2 = labelAmount(lines, /value of perquisites under section 17\s*\(2\)/i);
  const profits17_3 = labelAmount(lines, /profits in lieu of salary under section 17\s*\(3\)/i);
  const composition = [salary17_1, perquisites17_2, profits17_3];
  if (composition.some((value) => value === undefined)) {
    warnings.push('Salary composition (17(1)/17(2)/17(3)) could not be read - confirm the certificate.');
  } else if (composition.reduce<number>((sum, value) => sum + (value as number), 0) !== grossSalary) {
    warnings.push(
      `Salary composition (${composition.reduce<number>((sum, value) => sum + (value as number), 0)} paise) does not match the printed gross salary (${grossSalary} paise) - confirm the certificate.`,
    );
  }
  const tan = employerTan(lines);
  if (tan === undefined) {
    warnings.push('Employer TAN could not be read - the salary TDS row will need manual entry.');
  }

  const deductionsOld = chapterVia(lines);

  const chapterTotal = labelAmount(lines, /aggregate of deductible amount under chapter vi-a/i);
  if (chapterTotal === undefined) {
    warnings.push('Chapter VI-A aggregate line could not be read - the Chapter VI-A cross-check was skipped.');
  } else {
    const composed = Object.values(deductionsOld).reduce<number>((total, value) => total + (value ?? 0), 0)
      + (employerNps ?? 0);
    if (composed !== chapterTotal) {
      warnings.push(
        `Chapter VI-A line items (${composed} paise) do not match the printed aggregate (${chapterTotal} paise) - confirm the certificate; a missing 80CCD(1) line means its 10%-of-salary sub-cap cannot be proven.`,
      );
    }
  }

  const reportedHouseProperty = labelAmount(lines, /income \(or admissible loss\) from house property reported/i);
  if (reportedHouseProperty === undefined) {
    warnings.push('Part B line 7(a) (house-property income offered for TDS) could not be read - confirm the certificate.');
  }  const reportedOtherSources = labelAmount(lines, /income under the head other sources offered for tds/i);
  if (reportedOtherSources === undefined) {
    warnings.push('Part B line 7(b) (other-sources income offered for TDS) could not be read - confirm the certificate.');
  }
  const reportedTotal = labelAmount(lines, /total amount of other income reported by the employee/i);
  if (reportedTotal === undefined) {
    warnings.push('Part B line 8 total could not be read - the other-income cross-check was skipped.');
  } else if (reportedHouseProperty !== undefined
    && reportedOtherSources !== undefined
    && reportedHouseProperty + reportedOtherSources !== reportedTotal) {
    warnings.push(
      `Part B other-income lines (${reportedHouseProperty + reportedOtherSources} paise) do not match the printed total (${reportedTotal} paise) - confirm the certificate.`,
    );
  }

  const otherEmployer = otherEmployerSalary(lines);
  if ((otherEmployer ?? 0) > 0) {
    warnings.push(
      `Part B line 1(e) reports salary from other employer(s) (${otherEmployer} paise) - include those certificates so the aggregate matches.`,
    );
  }
  const addressText = employerAddressText(lines);

  const summary: Form16Summary = {
    employerName: employerName(lines),
    pan: employeePan(lines),
    fy: financialYear(lines),
    grossSalary,
    exemptTotal: section10Result.total,
    stdDedCalculated: stdDeductionPaise(lines),
    deductionsOld,
    salaryByQuarter: partsA.salaryByQuarter,
    warnings,
    section10Items: section10Result.items,
  };
  if (tan !== undefined) summary.employerTan = tan;
  if (addressText !== undefined) summary.employerAddressText = addressText;
  if (otherEmployer !== undefined) summary.otherEmployerSalary = otherEmployer;
  if (salary17_1 !== undefined) summary.salary17_1 = salary17_1;
  if (perquisites17_2 !== undefined) summary.perquisites17_2 = perquisites17_2;
  if (profits17_3 !== undefined) summary.profits17_3 = profits17_3;
  if (section10Result.retirement !== undefined) summary.exemptRetirement = section10Result.retirement;
  if (section10Result.allowances !== undefined) summary.exemptAllowances = section10Result.allowances;
  if (professionalTax !== undefined) summary.professionalTax = professionalTax;
  if (entertainment !== undefined) summary.entertainmentAllowance = entertainment;
  if (employerNps !== undefined) summary.employerNps = employerNps;
  if (reportedHouseProperty !== undefined) summary.reportedHouseProperty = reportedHouseProperty;
  if (reportedOtherSources !== undefined) summary.reportedOtherSources = reportedOtherSources;
  if (partsA.tds !== undefined) summary.tds = partsA.tds;

  const quarterSum = partsA.salaryByQuarter.reduce((sum, value) => sum + value, 0);
  if (partsA.salaryByQuarter.length === 4 && quarterSum !== summary.grossSalary) {
    summary.warnings.push(
      `Part A paid/credited total (${quarterSum} paise) differs from the Part B gross salary (${summary.grossSalary} paise) - confirm the certificate.`,
    );
  }
  return summary;
}
