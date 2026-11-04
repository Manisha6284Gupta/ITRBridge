// Task 18: bucketed loss placement. CYLA rows are current-year income heads;
// BFLA set-off is same-head only; CFL rows land in the AY column the schema
// actually exposes for that form.
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { computeBothRegimes } from '../../../src/modules/engine/compute';
import { applyLossSetOff, placeBFLossesBucketed } from '../../../src/modules/engine/losses';
import type { LossFrag, NormalizedIncome } from '../../../src/modules/types';

const base = (): LossFrag => ({
  cylaBuckets: [
    { head: 'Salary', currentYear: 10_000_000 },
    { head: 'STCG20Per', currentYear: 2_000_000 },
  ],
  bfla: [{ head: 'STCG20Per', amount: 500_000 }],
  cfl: [
    { head: 'STCG20Per', fromAY: '2018-19', amount: 100_000 },
    { head: 'HP', fromAY: '2025-26', amount: 200_000 },
  ],
  dateOfFiling: '2026-07-31',
});

describe('placeBFLossesBucketed', () => {
  it('places same-head BFLA set-off and leaves the balance after BFLA', () => {
    const placed = placeBFLossesBucketed('ITR-2', base());
    expect(placed.cyla).toEqual([
      { head: 'Salary', currentYear: 10_000_000 },
      { head: 'STCG20Per', currentYear: 2_000_000 },
    ]);
    expect(placed.bfla).toEqual([
      { head: 'Salary', currentYear: 10_000_000, setOff: 0, after: 10_000_000 },
      { head: 'STCG20Per', currentYear: 2_000_000, setOff: 500_000, after: 1_500_000 },
    ]);
    expect(placed.totalBflaSetOff).toBe(500_000);
    expect(placed.totalAfterBfla).toBe(11_500_000);
  });

  it.each([
    ['2018-19', 'LossCFFromPrev8thYearFromAY'],
    ['2019-20', 'LossCFFromPrev7thYearFromAY'],
    ['2020-21', 'LossCFFromPrev6thYearFromAY'],
    ['2021-22', 'LossCFFromPrev5thYearFromAY'],
    ['2022-23', 'LossCFFromPrev4thYearFromAY'],
    ['2023-24', 'LossCFFromPrev3rdYearFromAY'],
    ['2024-25', 'LossCFFromPrev2ndYearFromAY'],
    ['2025-26', 'LossCFFromPrevYrToAY'],
  ])('places ITR-2 CFL %s in the right AY column', (fromAY, column) => {
    const loss = base();
    loss.cfl = [{ head: 'STCG20Per', fromAY, amount: 1_000 }];
    expect(placeBFLossesBucketed('ITR-2', loss).cfl[0].column).toBe(column);
  });

  it.each([
    ['2018-19', 'LossCFFromPrevYrToAY'],
    ['2019-20', 'LossCFCurrentAssmntYear'],
    ['2020-21', 'LossCFCurrentAssmntYear2021'],
    ['2021-22', 'LossCFCurrentAssmntYear2022'],
    ['2022-23', 'LossCFCurrentAssmntYear2023'],
    ['2023-24', 'LossCFCurrentAssmntYear2024'],
    ['2024-25', 'LossCFCurrentAssmntYear2025'],
    ['2025-26', 'LossCFCurrentAssmntYear2026'],
  ])('places ITR-3 CFL %s in the right AY column', (fromAY, column) => {
    const loss = base();
    loss.cfl = [{ head: 'STCG20Per', fromAY, amount: 1_000 }];
    expect(placeBFLossesBucketed('ITR-3', loss).cfl[0].column).toBe(column);
  });

  it('refuses a CFL AY older than the eight available columns', () => {
    const loss = base();
    loss.cfl = [{ head: 'HP', fromAY: '2017-18', amount: 1_000 }];
    expect(() => placeBFLossesBucketed('ITR-2', loss)).toThrow(/eight|older|2017-18/i);
  });

  it('refuses business buckets on ITR-2', () => {
    const loss = base();
    loss.cylaBuckets = [{ head: 'BusProfExclSpecProf', currentYear: 1_000 }];
    expect(() => placeBFLossesBucketed('ITR-2', loss)).toThrow(/Business u\/s 44AD|supported/i);
  });

  it('refuses BF set-off above the current-year income under the same head', () => {
    const loss = base();
    loss.bfla = [{ head: 'STCG20Per', amount: 3_000_000 }];
    expect(() => placeBFLossesBucketed('ITR-2', loss)).toThrow(/BF loss|exceeds/i);
  });

  it('requires the CFL filing date when carry-forward rows exist', () => {
    const loss = base();
    delete loss.dateOfFiling;
    expect(() => placeBFLossesBucketed('ITR-2', loss)).toThrow(/filing date/i);
  });

  it('rejects an impossible CFL filing date', () => {
    const loss = base();
    loss.dateOfFiling = '2026-02-31';
    expect(() => placeBFLossesBucketed('ITR-2', loss)).toThrow(/real|filing date/i);
  });
});

