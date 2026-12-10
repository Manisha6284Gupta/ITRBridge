// Task 18: the lossoffset writer. The engine helper owns bucket validation and
// CFL AY placement; this plugin only fills the three schedules in rupees.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { computeBothRegimes } from '../../../src/modules/engine/compute';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, LossFrag, NormalizedIncome } from '../../../src/modules/types';
import { lossoffset } from '../../../src/sections/lossoffset';

const HERE = dirname(fileURLToPath(import.meta.url));
const schemas = {
  'ITR-2': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8')),
  'ITR-3': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8')),
} as const;

const zero = (salary = 0, business = 0, stcg111a = 0): NormalizedIncome =>
  assembleIncome({
    salary,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: business, cashShare: 0 },
  });

const withLoss = (
  loss: LossFrag,
  salary = 0,
  business = 0,
  stcg111a = 0,
): NormalizedIncome & { fragments: Fragments } => ({
  ...zero(salary, business, stcg111a),
  fragments: { loss },
});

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

const formRoot = (form: keyof typeof schemas): Record<string, any> => {
  const skeleton = buildSkeleton(schemas[form] as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([lossoffset]);

describe('lossoffset — ITR-2', () => {
  it('fills CYLA/BFLA rows and the eight-column CFL placement', () => {
    const form = formRoot('ITR-2');
    const result = registry.apply('lossoffset', 'ITR-2', withLoss(base(), 15_000_000, 0, 2_000_000), form, { regime: 'old' });

    expect(form.ScheduleCYLA.Salary.IncCYLA.IncOfCurYrUnderThatHead).toBe(toRupees(10_000_000));
    expect(form.ScheduleCYLA.Salary.IncCYLA.IncOfCurYrAfterSetOff).toBe(toRupees(10_000_000));
    expect(form.ScheduleCYLA.STCG20Per.IncCYLA.IncOfCurYrUnderThatHead).toBe(toRupees(2_000_000));

    expect(form.ScheduleBFLA.STCG20Per.IncBFLA.IncOfCurYrUndHeadFromCYLA).toBe(toRupees(2_000_000));
    expect(form.ScheduleBFLA.STCG20Per.IncBFLA.BFlossPrevYrUndSameHeadSetoff).toBe(toRupees(500_000));
    expect(form.ScheduleBFLA.STCG20Per.IncBFLA.IncOfCurYrAfterSetOffBFLosses).toBe(toRupees(1_500_000));
    expect(form.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff).toBe(toRupees(500_000));
    expect(form.ScheduleBFLA.IncomeOfCurrYrAftCYLABFLA).toBe(toRupees(11_500_000));

    expect(form.ScheduleCFL.LossCFFromPrev8thYearFromAY.CarryFwdLossDetail).toMatchObject({
      DateOfFiling: '2026-07-31',
      TotalSTCGPTILossCF: toRupees(100_000),
    });
    expect(form.ScheduleCFL.LossCFFromPrevYrToAY.CarryFwdLossDetail).toMatchObject({
      DateOfFiling: '2026-07-31',
      TotalHPPTILossCF: toRupees(200_000),
    });
    expect(form.ScheduleCFL.TotalOfBFLossesEarlierYrs.LossSummaryDetail).toMatchObject({
      TotalHPPTILossCF: toRupees(200_000),
      TotalSTCGPTILossCF: toRupees(600_000),
      TotalLTCGPTILossCF: 0,
    });
    expect(form.ScheduleCFL.AdjTotBFLossInBFLA.LossSummaryDetail.TotalSTCGPTILossCF).toBe(toRupees(500_000));
    expect(form.ScheduleCFL.TotalLossCFSummary.LossSummaryDetail.TotalSTCGPTILossCF).toBe(toRupees(100_000));
    expect(result.leftovers).toEqual([]);
  });

  it('writes a carried-forward loss with no set-off and asks for no CYLA rows', () => {
    const form = formRoot('ITR-2');
    const result = registry.apply(
      'lossoffset',
      'ITR-2',
      withLoss(
        {
          cylaBuckets: [],
          bfla: [],
          cfl: [
            {
              head: 'LTCG12_5Per',
              fromAY: '2025-26',
              amount: 25_000_000,
              dateOfFiling: '2025-08-01',
            },
          ],
        },
        10_000_000,
      ),
      form,
      { regime: 'old' },
    );

    expect(result.leftovers).toEqual([]);
    expect(form.ScheduleCFL.LossCFFromPrevYrToAY.CarryFwdLossDetail.TotalLTCGPTILossCF).toBe(
      toRupees(25_000_000),
    );
  });

  it('writes each CFL AY column with its own filing date', () => {
    const form = formRoot('ITR-2');
    const loss = base();
    loss.dateOfFiling = undefined;
    loss.cfl = [
      { head: 'STCG20Per', fromAY: '2018-19', amount: 100_000, dateOfFiling: '2019-07-31' },
      { head: 'HP', fromAY: '2025-26', amount: 200_000, dateOfFiling: '2026-07-31' },
    ];
    registry.apply('lossoffset', 'ITR-2', withLoss(loss, 15_000_000, 0, 2_000_000), form, { regime: 'old' });
    expect(form.ScheduleCFL.LossCFFromPrev8thYearFromAY.CarryFwdLossDetail.DateOfFiling).toBe('2019-07-31');
    expect(form.ScheduleCFL.LossCFFromPrevYrToAY.CarryFwdLossDetail.DateOfFiling).toBe('2026-07-31');
  });

  it('uses the selected regime’s house-property income for the CYLA check', () => {
    const form = formRoot('ITR-2');
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'HP', currentYear: 1_000 }],
      bfla: [],
      cfl: [],
    };
    const income = {
      ...withLoss(loss),
      houseProperty: 1_000,
      housePropertyNew: 2_000,
    };
    expect(() => registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'new' }))
      .toThrow(/HP|one income source/i);
  });

  it('includes family pension net of 57(iia) in the other-source CYLA head', () => {
    const form = formRoot('ITR-2');
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'OthSrcExclRaceHorse', currentYear: 300_000 }],
      bfla: [],
      cfl: [],
    };
    const income = {
      ...withLoss(loss),
      otherIncome: 100_000,
      familyPension: 300_000,
    };
    registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'old' });
    expect(form.ScheduleCYLA.OthSrcExclRaceHorse.IncCYLA.IncOfCurYrUnderThatHead).toBe(toRupees(300_000));
  });

  it('writes the current-year HP loss set off against salary into CYLA (engine-computed)', () => {
    const form = formRoot('ITR-2');
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'Salary', currentYear: 95_000_000 }],
      bfla: [],
      cfl: [],
    };
    const income = {
      ...withLoss(loss, 100_000_000),
      houseProperty: -2_000_000,
      housePropertyNew: 0,
    };
    const engine = computeBothRegimes(income, { age: 18 });
    registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'old', engine });
    expect(form.ScheduleCYLA.TotalCurYr.TotHPlossCurYr).toBe(toRupees(2_000_000));
    expect(form.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff).toBe(toRupees(2_000_000));
    expect(form.ScheduleCYLA.LossRemAftSetOff.BalHPlossCurYrAftSetoff).toBe(0);
    expect(form.ScheduleCYLA.Salary.IncCYLA.HPlossCurYrSetoff).toBe(toRupees(2_000_000));
    expect(form.ScheduleCYLA.Salary.IncCYLA.IncOfCurYrAfterSetOff).toBe(toRupees(93_000_000));
  });

  it('writes CYLA for a current-year HP loss even without a loss fragment', () => {
    const form = formRoot('ITR-2');
    const income = {
      ...zero(100_000_000),
      houseProperty: -2_000_000,
      housePropertyNew: 0,
      fragments: {} as Fragments,
    };
    const engine = computeBothRegimes(income, { age: 18 });
    const result = registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'old', engine });
    expect(result.leftovers).toEqual([]);
    expect(form.ScheduleCYLA.TotalCurYr.TotHPlossCurYr).toBe(toRupees(2_000_000));
    expect(form.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff).toBe(toRupees(2_000_000));
    expect(form.ScheduleCYLA.LossRemAftSetOff.BalHPlossCurYrAftSetoff).toBe(0);
    expect(form.ScheduleCYLA.Salary.IncCYLA.IncOfCurYrUnderThatHead).toBe(toRupees(95_000_000));
    expect(form.ScheduleCYLA.Salary.IncCYLA.HPlossCurYrSetoff).toBe(toRupees(2_000_000));
  });

  it('writes the current-year HP loss set off against capital gains into CYLA', () => {
    const form = formRoot('ITR-2');
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'STCG20Per', currentYear: 3_000_000 }],
      bfla: [],
      cfl: [],
    };
    const income = {
      ...withLoss(loss, 0, 0, 3_000_000),
      houseProperty: -5_000_000,
      housePropertyNew: 0,
    };
    const engine = computeBothRegimes(income, { age: 18 });
    registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'old', engine });
    expect(form.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff).toBe(toRupees(3_000_000));
    expect(form.ScheduleCYLA.LossRemAftSetOff.BalHPlossCurYrAftSetoff).toBe(toRupees(2_000_000));
    expect(form.ScheduleCYLA.STCG20Per.IncCYLA.HPlossCurYrSetoff).toBe(toRupees(3_000_000));
    expect(form.ScheduleCYLA.STCG20Per.IncCYLA.IncOfCurYrAfterSetOff).toBe(0);
  });

  it('refuses a current-year HP loss without the engine set-off result', () => {
    const form = formRoot('ITR-2');
    const income = {
      ...zero(100_000_000),
      houseProperty: -2_000_000,
      housePropertyNew: 0,
      fragments: {} as Fragments,
    };
    expect(() => registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'old' }))
      .toThrow(/engine|computeBothRegimes/i);
  });

  it('refuses CYLA buckets that disagree with the return income', () => {
    const form = formRoot('ITR-2');
    expect(() => registry.apply('lossoffset', 'ITR-2', withLoss(base(), 0), form, { regime: 'old' }))
      .toThrow(/CYLA.*Salary|one income source/i);
  });

  it('reports a brought-forward loss scalar with no loss buckets', () => {
    const form = formRoot('ITR-2');
    const income = { ...zero(), bflLoss: 1_000_000, fragments: {} as Fragments };
    const result = registry.apply('lossoffset', 'ITR-2', income, form, { regime: 'old' });
    expect(result.leftovers.join(' ')).toMatch(/brought-forward|loss buckets/i);
  });

  it('refuses a CFL row older than the eight columns', () => {
    const form = formRoot('ITR-2');
    const loss = base();
    loss.cfl = [{ head: 'HP', fromAY: '2017-18', amount: 1_000 }];
    expect(() => registry.apply('lossoffset', 'ITR-2', withLoss(loss, 15_000_000, 0, 2_000_000), form, { regime: 'old' }))
      .toThrow(/eight|2017-18/i);
  });
});

