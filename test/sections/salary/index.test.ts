// Task 14A: salary plugin. One row per employer + combined totals, both
// regimes, TDS rows from the Form 16 summaries, and loud leftovers for any
// field the certificate did not give us.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assembleIncome } from '../../../src/core/income';
import { registerPlugins } from '../../../src/core/registry';
import { buildSkeleton } from '../../../src/core/skeleton';
import { toRupees } from '../../../src/modules/money/money';
import type { Form16Summary, Fragments, NormalizedIncome } from '../../../src/modules/types';
import { salary } from '../../../src/sections/salary';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));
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

const withForm16 = (
  summaries: Form16Summary[],
  hra: {
    placeOfwork: '1' | '2';
    actualHra: number;
    rentPaid: number;
    basic: number;
    da: number;
  } = { placeOfwork: '1', actualHra: 9_600_000, rentPaid: 20_000_000, basic: 40_000_000, da: 10_000_000 },
): NormalizedIncome & { fragments: Fragments } => ({
  ...zeroIncome(),
  fragments: { form16: summaries, hra },
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-4'): Record<string, any> => {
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
  basicSalary: 120_000_000,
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

describe('salary.map — ITR-1 family', () => {
  it('fills the old-regime block and the employer TDS row', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply('salary', 'ITR-1', withForm16([summary()]), form, { regime: 'old' });
    expect(result.leftovers).toEqual([
      'HRA worksheet: rent paid (₹2,00,000) is more than the HRA you received (₹96,000) - the exemption cannot be more than the HRA you received.',
    ]);

    const block = form.ITR1_IncomeDeductions;
    expect(block.GrossSalary).toBe(toRupees(120_000_000));
    expect(block.Salary).toBe(toRupees(120_000_000));
    expect(block.PerquisitesValue).toBe(0);
    expect(block.ProfitsInSalary).toBe(0);
    expect(block.AllwncExemptUs10.TotalAllwncExemptUs10).toBe(toRupees(9_600_000));
    expect(block.AllwncExemptUs10.AllwncExemptUs10Dtls).toEqual([
      { SalNatureDesc: '10(13A)', SalOthAmount: toRupees(9_600_000) },
    ]);
    expect(block.NetSalary).toBe(toRupees(110_400_000));
    expect(block.DeductionUs16ia).toBe(toRupees(5_000_000));
    expect(block.ProfessionalTaxUs16iii).toBe(toRupees(240_000));
    expect(block.DeductionUs16).toBe(toRupees(5_240_000));
    expect(block.IncomeFromSal).toBe(toRupees(105_160_000));
    expect(result.sectionTotals).toEqual({ head: 'salary', grossThisSection: 105_160_000 });

    const tds = form.TDSonSalaries;
    expect(tds.TDSonSalary).toEqual([
      {
        EmployerOrDeductorOrCollectDetl: { TAN: 'HYDD01619C', EmployerOrDeductorOrCollecterName: 'ACME LTD' },
        IncChrgSal: toRupees(120_000_000),
        TotalTDSSal: toRupees(5_000_000),
      },
    ]);
    expect(tds.TotalTDSonSalaries).toBe(toRupees(5_000_000));
    expect(form.ScheduleEA10_13A).toMatchObject({
      Placeofwork: '1',
      ActlHRARecv: toRupees(9_600_000),
      ActlRentPaid: toRupees(20_000_000),
      DtlsSalUsSec171: toRupees(50_000_000),
      BasicSalary: toRupees(40_000_000),
      DearnessAllwnc: toRupees(10_000_000),
      ActlRentPaid10Per: toRupees(5_000_000),
      Sal40Or50Per: toRupees(25_000_000),
      EligbleExmpAllwncUs13A: toRupees(9_600_000),
    });
  });

  it('uses the new-regime standard deduction and drops old-only allowances', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply('salary', 'ITR-1', withForm16([summary()]), form, { regime: 'new' });
    const block = form.ITR1_IncomeDeductions;
    expect(block.AllwncExemptUs10.TotalAllwncExemptUs10).toBe(0);
    expect(block.AllwncExemptUs10.AllwncExemptUs10Dtls).toEqual([]);
    expect(block.NetSalary).toBe(toRupees(120_000_000));
    expect(block.DeductionUs16ia).toBe(toRupees(7_500_000));
    expect(block.ProfessionalTaxUs16iii).toBe(0);
    expect(block.DeductionUs16).toBe(toRupees(7_500_000));
    expect(block.IncomeFromSal).toBe(toRupees(112_500_000));
    expect(result.leftovers).toEqual([]);
    // HRA worksheet is old-regime only; the new side keeps the skeleton zeros.
    expect(form.ScheduleEA10_13A.ActlHRARecv).toBe(0);
  });

  it('writes s.16(ii) entertainment allowance in the old regime only', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const certified = summary({
      entertainmentAllowance: 500_000,
      natureOfEmployment: 'CGOV',
    });
    registry.apply('salary', 'ITR-1', withForm16([certified]), form, { regime: 'old' });
    const block = form.ITR1_IncomeDeductions;
    expect(block.EntertainmentAlw16ii).toBe(toRupees(500_000));
    expect(block.DeductionUs16).toBe(toRupees(5_740_000));
    expect(block.IncomeFromSal).toBe(toRupees(104_660_000));

    const newForm = formRoot(itr1Schema, 'ITR-1');
    registry.apply('salary', 'ITR-1', withForm16([certified]), newForm, { regime: 'new' });
    expect(newForm.ITR1_IncomeDeductions.EntertainmentAlw16ii).toBe(0);
    expect(newForm.ITR1_IncomeDeductions.DeductionUs16).toBe(toRupees(7_500_000));
  });

  it('does not allow s.16(ii) to a private employer and reports it loudly', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'salary',
      'ITR-1',
      withForm16([summary({ entertainmentAllowance: 500_000, natureOfEmployment: 'PE' })]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /16\(ii\)/i.test(entry))).toBe(true);
    expect(form.ITR1_IncomeDeductions.EntertainmentAlw16ii).toBe(0);
    expect(form.ITR1_IncomeDeductions.DeductionUs16).toBe(toRupees(5_240_000));
  });

  it('flags an HRA worksheet that disagrees with Form 16 and keeps Form 16 authoritative', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'salary',
      'ITR-1',
      withForm16([summary()], {
        placeOfwork: '1',
        actualHra: 4_000_000,
        rentPaid: 20_000_000,
        basic: 40_000_000,
        da: 10_000_000,
      }),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /HRA worksheet/i.test(entry))).toBe(true);
    expect(form.ScheduleEA10_13A.EligbleExmpAllwncUs13A).toBe(toRupees(9_600_000));
    // The salary block still uses the Form 16 exemption total.
    expect(form.ITR1_IncomeDeductions.AllwncExemptUs10.TotalAllwncExemptUs10).toBe(toRupees(9_600_000));
  });

  it('reports a missing employer TAN and does not invent a TDS row', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'salary',
      'ITR-1',
      withForm16([summary({ employerTan: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /TAN/i.test(entry))).toBe(true);
    expect(form.TDSonSalaries.TDSonSalary).toEqual([]);
    expect(form.TDSonSalaries.TotalTDSonSalaries).toBe(0);
  });

  it('writes no TDS row and no warning when the employer deducted zero', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'salary',
      'ITR-1',
      withForm16([summary({ tds: 0, employerTan: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /TAN|TDS unavailable/i.test(entry))).toBe(false);
    expect(form.TDSonSalaries.TDSonSalary).toEqual([]);
  });

  it('warns when salary income is present but no Form 16 was supplied', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'salary',
      'ITR-1',
      { ...zeroIncome(), salary: 1, fragments: {} },
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /no Form 16/i.test(entry))).toBe(true);
    expect(result.sectionTotals.grossThisSection).toBe(0);
  });

  it('keeps both-regime retirement exemptions on the new side and drops allowances', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'salary',
      'ITR-1',
      withForm16([
        summary({
          exemptTotal: 14_600_000,
          exemptRetirement: 5_000_000,
          exemptAllowances: 9_600_000,
          section10Items: [
            { code: '10(10)', amount: 5_000_000 },
            { code: '10(13A)', amount: 9_600_000 },
          ],
        }),
      ]),
      form,
      { regime: 'new' },
    );
    const block = form.ITR1_IncomeDeductions;
    expect(block.AllwncExemptUs10.TotalAllwncExemptUs10).toBe(toRupees(5_000_000));
    expect(block.AllwncExemptUs10.AllwncExemptUs10Dtls).toEqual([
      { SalNatureDesc: '10(10)', SalOthAmount: toRupees(5_000_000) },
    ]);
    expect(block.NetSalary).toBe(toRupees(115_000_000));
    expect(block.IncomeFromSal).toBe(toRupees(107_500_000));
  });

  it('caps the standard deduction at a small net salary', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'salary',
      'ITR-1',
      withForm16([
        summary({
          grossSalary: 3_000_000,
          salary17_1: 3_000_000,
          exemptTotal: 0,
          exemptRetirement: 0,
          exemptAllowances: 0,
          professionalTax: 0,
          tds: 0,
          section10Items: [],
        }),
      ]),
      form,
      { regime: 'new' },
    );
    expect(form.ITR1_IncomeDeductions.DeductionUs16ia).toBe(toRupees(3_000_000));
    expect(form.ITR1_IncomeDeductions.IncomeFromSal).toBe(0);
  });
});

