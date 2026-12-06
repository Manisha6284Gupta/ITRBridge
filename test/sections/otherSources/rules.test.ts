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
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));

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

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-3'): Record<string, any> => {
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

// FIX-07-REPAIR: the Schedule OS dividend consistency checks, worded from the
// CBDT ITR-2 Validation Rules AY 2026-27 V1.0 (verified in the STOP file, and
// re-read from the official PDF this task): rule 190 (line 1 = 1a+1b+1c+1d+1e),
// rule 218 (1a = 1ai+1aii+1aiii), rule 214 (Sl.No.10 breakup = 1a(i) - DTAA
// - s.57 interest; the app writes neither, so breakup must equal 1a(i)), and
// rules 219-223 (the sibling DateRange blocks agree with their Sl.No.10 rows,
// all zero for the app). These are consistency checks between the return's own
// figures; golden values stay the arbiter.
describe('otherSources rules — dividend consistency (190/214/218/219-223)', () => {
  const dated = (): OtherSourcesFrag => ({
    rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' }],
  });
  const undated = (): OtherSourcesFrag => ({
    rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual' }],
  });

  it('the actual P2.2 shape — DividendGross 40000 with zero supporting rows — fails rule 218', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(undated()), form, { regime: 'old' });
    // Simulate the shipped P2.2 writer: only the gross was written, no components.
    delete form.ScheduleOS.IncOthThanOwnRaceHorse.DividendOthThan22e;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/1a\b/);
  });

  it('passes a consistent dividend: components add to 1a and the breakup equals 1a(i)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply('otherSources', 'ITR-2', withOther(dated()), form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(rule.check({ ITR: { ITR2: form } })).toBeNull();
  });

  it("passes the app's own family-pension output: line 1 balances with the FamilyPension field", () => {
    // The writer puts family pension inside line 1 and in its own horse-line
    // field (beside the 1a-1e components); the check must accept that shape.
    const pensioned: OtherSourcesFrag = {
      rows: [
        { nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' },
        { nature: 'FAP', amount: 9_000_000, source: 'manual' },
      ],
    };
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply('otherSources', 'ITR-2', withOther(pensioned), form, { regime: 'old' });
    expect(result.leftovers).toEqual([]);
    expect(rule.check({ ITR: { ITR2: form } })).toBeNull();
  });

  it('flags a component that breaks rule 218', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dated()), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.Dividend22f = 1;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/1a/);
  });

  it('flags line 1 when it no longer equals 1a+1b+1c+1d+1e (rule 190)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dated()), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.GrossIncChrgblTaxAtAppRate += 100;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/line 1/);
  });

  it('reports the shortfall in rupees a person can read', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(undated()), form, { regime: 'old' });
    // 40,00,000 paise = ₹4,00,000, Indian-grouped.
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/₹4,00,000/);
  });

  it('reports the undated leftover in rupees too', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply('otherSources', 'ITR-2', withOther(undated()), form, { regime: 'old' });
    expect(result.leftovers.some((entry) => /₹4,00,000/.test(entry))).toBe(true);
  });

  it('reports the rule-214 shortfall when the breakup does not cover 1a(i) (undated rows)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(undated()), form, { regime: 'old' });
    const finding = rule.check({ ITR: { ITR2: form } });
    expect(finding).toMatch(/quarter/);
  });

  it('flags a sibling Sl.No.10 block that is not zero-consistent (rules 219-223)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dated()), form, { regime: 'old' });
    form.ScheduleOS.DividendDTAA.DateRange.Upto15Of6 = 500;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/DTAA/);
  });

  it('passes the same dated dividend on ITR-3, including a family pension there', () => {
    const form = formRoot(itr3Schema, 'ITR-3');
    registry.apply('otherSources', 'ITR-3', withOther(dated()), form, { regime: 'old' });
    expect(rule.check({ ITR: { ITR3: form } })).toBeNull();

    const pensioned: OtherSourcesFrag = {
      rows: [
        { nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' },
        { nature: 'FAP', amount: 9_000_000, source: 'manual' },
      ],
    };
    const withPension = formRoot(itr3Schema, 'ITR-3');
    registry.apply('otherSources', 'ITR-3', withOther(pensioned), withPension, { regime: 'old' });
    expect(rule.check({ ITR: { ITR3: withPension } })).toBeNull();
  });

  it('keeps the ITR-3 undated dividend loud too', () => {
    const form = formRoot(itr3Schema, 'ITR-3');
    const result = registry.apply('otherSources', 'ITR-3', withOther(undated()), form, { regime: 'old' });
    expect(result.leftovers.some((entry) => /quarter/i.test(entry))).toBe(true);
    expect(rule.check({ ITR: { ITR3: form } })).toMatch(/quarter/);
  });
});
