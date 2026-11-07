// Task 14C: other-sources rules — totals must equal their rows and the
// ScheduleOS balance must be gross minus s.57(iia).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import type { Fragments, NormalizedIncome, OtherSourcesFrag } from '../../../src/modules/types';
import { otherSources } from '../../../src/sections/otherSources';
import { rules } from '../../../src/sections/otherSources/rules';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));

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

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const frag: OtherSourcesFrag = {
  rows: [
    { nature: 'SAV', amount: 5_000_000, source: 'ais' },
    { nature: 'FAP', amount: 9_000_000, source: 'manual' },
  ],
};

const registry = registerPlugins([otherSources]);
const rule = rules.find((entry) => entry.id === 'otherSources.total-consistent')!;

describe('otherSources rules', () => {
  it('treats an absent ScheduleOS as zero on ITR-2/3 but flags the missing ITR-1 block', () => {
    expect(rule.check({ ITR: { ITR1: {} } })).toMatch(/income block is missing/);
    expect(rule.check({ ITR: { ITR2: {} } })).toBeNull();
  });

  it('passes a consistent ITR-1 block', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(frag), form, { regime: 'old' });
    expect(rule.check({ ITR: { ITR1: form } })).toBeNull();
  });

  it('flags an ITR-1 total that does not match its rows', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(frag), form, { regime: 'old' });
    form.ITR1_IncomeDeductions.IncomeOthSrc = 1;
    expect(rule.check({ ITR: { ITR1: form } })).toMatch(/IncomeOthSrc|detail rows/i);
  });

  it('flags a ScheduleOS line 9 that does not equal line 7 plus line 8e', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(frag), form, { regime: 'old' });
    form.ScheduleOS.IncChargeable = 1;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/line 9/i);
  });

  it('flags line 7 when it is written gross instead of line 2 + line 6', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(frag), form, { regime: 'old' });
    form.ScheduleOS.TotOthSrcNoRaceHorse += form.ScheduleOS.IncOthThanOwnRaceHorse.Deductions.TotDeductions;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/line 7/i);
  });

  it('refuses ordinary income written into the line 2d special-rate field', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(frag), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.OthersGross = 1_000;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/line 2d/i);
  });
});
