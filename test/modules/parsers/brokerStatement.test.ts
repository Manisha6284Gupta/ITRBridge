// Task 9: statement reader (carved from TallyBridge shapes/brokerStatement.ts).
// These tests pin the money-safety refusals the copy must keep: a money sheet
// no block read, a missing charges block, and a total that drifts > 2 paise.
import { describe, expect, it } from 'vitest';
import { normalizeBrokerStatement } from '../../../src/modules/parsers/brokerStatement';
import type { Profile } from '../../../src/modules/parsers/io/profiles';
import type { Table } from '../../../src/modules/parsers/io/readFile';

const profile: Profile = {
  id: 'test_stmt',
  bridge: 'broker',
  label: 'Test',
  shape: 'broker_statement',
  match: { required: [['Scrip Name'], ['Net Profit/Loss']] },
  statement: [
    {
      kind: 'trades',
      segment: 'EQ_DELIVERY',
      sheet: ['Trades'],
      match: { required: [['Scrip Name'], ['Net Profit/Loss']] },
      columns: {
        'Scrip Name': 'symbol',
        Qty: 'qty',
        'Buy Value': 'buy_value',
        'Sell Value': 'sell_value',
        'Charges and Statutory Levies': 'brokerage',
        'Net Profit/Loss': 'pnl',
      },
    },
    {
      kind: 'charges',
      sheet: ['Charges'],
      match: { required: [['Description'], ['Amount']] },
      columns: { Description: 'label', Amount: 'amount' },
    },
  ],
};

const trades = (pnlTotal = '28.00'): Table => ({
  name: 'statement.xlsx',
  sheet: 'Trades',
  headers: ['Scrip Name', 'Qty', 'Buy Value', 'Sell Value', 'Charges and Statutory Levies', 'Net Profit/Loss'],
  rows: [
    ['INFY', '10', '1000.00', '1100.00', '10.00', '85.00'],
    ['TCS', '5', '500.00', '450.00', '5.00', '-57.00'],
    ['Sub total', '15', '1500.00', '1550.00', '15.00', pnlTotal],
  ],
});

const charges = (total = '20.10'): Table => ({
  name: 'statement.xlsx',
  sheet: 'Charges',
  headers: ['Description', 'Amount'],
  rows: [
    ['[SEBI FEES]', '0.10'],
    ['BROKERAGE', '20.00'],
    ['TOTAL', total],
  ],
});

describe('normalizeBrokerStatement — refusals and reads', () => {
  it('books the trades block and the charges block together', () => {
    const rows = normalizeBrokerStatement({ tables: [trades(), charges()] }, profile);
    const tradesRows = rows.filter((row) => 'symbol' in row);
    const chargeRows = rows.filter((row) => 'kind' in row && row.kind === 'charge');
    expect(tradesRows).toHaveLength(2);
    expect(chargeRows).toHaveLength(2);
    expect(tradesRows[0]).toMatchObject({ symbol: 'INFY', segment: 'EQ_DELIVERY', pnl: '85.00' });
  });

  it('refuses a money sheet that no block read', () => {
    const extra: Table = {
      name: 'statement.xlsx',
      sheet: 'Derivatives',
      headers: ['Scrip Name', 'Qty', 'Buy Value'],
      rows: [['NIFTY24JUNFUT', '50', '12000.00']],
    };
    expect(() => normalizeBrokerStatement({ tables: [trades(), charges(), extra] }, profile))
      .toThrow(/Derivatives.*partial statement/i);
  });

  it('refuses a statement whose charges block is missing', () => {
    expect(() => normalizeBrokerStatement({ tables: [trades()] }, profile))
      .toThrow(/charges block is missing/i);
  });

  it('refuses a trades Sub total that drifts more than 2 paise', () => {
    expect(() => normalizeBrokerStatement({ tables: [trades('28.10'), charges()] }, profile))
      .toThrow(/does not reconcile|difference/i);
  });

  it('refuses a charges TOTAL that contradicts its lines', () => {
    expect(() => normalizeBrokerStatement({ tables: [trades(), charges('99.00')] }, profile))
      .toThrow(/does not reconcile|difference/i);
  });
});
