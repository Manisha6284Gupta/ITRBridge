// Broker statements (Angel One, Upstox): a file of blocks, not one flat trade
// table. Carved from TallyBridge shapes/brokerStatement.ts — the voucher
// planner and row-P&L identity checks are dropped; the reader and block matcher
// stay. Each block's table is the candidate whose headers satisfy the block's
// match and whose rows read as that block; a block ends at its own terminator.
// A total row is never a trade; the charges block books once (period charges).
import type { BrokerRow } from '../types';
import { addMoney, magnitude, negate, parseAmount } from '../money/money';
import { normalizeHeader } from './io/detect';
import { NormalizeError } from './io/errors';
import type { Profile, StatementBlock } from './io/profiles';
import type { Table } from './io/readFile';
import { isTotalLabel, normalizeBroker } from './broker';

/** The most a statement's own total may drift from the rows it sums (paise). */
const TOTAL_TOLERANCE_PAISE = 2;

/**
 * Raised when a table's rows are not this block's rows, so the matcher tries
 * the next candidate. The charges block and the Gross/Net summary above it
 * carry the same two headers; only the charges block ends in TOTAL.
 */
class NotThisBlockError extends Error {}

const key = (value: string): string => normalizeHeader(value);

function sheetMatches(block: StatementBlock, table: Table): boolean {
  if (!block.sheet || block.sheet.length === 0) return true;
  if (table.sheet === undefined) return false;
  return block.sheet.some((alias) => key(alias) === key(table.sheet as string));
}

function headersSatisfy(table: Table, groups: string[][]): boolean {
  const headers = new Set(table.headers.map(key));
  return groups.every((group) => group.some((alias) => headers.has(key(alias))));
}

function fieldIndex(table: Table, columns: Record<string, string>, field: string, where: string): number {
  for (const source of Object.keys(columns)) {
    if (columns[source] !== field) continue;
    const index = table.headers.findIndex((header) => key(header) === key(source));
    if (index >= 0) return index;
  }
  throw new NormalizeError(`${where} has no ${field} column.`);
}

function optionalFieldIndex(table: Table, columns: Record<string, string>, field: string): number | undefined {
  try {
    return fieldIndex(table, columns, field, '');
  } catch {
    return undefined;
  }
}

function cell(row: string[], index: number | undefined): string {
  return index === undefined ? '' : (row[index] ?? '').trim();
}

function amount(raw: string, where: string): string {
  try {
    return parseAmount(raw);
  } catch {
    throw new NormalizeError(`${where}: cannot read the amount "${raw}".`);
  }
}

/** True when a row repeats the table's own header row (the next block starts). */
function isRepeatedHeader(table: Table, row: string[]): boolean {
  const headers = table.headers.map(key).filter((header) => header !== '');
  const cells = row.map(key).filter((value) => value !== '');
  if (headers.length < 2 || headers.length !== cells.length) return false;
  return headers.every((header, index) => header === cells[index]);
}

/** True when a non-negative paise string is at most `paise` paise. */
function withinPaise(value: string, paise: number): boolean {
  const [whole = '0', fraction = ''] = value.split('.');
  return Number(whole) === 0 && Number(`${fraction}00`.slice(0, 2)) <= paise;
}

/** The difference between a total the file states and the rows it sums. */
function checkTotal(stated: string, sum: string, where: string, what: string): void {
  const difference = addMoney(stated, negate(sum));
  if (!withinPaise(magnitude(difference), TOTAL_TOLERANCE_PAISE)) {
    throw new NormalizeError(
      `${where}: the ${what} ${stated} does not reconcile with its rows (${sum}); the difference is ${difference}.`,
    );
  }
}

export interface StatementChargeRow {
  kind: 'charge';
  label: string;
  amount: string;
}

export interface StatementSummaryRow {
  kind: 'summary';
  label: string;
  amount: string;
}

export type ShapeRow = BrokerRow | StatementChargeRow | StatementSummaryRow;

/**
 * A trades block: every row until the block's own total row. The block's Sub
 * total must agree with the rows it sums (the real files drift by up to two
 * paise, never more).
 */
function readTrades(block: StatementBlock, table: Table, profile: Profile): BrokerRow[] {
  const where = `Profile ${profile.id}: the ${block.segment ?? block.kind} block`;
  const symbolIndex = fieldIndex(table, block.columns ?? {}, 'symbol', where);

  let end = table.rows.length;
  let totalRow: string[] | undefined;
  for (const [position, row] of table.rows.entries()) {
    if (isRepeatedHeader(table, row)) {
      end = position;
      break;
    }
    const symbol = cell(row, symbolIndex);
    if (symbol !== '' && isTotalLabel(symbol)) {
      end = position;
      totalRow = row;
      break;
    }
  }

  const body: Table = { ...table, rows: table.rows.slice(0, end) };
  const rows = normalizeBroker(body, profile, {
    columns: block.columns ?? {},
    segment: block.segment,
  });

  if (totalRow) {
    const stated = cell(totalRow, optionalFieldIndex(table, block.columns ?? {}, 'pnl'));
    if (stated !== '') {
      const sum = rows.reduce((total, row) => addMoney(total, row.pnl), '0.00');
      checkTotal(amount(stated, `${where} total`), sum, where, 'total P&L');
    }
  }
  return rows;
}

/**
 * A charges block: the label/amount lines, ending in the file's own TOTAL. A
 * table without that TOTAL (the Gross/Net summary above it) is not this block.
 */
