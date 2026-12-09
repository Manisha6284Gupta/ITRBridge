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
import { deductions, DeductionsError } from '../../../src/sections/deductions';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));
const itr3Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8'));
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
    employerNpsGovernment: false,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  }),
  fragments: {},
});

/** Detail that satisfies the shared income() claims: 80C rows sum to ₹2,00,000; each 80D tier premium is ₹60,000. */
const satisfyingDetail = (): Fragments => ({
  deductions: {
    section80C: [{ identificationNo: 'ELSS-1', amount: 20_000_000 }],
    section80D: {
      seniorSelfFamily: 'Y',
      parentsSenior: 'Y',
      eligibleAmount: 10_000_000,
      selfFamilyPremium: 6_000_000,
      parentsPremium: 6_000_000,
      insurers: [
        { tier: 'selfFamily', senior: true, insurerName: 'Star Health', policyNo: 'P-100', amount: 6_000_000 },
        { tier: 'parents', senior: true, insurerName: 'Star Health', policyNo: 'P-200', amount: 6_000_000 },
      ],
    },
  },
});

const formRoot = (schema: object, form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4'): Record<string, any> => {
  const skeleton = buildSkeleton(schema as Record<string, unknown>, form) as Record<string, Record<string, Record<string, any>>>;
  return skeleton.ITR[form.replace('-', '')];
};

const registry = registerPlugins([deductions]);

