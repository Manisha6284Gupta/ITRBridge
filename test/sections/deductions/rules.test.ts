// Task 15: deduction rules — caps, total reconciliation, allowed <= claimed.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import type { Fragments, NormalizedIncome } from '../../../src/modules/types';
import { deductions } from '../../../src/sections/deductions';
import { rules } from '../../../src/sections/deductions/rules';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));

const income = (): NormalizedIncome & { fragments: Fragments } => ({
  ...assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: { '80c': 20_000_000, '80d': 3_000_000 },
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  }),
  fragments: {},
});

const formRoot = (): Record<string, any> => {
  const skeleton = buildSkeleton(itr1Schema, 'ITR-1') as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR.ITR1;
};

const registry = registerPlugins([deductions]);
const capsRule = rules.find((entry) => entry.id === 'deductions.caps-and-total')!;
const claimRule = rules.find((entry) => entry.id === 'deductions.allowed-not-above-claim')!;

describe('deduction rules', () => {
  it('passes after a consistent aggregate fill', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    expect(capsRule.check({ ITR: { ITR1: form } })).toBeNull();
    expect(claimRule.check({ ITR: { ITR1: form } })).toBeNull();
  });

  it('flags a section above its cap', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80C = 200_000;
    expect(capsRule.check({ ITR: { ITR1: form } })).toMatch(/cap/i);
  });

  it('flags a total that does not equal the section sum', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    form.ITR1_IncomeDeductions.DeductUndChapVIA.TotalChapVIADeductions = 1;
    expect(capsRule.check({ ITR: { ITR1: form } })).toMatch(/total/i);
  });

  it('flags allowed above claimed', () => {
    const form = formRoot();
    registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 });
    form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80D = 4_000_000;
    expect(claimRule.check({ ITR: { ITR1: form } })).toMatch(/exceeds the claim/i);
  });
});
