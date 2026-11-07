// Task 14C: other-sources plugin — nature rows on ITR-1/4, ScheduleOS
// aggregates on ITR-2/3, family-pension deduction per regime, both sides.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, NormalizedIncome, OtherSourcesFrag } from '../../../src/modules/types';
import { otherSources } from '../../../src/sections/otherSources';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));

const zeroIncome = (): NormalizedIncome =>
  assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const withOther = (fragment: OtherSourcesFrag): NormalizedIncome & { fragments: Fragments } => ({
  ...zeroIncome(),
  fragments: { otherSources: fragment },
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-4'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const frag: OtherSourcesFrag = {
  rows: [
    { nature: 'SAV', amount: 5_000_000, source: 'ais' },
    { nature: 'IFD', amount: 12_000_000, source: 'bank' },
    { nature: 'DIV', amount: 3_000_000, source: 'ais' },
    { nature: 'FAP', amount: 9_000_000, source: 'manual' },
    { nature: 'OTH', amount: 1_000_000, source: 'manual' },
  ],
};

const registry = registerPlugins([otherSources]);

describe('otherSources.map — ITR-1 family', () => {
  it('writes gross income, the family-pension deduction and nature rows (old)', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply('otherSources', 'ITR-1', withOther(frag), form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(result.sectionTotals).toEqual({ head: 'otherSources', grossThisSection: 28_500_000 });

    const block = form.ITR1_IncomeDeductions;
    expect(block.IncomeOthSrc).toBe(toRupees(30_000_000));
    expect(block.DeductionUs57iia).toBe(toRupees(1_500_000));
    expect(block.OthersInc.OthersIncDtlsOthSrc).toEqual([
      { OthSrcNatureDesc: 'SAV', OthSrcOthAmount: toRupees(5_000_000) },
      { OthSrcNatureDesc: 'IFD', OthSrcOthAmount: toRupees(12_000_000) },
      { OthSrcNatureDesc: 'DIV', OthSrcOthAmount: toRupees(3_000_000) },
      { OthSrcNatureDesc: 'FAP', OthSrcOthAmount: toRupees(9_000_000) },
      { OthSrcNatureDesc: 'OTH', OthSrcOthAmount: toRupees(1_000_000) },
    ]);
  });

  it('uses the same rows on the new side (family-pension cap differs only above ₹45k)', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(frag), form, { regime: 'new' });
    expect(form.ITR1_IncomeDeductions.DeductionUs57iia).toBe(toRupees(2_500_000));
    expect(form.ITR1_IncomeDeductions.IncomeOthSrc).toBe(toRupees(30_000_000));
  });

  it('applies the ₹15k old / ₹25k new family-pension cap to a large pension', () => {
    const big: OtherSourcesFrag = { rows: [{ nature: 'FAP', amount: 60_000_000, source: 'manual' }] };
    const oldForm = formRoot(itr1Schema, 'ITR-1');
    const oldResult = registry.apply('otherSources', 'ITR-1', withOther(big), oldForm, { regime: 'old' });
    expect(oldForm.ITR1_IncomeDeductions.DeductionUs57iia).toBe(toRupees(1_500_000));
    expect(oldResult.sectionTotals.grossThisSection).toBe(58_500_000);

    const newForm = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(big), newForm, { regime: 'new' });
    expect(newForm.ITR1_IncomeDeductions.DeductionUs57iia).toBe(toRupees(2_500_000));
  });
});

describe('otherSources.map — ITR-4', () => {
  it('writes the IncomeDeductions block', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('otherSources', 'ITR-4', withOther(frag), form, { regime: 'old' });
    expect(form.IncomeDeductions.IncomeOthSrc).toBe(toRupees(30_000_000));
    expect(form.IncomeDeductions.DeductionUs57iia).toBe(toRupees(1_500_000));
  });
});

describe('otherSources.map — ITR-2 family', () => {
  it('writes the ScheduleOS aggregates and the net chargeable amount', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply('otherSources', 'ITR-2', withOther(frag), form, { regime: 'old' });
    expect(result.sectionTotals.grossThisSection).toBe(28_500_000);
    const os = form.ScheduleOS;
    expect(os.IncOthThanOwnRaceHorse).toMatchObject({
      GrossIncChrgblTaxAtAppRate: toRupees(30_000_000),
      DividendGross: toRupees(3_000_000),
      InterestGross: toRupees(17_000_000),
      IntrstFrmSavingBank: toRupees(5_000_000),
      IntrstFrmTermDeposit: toRupees(12_000_000),
      FamilyPension: toRupees(9_000_000),
      AnyOtherIncome: toRupees(1_000_000),
      // Ordinary other income is line 1e. Line 2d is only for income taxed at special rates.
      OthersGross: 0,
      BalanceNoRaceHorse: toRupees(28_500_000),
    });
    expect(os.IncOthThanOwnRaceHorse.Deductions.DeductionUs57iia).toBe(toRupees(1_500_000));
    // Line 7 is 2 + 6, so it is net of the s.57(iia) deduction.
    expect(os.TotOthSrcNoRaceHorse).toBe(toRupees(28_500_000));
    expect(os.IncChargeable).toBe(toRupees(28_500_000));
  });

  it('puts a lone ordinary other income on line 1e, never on the special-rate line', () => {
    const onlyOther: OtherSourcesFrag = {
      rows: [{ nature: 'OTH', amount: 1_000_000, source: 'manual' }],
    };
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(onlyOther), form, { regime: 'old' });
    const os = form.ScheduleOS;
    expect(os.IncOthThanOwnRaceHorse.AnyOtherIncome).toBe(toRupees(1_000_000));
    expect(os.IncOthThanOwnRaceHorse.OthersGross).toBe(0);
    expect(os.TotOthSrcNoRaceHorse).toBe(toRupees(1_000_000));
    expect(os.IncChargeable).toBe(toRupees(1_000_000));
  });

  it('does nothing without rows', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const before = JSON.stringify(form);
    const result = registry.apply('otherSources', 'ITR-2', { ...zeroIncome(), fragments: {} }, form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(JSON.stringify(form)).toBe(before);
  });

  it('warns when other income is present but no source rows were supplied', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply(
      'otherSources',
      'ITR-2',
      { ...zeroIncome(), otherIncome: 1, fragments: {} },
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /source rows/i.test(entry))).toBe(true);
  });
});
