// Task 9: broker P&L parser (Option A copy of TallyBridge's broker engine,
// extended with ISIN/date fields and the workbook-entry helpers). Fixtures are
// the copied TallyBridge broker files; expectations are their ground truth.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { brokerTotals, deriveTurnover, normalizeBroker } from '../../../src/modules/parsers/broker';
import { normalizeBrokerStatement } from '../../../src/modules/parsers/brokerStatement';
import { detectFormat } from '../../../src/modules/parsers/io/detect';
import { loadProfile } from '../../../src/modules/parsers/io/profiles';
import { tableFromWorkbook } from '../../../src/modules/parsers/io/readFile';
import type { BrokerRow } from '../../../src/modules/types';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/broker');

const fixtureWorkbook = (name: string): XLSX.WorkBook =>
  XLSX.read(readFileSync(join(FIXTURES, name)), { type: 'buffer' });

const inMemoryWorkbook = (headers: string[], rows: string[][]): XLSX.WorkBook => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...rows]), 'Sheet1');
  return workbook;
};

const zerodha = loadProfile('zerodha');
const groww = loadProfile('groww');
const angel = loadProfile('angel');
const upstox = loadProfile('upstox');

describe('flat broker profiles against the copied fixtures', () => {
  it('normalizes the Zerodha P&L sheet into exact broker rows', () => {
    const parsed = tableFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx'));
    expect(detectFormat(parsed.table)).toEqual({ bridge: 'broker', profile_id: 'zerodha' });
    const rows = normalizeBroker(parsed.table, zerodha);

    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({
      symbol: 'INFY',
      segment: 'EQ_DELIVERY',
      qty: '12',
      buy_value: '18420.00',
      sell_value: '20160.00',
      brokerage: '61.20',
      taxes: '28.43',
      pnl: '1650.37',
      isin: undefined,
      buyDate: undefined,
      sellDate: undefined,
    });
    expect(rows.find((row) => row.symbol === 'TCS')?.pnl).toBe('-2519.23');
    expect(rows.find((row) => row.symbol === 'NIFTY26APR24500CE')).toMatchObject({
      segment: 'FNO',
      qty: '-75',
      pnl: '1196.79',
    });
    // A fixture without ISIN/date columns leaves the fields undefined.
    expect(rows.every((row) => row.isin === undefined && row.buyDate === undefined)).toBe(true);
  });

  it('keeps loss rows negative and a short FNO quantity signed', () => {
    const rows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('loss_case.xlsx')).table, zerodha);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ symbol: 'RELIANCE', pnl: '-3855.65' });
    expect(rows.find((row) => row.segment === 'FNO' && row.qty === '-40')).toMatchObject({
      symbol: 'NIFTY26MAY23000PE',
      pnl: '-702.57',
    });
    expect(rows.find((row) => row.symbol === 'SBIN')?.pnl).toBe('-55.19');
  });

  it('maps Groww trade types to segments and folds charges into brokerage', () => {
    const rows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('groww_pnl.xlsx')).table, groww);
    expect(rows).toHaveLength(10);
    expect(rows.find((row) => row.symbol === 'BAJFINANCE')).toMatchObject({
      segment: 'EQ_DELIVERY',
      qty: '5',
      buy_value: '35500.00',
      sell_value: '34600.00',
      brokerage: '101.55',
      taxes: '0.00',
      pnl: '-1001.55',
    });
    expect(rows.find((row) => row.symbol === 'NIFTY26APR24200PE')).toMatchObject({
      segment: 'FNO',
      qty: '-50',
      pnl: '841.40',
    });
  });

  it('reconciles every fixture into one exact paise total', () => {
    const zerodhaRows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx')).table, zerodha);
    const growwRows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('groww_pnl.xlsx')).table, groww);
    const lossRows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('loss_case.xlsx')).table, zerodha);
    expect(brokerTotals(zerodhaRows)).toEqual({ pnl: '10220.52' });
    expect(brokerTotals(growwRows)).toEqual({ pnl: '4564.89' });
    expect(brokerTotals(lossRows)).toEqual({ pnl: '-8799.26' });
  });
});

