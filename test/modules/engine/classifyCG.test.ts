// Task 16: broker row -> capital-gains bucket classifier. Bucket tax math
// stays in Task 6; this only decides 111A / 112A / 112 vs business and keeps
// the dates needed for Schedule 112A and the quarter-wise Table F.
import { describe, expect, it } from 'vitest';
import type { BrokerRow } from '../../../src/modules/types';
import { classifyCG } from '../../../src/sections/capGains/classifyCG';

const row = (overrides: Partial<BrokerRow> = {}): BrokerRow => ({
  symbol: 'INFY',
  segment: 'EQ_DELIVERY',
  qty: '10',
  buy_value: '10000.00',
  sell_value: '15000.00',
  brokerage: '10.00',
  taxes: '5.00',
  pnl: '4985.00',
  isin: 'INE009A01021',
  buyDate: '2024-01-01',
  sellDate: '2025-06-01',
  ...overrides,
});

describe('classifyCG', () => {
  it('classifies listed-equity delivery held over 12 months as 112A', () => {
    expect(classifyCG(row())).toEqual({
      kind: '112a',
      sale: 1_500_000,
      cost: 1_000_000,
      expenses: 1_000,
      isin: 'INE009A01021',
      symbol: 'INFY',
      qty: '10',
      buyDate: '2024-01-01',
      sellDate: '2025-06-01',
    });
  });

  it('classifies listed-equity delivery held exactly 12 months as 111A', () => {
    expect(classifyCG(row({ buyDate: '2024-06-01', sellDate: '2025-06-01' }))).toMatchObject({
      kind: '111a',
    });
  });

  it('classifies one day over 12 months as 112A', () => {
    expect(classifyCG(row({ buyDate: '2024-06-01', sellDate: '2025-06-02' }))).toMatchObject({
      kind: '112a',
    });
  });

  it('accepts DD/MM/YYYY broker dates and normalises them to ISO', () => {
    expect(classifyCG(row({ buyDate: '01/01/2024', sellDate: '01/06/2025' }))).toMatchObject({
      kind: '112a',
      buyDate: '2024-01-01',
      sellDate: '2025-06-01',
    });
  });

  it('keeps losses negative and books only brokerage as a proven transfer expense', () => {
    expect(classifyCG(row({ sell_value: '5000.00' }))).toMatchObject({
      kind: '112a',
      sale: 500_000,
      cost: 1_000_000,
      expenses: 1_000,
    });
  });

  it('applies 31-Jan-2018 FMV to a pre-2018 112A row', () => {
    expect(classifyCG(row({
      qty: '1',
      buy_value: '100.00',
      sell_value: '200.00',
      buyDate: '2017-01-01',
      sellDate: '2025-06-01',
      fmv31Jan2018: '150.00',
    }))).toMatchObject({
      kind: '112a',
      cost: 15_000,
      actualCost: 10_000,
      // Per-share FMV in 1/10000 rupees (₹150.0000); total FMV in paise.
      fmv31Jan2018: 1_500_000,
      fmvTotal: 15_000,
    });
  });

  it('computes the total FMV from a four-decimal per-share price', () => {
    expect(classifyCG(row({
      qty: '10000',
      buy_value: '500000.00',
      sell_value: '2000000.00',
      buyDate: '2017-01-01',
      sellDate: '2025-06-01',
      fmv31Jan2018: '123.4567',
    }))).toMatchObject({
      fmv31Jan2018: 1_234_567,
      fmvTotal: 123_456_700,
      cost: 123_456_700,
      actualCost: 50_000_000,
    });
  });

  it('refuses a negative or unreadable 31-Jan-2018 FMV', () => {
    const base = { buyDate: '2017-01-01', sellDate: '2025-06-01' };
    expect(() => classifyCG(row({ ...base, fmv31Jan2018: '-1.00' }))).toThrow(/FMV|negative/i);
    expect(() => classifyCG(row({ ...base, fmv31Jan2018: 'not-a-number' }))).toThrow(/FMV|amount/i);
  });

  it('refuses a pre-2018 112A row without FMV', () => {
    expect(() => classifyCG(row({ buyDate: '2017-01-01', sellDate: '2025-06-01' })))
      .toThrow(/31|FMV|grandfather/i);
  });

  it('uses an STT split when the broker row carries it', () => {
    expect(classifyCG(row({ stt: '3.00' }))).toMatchObject({
      expenses: 1_200, // ₹10 brokerage + (₹5 taxes − ₹3 STT)
    });
  });

  it('refuses an STT amount larger than the taxes column', () => {
    expect(() => classifyCG(row({ stt: '6.00' }))).toThrow(/STT.*taxes|taxes.*STT/i);
  });

  it('routes intraday and F&O rows to business, never capital gains', () => {
    expect(classifyCG(row({ segment: 'EQ_INTRADAY' }))).toEqual({ business: 'intraday' });
    expect(classifyCG(row({ segment: 'FNO' }))).toEqual({ business: 'fno' });
  });

  it('routes 24-month unlisted OTHER rows to 112 and refuses short-term ones', () => {
    expect(classifyCG(row({ segment: 'OTHER', assetClass: 'UNLISTED_SHARES', buyDate: '2024-01-01', sellDate: '2026-03-20' })))
      .toMatchObject({ kind: '112' });
    expect(() => classifyCG(row({ segment: 'OTHER', assetClass: 'UNLISTED_SHARES', buyDate: '2025-01-01', sellDate: '2026-03-20' })))
      .toThrow(/other|24|short|unsupported/i);
  });

  it('refuses OTHER rows without an asset class or with a debt fund', () => {
    expect(() => classifyCG(row({ segment: 'OTHER' }))).toThrow(/asset class|guess/i);
    expect(() => classifyCG(row({ segment: 'OTHER', assetClass: 'DEBT_FUND' })))
      .toThrow(/debt|50AA|manual/i);
  });

  it('refuses a delivery row without both dates instead of guessing ST vs LT', () => {
    expect(() => classifyCG(row({ sellDate: undefined }))).toThrow(/date/i);
    expect(() => classifyCG(row({ buyDate: undefined }))).toThrow(/date/i);
  });

  it('refuses an invalid date instead of reading it as a zero time', () => {
    expect(() => classifyCG(row({ buyDate: '31/02/2024' }))).toThrow(/date/i);
  });

  it('refuses negative money from a malformed broker row', () => {
    expect(() => classifyCG(row({ sell_value: '-1.00' }))).toThrow(/negative|>= 0/i);
  });
});
