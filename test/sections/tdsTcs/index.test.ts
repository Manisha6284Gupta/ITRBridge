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
import { validateSchemaL1 } from '../../../src/core/validateSchemaL1';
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
    registry.apply('tdsTcs', 'ITR-4', withRows([tds({ deductedYear: '2024' })]), form, { regime: 'new' });
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls).toHaveLength(1);
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls[0]).toMatchObject({
      TANOfDeductor: 'HYDD01619C',
      DeductedYr: '2024',
      TDSDeducted: toRupees(1_000_000),
      TDSSection: '94A',
      TDSClaimed: toRupees(1_000_000),
      GrossAmount: toRupees(10_000_000),
      TDSCreditCarriedFwd: 0,
    });
    expect(form.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(toRupees(1_000_000));
  });

  it('keeps the ITR-4 TDS row and credit, leaves out the 2025 year, and warns', () => {
    const form = formRoot('ITR-4');
    const result = registry.apply('tdsTcs', 'ITR-4', withRows([tds()]), form, { regime: 'new' });
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls).toHaveLength(1);
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls[0]).not.toHaveProperty('DeductedYr');
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls[0].TDSClaimed).toBe(toRupees(1_000_000));
    expect(form.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(toRupees(1_000_000));
    expect(result.sectionTotals.tds).toBe(1_000_000);
    expect(result.leftovers).toEqual([
      'TDS/TCS: TDS row TAN HYDD01619C section 94A: deducted year 2025 cannot be written on ITR-4 (allowed 2008-2024) - DeductedYr was left out; the credit is still claimed.',
    ]);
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
    registry.apply('tdsTcs', formName, withRows([tds({ deductedYear: '2024' })]), form, { regime: 'old' });
    expect(form.ScheduleTDS2.TDSOthThanSalaryDtls).toHaveLength(1);
    expect(form.ScheduleTDS2.TDSOthThanSalaryDtls[0]).toMatchObject({
      TDSCreditName: 'S',
      TANOfDeductor: 'HYDD01619C',
      TDSSection: '94A',
      DeductedYr: 2024,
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

  it.each(['ITR-2', 'ITR-3'] as const)(
    'keeps the %s TDS row and credit, leaves out the 2025 year, and warns',
    (formName) => {
      const form = formRoot(formName);
      const result = registry.apply('tdsTcs', formName, withRows([tds()]), form, { regime: 'old' });
      expect(form.ScheduleTDS2.TDSOthThanSalaryDtls).toHaveLength(1);
      expect(form.ScheduleTDS2.TDSOthThanSalaryDtls[0]).not.toHaveProperty('DeductedYr');
      expect(form.ScheduleTDS2.TDSOthThanSalaryDtls[0].TaxDeductCreditDtls)
        .toEqual({ TaxDeductedOwnHands: toRupees(1_000_000), TaxClaimedOwnHands: toRupees(1_000_000) });
      expect(form.ScheduleTDS2.TotalTDSonOthThanSals).toBe(toRupees(1_000_000));
      expect(result.sectionTotals.tds).toBe(1_000_000);
      expect(result.leftovers).toEqual([
        `TDS/TCS: TDS row TAN HYDD01619C section 94A: deducted year 2025 cannot be written on ${formName} (allowed 2008-2024) - DeductedYr was left out; the credit is still claimed.`,
      ]);
    },
  );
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
    registry.apply('tdsTcs', 'ITR-2', withRows([tcs({ collectedYear: '2024' })]), form, { regime: 'old' });
    expect(form.ScheduleTCS.TCS[0]).toMatchObject({
      TCSCreditOwner: '1',
      EmployerOrDeductorOrCollectTAN: 'HYDD01619D',
      DeductedYr: 2024,
      AmtCarriedFwd: 0,
      TCSCurrFYDtls: { TCSAmtCollOwnHand: toRupees(100_000) },
      TCSClaimedThisYearDtls: { TCSAmtCollOwnHand: toRupees(100_000) },
    });
    expect(form.ScheduleTCS.TotalSchTCS).toBe(toRupees(100_000));
  });

  it('keeps the ITR-2 TCS row and credit, leaves out the 2025 year, and warns', () => {
    const form = formRoot('ITR-2');
    const result = registry.apply('tdsTcs', 'ITR-2', withRows([tcs()]), form, { regime: 'old' });
    expect(form.ScheduleTCS.TCS).toHaveLength(1);
    expect(form.ScheduleTCS.TCS[0]).not.toHaveProperty('DeductedYr');
    expect(form.ScheduleTCS.TCS[0].TCSClaimedThisYearDtls).toEqual({ TCSAmtCollOwnHand: toRupees(100_000) });
    expect(form.ScheduleTCS.TotalSchTCS).toBe(toRupees(100_000));
    expect(result.sectionTotals.tcs).toBe(100_000);
    expect(result.leftovers).toEqual([
      'TDS/TCS: TCS row TAN HYDD01619D: collected year 2025 cannot be written on ITR-2 (allowed 2008-2024) - DeductedYr was left out; the credit is still claimed.',
    ]);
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

/** Validate one written schedule against its own definition in the official schema. */
const validatePart = (
  form: keyof typeof schemas,
  name: string,
  value: unknown,
): ReturnType<typeof validateSchemaL1> => {
  const schema = schemas[form] as Record<string, any>;
  return validateSchemaL1(
    { [name]: value },
    {
      type: 'object',
      properties: { [name]: schema.definitions[name] },
      required: [name],
      definitions: schema.definitions,
    },
  );
};

describe('tdsTcs — the written year is valid against data/cbdt', () => {
  it('ITR-1 writes the required string year 2025 for TDS and TCS', () => {
    const form = formRoot('ITR-1');
    registry.apply('tdsTcs', 'ITR-1', withRows([tds(), tcs()]), form, { regime: 'old' });
    expect(form.TDSonOthThanSals.TDSonOthThanSal[0].DeductedYr).toBe('2025');
    expect(form.ScheduleTCS.TCS[0].CollectedYr).toBe('2025');
    expect(validatePart('ITR-1', 'TDSonOthThanSals', form.TDSonOthThanSals)).toEqual({ pass: true, errors: [] });
    expect(validatePart('ITR-1', 'ScheduleTCS', form.ScheduleTCS)).toEqual({ pass: true, errors: [] });
  });

  it('ITR-4 writes the string year and stays schema-valid', () => {
    const form = formRoot('ITR-4');
    registry.apply('tdsTcs', 'ITR-4', withRows([tds({ deductedYear: '2024' })]), form, { regime: 'new' });
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls[0].DeductedYr).toBe('2024');
    expect(validatePart('ITR-4', 'TDSonOthThanSals', form.TDSonOthThanSals)).toEqual({ pass: true, errors: [] });
  });

  it('ITR-4 stays schema-valid when the 2025 year is left out', () => {
    const form = formRoot('ITR-4');
    registry.apply('tdsTcs', 'ITR-4', withRows([tds()]), form, { regime: 'new' });
    expect(form.TDSonOthThanSals.TDSonOthThanSalDtls[0]).not.toHaveProperty('DeductedYr');
    expect(validatePart('ITR-4', 'TDSonOthThanSals', form.TDSonOthThanSals)).toEqual({ pass: true, errors: [] });
  });

  it.each(['ITR-2', 'ITR-3'] as const)('%s writes the integer year and stays schema-valid', (formName) => {
    const form = formRoot(formName);
    registry.apply(
      'tdsTcs',
      formName,
      withRows([tds({ deductedYear: '2024' }), tcs({ collectedYear: '2024' })]),
      form,
      { regime: 'old' },
    );
    expect(form.ScheduleTDS2.TDSOthThanSalaryDtls[0].DeductedYr).toBe(2024);
    expect(form.ScheduleTCS.TCS[0].DeductedYr).toBe(2024);
    expect(validatePart(formName, 'ScheduleTDS2', form.ScheduleTDS2)).toEqual({ pass: true, errors: [] });
    expect(validatePart(formName, 'ScheduleTCS', form.ScheduleTCS)).toEqual({ pass: true, errors: [] });
  });

  it.each(['ITR-2', 'ITR-3'] as const)(
    '%s stays schema-valid when the 2025 year is left out',
    (formName) => {
      const form = formRoot(formName);
      registry.apply('tdsTcs', formName, withRows([tds(), tcs()]), form, { regime: 'old' });
      expect(form.ScheduleTDS2.TDSOthThanSalaryDtls[0]).not.toHaveProperty('DeductedYr');
      expect(form.ScheduleTCS.TCS[0]).not.toHaveProperty('DeductedYr');
      expect(validatePart(formName, 'ScheduleTDS2', form.ScheduleTDS2)).toEqual({ pass: true, errors: [] });
      expect(validatePart(formName, 'ScheduleTCS', form.ScheduleTCS)).toEqual({ pass: true, errors: [] });
    },
  );

  it('rejects the old string year on ITR-2, so the integer pin is real', () => {
    const form = formRoot('ITR-2');
    registry.apply('tdsTcs', 'ITR-2', withRows([tds({ deductedYear: '2024' })]), form, { regime: 'old' });
    const row = { ...form.ScheduleTDS2.TDSOthThanSalaryDtls[0], DeductedYr: '2024' };
    const result = validatePart('ITR-2', 'ScheduleTDS2', {
      ...form.ScheduleTDS2,
      TDSOthThanSalaryDtls: [row],
    });
    expect(result.pass).toBe(false);
    expect(result.errors.some((error) => /integer/i.test(error.message))).toBe(true);
  });
});
