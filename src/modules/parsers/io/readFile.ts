// Workbook reading for broker files (Option A carve + Task 9 additions). SheetJS
// matrices become header-candidate tables; the header row may sit under a
// title/summary block. `tableFromWorkbook` also refuses ambiguity: two sheets
// detecting different profiles is an error, never a guess.
import * as XLSX from 'xlsx';
import type { WorkBook } from 'xlsx';
import { detectFormat } from './detect';
import { NormalizeError } from './errors';

export interface Table {
  /** The workbook's name; detection may use it as a tie-break hint. */
  name: string;
  headers: string[];
  rows: string[][];
  /** The sheet that was read, for workbooks. */
  sheet?: string;
}

const stripBom = (value: string): string => (value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);

function fromMatrix(matrix: string[][], name: string, sheet?: string): Table {
  const nonEmpty = matrix.filter((row) => row.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length === 0) throw new Error(`The sheet ${sheet ?? name} is empty.`);
  // Real exports sometimes carry Excel formula text inside a header cell
  // ("Commission (Rs.) =SUM(...)"). The formula is not part of the column name
  // and would break every alias; strip it at the reader boundary.
  const cleanHeader = (value: string): string => value.replace(/\s*=[\s\S]*$/, '').trim();
  const headers = nonEmpty[0].map((cell, index) => cleanHeader(index === 0 ? stripBom(cell) : cell));
  const rows = nonEmpty.slice(1).map((row) => {
    const cells = [...row];
    while (cells.length < headers.length) cells.push('');
    return cells.slice(0, headers.length);
  });
  return sheet ? { name, headers, rows, sheet } : { name, headers, rows };
}

/**
 * The header row may sit under a title/help/summary block. The Upstox realised
 * P&L layout puts the trade header at Excel row 26 under metadata rows; 30
 * keeps it readable.
 */
const MAX_HEADER_SCAN = 30;

/** Every plausible table in a sheet: each of the first 30 rows may be the header. */
export function headerCandidates(matrix: string[][], name: string, sheet?: string): Table[] {
  const nonEmpty = matrix.filter((row) => row.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length === 0) throw new Error(`The sheet ${sheet ?? name} is empty.`);

  const tables: Table[] = [];
  const lastStart = Math.min(nonEmpty.length - 1, MAX_HEADER_SCAN - 1);
  for (let start = 0; start <= lastStart; start += 1) {
    const headerRow = nonEmpty[start];
    const named = headerRow.filter((cell) => cell.trim() !== '');
    if (named.length < 2) continue;
    const data = nonEmpty.slice(start + 1);
    if (data.length === 0) continue;
    tables.push(fromMatrix([headerRow, ...data], name, sheet));
  }
  return tables.length > 0 ? tables : [fromMatrix(nonEmpty, name, sheet)];
}

export interface WorkbookTables {
  /** Every candidate table, for the statement matcher (one per block). */
  tables: Table[];
  /** The first candidate that detects a profile (the flat-shape entry point). */
  table: Table;
  /** Loud, non-fatal findings (e.g. a sheet with no readable table). */
  warnings: string[];
}

/**
 * SheetJS workbook -> candidate tables + the detected entry table. Refuses an
 * ambiguous workbook: two different broker profiles means the caller must not
 * guess which file this is.
 */
export function tableFromWorkbook(workbook: WorkBook, name = 'workbook.xlsx'): WorkbookTables {
  const warnings: string[] = [];
  const tables: Table[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils
      .sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', blankrows: false })
      .map((row) => row.map((cell) => String(cell ?? '')));
    try {
      tables.push(...headerCandidates(matrix, name, sheetName));
    } catch {
      // An empty sheet is not an error while another sheet may hold the data.
      warnings.push(`Sheet '${sheetName}' has no readable table.`);
    }
  }
  if (tables.length === 0) throw new NormalizeError(`The workbook ${name} has no readable sheets.`);

  const detected: Array<{ table: Table; profileId: string }> = [];
  for (const table of tables) {
    const result = detectFormat(table);
    if (result.bridge !== 'unknown') detected.push({ table, profileId: result.profile_id });
  }
  if (detected.length === 0) {
    throw new NormalizeError(`No broker profile matches any sheet of ${name}.`);
  }
  const profileIds = [...new Set(detected.map((entry) => entry.profileId))].sort();
  if (profileIds.length > 1) {
    throw new NormalizeError(
      `The workbook ${name} is ambiguous: sheets match profiles ${profileIds.join(', ')}. Refusing to guess.`,
    );
  }
  return { tables, table: detected[0].table, warnings };
}