const capitalIncome = (): NormalizedIncome =>
  assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 50_000_000, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 10_000_000,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const capitalLoss = (amount = 10_000_000): LossFrag => ({
  cylaBuckets: [{ head: 'STCG20Per', currentYear: 50_000_000 }],
  bfla: [{ head: 'STCG20Per', amount }],
  cfl: [],
});

describe('applyLossSetOff', () => {
  it('reduces the capital-gains bucket the BF set-off names', () => {
    const adjusted = applyLossSetOff(capitalIncome(), capitalLoss(), 'ITR-2');
    expect(adjusted.specialPlus.stcg111a).toBe(40_000_000);
    expect(adjusted.capitalLossBf).toBe(10_000_000); // still a gate fact, not silently cleared
  });

  it('makes computeBothRegimes use the adjusted income when loss is supplied', () => {
    const income = capitalIncome();
    const loss = capitalLoss();
    const noLoss = computeBothRegimes({ ...income, capitalLossBf: 0 }, { age: 18 });
    const withLoss = computeBothRegimes(income, { age: 18, loss, form: 'ITR-2' });
    const preAdjusted = computeBothRegimes(
      { ...applyLossSetOff(income, loss, 'ITR-2'), capitalLossBf: 0 },
      { age: 18 },
    );
    expect({ old: withLoss.old, new: withLoss.new, selected: withLoss.selected, reasonCode: withLoss.reasonCode, specialRows: withLoss.specialRows })
      .toEqual(preAdjusted);
    expect(withLoss.lossSetOff?.total).toBe(10_000_000);
    expect(withLoss.new.total).toBeLessThan(noLoss.new.total);
  });

  it('refuses a set-off bigger than the actual head income', () => {
    expect(() => applyLossSetOff(capitalIncome(), capitalLoss(200_000_000), 'ITR-2'))
      .toThrow(/exceeds/i);
  });

  it('refuses business buckets on ITR-2', () => {
    const loss = capitalLoss();
    loss.bfla = [{ head: 'BusProfExclSpecProf', amount: 1_000 }];
    expect(() => applyLossSetOff(capitalIncome(), loss, 'ITR-2')).toThrow(/ITR-2|business/i);
  });

  it('does not alter income when there is no set-off', () => {
    const income = capitalIncome();
    expect(applyLossSetOff(income, capitalLoss(0), 'ITR-2')).toEqual(income);
  });

  it('refuses to compute tax from a scalar BF loss without buckets', () => {
    expect(() => computeBothRegimes(capitalIncome(), { age: 18 }))
      .toThrow(/loss buckets/i);
  });

  it('refuses an empty loss fragment even though the key exists', () => {
    const empty: LossFrag = { cylaBuckets: [], bfla: [], cfl: [] };
    expect(() => computeBothRegimes(capitalIncome(), { age: 18, loss: empty, form: 'ITR-2' }))
      .toThrow(/BFLA|CFL|buckets/i);
  });

  it('refuses a CYLA-only fragment when a BF scalar is still unaccounted for', () => {
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'STCG20Per', currentYear: 50_000_000 }],
      bfla: [],
      cfl: [],
    };
    expect(() => computeBothRegimes(capitalIncome(), { age: 18, loss, form: 'ITR-2' }))
      .toThrow(/BFLA|CFL|account/i);
  });

  it('does not erase a current-year HP loss with a BF set-off', () => {
    const income = { ...capitalIncome(), houseProperty: -1_000, housePropertyNew: 2_000, capitalLossBf: 0 };
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'HP', currentYear: 1_000 }],
      bfla: [{ head: 'HP', amount: 1_000 }],
      cfl: [],
    };
    const result = computeBothRegimes(income, { age: 18, loss, form: 'ITR-2' });
    expect(result.hpBfLossSetOff).toEqual({ old: 0, new: 1_000 });
  });

  it('reports a current-year HP loss absorbed by salary, per regime', () => {
    const income = {
      ...capitalIncome(),
      salary: 100_000_000,
      houseProperty: -2_000_000,
      housePropertyNew: 0,
      capitalLossBf: 0,
    };
    const result = computeBothRegimes(income, { age: 18 });
    expect(result.hpCurLossSetOff).toEqual({ old: 2_000_000, new: 0 });
    expect(result.hpCurLossSetOffByHead?.old).toMatchObject({ salary: 2_000_000, stcg111a: 0 });
    expect(result.hpBfLossSetOff).toBeUndefined();
  });

  it('reports a current-year HP loss set off against capital gains and the remainder', () => {
    const income = {
      ...capitalIncome(),
      houseProperty: -5_000_000,
      housePropertyNew: 0,
      capitalLossBf: 0,
    };
    const result = computeBothRegimes(income, { age: 18 });
    expect(result.hpCurLossSetOff?.old).toBe(5_000_000);
    expect(result.hpCurLossSetOffByHead?.old.stcg111a).toBe(5_000_000);
  });

  it('applies HP set-off inside each regime and reports the applied total', () => {
    const income = { ...capitalIncome(), houseProperty: 2_000, housePropertyNew: 3_000, capitalLossBf: 0 };
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'HP', currentYear: 2_000 }],
      bfla: [{ head: 'HP', amount: 1_000 }],
      cfl: [],
    };
    const result = computeBothRegimes(income, { age: 18, loss, form: 'ITR-2' });
    expect(result.lossSetOff).toEqual({
      total: 1_000,
      totalRupees: 10,
      byHead: [{ head: 'HP', amount: 1_000 }],
    });
  });

  it('keeps each CFL row’s own filing date', () => {
    const loss = base();
    loss.cfl = [
      { head: 'STCG20Per', fromAY: '2018-19', amount: 1_000, dateOfFiling: '2019-07-31' },
      { head: 'HP', fromAY: '2025-26', amount: 1_000, dateOfFiling: '2026-07-31' },
    ];
    const placed = placeBFLossesBucketed('ITR-2', loss);
    expect(placed.cfl.map((row) => row.dateOfFiling)).toEqual(['2019-07-31', '2026-07-31']);
  });

  it('refuses current-year income in a head the tax engine cannot price', () => {
    const loss = base();
    loss.cylaBuckets = [{ head: 'STCG30Per', currentYear: 1_000 }];
    expect(() => placeBFLossesBucketed('ITR-3', loss)).toThrow(/STCG30Per|tax bucket/i);
  });

  it('reduces STCGAppRate, LTCG12_5Per, other-source and business heads', () => {
    const income = assembleIncome({
      salary: 0,
      dividend: 5_000_000,
      otherIncome: 10_000_000,
      houseProperty: 0,
      housePropertyNew: 0,
      stcgSlab: 8_000_000,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 3_000_000, ltcg112: 4_000_000 },
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: true, turnover: 0, profit: 6_000_000, cashShare: 0 },
    });
    const loss: LossFrag = {
      cylaBuckets: [],
      bfla: [
        { head: 'STCGAppRate', amount: 1_000_000 },
        { head: 'LTCG12_5Per', amount: 2_000_000 },
        { head: 'BusProfExclSpecProf', amount: 4_000_000 },
      ],
      cfl: [],
    };
    const adjusted = applyLossSetOff(income, loss, 'ITR-3');
    expect(adjusted.stcgSlab).toBe(7_000_000);
    expect(adjusted.specialPlus.ltcg112).toBe(2_000_000);
    expect(adjusted.specialPlus.ltcg112a).toBe(3_000_000);
    expect(adjusted.otherIncome).toBe(10_000_000);
    expect(adjusted.dividend).toBe(5_000_000);
    expect(adjusted.presumptive.profit).toBe(2_000_000);
  });

  it('refuses BF set-off in STCG30Per, speculative or specified business', () => {
    for (const head of ['STCG30Per', 'SpeculativeInc', 'SpecifiedInc'] as const) {
      const loss = capitalLoss();
      loss.bfla = [{ head, amount: 1_000 }];
      expect(() => applyLossSetOff(capitalIncome(), loss, 'ITR-3')).toThrow(/tax bucket|manual/i);
    }
  });
});
