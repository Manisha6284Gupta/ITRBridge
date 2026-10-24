// Task 18: bucketed loss placement. CYLA rows are current-year income heads;
// BFLA set-off is same-head only; CFL rows land in the AY column the schema
// actually exposes for that form.
import { describe, expect, it } from 'vitest';
import { placeBFLossesBucketed } from '../../../src/modules/engine/losses';
import type { LossFrag } from '../../../src/modules/types';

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
});
