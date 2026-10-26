// Broker normalization: one P&L row becomes one BrokerRow (Option A copy of
// TallyBridge normalize/broker.ts). Column aliases and segment maps live in
// data/profiles; this file executes them. Money is parsed through the same
// paise-exact reader as the money module. Task 9 extension: optional
// ISIN/buyDate/sellDate columns and the turnover export the gates consume.
import type { BrokerRow, BrokerSegment } from '../types';
import { addMoney, magnitude, parseAmount, parseAmountUnits, toPaise } from '../money/money';
import { normalizeHeader } from './io/detect';
import { NormalizeError } from './io/errors';
import type { Profile } from './io/profiles';
import type { Table } from './io/readFile';

export interface BrokerTotals {
  pnl: string;
}

/** How a broker table is read: a profile's columns, or a statement block's. */
export interface BrokerReadOptions {
  /** Column map to read (a statement block's); the profile's columns otherwise. */
  columns?: Record<string, string>;
  /** Segment for a table with no segment column (a statement block's). */
  segment?: string;
}

const SEGMENTS = new Set<string>(['EQ_DELIVERY', 'EQ_INTRADAY', 'FNO', 'OTHER']);

const TOTAL_LABELS = new Set(['sub total', 'subtotal', 'grand total', 'grandtotal', 'total']);

/** True for a statement's own total row: "Sub total", "GRAND TOTAL", "Total". */
export function isTotalLabel(value: string): boolean {
  return TOTAL_LABELS.has(normalizeHeader(value));
}

function asSegment(value: string, where: string): BrokerSegment {
  if (!SEGMENTS.has(value)) throw new NormalizeError(`${where}: unknown segment "${value}".`);
  return value as BrokerSegment;
}

function columnIndex(table: Table, column: string): number {
  const key = normalizeHeader(column);
  const index = table.headers.findIndex((header) => normalizeHeader(header) === key);
  if (index < 0) throw new NormalizeError(`The file is missing the "${column}" column.`);
  return index;
}

function fieldColumn(table: Table, columns: Record<string, string>, field: string): string | undefined {
  const candidates = Object.keys(columns).filter((column) => columns[column] === field);
  return candidates.find((column) =>
    table.headers.some((header) => normalizeHeader(header) === normalizeHeader(column)),
  );
}

function requiredIndex(table: Table, columns: Record<string, string>, field: string, where: string): number {
  const column = fieldColumn(table, columns, field);
  if (!column) throw new NormalizeError(`${where} has no ${field} column in this file.`);
  return columnIndex(table, column);
}

function optionalIndex(table: Table, columns: Record<string, string>, field: string): number | undefined {
  const column = fieldColumn(table, columns, field);
  if (!column) return undefined;
  const key = normalizeHeader(column);
  const index = table.headers.findIndex((header) => normalizeHeader(header) === key);
  return index < 0 ? undefined : index;
}

function cell(row: string[], index: number | undefined): string {
  return index === undefined ? '' : (row[index] ?? '').trim();
}

function money(
  row: string[],
  index: number | undefined,
  label: string,
  rowNumber: number,
  required: boolean,
): string {
  const raw = cell(row, index);
  if (raw === '') {
    if (required) throw new NormalizeError(`Row ${rowNumber}: ${label} is blank.`);
    return '0.00';
  }
  try {
    return parseAmount(raw);
  } catch {
    throw new NormalizeError(`Row ${rowNumber}: cannot read ${label} "${raw}".`);
  }
}

function assetClass(value: string, rowNumber: number): 'UNLISTED_SHARES' | 'DEBT_FUND' | undefined {
  if (value === '') return undefined;
  if (value === 'UNLISTED_SHARES' || value === 'DEBT_FUND') return value;
  throw new NormalizeError(`Row ${rowNumber}: unknown asset class "${value}".`);
}

function quantity(row: string[], index: number, rowNumber: number): string {
  const raw = cell(row, index).replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) {
    throw new NormalizeError(`Row ${rowNumber}: cannot read quantity "${raw}".`);
  }
  return raw;
}

/**
 * One P&L table becomes one BrokerRow per trade. The segment column is
 * optional: a statement block carries its own segment, and a flat sheet falls
 * back to the profile's default. A total row ("Sub total", "GRAND TOTAL") is
 * the table's own sum, never a trade. Empty ISIN/date cells stay `undefined`.
 */
