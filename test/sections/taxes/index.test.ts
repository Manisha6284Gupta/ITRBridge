// Task 17: tax-payment rows (TaxPayments vs ScheduleIT) and per-form exempt
// agricultural income. Missing BSR/serial/challan data is a loud leftover; no
// fabricated payment row ever reaches the form.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, NormalizedIncome, TaxPaymentsFrag } from '../../../src/modules/types';
import { taxes } from '../../../src/sections/taxes';

const HERE = dirname(fileURLToPath(import.meta.url));
const schemas = {
  'ITR-1': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8')),
  'ITR-2': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8')),
  'ITR-3': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8')),
  'ITR-4': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8')),
} as const;

const zero = (
  agricultural = 0,
  agriculturalGross?: number,
  agriculturalExpenses?: number,
): NormalizedIncome =>
  assembleIncome({
    salary: 0,
    dividend: 0,
    otherIncome: 0,
    houseProperty: 0,
    housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
    agricultural,
    agriculturalGross,
    agriculturalExpenses,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });

const withPayments = (
  rows: TaxPaymentsFrag['rows'],
  agricultural = 0,
  agriculturalGross?: number,
  agriculturalExpenses?: number,
): NormalizedIncome & { fragments: Fragments } => ({
  ...zero(agricultural, agriculturalGross, agriculturalExpenses),
  fragments: { taxPayments: { rows } },
});

