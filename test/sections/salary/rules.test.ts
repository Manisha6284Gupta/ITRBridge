// Task 14A: salary rules — TDS rows must agree with their printed total, and
// (ITR-2/3) their TAN must match the salary-schedule employer rows.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import type { Form16Summary, Fragments, NormalizedIncome } from '../../../src/modules/types';
import { salary } from '../../../src/sections/salary';
import { rules } from '../../../src/sections/salary/rules';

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

const withForm16 = (summaries: Form16Summary[]): NormalizedIncome & { fragments: Fragments } => ({
  ...zeroIncome(),
  fragments: { form16: summaries },
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const summary = (overrides: Partial<Form16Summary> = {}): Form16Summary => ({
  employerName: 'ACME LTD',
  employerTan: 'HYDD01619C',
  pan: 'ABCDE1234F',
  fy: '2025-26',
  grossSalary: 120_000_000,
  salary17_1: 120_000_000,
  perquisites17_2: 0,
  profits17_3: 0,
  exemptTotal: 9_600_000,
  exemptRetirement: 0,
  exemptAllowances: 9_600_000,
  professionalTax: 240_000,
  stdDedCalculated: 5_000_000,
  deductionsOld: {},
  salaryByQuarter: [],
  warnings: [],
  section10Items: [{ code: '10(13A)', amount: 9_600_000 }],
  employerAddress: { addrDetail: '1 Test Road', cityOrTownOrDistrict: 'PUNE', stateCode: '19' },
  natureOfEmployment: 'OTH',
  tds: 5_000_000,
  ...overrides,
});

const registry = registerPlugins([salary]);
const rule = rules.find((entry) => entry.id === 'salary.tds-rows-consistent')!;

describe('salary rules', () => {
  it('passes once the salary block and TDS total are filled consistently', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('salary', 'ITR-1', withForm16([summary()]), form, { regime: 'old' });
    expect(rule.check({ ITR: { ITR1: form } })).toBeNull();
  });

  it('flags a TDS total that does not match its rows', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply('salary', 'ITR-1', withForm16([summary()]), form, { regime: 'old' });
    form.TDSonSalaries.TotalTDSonSalaries = 1;
    expect(rule.check({ ITR: { ITR1: form } })).toMatch(/total/i);
  });

  it('flags a TDS row whose employer is not in the salary schedule (ITR-2)', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('salary', 'ITR-2', withForm16([summary()]), form, { regime: 'old' });
    form.ScheduleTDS1.TDSonSalary[0].EmployerOrDeductorOrCollectDetl.TAN = 'MUMM11122A';
    expect(rule.check({ ITR: { ITR2: form } })).toMatch(/employer|TAN|ScheduleS/i);
  });

  it('flags a non-zero salary total with no employer row', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'salary',
      'ITR-2',
      withForm16([summary({ employerAddress: undefined })]),
      form,
      { regime: 'old' },
    );
    const rowsRule = rules.find((entry) => entry.id === 'salary.rows-present')!;
    expect(rowsRule.check({ ITR: { ITR2: form } })).toMatch(/no employer row/i);
  });
});