export function normalizeBroker(
  table: Table,
  profile: Profile,
  options: BrokerReadOptions = {},
): BrokerRow[] {
  if (profile.bridge !== 'broker') {
    throw new NormalizeError(`Profile ${profile.id} is not a broker profile.`);
  }
  const columns = options.columns ?? profile.columns ?? {};
  const segmentRule = profile.segments;
  const fallback = options.segment ?? segmentRule?.default;
  const where = `Profile ${profile.id}`;

  const symbolIndex = requiredIndex(table, columns, 'symbol', where);
  const segmentIndex = optionalIndex(table, columns, 'segment');
  const qtyIndex = requiredIndex(table, columns, 'qty', where);
  const buyIndex = requiredIndex(table, columns, 'buy_value', where);
  const sellIndex = requiredIndex(table, columns, 'sell_value', where);
  const pnlIndex = requiredIndex(table, columns, 'pnl', where);
  const brokerageIndex = optionalIndex(table, columns, 'brokerage');
  const taxesIndex = optionalIndex(table, columns, 'taxes');
  const sttIndex = optionalIndex(table, columns, 'stt');
  const assetClassIndex = optionalIndex(table, columns, 'asset_class');
  const fmvIndex = optionalIndex(table, columns, 'fmv_31_jan_2018');
  const isinIndex = optionalIndex(table, columns, 'isin');
  const buyDateIndex = optionalIndex(table, columns, 'buy_date');
  const sellDateIndex = optionalIndex(table, columns, 'sell_date');

  const lookup = new Map(
    Object.entries(segmentRule?.map ?? {}).map(([key, value]) => [key.trim().toLowerCase(), value]),
  );
  const segmentOf = (value: string, rowNumber: number): BrokerSegment => {
    if (segmentIndex === undefined) {
      if (!fallback) {
        throw new NormalizeError(
          `Profile ${profile.id}: the file has no segment column and the profile declares no segment.`,
        );
      }
      return asSegment(fallback, `Profile ${profile.id}`);
    }
    const mapped = lookup.get(value.trim().toLowerCase()) ?? fallback;
    if (!mapped) {
      throw new NormalizeError(`Row ${rowNumber}: unknown ${segmentRule?.column ?? 'segment'} "${value}".`);
    }
    return asSegment(mapped, `Profile ${profile.id}`);
  };

  const rows: BrokerRow[] = [];
  table.rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const symbol = cell(row, symbolIndex);
    // A total row is the block's own sum; a blank row is not a trade either.
    if (symbol === '' || isTotalLabel(symbol)) return;
    const parsed: BrokerRow = {
      symbol,
      segment: segmentOf(cell(row, segmentIndex), rowNumber),
      qty: quantity(row, qtyIndex, rowNumber),
      buy_value: money(row, buyIndex, 'buy value', rowNumber, true),
      sell_value: money(row, sellIndex, 'sell value', rowNumber, true),
      brokerage: money(row, brokerageIndex, 'brokerage', rowNumber, false),
      taxes: money(row, taxesIndex, 'taxes', rowNumber, false),
      pnl: money(row, pnlIndex, 'P&L', rowNumber, true),
    };
    if (sttIndex !== undefined && cell(row, sttIndex) !== '') {
      parsed.stt = money(row, sttIndex, 'STT', rowNumber, false);
    }
    const parsedAssetClass = assetClass(cell(row, assetClassIndex), rowNumber);
    if (parsedAssetClass !== undefined) parsed.assetClass = parsedAssetClass;
    if (fmvIndex !== undefined && cell(row, fmvIndex) !== '') {
      // The 112A FMV per share allows four decimals; validate at that scale and
      // keep the stated value — classifyCG computes the total exactly.
      const raw = cell(row, fmvIndex);
      try {
        parseAmountUnits(raw, 4);
      } catch {
        throw new NormalizeError(`Row ${rowNumber}: cannot read 31-Jan-2018 FMV "${raw}".`);
      }
      parsed.fmv31Jan2018 = raw;
    }
    const isin = cell(row, isinIndex);
    if (isin !== '') parsed.isin = isin;
    const buyDate = cell(row, buyDateIndex);
    if (buyDate !== '') parsed.buyDate = buyDate;
    const sellDate = cell(row, sellDateIndex);
    if (sellDate !== '') parsed.sellDate = sellDate;
    rows.push(parsed);
  });
  return rows;
}

/** Sum of the P&L column; reconciles against the sheet's own total when it has one. */
export function brokerTotals(rows: BrokerRow[]): BrokerTotals {
  return { pnl: rows.reduce((total, row) => addMoney(total, row.pnl), '0.00') };
}

/**
 * Turnover for the s.44AB gates (Task 8): absolute buy + sell values per
 * segment, in paise. Delivery/other segments are not turnover heads here.
 */
export function deriveTurnover(rows: BrokerRow[]): { fno: number; intraday: number } {
  let fno = 0;
  let intraday = 0;
  for (const row of rows) {
    if (row.segment !== 'FNO' && row.segment !== 'EQ_INTRADAY') continue;
    const value = toPaise(magnitude(row.buy_value)) + toPaise(magnitude(row.sell_value));
    if (row.segment === 'FNO') fno += value;
    else intraday += value;
  }
  return { fno, intraday };
}
