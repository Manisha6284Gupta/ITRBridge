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

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4'): Record<string, any> => {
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

// AUDIT-REMAINING-FIXES Scope A (ITR-1 rule 145, ITR-4 rule 185): the total of
// Dividend income must equal the sum of the Quarterly breakup of Dividend Income.
// On ITR-1/4 that breakup lives on each DIV detail row's own DividendInc.DateRange,
// so the check compares each row against its own five buckets.
describe('otherSources rules — ITR-1/4 per-row dividend breakup (rules 145/185)', () => {
  it('passes the dated ITR-1 output: each row equals its own buckets', () => {
    const dated: OtherSourcesFrag = {
      rows: [
        { nature: 'DIV', amount: 25_000_000, source: 'ais', receivedOn: '2025-05-10' },
        { nature: 'DIV', amount: 15_000_000, source: 'ais', receivedOn: '2025-11-20' },
      ],
    };
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(dated), form, { regime: 'old' });
    expect(rule.check({ ITR: { ITR1: form } })).toBeNull();
  });

  it('passes the dated ITR-4 output too (rule 185)', () => {
    const dated: OtherSourcesFrag = {
      rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-07-05' }],
    };
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('otherSources', 'ITR-4', withOther(dated), form, { regime: 'old' });
    expect(rule.check({ ITR: { ITR4: form } })).toBeNull();
  });

  it('fails a mutated ITR-1 breakup with a plain-English finding naming the row and rule 145', () => {
    const dated: OtherSourcesFrag = {
      rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' }],
    };
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(dated), form, { regime: 'old' });
    const rows = form.ITR1_IncomeDeductions.OthersInc.OthersIncDtlsOthSrc as Array<Record<string, any>>;
    rows[0].DividendInc.DateRange.Upto15Of6 -= 5_000;
    const finding = rule.check({ ITR: { ITR1: form } });
    expect(String(finding)).toMatch(/rule 145/);
    expect(String(finding)).toMatch(/quarterly breakup/i);
    expect(String(finding)).toMatch(/row 1/);
  });

  it('fails an undated ITR-4 row (zero buckets) naming rule 185', () => {
    const undated: OtherSourcesFrag = {
      rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual' }],
    };
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('otherSources', 'ITR-4', withOther(undated), form, { regime: 'old' });
    const finding = rule.check({ ITR: { ITR4: form } });
    expect(String(finding)).toMatch(/rule 185/);
    expect(String(finding)).toMatch(/quarterly breakup/i);
  });

  it('preserves the existing IncomeOthSrc = sum(rows) check on ITR-1', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('otherSources', 'ITR-1', withOther(frag), form, { regime: 'old' });
    form.ITR1_IncomeDeductions.IncomeOthSrc = 1;
    expect(rule.check({ ITR: { ITR1: form } })).toMatch(/IncomeOthSrc|detail rows/i);
  });
});

// AUDIT-REMAINING-FIXES Scope B (ITR-2 rule 216, ITR-3 rule 529): interest
// expenditure on dividend u/s 57(1) can never exceed 20% of DividendGross.
// The app never writes IntExp57, so a breach can only arrive injected — but the
// cap must still be loud. Integer arithmetic only: 5 × IntExp57 ≤ DividendGross
// compares paise to paise exactly (20% = one fifth).
describe('otherSources rules — s.57 dividend-interest cap (rules 216/529)', () => {
  const dividendOnly = (): OtherSourcesFrag => ({
    rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' }],
  });

  it('passes when the app writes no s.57 interest expense (ITR-2)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dividendOnly()), form, { regime: 'old' });
    expect(rule.check({ ITR: { ITR2: form } })).toBeNull();
  });

  it('passes a zero expense with dividend present (ITR-2)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dividendOnly()), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.Deductions.IntExp57 = 0;
    expect(rule.check({ ITR: { ITR2: form } })).toBeNull();
  });

  it('fails an above-cap expense injected into ITR-2, naming rule 216', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dividendOnly()), form, { regime: 'old' });
    // Dividend ₹4,00,000 → cap ₹80,000. ₹80,001 breaches. The compiled return is
    // rupee-denominated, so the injection is in rupees.
    form.ScheduleOS.IncOthThanOwnRaceHorse.Deductions.IntExp57 = 80_001;
    const finding = rule.check({ ITR: { ITR2: form } });
    expect(String(finding)).toMatch(/rule 216/);
    expect(String(finding)).toMatch(/20%/);
    expect(String(finding)).toMatch(/₹80,000/);
  });

  it('fails an above-cap expense injected into ITR-3, naming rule 529', () => {
    const form = formRoot(itr3Schema, 'ITR-3');
    registry.apply('otherSources', 'ITR-3', withOther(dividendOnly()), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.Deductions.IntExp57 = 80_001;
    expect(String(rule.check({ ITR: { ITR3: form } }))).toMatch(/rule 529/);
  });

  it('accepts exactly 20% (integer boundary) on ITR-2', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dividendOnly()), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.Deductions.IntExp57 = 80_000; // exactly ₹80,000
    expect(rule.check({ ITR: { ITR2: form } })).toBeNull();
  });
});

// AUDIT-REMAINING-FIXES (ITR-2 audit row 220): the FIX-07 writer zero-fills the
// 115AC sibling block; a nonzero DividendIncUs115AC block is refused loudly, while
// OthersGross (line 2d special-rate income) stays unsupported too. This is loud
// unsupported-limitation coverage, not new 115AC support.
describe('otherSources rules — 115AC refusal stays loud (audit ITR-2 row 220 sibling)', () => {
  const dated = (): OtherSourcesFrag => ({
    rows: [{ nature: 'DIV', amount: 40_000_000, source: 'manual', receivedOn: '2025-05-10' }],
  });

  it('refuses a nonzero DividendIncUs115AC block with the existing sibling finding', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dated()), form, { regime: 'old' });
    // The writer zero-fills every sibling; a nonzero 115AC block (as the audit's
    // injected test does) must fire the loud unsupported finding.
    form.ScheduleOS.DividendIncUs115AC.DateRange.Upto15Of6 = 500;
    const finding = rule.check({ ITR: { ITR2: form } });
    expect(finding).toMatch(/DividendIncUs115AC/);
    expect(finding).toMatch(/remove it or use the full return/);
  });

  it('still refuses OthersGross special-rate income beside it', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('otherSources', 'ITR-2', withOther(dated()), form, { regime: 'old' });
    form.ScheduleOS.IncOthThanOwnRaceHorse.OthersGross = 1_000;
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/line 2d/);
  });
});
