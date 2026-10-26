// Task 17: non-salary TDS/TCS rows. The form shapes differ sharply; rows that
// lack the mandatory section/year/TAN/name/amount stay loud leftovers (D19),
// never fabricated. Salary TDS remains Task 14's property.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Fragments, NormalizedIncome, TdsTcsFrag } from '../../../src/modules/types';
import { tdsTcs } from '../../../src/sections/tdsTcs';

const HERE = dirname(fileURLToPath(import.meta.url));
const schemas = {
  'ITR-1': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8')),
  'ITR-2': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8')),
  'ITR-3': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8')),
  'ITR-4': JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8')),
} as const;

const zero = (): NormalizedIncome =>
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

const withRows = (rows: TdsTcsFrag['rows']): NormalizedIncome & { fragments: Fragments } => ({
  ...zero(),
  fragments: { tdsTcs: { rows } },
});

const tds = (overrides: Partial<TdsTcsFrag['rows'][number]> = {}): TdsTcsFrag['rows'][number] => ({
  kind: 'tds',
  head: 'other',
  deductorTan: 'HYDD01619C',
  deductorName: 'BANK',
  grossAmount: 10_000_000,
  deductedAmount: 1_000_000,
  amount: 1_000_000,
  tdsSection: '94A',
  deductedYear: '2025',
  source: 'manual',
  ...overrides,
});

const tcs = (overrides: Partial<TdsTcsFrag['rows'][number]> = {}): TdsTcsFrag['rows'][number] => ({
  kind: 'tcs',
  head: 'other',
  deductorTan: 'HYDD01619D',
  deductorName: 'SELLER',
  grossAmount: 2_000_000,
  amount: 100_000,
  collectedYear: '2025',
  source: 'manual',
  ...overrides,
});

