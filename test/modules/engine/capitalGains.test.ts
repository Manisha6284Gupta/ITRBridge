// Task 6: schedule-view CG row calculator. Taxes land on the rupee display grid
// (the oracle rounds each special-bucket tax to whole rupees); money = integer paise.
import { describe, expect, it } from 'vitest';
import { computeCG } from '../../../src/modules/engine/capitalGains';

const row = (kind: '111a' | '112a' | '112', sale: number, cost: number, expenses = 0) => ({
  kind,
  sale,
  cost,
  expenses,
});

describe('computeCG', () => {
  it('112A at exactly the ₹1,25,000 aggregate exemption gives zero tax', () => {
    const r = computeCG([row('112a', 15_000_000, 2_500_000)]);
    expect(r.breakup[0].net).toBe(12_500_000);
    expect(r.ltcg112aTax).toBe(0);
  });

  it('112A one rupee above the exemption = ₹0.125 tax → oracle display 0', () => {
    const r = computeCG([row('112a', 15_000_100, 2_500_000)]);
    expect(r.breakup[0].net).toBe(12_500_100);
    expect(r.ltcg112aTax).toBe(0);
  });

  it('112A exemption clips the aggregate, never per row', () => {
    // Two rows of ₹1,00,000: per-row clipping would tax 0; the aggregate leaves
    // ₹75,000 taxable → 12.5% = ₹9,375.
    const r = computeCG([row('112a', 10_000_000, 0), row('112a', 10_000_000, 0)]);
    expect(r.ltcg112aTax).toBe(937_500);
  });

  it('bucket rates: 111A 20%, 112A 12.5% above the exemption, 112 12.5%', () => {
    const r = computeCG([
      row('111a', 10_000_000, 0),
      row('112a', 25_000_000, 0),
      row('112', 10_000_000, 0),
    ]);
    expect(r.stcg111aTax).toBe(2_000_000); // ₹20,000
    expect(r.ltcg112aTax).toBe(1_562_500); // (₹2,50,000 − ₹1,25,000) × 12.5%
    expect(r.ltcg112Tax).toBe(1_250_000); // ₹12,500
  });

  it('loss rows pass through with negative net and never create negative tax', () => {
    const r = computeCG([row('111a', 5_000_000, 10_000_000), row('111a', 3_000_000, 0)]);
    expect(r.breakup.map((b) => b.net)).toEqual([-5_000_000, 3_000_000]);
    expect(r.stcg111aTax).toBe(0); // bucket net −₹20,000: no positive tax
  });

  it('rejects non-integer or negative row amounts loudly', () => {
    expect(() => computeCG([row('111a', 10.5, 0)])).toThrow(/integer/i);
    expect(() => computeCG([row('112', -1, 0)])).toThrow(/>= 0/);
  });
});
