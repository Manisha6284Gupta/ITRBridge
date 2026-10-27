// Task 20 reconciliation: the core-owned cross-schedule ties. Each case
// corrupts exactly one written number and must fail loudly, never drift.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSkeleton } from '../../src/core/skeleton';
import { applySummaries } from '../../src/core/summaries';
import { computeCG } from '../../src/modules/engine/capitalGains';
import type { CGResult, SectionTotals, TaxResult } from '../../src/modules/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));

const root = (): Record<string, any> =>
  (buildSkeleton(itr2Schema as Record<string, unknown>, 'ITR-2') as any).ITR.ITR2;

const zeroTax = (overrides: Partial<TaxResult & CGResult> = {}): TaxResult & CGResult => ({
  taxableTotal: 0,
  slabTax: 0,
  specialTaxTotal: 0,
  rebate87a: 0,
  surcharge: 0,
  cess: 0,
  total: 0,
  relief89: 0,
  special: { '111a': 0, '112a': 0, '112': 0 },
  ccd1Allowed: 0,
  warnings: [],
  ...computeCG([]),
  ...overrides,
});

const zeroInterest = { a234: 0, b234: 0, c234: 0, f234: 0, i234: 0 };

const zeroSections = (): SectionTotals[] => [
  { head: 'salary', grossThisSection: 0 },
  { head: 'houseProperty', grossThisSection: 0 },
  { head: 'otherSources', grossThisSection: 0 },
  { head: 'capGains', grossThisSection: 0 },
  { head: 'deductions', grossThisSection: 0 },
  { head: 'tdsTcs', grossThisSection: 0, tds: 0, tcs: 0 },
  { head: 'taxes', grossThisSection: 0, advance: 0, selfAssessment: 0 },
  { head: 'lossoffset', grossThisSection: 0 },
];

const section = (sections: SectionTotals[], head: string): SectionTotals => {
  const found = sections.find((entry) => entry.head === head);
  if (!found) throw new Error(`missing section ${head}`);
  return found;
};

describe('core reconciliation — loss schedules', () => {
  it('compiles a zero ITR-2 without inventing a total', () => {
    const form = applySummaries(
      'ITR-2',
      zeroSections(),
      { tax: zeroTax(), interest: zeroInterest },
      root(),
    ) as Record<string, any>;
    expect(form['PartB-TI'].TotalIncome).toBe(0);
    expect(form.PartB_TTI.ComputationOfTaxLiability.NetTaxLiability).toBe(0);
    expect(form.PartB_TTI.TaxPaid.TaxesPaid.TotalTaxesPaid).toBe(0);
  });

  it('fails when Schedule BFLA disagrees with the engine BF set-off', () => {
    const form = root();
    form.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff = 1;
    expect(() => applySummaries(
      'ITR-2',
      zeroSections(),
      { tax: zeroTax(), interest: zeroInterest },
      form,
    )).toThrow(/ScheduleBFLA/);
  });

  it('fails when Schedule CYLA disagrees with the engine current-year set-off', () => {
    const form = root();
    form.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff = 1;
    expect(() => applySummaries(
      'ITR-2',
      zeroSections(),
      { tax: zeroTax(), interest: zeroInterest },
      form,
    )).toThrow(/ScheduleCYLA/);
  });

  it('refuses an HP loss without the engine set-off result', () => {
    const sections = zeroSections();
    section(sections, 'houseProperty').grossThisSection = -10_000;
    const form = root();
    form.ScheduleHP.TotalIncomeChargeableUnHP = -100;
    expect(() => applySummaries(
      'ITR-2',
      sections,
      { tax: zeroTax(), interest: zeroInterest },
      form,
    )).toThrow(/hpCurLossSetOff/);
  });
});

describe('core reconciliation — Table F', () => {
  const cgForm = (): Record<string, any> => {
    const form = root();
    form.ScheduleCGFor23.SumOfCGIncm = 100;
    form.ScheduleCGFor23.ShortTermCapGainFor23.TotalSTCG = 100;
    form.ScheduleCGFor23.AccruOrRecOfCG.ShortTermUnder20Per.DateRange.Upto15Of6 = 90;
    return form;
  };

  const cgSections = (): SectionTotals[] => {
    const sections = zeroSections();
    const cg = section(sections, 'capGains');
    cg.grossThisSection = 10_000; // ₹100
    cg.tableF = { stcg20: 0, ltcg12_5: 0 };
    cg.buckets = { stcg111a: 10_000, ltcg112a: 0, ltcg112: 0 };
    return sections;
  };

  it('refuses a non-zero cap-gains total without writer buckets', () => {
    const sections = zeroSections();
    section(sections, 'capGains').grossThisSection = 10_000;
    expect(() => applySummaries(
      'ITR-2',
      sections,
      { tax: zeroTax({ taxableTotal: 10_000 }), interest: zeroInterest },
      cgForm(),
    )).toThrow(/CapGain/);
  });

  it('fails when the written set-off is not the Table F map', () => {
    const sections = cgSections();
    section(sections, 'capGains').tableF = { stcg20: 1_000, ltcg12_5: 0 };
    expect(() => applySummaries(
      'ITR-2',
      sections,
      { tax: zeroTax({ taxableTotal: 10_000 }), interest: zeroInterest },
      cgForm(),
    )).toThrow(/Table F STCG20/);
  });

  it('fails when the quarters do not add back to the schedule total', () => {
    expect(() => applySummaries(
      'ITR-2',
      cgSections(),
      { tax: zeroTax({ taxableTotal: 10_000 }), interest: zeroInterest },
      cgForm(),
    )).toThrow(/STCG quarters/);
  });

  it('passes when Table F, BFLA and the quarters are one set of numbers', () => {
    const sections = cgSections();
    section(sections, 'capGains').tableF = { stcg20: 1_000, ltcg12_5: 0 };
    const form = cgForm();
    form.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff = 10;
    const result = applySummaries(
      'ITR-2',
      sections,
      {
        tax: zeroTax({ taxableTotal: 9_000 }),
        interest: zeroInterest,
        lossSetOff: { total: 1_000, totalRupees: 10, byHead: [{ head: 'STCG20Per', amount: 1_000 }] },
      },
      form,
    ) as Record<string, any>;
    expect(result['PartB-TI'].CapGain.ShortTerm.TotalShortTerm).toBe(100);
    expect(result['PartB-TI'].BroughtFwdLossesSetoff).toBe(10);
    expect(result['PartB-TI'].TotalIncome).toBe(90);
  });
});