const formRoot = (form: keyof typeof schemas): Record<string, any> => {
  const skeleton = buildSkeleton(schemas[form] as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([tdsTcs]);

describe('tdsTcs — ITR-1/4', () => {
  it('writes ITR-1 TDS rows and leaves TDS3 taxpayer-deducted rows empty', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply('tdsTcs', 'ITR-1', withRows([tds()]), form, { regime: 'old' });
    expect(form.TDSonOthThanSals.TDSonOthThanSal).toHaveLength(1);
    expect(form.TDSonOthThanSals.TDSonOthThanSal[0]).toMatchObject({
      EmployerOrDeductorOrCollectDetl: {
        TAN: 'HYDD01619C',
        EmployerOrDeductorOrCollecterName: 'BANK',
      },
      TDSSection: '94A',
      AmtForTaxDeduct: toRupees(10_000_000),
      DeductedYr: '2025',
      TotTDSOnAmtPaid: toRupees(1_000_000),
      ClaimOutOfTotTDSOnAmtPaid: toRupees(1_000_000),
    });
    expect(form.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(toRupees(1_000_000));
    expect(form.ScheduleTDS3Dtls.TDS3Details).toEqual([]);
    expect(result.sectionTotals.tds).toBe(1_000_000);
    expect(result.sectionTotals.tcs).toBe(0);
    expect(result.leftovers).toEqual([]);
  });

  it('writes ITR-4 TDS rows without a deductor name field', () => {
    const form = formRoot('ITR-4');
    registry.apply('tdsTcs', 'ITR-4', withRows([tds()]), form, { regime: 'new' });
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls).toHaveLength(1);
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls[0]).toMatchObject({
      TANOfDeductor: 'HYDD01619C',
      DeductedYr: '2025',
      TDSDeducted: toRupees(1_000_000),
      TDSSection: '94A',
      TDSClaimed: toRupees(1_000_000),
      GrossAmount: toRupees(10_000_000),
      TDSCreditCarriedFwd: 0,
    });
    expect(form.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(toRupees(1_000_000));
  });

  it('derives the total from the rupee rows, not from a separately rounded paise sum', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'tdsTcs',
      'ITR-1',
      withRows([
        tds({ amount: 10_050, deductedAmount: 10_050 }),
        tds({ amount: 10_050, deductedAmount: 10_050 }),
      ]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers).toEqual([]);
    expect(form.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(202);
    expect(result.sectionTotals.grossThisSection).toBe(20_200);
  });

  it('rejects a TDS section outside the form enum', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'tdsTcs',
      'ITR-1',
      withRows([tds({ tdsSection: 'NOPE' })]),
      form,
      { regime: 'old' },
    );
    expect(form.TDSonOthThanSals.TDSonOthThanSal).toEqual([]);
    expect(result.leftovers.join(' ')).toMatch(/section|enum/i);
  });

  it('rejects an invalid TAN instead of writing it', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'tdsTcs',
      'ITR-1',
      withRows([tds({ deductorTan: 'BAD' })]),
      form,
      { regime: 'old' },
    );
    expect(form.TDSonOthThanSals.TDSonOthThanSal).toEqual([]);
    expect(result.leftovers.join(' ')).toMatch(/TAN/i);
  });

  it('reports when the deducted amount is missing instead of silently assuming it', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'tdsTcs',
      'ITR-1',
      withRows([tds({ deductedAmount: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.join(' ')).toMatch(/deducted amount|claimed amount/i);
  });

  it('skips a TDS row missing section/year and reports the missing D19 data', () => {
    const form = formRoot('ITR-1');
    const result = registry.apply(
      'tdsTcs',
      'ITR-1',
      withRows([tds({ tdsSection: undefined, deductedYear: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(form.TDSonOthThanSals.TDSonOthThanSal).toEqual([]);
    expect(form.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(0);
    expect(result.leftovers.join(' ')).toMatch(/section|year|D19/i);
  });
});

describe('tdsTcs — ITR-2/3', () => {
  it.each(['ITR-2', 'ITR-3'] as const)('writes %s Schedule TDS2 and leaves TDS3 empty', (formName) => {
    const form = formRoot(formName);
    registry.apply('tdsTcs', formName, withRows([tds()]), form, { regime: 'old' });
    expect(form.ScheduleTDS2.TDSOthThanSalaryDtls).toHaveLength(1);
    expect(form.ScheduleTDS2.TDSOthThanSalaryDtls[0]).toMatchObject({
      TDSCreditName: 'S',
      TANOfDeductor: 'HYDD01619C',
      TDSSection: '94A',
      DeductedYr: '2025',
      GrossAmount: toRupees(10_000_000),
      AmtCarriedFwd: 0,
      TaxDeductCreditDtls: {
        TaxClaimedOwnHands: toRupees(1_000_000),
        TaxDeductedOwnHands: toRupees(1_000_000),
      },
    });
    expect(form.ScheduleTDS2.TotalTDSonOthThanSals).toBe(toRupees(1_000_000));
    expect(form.ScheduleTDS3.TDS3onOthThanSalDtls).toEqual([]);
  });
});

describe('tdsTcs — TCS variants', () => {
  it('writes ITR-1 TCS', () => {
    const form = formRoot('ITR-1');
    registry.apply('tdsTcs', 'ITR-1', withRows([tcs()]), form, { regime: 'old' });
    expect(form.ScheduleTCS.TCS[0]).toMatchObject({
      EmployerOrDeductorOrCollectDetl: {
        TAN: 'HYDD01619D',
        EmployerOrDeductorOrCollecterName: 'SELLER',
      },
      AmtTaxCollected: toRupees(2_000_000),
      CollectedYr: '2025',
      TotalTCS: toRupees(100_000),
      AmtTCSClaimedThisYear: toRupees(100_000),
    });
    expect(form.ScheduleTCS.TotalSchTCS).toBe(toRupees(100_000));
  });

  it('writes ITR-2 TCS with self credit', () => {
    const form = formRoot('ITR-2');
    registry.apply('tdsTcs', 'ITR-2', withRows([tcs()]), form, { regime: 'old' });
    expect(form.ScheduleTCS.TCS[0]).toMatchObject({
      TCSCreditOwner: '1',
      EmployerOrDeductorOrCollectTAN: 'HYDD01619D',
      DeductedYr: '2025',
      AmtCarriedFwd: 0,
      TCSCurrFYDtls: { TCSAmtCollOwnHand: toRupees(100_000) },
      TCSClaimedThisYearDtls: { TCSAmtCollOwnHand: toRupees(100_000) },
    });
    expect(form.ScheduleTCS.TotalSchTCS).toBe(toRupees(100_000));
  });

  it('writes ITR-4 TCS without a collection year', () => {
    const form = formRoot('ITR-4');
    registry.apply(
      'tdsTcs',
      'ITR-4',
      withRows([tcs({ collectedYear: undefined })]),
      form,
      { regime: 'new' },
    );
    expect(form.ScheduleTCS.TCS[0]).toMatchObject({
      EmployerOrDeductorOrCollectDetl: {
        TAN: 'HYDD01619D',
        EmployerOrDeductorOrCollecterName: 'SELLER',
      },
      Amtfrom26AS: toRupees(100_000),
      TotalTCS: toRupees(100_000),
      AmtTCSClaimedThisYear: toRupees(100_000),
    });
  });
});