const formRoot = (form: keyof typeof schemas): Record<string, any> => {
  const skeleton = buildSkeleton(schemas[form] as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const payment = (overrides: Partial<TaxPaymentsFrag['rows'][number]> = {}): TaxPaymentsFrag['rows'][number] => ({
  kind: 'advance',
  date: '2025-06-15',
  amount: 1_000_000,
  bsrCode: '0001234',
  serial: '1',
  source: 'manual',
  ...overrides,
});

const registry = registerPlugins([taxes]);

describe('taxes — tax payments', () => {
  it('writes ITR-1 TaxPayments rows and totals', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'taxes',
      'ITR-1',
      withPayments([
        payment(),
        payment({ kind: 'selfAssessment', date: '2026-03-31', amount: 500_000, bsrCode: '0001235', serial: '2' }),
      ]),
      form,
      { regime: 'old' },
    );
    expect(form.TaxPayments.TaxPayment).toEqual([
      { BSRCode: '0001234', DateDep: '2025-06-15', SrlNoOfChaln: 1, Amt: toRupees(1_000_000) },
      { BSRCode: '0001235', DateDep: '2026-03-31', SrlNoOfChaln: 2, Amt: toRupees(500_000) },
    ]);
    expect(form.TaxPayments.TotalTaxPayments).toBe(toRupees(1_500_000));
    expect(result.sectionTotals.grossThisSection).toBe(1_500_000);
    expect(result.sectionTotals.advance).toBe(1_000_000);
    expect(result.sectionTotals.selfAssessment).toBe(500_000);
    expect(result.leftovers).toEqual([]);
  });

  it.each(['ITR-2', 'ITR-3', 'ITR-4'] as const)('writes %s ScheduleIT rows', (formName) => {
    const form = formRoot(formName);
    registry.apply('taxes', formName, withPayments([payment()]), form, { regime: 'old' });
    expect(form.ScheduleIT.TaxPayment).toHaveLength(1);
    expect(form.ScheduleIT.TotalTaxPayments).toBe(toRupees(1_000_000));
  });

  it('keeps sectionTotals on the same rupee grid as the written payment rows', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'taxes',
      'ITR-1',
      withPayments([payment({ amount: 10_050 })]),
      form,
      { regime: 'old' },
    );
    expect(form.TaxPayments.TotalTaxPayments).toBe(101);
    expect(result.sectionTotals.grossThisSection).toBe(10_100);
  });

  it('rejects an impossible calendar date instead of writing it', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'taxes',
      'ITR-1',
      withPayments([payment({ date: '2026-02-31' })]),
      form,
      { regime: 'old' },
    );
    expect(form.TaxPayments.TaxPayment).toEqual([]);
    expect(result.leftovers.join(' ')).toMatch(/real|date/i);
  });

  it('skips a payment row without BSR/serial and reports the missing data', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'taxes',
      'ITR-1',
      withPayments([payment({ bsrCode: undefined, serial: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(form.TaxPayments.TaxPayment).toEqual([]);
    expect(form.TaxPayments.TotalTaxPayments).toBe(0);
    expect(result.leftovers.join(' ')).toMatch(/BSR|serial|challan/i);
  });

  it('does nothing without payment rows', () => {
    const form = formRoot('ITR-2');
    const before = JSON.stringify(form);
    const result = registry.apply(
      'taxes',
      'ITR-2',
      { ...zero(), fragments: {} },
      form,
      { regime: 'old' },
    );
    expect(JSON.stringify(form)).toBe(before);
    expect(result.leftovers).toEqual([]);
  });
});

describe('taxes — exempt agricultural income per form', () => {
  it('writes ITR-1 ExemptIncAgriOthUs10', () => {
    const form = formRoot('ITR-1');
    registry.apply('taxes', 'ITR-1', withPayments([], 500_000), form, { regime: 'old' });
    expect(form.ITR1_IncomeDeductions.ExemptIncAgriOthUs10.ExemptIncAgriOthUs10Dtls[0]).toMatchObject({
      Category: 'AGRI',
      SubCategory: '10(1)',
      Description: 'Agricultural income',
      OthAmount: toRupees(500_000),
    });
    expect(form.ITR1_IncomeDeductions.ExemptIncAgriOthUs10.ExemptIncAgriOthUs10Total).toBe(toRupees(500_000));
  });

  it.each(['ITR-2', 'ITR-3'] as const)('writes %s ScheduleEI agricultural fields', (formName) => {
    const form = formRoot(formName);
    const result = registry.apply('taxes', formName, withPayments([], 500_000), form, { regime: 'old' });
    expect(form.ScheduleEI).toMatchObject({
      GrossAgriRecpt: toRupees(500_000),
      ExpIncAgri: 0,
      NetAgriIncOrOthrIncRule7: toRupees(500_000),
      TotalExemptInc: toRupees(500_000),
      Others: 0,
      IncNotChrgblToTax: 0,
    });
    expect(result.leftovers.join(' ')).toMatch(/gross|expense|split/i);
  });

  it('uses the supplied gross/expense split on ScheduleEI without a leftover', () => {
    const form = formRoot('ITR-2');
    const result = registry.apply(
      'taxes',
      'ITR-2',
      withPayments([], 500_000, 700_000, 200_000),
      form,
      { regime: 'old' },
    );
    expect(form.ScheduleEI).toMatchObject({
      GrossAgriRecpt: toRupees(700_000),
      ExpIncAgri: toRupees(200_000),
      NetAgriIncOrOthrIncRule7: toRupees(500_000),
      TotalExemptInc: toRupees(500_000),
    });
    expect(result.leftovers).toEqual([]);
  });

  it('reports a one-sided agricultural split and a mismatched split', () => {
    const one = formRoot('ITR-2');
    const oneResult = registry.apply(
      'taxes', 'ITR-2', withPayments([], 500_000, 700_000), one, { regime: 'old' },
    );
    expect(oneResult.leftovers.join(' ')).toMatch(/both gross|split/i);
    expect(one.ScheduleEI.GrossAgriRecpt).toBe(toRupees(500_000));

    const bad = formRoot('ITR-2');
    const badResult = registry.apply(
      'taxes', 'ITR-2', withPayments([], 500_000, 700_000, 300_000), bad, { regime: 'old' },
    );
    expect(badResult.leftovers.join(' ')).toMatch(/does not equal|net/i);
    expect(bad.ScheduleEI.ExpIncAgri).toBe(0);
  });

  it('writes ITR-4 TaxExmpIntIncDtls', () => {
    const form = formRoot('ITR-4');
    registry.apply('taxes', 'ITR-4', withPayments([], 500_000), form, { regime: 'new' });
    expect(form.TaxExmpIntIncDtls.OthersInc.OthersIncDtls[0]).toMatchObject({
      Category: 'AGRI',
      SubCategory: '10(1)',
      Description: 'Agricultural income',
      OthAmount: toRupees(500_000),
    });
    expect(form.TaxExmpIntIncDtls.OthersInc.OthersTotalTaxExe).toBe(toRupees(500_000));
  });
});
