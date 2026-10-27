// Task 6: schedule-view CG row calculator. Taxes land on the rupee display grid
// (the oracle rounds each special-bucket tax to whole rupees); money = integer paise.
import { describe, expect, it } from 'vitest';
import { computeCG } from '../../../src/modules/engine/capitalGains';
import { computeBothRegimes } from '../../../src/modules/engine/compute';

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

  it('bucket taxes are nominal: the engine absorbs them before display', () => {
    // ₹5,00,000 of 112A with no other income: computeCG charges ₹46,875
    // nominally, but the engine burns unused basic exemption — new regime 0,
    // old regime ₹15,625 (golden cg_112a_large).
    const nominal = computeCG([row('112a', 50_000_000, 0)]);
    expect(nominal.ltcg112aTax).toBe(4_687_500);
    const income = {
      salary: 0,
      dividend: 0,
      otherIncome: 0,
      houseProperty: 0,
      housePropertyNew: 0,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 50_000_000, ltcg112: 0 },
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    };
    const engine = computeBothRegimes(income, { age: 18 });
    expect(engine.new.specialTaxTotal).toBe(0);
    expect(engine.old.specialTaxTotal).toBe(1_562_500);
  });

  it('pins the real split: computeCG rounds each bucket, the engine rounds the raw sum once', () => {
    const rows = [
      row('111a', 10_000_300, 0), // 20% of 10_000_300 -> 2_000_060 paise
      row('112', 16_000_480, 0), // 12.5% of 16_000_480 -> 2_000_060 paise
      row('112a', 28_500_480, 0), // 12.5% of (net - 1_25_000) -> 2_000_060 paise
    ];
    const cg = computeCG(rows);
    expect(cg.stcg111aTax).toBe(2_000_100); // 2_000_060 -> +40p -> 2_000_100
    expect(cg.ltcg112Tax).toBe(2_000_100);
    expect(cg.ltcg112aTax).toBe(2_000_100);
    expect(cg.stcg111aTax + cg.ltcg112Tax + cg.ltcg112aTax).toBe(6_000_300);

    const engine = computeBothRegimes(
      {
        salary: 47_500_000, // gross: the ₹75,000 new-regime standard deduction leaves ₹4,00,000
        dividend: 0,
        otherIncome: 0,
        houseProperty: 0,
        housePropertyNew: 0,
        deductionsOld: {},
        specialPlus: { stcg111a: 10_000_300, ltcg112a: 28_500_480, ltcg112: 16_000_480 },
        agricultural: 0,
        bflLoss: 0,
        capitalLossBf: 0,
        presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
      },
      { age: 18 },
    );
    // Raw sum 6_000_180 paise -> rupeeRound -> 6_000_200, one rupee below the
    // sum of the per-bucket display taxes. (Avoid remainders of exactly 50p:
    // rupeeRound is banker's rounding at the half-rupee — compute.ts:87-92.)
    expect(engine.new.specialTaxTotal).toBe(6_000_200);
  });
});