function readCharges(block: StatementBlock, table: Table, profile: Profile): StatementChargeRow[] {
  const where = `Profile ${profile.id}: the charges block`;
  const labelIndex = fieldIndex(table, block.columns ?? {}, 'label', where);
  const amountIndex = fieldIndex(table, block.columns ?? {}, 'amount', where);

  const rows: StatementChargeRow[] = [];
  let total: string | undefined;
  for (const row of table.rows) {
    if (isRepeatedHeader(table, row)) break;
    const label = cell(row, labelIndex);
    if (label === '') continue;
    if (isTotalLabel(label)) {
      total = amount(cell(row, amountIndex), `${where} TOTAL`);
      break;
    }
    rows.push({ kind: 'charge', label, amount: amount(cell(row, amountIndex), `${where} "${label}"`) });
  }
  if (total === undefined) throw new NotThisBlockError('No TOTAL row in this table.');

  const sum = rows.reduce((running, charge) => addMoney(running, charge.amount), '0.00');
  checkTotal(total, sum, where, 'TOTAL');
  return rows;
}

/** A summary block: label/amount lines, read for context, never booked. */
function readSummary(block: StatementBlock, table: Table, profile: Profile): StatementSummaryRow[] {
  const where = `Profile ${profile.id}: the summary block`;
  const labelIndex = fieldIndex(table, block.columns ?? {}, 'label', where);
  const amountIndex = fieldIndex(table, block.columns ?? {}, 'amount', where);

  const rows: StatementSummaryRow[] = [];
  for (const row of table.rows) {
    if (isRepeatedHeader(table, row)) break;
    const label = cell(row, labelIndex);
    if (label === '' || isTotalLabel(label)) continue;
    rows.push({ kind: 'summary', label, amount: amount(cell(row, amountIndex), `${where} "${label}"`) });
  }
  return rows;
}

function readBlock(block: StatementBlock, table: Table, profile: Profile): ShapeRow[] {
  switch (block.kind) {
    case 'trades':
      return readTrades(block, table, profile);
    case 'charges':
      return readCharges(block, table, profile);
    case 'summary':
      return readSummary(block, table, profile);
    case 'skip':
      // A tab the profile knows and deliberately does not book; claimed so it
      // does not read as an unknown money sheet.
      return [];
  }
}

export interface StatementInput {
  tables: Table[];
}

export interface MatchedStatementBlock {
  block: StatementBlock;
  table: Table;
  rows: ShapeRow[];
}

/**
 * The table each declared block reads, in declaration order. A candidate is a
 * block's table when its headers satisfy the block's match and its rows read
 * as that block; a candidate another block owns is left for that block.
 */
export function matchStatementTables(input: StatementInput, profile: Profile): MatchedStatementBlock[] {
  const matched: MatchedStatementBlock[] = [];
  const claimed = new Set<Table>();
  for (const block of profile.statement ?? []) {
    const candidates = input.tables.filter(
      (table) =>
        !claimed.has(table) &&
        sheetMatches(block, table) &&
        (block.kind === 'skip' || headersSatisfy(table, block.match?.required ?? [])),
    );
    for (const candidate of candidates) {
      try {
        const rows = readBlock(block, candidate, profile);
        claimed.add(candidate);
        matched.push({ block, table: candidate, rows });
        break;
      } catch (error) {
        if (error instanceof NotThisBlockError) continue;
        throw error;
      }
    }
  }
  return matched;
}

/**
 * Read a whole statement into one tagged row stream: the trades of every
 * matched trades block, the period charges, and any summary lines. A declared
 * trades block the file does not carry contributes nothing; a missing charges
 * block is refused, because dropping the period's charges would lose money.
 * Any sheet carrying rows that no block read is refused — never a partial
 * statement that silently drops a money sheet.
 */
export function normalizeBrokerStatement(input: StatementInput, profile: Profile): ShapeRow[] {
  if (profile.shape !== 'broker_statement') {
    throw new NormalizeError(`Profile ${profile.id} is not a broker statement profile.`);
  }
  const blocks = profile.statement ?? [];
  if (blocks.length === 0) {
    throw new NormalizeError(`Profile ${profile.id} declares no statement blocks.`);
  }

  const matched = matchStatementTables(input, profile);
  if (!matched.some((entry) => entry.block.kind === 'trades')) {
    throw new NormalizeError(`The file carries no trades block of the ${profile.id} statement.`);
  }

  const bookedSheets = new Set(
    matched.map((entry) => entry.table.sheet).filter((name): name is string => name !== undefined),
  );
  const unbooked: string[] = [];
  for (const table of input.tables) {
    const sheet = table.sheet;
    if (sheet === undefined || bookedSheets.has(sheet)) continue;
    if (unbooked.includes(sheet)) continue;
    if (table.rows.length > 0) unbooked.push(sheet);
  }
  if (unbooked.length > 0) {
    throw new NormalizeError(
      `The file carries a sheet this import did not book: ${unbooked.map((name) => `'${name}'`).join(', ')}. Refusing to import a partial statement.`,
    );
  }

  const byBlock = new Map(matched.map((entry) => [entry.block, entry]));
  const rows: ShapeRow[] = [];
  for (const block of blocks) {
    const entry = byBlock.get(block);
    if (entry) {
      rows.push(...entry.rows);
      continue;
    }
    if (block.kind === 'charges') {
      throw new NormalizeError(
        `Profile ${profile.id}: the charges block is missing from this file; dropping it would lose money.`,
      );
    }
  }
  return rows;
}