describe('statement profiles against the copied fixtures', () => {
  it('reads the Angel One workbook: both trade blocks, ISIN and dates, never a Sub total', () => {
    const parsed = tableFromWorkbook(fixtureWorkbook('angel_pnl.xlsx'));
    const rows = normalizeBrokerStatement({ tables: parsed.tables }, angel);
    const trades = rows.filter((row): row is BrokerRow => 'symbol' in row);

    expect(trades).toHaveLength(11);
    expect(trades.find((row) => row.symbol === 'INFY')).toMatchObject({
      segment: 'EQ_DELIVERY',
      qty: '5',
      buy_value: '11007.15',
      sell_value: '11181.50',
      brokerage: '2.24',
      taxes: '22.10',
      pnl: '150.01',
      isin: 'INE009A01021',
      buyDate: '12/05/2025',
      sellDate: '20/06/2025',
    });
    expect(trades.find((row) => row.symbol === 'ITC')?.buy_value).toBe('0.00');
    expect(trades.find((row) => row.symbol === 'TATAMOTORS')?.pnl).toBe('-2663.36');
    expect(trades.filter((row) => row.segment === 'EQ_INTRADAY')).toHaveLength(5);
    expect(trades.map((row) => row.symbol)).not.toContain('Sub total');
  });

  it('reads the Upstox workbook: ten trades, eight period charges, dates and ISIN', () => {
    const parsed = tableFromWorkbook(fixtureWorkbook('upstox_pnl.xlsx'));
    const rows = normalizeBrokerStatement({ tables: parsed.tables }, upstox);
    const trades = rows.filter((row): row is BrokerRow => 'symbol' in row);
    const charges = rows.filter((row) => 'kind' in row && row.kind === 'charge');

    expect(trades).toHaveLength(10);
    expect(charges).toHaveLength(8);
    expect(trades.find((row) => row.symbol === 'HINDUNILVR')).toMatchObject({
      segment: 'EQ_DELIVERY',
      buy_value: '19900.10',
      sell_value: '19655.90',
      pnl: '-244.20',
    });
    expect(trades.find((row) => row.symbol === 'HINDUNILVR')?.isin).toBeTruthy();
    expect(trades.find((row) => row.symbol === 'HINDUNILVR')?.buyDate).toBeTruthy();
  });
});

describe('ISIN/date extension on the flat shape', () => {
  it('fills isin, buyDate and sellDate when the sheet carries the columns', () => {
    const workbook = inMemoryWorkbook(
      [
        'Symbol',
        'Segment',
        'Quantity',
        'ISIN',
        'Buy Date',
        'Sell Date',
        'Buy Value',
        'Sell Value',
        'Brokerage',
        'Taxes and Charges',
        'Realised P&L',
      ],
      [['INFY', 'EQ', '12', 'INE009A01021', '2025-05-12', '2025-06-20', '18420.00', '20160.00', '61.20', '28.43', '1650.37']],
    );
    const table = tableFromWorkbook(workbook).table;
    const rows = normalizeBroker(table, zerodha);
    expect(rows[0]).toMatchObject({
      isin: 'INE009A01021',
      buyDate: '2025-05-12',
      sellDate: '2025-06-20',
    });
  });

  it('reads an optional STT column when a profile supplies the mapping', () => {
    const workbook = inMemoryWorkbook(
      [
        'Symbol',
        'Segment',
        'Quantity',
        'Buy Value',
        'Sell Value',
        'Brokerage',
        'Taxes and Charges',
        'STT',
        'Realised P&L',
      ],
      [['INFY', 'EQ', '12', '18420.00', '20160.00', '61.20', '28.43', '12.00', '1650.37']],
    );
    const table = tableFromWorkbook(workbook).table;
    const rows = normalizeBroker(table, zerodha, {
      columns: { ...zerodha.columns, STT: 'stt' },
    });
    expect(rows[0].stt).toBe('12.00');
  });

  it('reads an optional asset class for OTHER rows', () => {
    const workbook = inMemoryWorkbook(
      ['Symbol', 'Segment', 'Asset Class', 'Quantity', 'Buy Value', 'Sell Value', 'Brokerage', 'Taxes and Charges', 'Realised P&L'],
      [['UNLISTED', 'OTHER', 'UNLISTED_SHARES', '1', '100.00', '200.00', '0.00', '0.00', '100.00']],
    );
    const table = tableFromWorkbook(workbook).table;
    const rows = normalizeBroker(table, zerodha, {
      columns: { ...zerodha.columns, 'Asset Class': 'asset_class' },
    });
    expect(rows[0].assetClass).toBe('UNLISTED_SHARES');
  });

  it('keeps a four-decimal FMV column exact instead of rounding to paise', () => {
    const workbook = inMemoryWorkbook(
      [
        'Symbol',
        'Segment',
        'Quantity',
        'Buy Value',
        'Sell Value',
        'Brokerage',
        'Taxes and Charges',
        'FMV 31 Jan 2018',
        'Realised P&L',
      ],
      [['INFY', 'EQ', '12', '18420.00', '20160.00', '61.20', '28.43', '123.4567', '1650.37']],
    );
    const table = tableFromWorkbook(workbook).table;
    const rows = normalizeBroker(table, zerodha, {
      columns: { ...zerodha.columns, 'FMV 31 Jan 2018': 'fmv_31_jan_2018' },
    });
    expect(rows[0].fmv31Jan2018).toBe('123.4567');
  });

  it('leaves a blank STT cell undefined instead of treating it as zero', () => {
    const workbook = inMemoryWorkbook(
      [
        'Symbol',
        'Segment',
        'Quantity',
        'Buy Value',
        'Sell Value',
        'Brokerage',
        'Taxes and Charges',
        'STT',
        'Realised P&L',
      ],
      [['INFY', 'EQ', '12', '18420.00', '20160.00', '61.20', '28.43', '', '1650.37']],
    );
    const table = tableFromWorkbook(workbook).table;
    const rows = normalizeBroker(table, zerodha, {
      columns: { ...zerodha.columns, STT: 'stt' },
    });
    expect(rows[0].stt).toBeUndefined();
  });
});

