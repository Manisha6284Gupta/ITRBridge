// The app's workbook entry point. `brokerStatement` already reads statement-shaped profiles; the
// defect this file pins is that `brokerRowsFromWorkbook` never called it (R9).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { brokerReadFromWorkbook, brokerRowsFromWorkbook } from '../../src/core/orchestrator';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/broker');

const fixtureWorkbook = (name: string): XLSX.WorkBook =>
  XLSX.read(readFileSync(join(FIXTURES, name)), { type: 'buffer' });

describe('the app reads a statement-shaped workbook through the statement reader', () => {
  it('reads the Upstox workbook end to end, with dates and ISIN', () => {
    const rows = brokerRowsFromWorkbook(fixtureWorkbook('upstox_pnl.xlsx'));
    expect(rows).toHaveLength(10);
    expect(rows.every((row) => row.isin !== undefined)).toBe(true);
    expect(rows.every((row) => row.buyDate !== undefined && row.sellDate !== undefined)).toBe(true);
  });

  it('reads the Angel One workbook, including the intraday rows that have no dates', () => {
    const rows = brokerRowsFromWorkbook(fixtureWorkbook('angel_pnl.xlsx'));
    expect(rows).toHaveLength(11);
    expect(rows.every((row) => row.isin !== undefined)).toBe(true);
    expect(rows.filter((row) => row.buyDate !== undefined)).toHaveLength(5);
  });

  it('still reads the flat profiles exactly as before', () => {
    expect(brokerRowsFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx'))).toHaveLength(12);
    expect(brokerRowsFromWorkbook(fixtureWorkbook('groww_pnl.xlsx'))).toHaveLength(10);
  });
});

describe('the charges the statement declares are kept, never dropped', () => {
  it('returns eight period charges beside the ten Upstox trades', () => {
    const read = brokerReadFromWorkbook(fixtureWorkbook('upstox_pnl.xlsx'));
    expect(read.rows).toHaveLength(10);
    expect(read.charges).toHaveLength(8);
    // Every charge is a period total with a label and an amount, not a trade.
    expect(read.charges.every((charge) => charge.kind === 'charge')).toBe(true);
    expect(read.charges.every((charge) => charge.label.length > 0)).toBe(true);
  });

  it('reports no charges for a flat profile, which declares none', () => {
    const read = brokerReadFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx'));
    expect(read.rows).toHaveLength(12);
    expect(read.charges).toEqual([]);
  });
});