describe('deductions.map — ITR-1 family', () => {
  it('writes the old-regime aggregate block and the detail schedules', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions', 'ITR-1',
      { ...income(), fragments: satisfyingDetail() },
      form, { regime: 'old', age: 18 },
    );
    expect(result.sectionTotals).toEqual({ head: 'deductions', grossThisSection: 39_000_000 });
    expect(result.leftovers.some((entry) => /aggregate claims only/.test(entry))).toBe(false);
    const block = form.ITR1_IncomeDeductions;
    expect(block.UsrDeductUndChapVIA.Section80C).toBe(toRupees(20_000_000));
    // With tier detail present the 80D user claim is the tier-capped derivation (₹1,00,000), not the raw ₹1,20,000.
    expect(block.UsrDeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(46_200_000));
    expect(form.Schedule80C.Schedule80CDtls).toEqual([{ IdentificationNo: 'ELSS-1', Amount: toRupees(20_000_000) }]);
    expect(form.Schedule80C.TotalAmt).toBe(toRupees(20_000_000));
    expect(form.Schedule80D.Sec80DSelfFamSrCtznHealth.Sec80DSelfFamSrCtznHIDtls.Sch80DInsDtls)
      .toEqual([{ InsurerName: 'Star Health', PolicyNo: 'P-100', HealthInsAmt: toRupees(6_000_000) }]);
    expect(form.Schedule80D.Sec80DSelfFamSrCtznHealth.Sec80DSelfFamSrCtznHIDtls.TotalPayments)
      .toBe(toRupees(6_000_000));
    expect(form.Schedule80D.Sec80DSelfFamSrCtznHealth.Sec80DParentsSrCtznHIDtls.Sch80DInsDtls)
      .toEqual([{ InsurerName: 'Star Health', PolicyNo: 'P-200', HealthInsAmt: toRupees(6_000_000) }]);
    expect(block.DeductUndChapVIA.Section80C).toBe(toRupees(15_000_000));
    expect(block.DeductUndChapVIA.Section80TTB).toBe(0);
    expect(block.DeductUndChapVIA.Section80TTA).toBe(toRupees(1_000_000));
    expect(block.DeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(39_000_000));
  });

  it('keeps the aggregate 80G claim and names the missing donee detail', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions',
      'ITR-1',
      { ...income(), fragments: satisfyingDetail() },
      form,
      { regime: 'old', age: 18 },
    );
    expect(result.leftovers).toContain(
      '80G is claimed but the donee detail is missing - the 80G schedule is not written.',
    );
    expect(form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80G).toBe(toRupees(4_000_000));
    expect(form.Schedule80G.Don100Percent.DoneeWithPan).toEqual([]);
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

  it('writes 80CCD(1) to its own field inside the 80C aggregate', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        salary: 10_000_000,
        deductionsOld: { '80c': 10_000_000, '80ccd_1': 2_000_000 },
        employerNps: 0,
        basicPlusDa: 10_000_000,
        fragments: { deductions: { section80C: [{ identificationNo: 'ELSS-1', amount: 10_000_000 }] } },
      },
      form,
      { regime: 'old', age: 18 },
    );
    const block = form.ITR1_IncomeDeductions;
    expect(block.UsrDeductUndChapVIA.Section80CCDEmployeeOrSE).toBe(toRupees(2_000_000));
    expect(block.UsrDeductUndChapVIA.Section80C).toBe(toRupees(10_000_000));
    expect(block.DeductUndChapVIA.Section80CCDEmployeeOrSE).toBe(toRupees(1_000_000));
    expect(block.DeductUndChapVIA.Section80C).toBe(toRupees(10_000_000));
    expect(block.DeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(11_000_000));
  });

  it('writes the engine-supplied 80CCD(1) allowance when the bases differ', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        salary: 0,
        deductionsOld: { '80ccd_1': 2_000_000 },
        employerNps: 0,
        basicPlusDa: 0,
      },
      form,
      { regime: 'old', age: 18, engine: { ccd1Allowed: 1_500_000 } },
    );
    const block = form.ITR1_IncomeDeductions;
    expect(block.DeductUndChapVIA.Section80CCDEmployeeOrSE).toBe(toRupees(1_500_000));
  });

  it('writes itemized 80C/80D/80E/80G schedules and cross-checks them', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const withDetails: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      deductionsOld: { '80c': 20_000_000, '80d': 2_500_000, '80e': 3_000_000, '80g': 4_000_000 },
      employerNps: 1_000_000,
      fragments: {
        deductions: {
          section80C: [{ identificationNo: 'ELSS-1', amount: 20_000_000 }],
          section80D: {
            seniorSelfFamily: 'N',
            parentsSenior: 'P',
            eligibleAmount: 2_500_000,
            selfFamilyPremium: 8_000_000,
            insurers: [
              { tier: 'selfFamily', senior: false, insurerName: 'Star Health', policyNo: 'P-100', amount: 8_000_000 },
            ],
          },
          section80E: [
            {
              lenderType: 'B',
              lenderName: 'SBI',
              accountNo: 'EDU123',
              date: '2020-04-01',
              totalLoan: 5_000_000_00,
              outstanding: 3_000_000_00,
              interest: 3_000_000,
            },
          ],
          section80G: [
            {
              doneeName: 'HELP FOUNDATION',
              doneePan: 'ABCDE1234F',
              address: {
                addrDetail: '1 Charity Road',
                cityOrTownOrDistrict: 'PUNE',
                stateCode: '19',
                pinCode: 411001,
              },
              category: '100',
              donationCash: 100_000, // ₹1,000 - within the s.80G cash cap
              donationOther: 3_900_000,
              eligible: 4_000_000,
            },
          ],
        },
      },
    };
    const result = registry.apply('deductions', 'ITR-1', withDetails, form, { regime: 'old', age: 18 });
    expect(result.leftovers).toEqual([]);

    expect(form.Schedule80C.Schedule80CDtls).toEqual([{ IdentificationNo: 'ELSS-1', Amount: toRupees(20_000_000) }]);
    expect(form.Schedule80C.TotalAmt).toBe(toRupees(20_000_000));
    expect(form.Schedule80D.Sec80DSelfFamSrCtznHealth).toMatchObject({
      SeniorCitizenFlag: 'N',
      ParentsSeniorCitizenFlag: 'P',
      EligibleAmountOfDedn: toRupees(2_500_000),
    });
    expect(form.Schedule80D.Sec80DSelfFamSrCtznHealth.Sec80DSelfFamHIDtls.Sch80DInsDtls)
      .toEqual([{ InsurerName: 'Star Health', PolicyNo: 'P-100', HealthInsAmt: toRupees(8_000_000) }]);
    expect(form.Schedule80D.Sec80DSelfFamSrCtznHealth.Sec80DSelfFamHIDtls.TotalPayments)
      .toBe(toRupees(8_000_000));
    expect(form.Schedule80E.Schedule80EDtls).toHaveLength(1);
    expect(form.Schedule80E.TotalInterest80E).toBe(toRupees(3_000_000));
    expect(form.Schedule80G.Don100Percent.DoneeWithPan).toHaveLength(1);
    expect(form.Schedule80G.Don100Percent.TotDon100Percent).toBe(toRupees(4_000_000));
    expect(form.Schedule80G.TotalEligibleDonationsUs80G).toBe(toRupees(4_000_000));
  });

  it('refuses an old-regime 80C claim with no schedule rows', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    expect(() => registry.apply('deductions', 'ITR-1', income(), form, { regime: 'old', age: 18 }))
      .toThrow(DeductionsError);
    expect(() => registry.apply('deductions', 'ITR-1', income(), formRoot(itr1Schema, 'ITR-1'), { regime: 'old', age: 18 }))
      .toThrow(/Section 80C is claimed/);
  });

  it('refuses 80C rows that do not add up to the raw claim', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const short: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      fragments: { deductions: { section80C: [{ identificationNo: 'ELSS-1', amount: 15_000_000 }] } },
    };
    expect(() => registry.apply('deductions', 'ITR-1', short, form, { regime: 'old', age: 18 }))
      .toThrow(/rows total/);
  });

  it('refuses an 80C row with no readable identification number', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const blank: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      fragments: { deductions: { section80C: [{ identificationNo: '', amount: 20_000_000 }] } },
    };
    expect(() => registry.apply('deductions', 'ITR-1', blank, form, { regime: 'old', age: 18 }))
      .toThrow(/identification number/);
  });

  it('refuses an old-regime 80D claim whose tier detail is missing', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const tierless: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      deductionsOld: { '80d': 2_500_000 },
      employerNps: 0,
      basicPlusDa: 0,
    };
    expect(() => registry.apply('deductions', 'ITR-1', tierless, form, { regime: 'old', age: 18 }))
      .toThrow(/tier details are missing/);
  });

  it('refuses an 80D premium with no insurer rows', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const bare: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      deductionsOld: { '80d': 2_500_000 },
      employerNps: 0,
      basicPlusDa: 0,
      fragments: {
        deductions: {
          section80D: {
            seniorSelfFamily: 'N',
            parentsSenior: 'P',
            eligibleAmount: 2_500_000,
            selfFamilyPremium: 8_000_000,
          },
        },
      },
    };
    expect(() => registry.apply('deductions', 'ITR-1', bare, form, { regime: 'old', age: 18 }))
      .toThrow(/insurer name and policy number are missing for self and family/);
  });

  it('refuses insurer rows that do not add up to the tier premium', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const short: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      deductionsOld: { '80d': 2_500_000 },
      employerNps: 0,
      basicPlusDa: 0,
      fragments: {
        deductions: {
          section80D: {
            seniorSelfFamily: 'N',
            parentsSenior: 'P',
            eligibleAmount: 2_500_000,
            selfFamilyPremium: 8_000_000,
            insurers: [
              { tier: 'selfFamily', senior: false, insurerName: 'Star Health', policyNo: 'P-100', amount: 7_000_000 },
            ],
          },
        },
      },
    };
    expect(() => registry.apply('deductions', 'ITR-1', short, form, { regime: 'old', age: 18 }))
      .toThrow(/self and family/);
    expect(() => registry.apply('deductions', 'ITR-1', short, formRoot(itr1Schema, 'ITR-1'), { regime: 'old', age: 18 }))
      .toThrow(/total ₹70,000 while the premium entered is ₹80,000/);
  });

  it('refuses an insurer row sitting on the wrong senior-citizen line', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const wrongLine: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      deductionsOld: { '80d': 2_500_000 },
      employerNps: 0,
      basicPlusDa: 0,
      fragments: {
        deductions: {
          section80D: {
            seniorSelfFamily: 'N',
            parentsSenior: 'P',
            eligibleAmount: 2_500_000,
            selfFamilyPremium: 8_000_000,
            insurers: [
              { tier: 'selfFamily', senior: true, insurerName: 'Star Health', policyNo: 'P-100', amount: 8_000_000 },
            ],
          },
        },
      },
    };
    expect(() => registry.apply('deductions', 'ITR-1', wrongLine, form, { regime: 'old', age: 18 }))
      .toThrow(/wrong senior-citizen line/);
  });

  it('refuses insurer rows for a tier with no premium entered', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const untied: NormalizedIncome & { fragments: Fragments } = {
      ...income(),
      deductionsOld: { '80d': 2_500_000 },
      employerNps: 0,
      basicPlusDa: 0,
      fragments: {
        deductions: {
          section80D: {
            seniorSelfFamily: 'N',
            parentsSenior: 'N',
            eligibleAmount: 2_500_000,
            selfFamilyPremium: 8_000_000,
            insurers: [
              { tier: 'selfFamily', senior: false, insurerName: 'Star Health', policyNo: 'P-100', amount: 8_000_000 },
              { tier: 'parents', senior: false, insurerName: 'Star Health', policyNo: 'P-200', amount: 1_000_000 },
            ],
          },
        },
      },
    };
    expect(() => registry.apply('deductions', 'ITR-1', untied, form, { regime: 'old', age: 18 }))
      .toThrow(/no premium entered to tie to/);
  });

  it('writes the new section aggregates and caps them', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: {
          '80dd': 20_000_000,
          '80u': 10_000_000,
          '80ddb': 12_000_000,
          '80ee': 6_000_000,
          '80eea': 16_000_000,
          '80eeb': 16_000_000,
          '80ggc': 4_000_000,
          '80gga': 5_000_000,
        },
        employerNps: 0,
        basicPlusDa: 0,
      },
      form,
      { regime: 'old', age: 18 },
    );
    const block = form.ITR1_IncomeDeductions.DeductUndChapVIA;
    expect(block.Section80DD).toBe(toRupees(12_500_000));
    expect(block.Section80U).toBe(toRupees(10_000_000));
    expect(block.Section80DDB).toBe(toRupees(10_000_000));
    expect(block.Section80EE).toBe(toRupees(5_000_000));
    expect(block.Section80EEA).toBe(toRupees(15_000_000));
    expect(block.Section80EEB).toBe(toRupees(15_000_000));
    expect(block.Section80GGC).toBe(toRupees(4_000_000));
    expect(block.Section80GGA).toBe(toRupees(5_000_000));
    expect(block.TotalChapVIADeductions).toBe(toRupees(76_500_000));
    expect(result.leftovers.some((entry) => /detail schedules/i.test(entry))).toBe(true);
  });

  it('does not write old-regime detail schedules on the new side', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80c': 20_000_000, '80dd': 12_500_000 },
        employerNps: 1_000_000,
        fragments: {
          deductions: {
            section80C: [{ identificationNo: 'ELSS-1', amount: 20_000_000 }],
            section80DD: { nature: '2', type: '1', dependentType: '1' },
          },
        },
      },
      form,
      { regime: 'new', age: 18 },
    );
    expect(form.Schedule80C.TotalAmt).toBe(0);
    expect(form.Schedule80DD.DeductionAmount).toBe(0);
    expect(form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80C).toBe(0);
  });

  it('writes the D33 detail schedules and ITR-3 rollups without inventing amounts', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: {
          '80dd': 12_500_000,
          '80u': 7_500_000,
          '80ddb': 10_000_000,
          '80ee': 5_000_000,
          '80eea': 15_000_000,
          '80eeb': 15_000_000,
          '80ggc': 4_000_000,
          '80gga': 5_000_000,
        },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80DD: { nature: '2', type: '1', dependentType: '1' },
            section80U: { nature: '1', type: '2' },
            section80DDB: { usrType: '2', disease: 'a', amount: 10_000_000 },
            section80EE: [
              { lenderType: 'B', lenderName: 'HDFC', accountNo: 'EE1', date: '2016-06-01', totalLoan: 3_000_000_00, outstanding: 2_000_000_00, interest: 5_000_000 },
            ],
            section80EEA: {
              propertyStampDutyValue: 40_000_000,
              loans: [
                { lenderType: 'B', lenderName: 'SBI', accountNo: 'EA1', date: '2020-06-01', totalLoan: 4_000_000_00, outstanding: 3_000_000_00, interest: 15_000_000 },
              ],
            },
            section80EEB: [
              { lenderType: 'B', lenderName: 'SBI', accountNo: 'EV1', date: '2021-06-01', totalLoan: 2_000_000_00, outstanding: 1_500_000_00, interest: 15_000_000, vehicleRegNo: 'MH12AB1234' },
            ],
            section80GGC: [
              { donationDate: '2025-06-01', donationCash: 0, donationOther: 4_000_000, eligible: 4_000_000, partyName: 'TEST PARTY', partyPan: 'AAAPL1234C' },
            ],
            section80GGA: [
              {
                relevantClause: '80GGA2a',
                doneeName: 'SCIENCE TRUST',
                doneePan: 'ABCDE1234F',
                address: { addrDetail: '1 Lab Road', cityOrTownOrDistrict: 'PUNE', stateCode: '19', pinCode: 411001 },
                donationCash: 0,
                donationOther: 5_000_000,
                eligible: 5_000_000,
              },
            ],
          },
        },
      },
      form,
      { regime: 'old', age: 18 },
    );
    expect(result.leftovers).toEqual([]);
    expect(form.Schedule80DD.DeductionAmount).toBe(toRupees(12_500_000));
    expect(form.Schedule80U.DeductionAmount).toBe(toRupees(7_500_000));
    expect(form.Schedule80EE.TotalInterest80EE).toBe(toRupees(5_000_000));
    expect(form.Schedule80EEA.PropStmpDtyVal).toBe(toRupees(40_000_000));
    expect(form.Schedule80EEB.Schedule80EEBDtls[0].VehicleRegNo).toBe('MH12AB1234');
    expect(form.Schedule80GGC.TotalEligibleDonationAmt80GGC).toBe(toRupees(4_000_000));
    expect(form.Schedule80GGA.TotalEligibleDonationAmt80GGA).toBe(toRupees(5_000_000));
    expect(form.ITR1_IncomeDeductions.UsrDeductUndChapVIA.Section80DDBUsrType).toBe('2');
    expect(form.ITR1_IncomeDeductions.UsrDeductUndChapVIA.NameOfSpecDisease80DDB).toBe('a');
  });
});