describe('deriveTurnover (feeds the Task 8 gates)', () => {
  it('sums absolute buy+sell values per segment, in paise', () => {
    const zerodhaRows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx')).table, zerodha);
    const lossRows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('loss_case.xlsx')).table, zerodha);
    const growwRows = normalizeBroker(tableFromWorkbook(fixtureWorkbook('groww_pnl.xlsx')).table, groww);
    expect(deriveTurnover(zerodhaRows)).toEqual({ fno: 21_470_000, intraday: 0 });
    expect(deriveTurnover(lossRows)).toEqual({ fno: 11_781_000, intraday: 0 });
    expect(deriveTurnover(growwRows)).toEqual({ fno: 3_137_500, intraday: 0 });
  });

  it('counts intraday rows and ignores delivery/other segments', () => {
    const rows: BrokerRow[] = [
      {
        symbol: 'A',
        segment: 'EQ_INTRADAY',
        qty: '1',
        buy_value: '10.00',
        sell_value: '20.00',
        brokerage: '0.00',
        taxes: '0.00',
        pnl: '10.00',
      },
      {
        symbol: 'B',
        segment: 'EQ_DELIVERY',
        qty: '1',
        buy_value: '100.00',
        sell_value: '120.00',
        brokerage: '0.00',
        taxes: '0.00',
        pnl: '20.00',
      },
    ];
    expect(deriveTurnover(rows)).toEqual({ fno: 0, intraday: 3_000 });
  });
});

describe('workbook hygiene', () => {
  it('warns about a sheet with no readable table instead of dropping it silently', () => {
    const workbook = inMemoryWorkbook(
      ['Symbol', 'Segment', 'Quantity', 'Buy Value', 'Sell Value', 'Brokerage', 'Taxes and Charges', 'Realised P&L'],
      [['INFY', 'EQ', '12', '18420.00', '20160.00', '61.20', '28.43', '1650.37']],
    );
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([[]]), 'Empty');
    const parsed = tableFromWorkbook(workbook);
    expect(parsed.warnings.some((w) => w.includes('Empty'))).toBe(true);
  });

  it('refuses a workbook where two sheets detect different broker profiles', () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['Symbol', 'Segment', 'Quantity', 'Buy Value', 'Sell Value', 'Brokerage', 'Taxes and Charges', 'Realised P&L'],
        ['INFY', 'EQ', '1', '10.00', '11.00', '0.00', '0.00', '1.00'],
      ]),
      'Zerodha',
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['Stock Name', 'Transaction Type', 'Quantity', 'Buy Value', 'Sell Value', 'Charges', 'P&L'],
        ['DMART', 'DELIVERY', '1', '10.00', '11.00', '0.00', '1.00'],
      ]),
      'Groww',
    );
    expect(() => tableFromWorkbook(workbook)).toThrow(/ambiguous|two|more than one/i);
  });

  it('never books a data cell that cannot be read as money, and leaves Object.prototype intact', () => {
    const workbook = inMemoryWorkbook(
      ['__proto__', 'Symbol', 'Segment', 'Quantity', 'Buy Value', 'Sell Value', 'Brokerage', 'Taxes and Charges', 'Realised P&L'],
      [['x', 'INFY', 'EQ', '12', '18420.00', '20160.00', '61.20', '28.43', '=SUM(A1:A2)']],
    );
    const table = tableFromWorkbook(workbook).table;
    expect(() => normalizeBroker(table, zerodha)).toThrow(/cannot read P&L/i);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty('x');
  });

  it('strips formula text from a header cell instead of breaking detection', () => {
    const workbook = inMemoryWorkbook(
      ['Symbol', 'Segment', 'Quantity', 'Buy Value', 'Sell Value', 'Brokerage', 'Taxes and Charges =SUM(A1:A2)', 'Realised P&L'],
      [['INFY', 'EQ', '12', '18420.00', '20160.00', '61.20', '1650.37', '28.43']],
    );
    const table = tableFromWorkbook(workbook).table;
    expect(detectFormat(table)).toEqual({ bridge: 'broker', profile_id: 'zerodha' });
  });
});