describe('salary.map — ITR-4', () => {
  it('writes the IncomeDeductions block', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('salary', 'ITR-4', withForm16([summary()]), form, { regime: 'old' });
    const block = form.IncomeDeductions;
    expect(block.NetSalary).toBe(toRupees(110_400_000));
    expect(block.DeductionUs16ia).toBe(toRupees(5_000_000));
    expect(block.IncomeFromSal).toBe(toRupees(105_160_000));
    expect(block.EntertainmntalwncUs16ii).toBe(0);
    expect(block.EntertainmentAlw16ii).toBeUndefined();
  });

  it('writes the ITR-4 s.16(ii) field for a government employer', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply(
      'salary',
      'ITR-4',
      withForm16([summary({ entertainmentAllowance: 500_000, natureOfEmployment: 'SGOV' })]),
      form,
      { regime: 'old' },
    );
    expect(form.IncomeDeductions.EntertainmntalwncUs16ii).toBe(toRupees(500_000));
    expect(form.IncomeDeductions.DeductionUs16).toBe(toRupees(5_740_000));
  });
});

describe('salary.map — ITR-2 family', () => {
  it('writes one ScheduleS row per employer plus combined totals and TDS1', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply(
      'salary',
      'ITR-2',
      withForm16([
        summary(),
        summary({
          employerName: 'BETA LTD',
          employerTan: 'MUMM11122A',
          grossSalary: 80_000_000,
          salary17_1: 80_000_000,
          exemptTotal: 0,
          exemptAllowances: 0,
          professionalTax: 0,
          tds: 2_000_000,
          section10Items: [],
          employerAddress: { addrDetail: '2 Test Road', cityOrTownOrDistrict: 'MUMBAI', stateCode: '19' },
        }),
      ]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers).toEqual([
      'HRA worksheet: rent paid (₹2,00,000) is more than the HRA you received (₹96,000) - the exemption cannot be more than the HRA you received.',
    ]);

    const schedule = form.ScheduleS;
    expect(schedule.Salaries).toHaveLength(2);
    expect(schedule.Salaries[0]).toMatchObject({
      NameOfEmployer: 'ACME LTD',
      NatureOfEmployment: 'OTH',
      TANofEmployer: 'HYDD01619C',
      AddressDetail: { AddrDetail: '1 Test Road', CityOrTownOrDistrict: 'PUNE', StateCode: '19' },
      Salarys: {
        GrossSalary: toRupees(120_000_000),
        Salary: toRupees(120_000_000),
        ValueOfPerquisites: 0,
        ProfitsinLieuOfSalary: 0,
        IncomeNotified89A: 0,
        IncomeNotifiedOther89A: 0,
      },
    });
    expect(schedule.TotalGrossSalary).toBe(toRupees(200_000_000));
    expect(schedule.AllwncExtentExemptUs10).toBe(toRupees(9_600_000));
    expect(schedule.NetSalary).toBe(toRupees(190_400_000));
    expect(schedule.DeductionUnderSection16ia).toBe(toRupees(5_000_000));
    expect(schedule.ProfessionalTaxUs16iii).toBe(toRupees(240_000));
    expect(schedule.DeductionUS16).toBe(toRupees(5_240_000));
    expect(schedule.TotIncUnderHeadSalaries).toBe(toRupees(185_160_000));
    expect(schedule.AllwncExemptUs10.AllwncExemptUs10Dtls).toEqual([
      { SalNatureDesc: '10(13A)', SalOthAmount: toRupees(9_600_000) },
    ]);

    expect(form.ScheduleTDS1.TDSonSalary).toHaveLength(2);
    expect(form.ScheduleTDS1.TDSonSalary.map((row: any) => row.EmployerOrDeductorOrCollectDetl.TAN)).toEqual([
      'HYDD01619C',
      'MUMM11122A',
    ]);
    expect(form.ScheduleTDS1.TotalTDSonSalaries).toBe(toRupees(7_000_000));
    expect(result.sectionTotals).toEqual({ head: 'salary', grossThisSection: 185_160_000 });
    expect(form.ScheduleS.Section10_13A).toMatchObject({
      Placeofwork: '1',
      ActlHRARecv: toRupees(9_600_000),
      ActlRentPaid: toRupees(20_000_000),
      DtlsSalUsSec171: toRupees(50_000_000),
      ActlRentPaid10Per: toRupees(5_000_000),
      Sal40Or50Per: toRupees(25_000_000),
      EligbleExmpAllwncUs13A: toRupees(9_600_000),
    });
  });

  it('skips a ScheduleS row when the user-confirmed employer address is missing', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply(
      'salary',
      'ITR-2',
      withForm16([summary({ employerAddress: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /address/i.test(entry))).toBe(true);
    expect(form.ScheduleS.Salaries).toEqual([]);
  });

  it('skips a row when the salary composition is unreadable', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    const result = registry.apply(
      'salary',
      'ITR-2',
      withForm16([summary({ salary17_1: undefined })]),
      form,
      { regime: 'old' },
    );
    expect(result.leftovers.some((entry) => /17\(1\)/.test(entry))).toBe(true);
    expect(form.ScheduleS.Salaries).toEqual([]);
  });

  it('writes the ScheduleS s.16(ii) field for a government employer', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply(
      'salary',
      'ITR-2',
      withForm16([summary({ entertainmentAllowance: 500_000, natureOfEmployment: 'PSU' })]),
      form,
      { regime: 'old' },
    );
    expect(form.ScheduleS.EntertainmntalwncUs16ii).toBe(toRupees(500_000));
    expect(form.ScheduleS.DeductionUS16).toBe(toRupees(5_740_000));
  });
});