describe('deductions.map — ITR-4', () => {
  it('writes the IncomeDeductions aggregate block', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    registry.apply('deductions', 'ITR-4', { ...income(), fragments: satisfyingDetail() }, form, { regime: 'old', age: 18 });
    expect(form.IncomeDeductions.DeductUndChapVIA.Section80C).toBe(toRupees(15_000_000));
  });

  it('refuses 80GGA on ITR-4 (no field/schedule)', () => {
    const form = formRoot(itr4Schema, 'ITR-4');
    const result = registry.apply(
      'deductions',
      'ITR-4',
      {
        ...income(),
        deductionsOld: { '80gga': 5_000_000 },
        employerNps: 0,
        basicPlusDa: 0,
      },
      form,
      { regime: 'old', age: 18 },
    );
    expect(form.IncomeDeductions.DeductUndChapVIA.Section80GGA).toBeUndefined();
    expect(form.IncomeDeductions.DeductUndChapVIA.TotalChapVIADeductions).toBe(0);
    expect(result.leftovers.some((entry) => /80GGA/i.test(entry))).toBe(true);
  });
});

describe('deductions.map — ITR-2 family', () => {
  it('writes ScheduleVIA', () => {
    const form = formRoot(itr2Schema, 'ITR-2');
    registry.apply('deductions', 'ITR-2', { ...income(), fragments: satisfyingDetail() }, form, { regime: 'old', age: 18 });
    expect(form.ScheduleVIA.UsrDeductUndChapVIA.Section80C).toBe(toRupees(20_000_000));
    expect(form.ScheduleVIA.DeductUndChapVIA.Section80C).toBe(toRupees(15_000_000));
    expect(form.ScheduleVIA.DeductUndChapVIA.TotalChapVIADeductions).toBe(toRupees(39_000_000));
  });

  it('fills the ITR-3 Part-B/C/D rollups', () => {
    const form = formRoot(itr3Schema, 'ITR-3');
    registry.apply('deductions', 'ITR-3', { ...income(), fragments: satisfyingDetail() }, form, { regime: 'old', age: 18 });
    const via = form.ScheduleVIA;
    // User Part B carries the tier-derived 80D claim (₹1,00,000), so it is ₹2,00,000 below the old raw-claim total.
    expect(via.UsrDeductUndChapVIA.TotPartBchapterVIA).toBe(toRupees(45_000_000));
    expect(via.UsrDeductUndChapVIA.TotPartCchapterVIA).toBe(0);
    expect(via.UsrDeductUndChapVIA.TotPartCAandDchapterVIA).toBe(toRupees(1_200_000));
    expect(via.DeductUndChapVIA.TotPartBchapterVIA).toBe(toRupees(38_000_000));
    expect(via.DeductUndChapVIA.TotPartCAandDchapterVIA).toBe(toRupees(1_000_000));
  });

  it('skips 80GGC rows without the required party name/PAN on every form', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80ggc': 4_000_000 },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80GGC: [{ donationDate: '2025-06-01', donationCash: 0, donationOther: 4_000_000, eligible: 4_000_000 }],
          },
        },
      },
      form,
      { regime: 'old', age: 18 },
    );
    expect(result.leftovers.some((entry) => /party/i.test(entry))).toBe(true);
    expect(form.Schedule80GGC.Schedule80GGCDetails).toEqual([]);
  });

  it('flags 80G cash donations above ₹2,000 per donee PAN', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80g': 4_000_000 },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80G: [
              {
                doneeName: 'HELP FOUNDATION',
                doneePan: 'ABCDE1234F',
                address: {
                  addrDetail: '1 Charity Road',
                  cityOrTownOrDistrict: 'PUNE',
                  stateCode: '19',
                  pinCode: 411001,
                },
                category: '100',
                donationCash: 300_000, // ₹3,000 in cash
                donationOther: 3_700_000,
                eligible: 4_000_000,
              },
            ],
          },
        },
      },
      form,
      { regime: 'old', age: 18 },
    );
    expect(result.leftovers.some((entry) => /₹2,000 cap/.test(entry))).toBe(true);
  });

  it('derives the 80G eligible amount after the cash cap, then applies 100/50%', () => {
    // Case A: 50% group, cash ₹1,500 (within the cap) + non-cash ₹1.
    // Eligible donation = 150_000 + 100 = 150_100 paise; 50% = 75_050 paise -> 751 rupees.
    const caseA = formRoot(itr1Schema, 'ITR-1');
    const resultA = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80g': 75_050 },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80G: [
              {
                doneeName: 'HELP FOUNDATION',
                doneePan: 'ABCDE1234F',
                address: {
                  addrDetail: '1 Charity Road',
                  cityOrTownOrDistrict: 'PUNE',
                  stateCode: '19',
                  pinCode: 411001,
                },
                category: '50_no_appr',
                donationCash: 150_000,
                donationOther: 100,
              },
            ],
          },
        },
      },
      caseA,
      { regime: 'old', age: 18 },
    );
    expect(caseA.Schedule80G.Don50PercentNoApprReqd.DoneeWithPan[0].EligibleDonationAmt).toBe(751);
    expect(resultA.leftovers).toEqual([]);

    // Case B: 50% group, cash ₹2,500 (over the cap) + no non-cash.
    // Eligible donation = 200_000 paise; 50% = 100_000 paise -> 1_000 rupees.
    const caseB = formRoot(itr1Schema, 'ITR-1');
    const resultB = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80g': 100_000 },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80G: [
              {
                doneeName: 'HELP FOUNDATION',
                doneePan: 'ABCDE1234F',
                address: {
                  addrDetail: '1 Charity Road',
                  cityOrTownOrDistrict: 'PUNE',
                  stateCode: '19',
                  pinCode: 411001,
                },
                category: '50_appr',
                donationCash: 250_000,
                donationOther: 0,
              },
            ],
          },
        },
      },
      caseB,
      { regime: 'old', age: 18 },
    );
    expect(caseB.Schedule80G.Don50PercentApprReqd.DoneeWithPan[0].EligibleDonationAmt).toBe(1000);
    expect(resultB.leftovers.some((entry) => /₹2,000 cap/.test(entry))).toBe(true);

    // Case C: a supplied `eligible` that disagrees is not written; the derived
    // amount is, with a leftover matching /derived/.
    const caseC = formRoot(itr1Schema, 'ITR-1');
    const resultC = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80g': 150_000 },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80G: [
              {
                doneeName: 'HELP FOUNDATION',
                doneePan: 'ABCDE1234F',
                address: {
                  addrDetail: '1 Charity Road',
                  cityOrTownOrDistrict: 'PUNE',
                  stateCode: '19',
                  pinCode: 411001,
                },
                category: '100',
                donationCash: 100_000,
                donationOther: 50_000,
                eligible: 200_000,
              },
            ],
          },
        },
      },
      caseC,
      { regime: 'old', age: 18 },
    );
    expect(caseC.Schedule80G.Don100Percent.DoneeWithPan[0].EligibleDonationAmt).toBe(1500);
    expect(resultC.leftovers.some((entry) => /derived/.test(entry))).toBe(true);
  });

  it('excludes 80GGA cash from the eligible amount', () => {
    const form = formRoot(itr1Schema, 'ITR-1');
    const result = registry.apply(
      'deductions',
      'ITR-1',
      {
        ...income(),
        deductionsOld: { '80gga': 5_000_000 },
        employerNps: 0,
        basicPlusDa: 0,
        fragments: {
          deductions: {
            section80GGA: [
              {
                relevantClause: '80GGA2a',
                doneeName: 'SCIENCE TRUST',
                doneePan: 'ABCDE1234F',
                address: { addrDetail: '1 Lab Road', cityOrTownOrDistrict: 'PUNE', stateCode: '19', pinCode: 411001 },
                donationCash: 1_000_000,
                donationOther: 4_000_000,
                eligible: 5_000_000,
              },
            ],
          },
        },
      },
      form,
      { regime: 'old', age: 18 },
    );
    expect(form.Schedule80GGA.TotalEligibleDonationAmt80GGA).toBe(toRupees(4_000_000));
    expect(result.leftovers.some((entry) => /cash/i.test(entry))).toBe(true);
  });
});