describe('lossoffset — ITR-3 business buckets', () => {
  it('fills a business CYLA/BFLA row and its current-AY CFL column', () => {
    const form = formRoot('ITR-3');
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'BusProfExclSpecProf', currentYear: 10_000_000 }],
      bfla: [{ head: 'BusProfExclSpecProf', amount: 2_000_000 }],
      cfl: [{ head: 'BusProfExclSpecProf', fromAY: '2025-26', amount: 3_000_000 }],
      dateOfFiling: '2026-07-31',
    };
    registry.apply('lossoffset', 'ITR-3', withLoss(loss, 0, 10_000_000), form, { regime: 'old' });

    expect(form.ScheduleCYLA.BusProfExclSpecProf.IncCYLA.IncOfCurYrUnderThatHead).toBe(toRupees(10_000_000));
    expect(form.ScheduleBFLA.BusProfExclSpecProf.IncBFLA).toMatchObject({
      IncOfCurYrUndHeadFromCYLA: toRupees(10_000_000),
      BFlossPrevYrUndSameHeadSetoff: toRupees(2_000_000),
      BFUnabsorbedDeprSetoff: 0,
      BFAllUs35Cl4Setoff: 0,
      IncOfCurYrAfterSetOffBFLosses: toRupees(8_000_000),
    });
    expect(form.ScheduleCFL.LossCFCurrentAssmntYear2026.CarryFwdLossDetail).toMatchObject({
      DateOfFiling: '2026-07-31',
      BusLossOthThanSpecLossCF: toRupees(3_000_000),
    });
    expect(form.ScheduleCFL.TotalOfBFLossesEarlierYrs.LossSummaryDetail.BusLossOthThanSpecLossCF)
      .toBe(toRupees(5_000_000));
    expect(form.ScheduleCFL.AdjTotBFLossInBFLA.LossSummaryDetail.BusLossOthThanSpecLossCF)
      .toBe(toRupees(2_000_000));
  });

  it('writes only the schema-correct TotAllUs35cl4Setoff key in TotalBFLossSetOff', () => {
    const form = formRoot('ITR-3');
    const loss: LossFrag = {
      cylaBuckets: [{ head: 'BusProfExclSpecProf', currentYear: 10_000_000 }],
      bfla: [{ head: 'BusProfExclSpecProf', amount: 2_000_000 }],
      cfl: [],
    };
    registry.apply('lossoffset', 'ITR-3', withLoss(loss, 0, 10_000_000), form, { regime: 'old' });

    // Schema spelling is TotAllUs35cl4Setoff (small c, ITR-3_2026_Main_V1.1.json);
    // the value stays 0 exactly as the writer set it before the fix.
    expect(form.ScheduleBFLA.TotalBFLossSetOff.TotAllUs35cl4Setoff).toBe(0);
    expect(form.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff).toBe(toRupees(2_000_000));
    expect(Object.prototype.hasOwnProperty.call(
      form.ScheduleBFLA.TotalBFLossSetOff,
      'TotAllUs35Cl4Setoff',
    )).toBe(false);
  });

  it('writes no BFLA set-off keys when there is no loss fragment', () => {
    const form = formRoot('ITR-3');
    const income = { ...zero(), fragments: {} as Fragments };
    const result = registry.apply('lossoffset', 'ITR-3', income, form, { regime: 'old' });

    expect(result.leftovers).toEqual([]);
    // Early return: the writer must not add the wrong-case key or any set-off amount.
    expect(Object.prototype.hasOwnProperty.call(
      form.ScheduleBFLA.TotalBFLossSetOff,
      'TotAllUs35Cl4Setoff',
    )).toBe(false);
    expect(form.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff).toBe(0);
    expect(form.ScheduleBFLA.TotalBFLossSetOff.TotAllUs35cl4Setoff).toBe(0);
  });
});
