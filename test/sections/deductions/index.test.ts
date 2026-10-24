// Task 15: deductions plugin — aggregate Chapter VI-A block in rupees, both
// regime sides, with detail-schedule leftovers (D32).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, NormalizedIncome } from '../../../src/modules/types';
import { deductions } from '../../../src/sections/deductions';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));
const itr4Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8'));

const income = (): NormalizedIncome & { fragments: Fragments } => ({
  ...assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {
      '80c': 20_000_000,
      '80ccd_1b': 6_000_000,
      '80d': 12_000_000,
      '80e': 3_000_000,
      '80g': 4_000_000,
      '80tta_ttb': 1_200_000,
    },
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    employerNps: 2_000_000,
    basicPlusDa: 10_000_000,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  }),
  fragments: {},
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-4'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([deductions]);

describe('deductions.map — ITR-1 family', () => {
  it('writes the old-regime aggregate block and the detail leftover', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    expect(result.sectionTotals).toEqual({ head: 'deductions', grossThisSection: 39_000_000 });
    expect(result.leftovers.some((entry) => /detail schedules/i.test(entry))).toBe(true);
    const block = form.ITR1_IncomeDeductions;
    expect(block.UsrDeductUndChapVIA.Section80C).toBe(toRupees(20_000_000));
    expect(block.UsrDeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(48_200_000));
    expect(block.DeductUndChapVIA.Section80C).toBe(toRupees(15_000_000));
    expect(block.DeductUndChapVIA.Section80TTB).toBe(0);
    expect(block.DeductUndChapVIA.Section80TTA).toBe(toRupees(1_000_000));
    expect(block.DeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(39_000_000));
  });

  it('keeps only employer NPS on the new side', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'new', age: 18 });
    const block = form.ITR1_IncomeDeductions;
    expect(block.UsrDeductUndChapVIA.Section80C).toBe(0);
    expect(block.UsrDeductUndChapVIA.Section80CCDEmployer).toBe(toRupees(2_000_000));
    expect(block.DeductUndChapVIA.Section80CCDEmployer).toBe(toRupees(1_400_000));
    expect(block.DeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(1_400_000));
  });
});

describe('deductions.map — ITR-4', () => {
  it('writes the IncomeDeductions aggregate block', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('deductions', 'ITR-4', income(), form, { regime: 'old', age: 18 });
    expect(form.IncomeDeductions.DeductUndChapVIA.Section80C).toBe(toRupees(15_000_000));
  });
});

describe('deductions.map — ITR-2 family', () => {
  it('writes ScheduleVIA', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('deductions', 'ITR-2', income(), form, { regime: 'old', age: 18 });
    expect(form.ScheduleVIA.UsrDeductUndChapVIA.Section80C).toBe(toRupees(20_000_000));
    expect(form.ScheduleVIA.DeductUndChapVIA.Section80C).toBe(toRupees(15_000_000));
    expect(form.ScheduleVIA.DeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(39_000_000));
  });
});