describe('deductions.map — the 80C/80D refusal lists every reason', () => {
  // UI-16: the manual-review screen promises every reason, so a missing 80D detail
  // must not be lost behind an 80C one. The sentences themselves must not change.
  const SENTENCE_80C =
    'Section 80C is claimed (₹1,50,000), but the Schedule 80C investment rows are missing - add the receipts or policy documents so the rows can be read, or correct the claim.';
  const SENTENCE_80D =
    'Section 80D is claimed (₹25,000), but the Schedule 80D tier details are missing - add the insurer certificate so the premium split can be read, or correct the claim.';

  const caught = (fn: () => unknown): DeductionsError | undefined => {
    try {
      fn();
    } catch (error) {
      return error as DeductionsError;
    }
    return undefined;
  };

  const applyOld = (deductionsOld: Record<string, number>): void => {
    registry.apply(
      'deductions',
      'ITR-1',
      { ...income(), deductionsOld, employerNps: 0, basicPlusDa: 0 },
      formRoot(itr1Schema, 'ITR-1'),
      { regime: 'old', age: 18 },
    );
  };

  it('80C only: throws exactly the 80C sentence', () => {
    const error = caught(() => applyOld({ '80c': 15_000_000 }));
    expect(error).toBeInstanceOf(DeductionsError);
    expect(error?.message).toBe(SENTENCE_80C);
  });

  it('80D only: throws exactly the 80D sentence', () => {
    const error = caught(() => applyOld({ '80d': 2_500_000 }));
    expect(error).toBeInstanceOf(DeductionsError);
    expect(error?.message).toBe(SENTENCE_80D);
  });

  it('both missing: still throws, with both sentences, 80C first', () => {
    const error = caught(() => applyOld({ '80c': 15_000_000, '80d': 2_500_000 }));
    expect(error).toBeInstanceOf(DeductionsError);
    expect(error?.message).toBe(`${SENTENCE_80C}\n${SENTENCE_80D}`);
  });
});
