// Task 20: core summaries + the first complete populated ITR-1 compile.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { normalizeHouseProperty } from '../../src/core/houseProperty';
import { assembleIncome } from '../../src/core/income';
import { registerPlugins } from '../../src/core/registry';
import { buildSkeleton } from '../../src/core/skeleton';
import { applySummaries } from '../../src/core/summaries';
import { computeCG } from '../../src/modules/engine/capitalGains';
import { computeBothRegimes } from '../../src/modules/engine/compute';
import { computeInterest } from '../../src/modules/engine/interest';
import { toRupees } from '../../src/modules/money/money';
import type {
  BrokerRow,
  CGRow,
  Form16Summary,
  Fragments,
  HousePropertyFrag,
  IdentityFrag,
  NormalizedIncome,
  OtherSourcesFrag,
  SectionTotals,
  TdsTcsFrag,
  TaxPaymentsFrag,
  TaxResult,
} from '../../src/modules/types';
import type { FormKey } from '../../src/sections/_contract';
import { businessBooks } from '../../src/sections/businessBooks';
import { businessPresumptive } from '../../src/sections/businessPresumptive';
import { capGains } from '../../src/sections/capGains';
import { deductions } from '../../src/sections/deductions';
import { houseProperty } from '../../src/sections/houseProperty';
import { identity } from '../../src/sections/identity';
import { lossoffset } from '../../src/sections/lossoffset';
import { otherSources } from '../../src/sections/otherSources';
import { salary } from '../../src/sections/salary';
import { tdsTcs } from '../../src/sections/tdsTcs';
import { taxes } from '../../src/sections/taxes';

const HERE = dirname(fileURLToPath(import.meta.url));
const schemas = {
  'ITR-1': JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8')),
  'ITR-2': JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8')),
  'ITR-3': JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-3_2026_Main_V1.1.json'), 'utf8')),
  'ITR-4': JSON.parse(readFileSync(join(HERE, '../../data/cbdt/ITR-4_2026_Main_V1.1.json'), 'utf8')),
} as const;

const registry = registerPlugins([
  identity,
  salary,
  houseProperty,
  otherSources,
  capGains,
  deductions,
  tdsTcs,
  taxes,
  lossoffset,
  businessPresumptive,
  businessBooks,
]);

const address = {
  addrDetail: '1 Test Road',
  cityOrTownOrDistrict: 'PUNE',
  stateCode: '27',
  countryCode: '91',
  pinCode: 411001,
};

const salarySummary = (overrides: Partial<Form16Summary> = {}): Form16Summary => ({
  employerName: 'ACME LTD',
  employerTan: 'HYDD01619C',
  pan: 'ABCDE1234F',
  fy: '2025-26',
  grossSalary: 119_200_000, // ₹11,92,000
  salary17_1: 119_200_000,
  basicSalary: 60_000_000,
  perquisites17_2: 0,
  profits17_3: 0,
  exemptTotal: 0,
  exemptRetirement: 0,
  exemptAllowances: 0,
  professionalTax: 0,
  stdDedCalculated: 7_500_000,
  deductionsOld: {},
  salaryByQuarter: [],
  warnings: [],
  section10Items: [],
  employerAddress: address,
  natureOfEmployment: 'OTH',
  tds: 4_000_000, // ₹40,000
  ...overrides,
});

const houseFrag: HousePropertyFrag = {
  properties: [{
    type: 'let_out',
    address,
    owner: 'SE',
    sharePercent: 100,
    rentReceived: 24_000_000, // ₹2,40,000
    municipalTaxes: 0,
    interestPaid: 0,
  }],
};

const otherFrag: OtherSourcesFrag = {
  rows: [{ nature: 'DIV', amount: 1_500_000, source: 'manual', receivedOn: '2025-05-10' }],
};

const brokerRow: BrokerRow = {
  symbol: 'INFY',
  segment: 'EQ_DELIVERY',
  qty: '10',
  buy_value: '175000.00',
  sell_value: '300000.00',
  brokerage: '0.00',
  taxes: '0.00',
  pnl: '125000.00',
  isin: 'INE009A01021',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
};

const identityFrag: IdentityFrag = {
  pan: 'ABCDE1234F',
  name: { first: 'RAVI', middle: 'K', last: 'SHARMA' },
  dob: '1990-01-15',
  email: 'ravi@example.com',
  mobile: '9876543210',
  address: {
    residenceNo: '12',
    residenceName: 'Lotus Apartments',
    roadOrStreet: 'MG Road',
    localityOrArea: 'Kothrud',
    cityOrTownOrDistrict: 'PUNE',
    stateCode: '27',
    countryCode: '91',
    pinCode: '411001',
  },
  banks: [
    { bankName: 'HDFC BANK', accountNumber: '123456789012', ifsc: 'HDFC0001234', accountType: 'SB', useForRefund: true },
  ],
};

const tdsRow: TdsTcsFrag['rows'][number] = {
  kind: 'tds',
  head: 'other',
  deductorTan: 'HYDD01619C',
  deductorName: 'BANK',
  grossAmount: 1_500_000, // ₹15,000 dividend
  deductedAmount: 150_000, // ₹1,500
  amount: 150_000,
  tdsSection: '94A',
  deductedYear: '2025',
  source: 'manual',
};

const advanceRow: TaxPaymentsFrag['rows'][number] = {
  kind: 'advance',
  date: '2025-06-15',
  amount: 3_650_000, // ₹36,500
  bsrCode: '0001234',
  serial: '1',
  source: 'manual',
};

const populatedFragments: Fragments = {
  identity: identityFrag,
  form16: [salarySummary()],
  houseProperty: houseFrag,
  otherSources: otherFrag,
  broker: [brokerRow],
  tdsTcs: { rows: [tdsRow] },
  taxPayments: { rows: [advanceRow] },
};

const populatedIncome = (): NormalizedIncome => {
  const hp = normalizeHouseProperty(houseFrag);
  return assembleIncome({
    salary: 119_200_000,
    dividend: 1_500_000,
    otherIncome: 0,
    houseProperty: hp.old,
    housePropertyNew: hp.new,
    deductionsOld: {},
    specialPlus: { stcg111a: 0, ltcg112a: 12_500_000, ltcg112: 0 },
    agricultural: 0,
    bflLoss: 0,
    capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  });
};

const goldenCgRows: CGRow[] = [
  { kind: '112a', sale: 30_000_000, cost: 17_500_000, expenses: 0, isin: 'INE009A01021', symbol: 'INFY', qty: '10', buyDate: '2024-01-01', sellDate: '2025-09-10' },
];

interface CompileOptions {
  form: FormKey;
  income: NormalizedIncome;
  fragments: Fragments;
  cgRows?: CGRow[];
  /** Test-only override; production uses the engine-selected regime. */
  regime?: 'old' | 'new';
  interest?: (
    taxDue: number,
    selected: TaxResult,
  ) => { a234: number; b234: number; c234: number; f234: number; i234: number };
}

function compile(options: CompileOptions) {
  const root = (buildSkeleton(schemas[options.form] as Record<string, unknown>, options.form) as any)
    .ITR[options.form.replace('-', '')];
  const loss = options.fragments.loss;
  const engineOptions = {
    age: 18 as const,
    ...(options.form === 'ITR-2' || options.form === 'ITR-3' ? { form: options.form } : {}),
    ...(loss ? { loss } : {}),
  };
  const outcome = computeBothRegimes(options.income, engineOptions);
  const regime = options.regime ?? outcome.selected;
  const ctx = {
    regime,
    age: 18 as const,
    loss,
    engine: {
      hpBfLossSetOff: outcome.hpBfLossSetOff,
      hpCurLossSetOff: outcome.hpCurLossSetOff,
      hpCurLossSetOffByHead: outcome.hpCurLossSetOffByHead,
      ccd1Allowed: outcome[regime].ccd1Allowed,
    },
  };
  const withFragments = { ...options.income, fragments: options.fragments };
  const sections: SectionTotals[] = [];
  const leftovers: string[] = [];
  for (const pluginId of registry.manifestFor(options.form)) {
    const result = registry.apply(pluginId, options.form, withFragments, root, ctx);
    sections.push(result.sectionTotals);
    leftovers.push(...result.leftovers);
  }
  const selected = outcome[regime];
  const interest = options.interest
    ? options.interest(selected.total, selected)
    : { a234: 0, b234: 0, c234: 0, f234: 0, i234: 0 };
  const form = applySummaries(
    options.form,
    sections,
    {
      tax: { ...selected, ...computeCG(options.cgRows ?? []) },
      interest,
      lossSetOff: outcome.lossSetOff,
      hpCurLoss: outcome.hpCurLoss?.[regime],
      hpPreClampNet: options.income.hpPreClampNet,
      hpCurLossSetOff: outcome.hpCurLossSetOff?.[regime],
      hpCurLossSetOffByHead: outcome.hpCurLossSetOffByHead?.[regime],
    },
    root,
  ) as Record<string, any>;
  return { form, root, sections, outcome, selected, interest, leftovers };
}

const populated = () => compile({
  form: 'ITR-1',
  income: populatedIncome(),
  fragments: populatedFragments,
  cgRows: goldenCgRows,
  interest: (taxDue, selected) => {
    const result = computeInterest({
      dueDate: new Date(Date.UTC(2026, 6, 31)),
      filingDate: new Date(Date.UTC(2026, 6, 28)),
      taxDue,
      totalIncome: selected.taxableTotal,
      basicExemption: 40_000_000, // new-regime regular
      tds: 4_150_000, // salary ₹40,000 + other ₹1,500
      advanceTax: [{ date: new Date(Date.UTC(2025, 5, 15)), amount: 3_650_000 }],
      age: 18,
      presumptive: false,
      hasBusinessIncome: false,
    });
    return { a234: result.a234, b234: result.b234, c234: result.c234, f234: result.f234, i234: result.i234 };
  },
});

describe('applySummaries — populated ITR-1', () => {
  it('writes the income, tax, tax-paid and s.89 blocks', () => {
    const { form, leftovers } = populated();
    expect(leftovers).toEqual([]);
    const income = form.ITR1_IncomeDeductions;
    expect(income.IncomeFromSal).toBe(11_17_000); // ₹11,92,000 − new std ₹75,000
    expect(income.TotalIncomeChargeableUnHP).toBe(1_68_000);
    expect(income.IncomeOthSrc).toBe(15_000);
    expect(income.GrossTotIncome).toBe(13_00_000);
    expect(income.GrossTotIncomeIncLTCG112A).toBe(14_25_000);
    expect(income.TotalIncome).toBe(14_25_000);

    const tax = form.ITR1_TaxComputation;
    expect(tax.TotalTaxPayable).toBe(75_000);
    expect(tax.Rebate87A).toBe(0);
    expect(tax.TaxPayableOnRebate).toBe(75_000);
    expect(tax.EducationCess).toBe(3_000);
    expect(tax.GrossTaxLiability).toBe(78_000);
    expect(tax.Section89).toBe(0);
    expect(tax.NetTaxLiability).toBe(78_000);
    expect(tax.TotalIntrstPay).toBe(0);
    expect(tax.TotTaxPlusIntrstPay).toBe(78_000);

    expect(form.TaxPaid.TaxesPaid).toEqual({
      AdvanceTax: 36_500,
      TDS: 41_500,
      TCS: 0,
      SelfAssessmentTax: 0,
      TotalTaxesPaid: 78_000,
    });
    expect(form.TaxPaid.BalTaxPayable).toBe(0);
    expect(form.Refund.RefundDue).toBe(0);
  });

  it('deep-equals the committed populated golden', () => {
    const { form } = populated();
    const golden = JSON.parse(readFileSync(join(HERE, '../golden/itr1-populated.json'), 'utf8'));
    expect({ ITR: { ITR1: form } }).toEqual(golden);
  });

  it('writes s.89 relief from the engine and nets it after cess', () => {
    const income = { ...populatedIncome(), relief89: 5_000_000 }; // ₹50,000
    const { form } = compile({
      form: 'ITR-1',
      income,
      fragments: populatedFragments,
      cgRows: goldenCgRows,
    });
    const tax = form.ITR1_TaxComputation;
    expect(tax.GrossTaxLiability).toBe(78_000);
    expect(tax.Section89).toBe(50_000);
    expect(tax.NetTaxLiability).toBe(28_000);
    expect(tax.TotTaxPlusIntrstPay).toBe(28_000);
    expect(form.TaxPaid.BalTaxPayable).toBe(0);
    expect(form.Refund.RefundDue).toBe(50_000); // ₹78,000 paid − ₹28,000 due
  });

  it('writes 234A/B/C and the 234F fee from the interest result', () => {
    const { form } = compile({
      form: 'ITR-1',
      income: populatedIncome(),
      fragments: populatedFragments,
      cgRows: goldenCgRows,
      interest: () => ({ a234: 100_000, b234: 50_000, c234: 25_000, f234: 500_000, i234: 0 }),
    });
    const tax = form.ITR1_TaxComputation;
    expect(tax.IntrstPay).toEqual({
      IntrstPayUs234A: 1_000,
      IntrstPayUs234B: 500,
      IntrstPayUs234C: 250,
      LateFilingFee234F: 5_000,
      FeeFurnish234I: 0,
    });
    expect(tax.TotalIntrstPay).toBe(6_750);
    expect(tax.TotTaxPlusIntrstPay).toBe(84_750);
    expect(form.TaxPaid.TaxesPaid.TotalTaxesPaid).toBe(78_000);
    expect(form.TaxPaid.BalTaxPayable).toBe(6_750);
    expect(form.Refund.RefundDue).toBe(0);
  });
});

describe('applySummaries — ITR-2 Part B', () => {
  const salaryOnly = () => {
    const summary = salarySummary({
      grossSalary: 130_000_000,
      salary17_1: 130_000_000,
      tds: 2_600_000, // ₹26,000, the marginal-relief tax
    });
    const income = assembleIncome({
      salary: 130_000_000,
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
    return compile({ form: 'ITR-2', income, fragments: { form16: [summary] } });
  };

  it('writes Part B-TI and Part B-TTI with the same tax arithmetic', () => {
    const { form } = salaryOnly();
    const ti = form['PartB-TI'];
    expect(ti.Salaries).toBe(12_25_000);
    expect(ti.IncomeFromHP).toBe(0);
    expect(ti.CapGain.TotalCapGains).toBe(0);
    expect(ti.IncFromOS.TotIncFromOS).toBe(0);
    expect(ti.TotalTI).toBe(12_25_000);
    expect(ti.CurrentYearLoss).toBe(0);
    expect(ti.BalanceAfterSetoffLosses).toBe(12_25_000);
    expect(ti.BroughtFwdLossesSetoff).toBe(0);
    expect(ti.GrossTotalIncome).toBe(12_25_000);
    expect(ti.DeductionsUnderScheduleVIA).toBe(0);
    expect(ti.TotalIncome).toBe(12_25_000);
    expect(ti.IncChargeTaxSplRate111A112).toBe(0);
    expect(ti.IncChargeableTaxSplRates).toBe(0);
    expect(ti.NetAgricultureIncomeOrOtherIncomeForRate).toBe(0);
    expect(ti.AggregateIncome).toBe(12_25_000);
    expect(ti.LossesOfCurrentYearCarriedFwd).toBe(0);

    const ctl = form.PartB_TTI.ComputationOfTaxLiability;
    expect(ctl.TaxPayableOnTI).toEqual({
      TaxAtNormalRatesOnAggrInc: 63_750,
      TaxAtSpecialRates: 0,
      RebateOnAgriInc: 0,
      TaxPayableOnTotInc: 63_750,
    });
    expect(ctl.Rebate87A).toBe(38_750);
    expect(ctl.TaxPayableOnRebate).toBe(25_000);
    expect(ctl.TotalSurcharge).toBe(0);
    expect(ctl.EducationCess).toBe(1_000);
    expect(ctl.GrossTaxLiability).toBe(26_000);
    expect(ctl.GrossTaxPayable).toBe(26_000);
    expect(ctl.TaxPayAfterCreditUs115JD).toBe(26_000);
    expect(ctl.TaxRelief).toEqual({ Section89: 0, Section90: 0, Section91: 0, TotTaxRelief: 0 });
    expect(ctl.NetTaxLiability).toBe(26_000);
    expect(ctl.AggregateTaxInterestLiability).toBe(26_000);
    expect(form.PartB_TTI.TaxPaid.TaxesPaid).toEqual({
      AdvanceTax: 0,
      TDS: 26_000,
      TCS: 0,
      SelfAssessmentTax: 0,
      TotalTaxesPaid: 26_000,
    });
    expect(form.PartB_TTI.TaxPaid.BalTaxPayable).toBe(0);
    expect(form.PartB_TTI.Refund.RefundDue).toBe(0);
  });
});

describe('applySummaries — s.234-I revised-return fee (D1)', () => {
  const salaryIncome = (): NormalizedIncome => assembleIncome({
    salary: 130_000_000,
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
  const fragments = (): Fragments => ({
    form16: [salarySummary({ grossSalary: 130_000_000, salary17_1: 130_000_000, tds: 2_600_000 })],
  });
  const interest = () => ({ a234: 0, b234: 0, c234: 0, f234: 0, i234: 100_000 });

  it('writes FeeFurnish234I and the total in both the ITR-1/4 and ITR-2/3 branches', () => {
    const itr1 = compile({ form: 'ITR-1', income: salaryIncome(), fragments: fragments(), interest }).form;
    expect(itr1.ITR1_TaxComputation.IntrstPay.FeeFurnish234I).toBe(1_000);
    expect(itr1.ITR1_TaxComputation.TotalIntrstPay).toBe(1_000);

    const itr2 = compile({ form: 'ITR-2', income: salaryIncome(), fragments: fragments(), interest }).form;
    expect(itr2.PartB_TTI.ComputationOfTaxLiability.IntrstPay.FeeFurnish234I).toBe(1_000);
    expect(itr2.PartB_TTI.ComputationOfTaxLiability.IntrstPay.TotalIntrstPay).toBe(1_000);
  });
});

describe('applySummaries — ITR-2 current-year HP loss', () => {
  it('writes CYLA and Part B-TI from the engine set-off, never a second loss calculation', () => {
    const hpLossFrag: HousePropertyFrag = {
      properties: [{
        type: 'self_occupied',
        address,
        owner: 'SE',
        sharePercent: 100,
        rentReceived: 0,
        municipalTaxes: 0,
        interestPaid: 20_000_000, // ₹2,00,000
        loan: {
          lenderType: 'B',
          lenderName: 'HDFC BANK',
          accountNo: 'HL123456',
          date: '2020-04-01',
          totalLoan: 5_000_000_000,
          outstanding: 4_000_000_000,
          interest: 20_000_000,
          qualifiesFor2L: true,
        },
      }],
    };
    const hp = normalizeHouseProperty(hpLossFrag);
    expect(hp.old).toBe(-20_000_000);
    expect(hp.new).toBe(0);
    const income = assembleIncome({
      salary: 200_000_000,
      dividend: 0,
      otherIncome: 0,
      houseProperty: hp.old,
      housePropertyNew: hp.new,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const summary = salarySummary({
      grossSalary: 200_000_000,
      salary17_1: 200_000_000,
      tds: 35_100_000, // ₹3,51,000
      stdDedCalculated: 5_000_000,
    });
    const { form } = compile({
      form: 'ITR-2',
      income,
      fragments: { form16: [summary], houseProperty: hpLossFrag },
      regime: 'old',
    });

    const ti = form['PartB-TI'];
    expect(ti.Salaries).toBe(19_50_000);
    expect(ti.IncomeFromHP).toBe(0);
    expect(ti.TotalTI).toBe(19_50_000);
    expect(ti.CurrentYearLoss).toBe(2_00_000);
    expect(ti.BalanceAfterSetoffLosses).toBe(17_50_000);
    expect(ti.BroughtFwdLossesSetoff).toBe(0);
    expect(ti.GrossTotalIncome).toBe(17_50_000);
    expect(ti.TotalIncome).toBe(17_50_000);
    expect(ti.LossesOfCurrentYearCarriedFwd).toBe(0);

    expect(form.ScheduleHP.TotalIncomeChargeableUnHP).toBe(-2_00_000);
    expect(form.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff).toBe(2_00_000);
    expect(form.ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff).toBe(0);

    const ctl = form.PartB_TTI.ComputationOfTaxLiability;
    expect(ctl.TaxPayableOnTI.TaxAtNormalRatesOnAggrInc).toBe(3_37_500);
    expect(ctl.NetTaxLiability).toBe(3_51_000);
    expect(form.PartB_TTI.TaxPaid.TaxesPaid.TotalTaxesPaid).toBe(3_51_000);
    expect(form.PartB_TTI.TaxPaid.BalTaxPayable).toBe(0);
  });
});

describe('applySummaries — ITR-4 business head', () => {
  it('writes the presumptive profit into IncomeFromBusinessProf and GTI', () => {
    const income = assembleIncome({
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
      presumptive: {
        applicable: true,
        section: '44ADA',
        turnover: 100_000_000, // ₹10,00,000
        profit: 50_000_000, // ₹5,00,000
        cashShare: 0,
      },
    });
    const { form } = compile({ form: 'ITR-4', income, fragments: {} });
    expect(form.IncomeDeductions.IncomeFromBusinessProf).toBe(5_00_000);
    expect(form.IncomeDeductions.GrossTotIncome).toBe(5_00_000);
    expect(form.IncomeDeductions.GrossTotIncomeIncLTCG112A).toBe(5_00_000);
    expect(form.IncomeDeductions.TotalIncome).toBe(5_00_000);
    expect(form.TaxComputation.NetTaxLiability).toBe(0);
    expect(form.TaxPaid.TaxesPaid.TotalTaxesPaid).toBe(0);
  });
});

describe('applySummaries - tax rounding and per-form blocks', () => {
  it('writes the station-rounded net without refusing a non-round salary', () => {
    // Review finding: slabTax/cess round to the rupee, so the form net can sit
    // one 288B step from the engine's raw-rounded total. A valid return must
    // still compile; the tie allows only the rounding band.
    const income = assembleIncome({
      salary: 167_502_300, // ₹16,75,023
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
    const summary = salarySummary({
      grossSalary: 167_502_300,
      salary17_1: 167_502_300,
      stdDedCalculated: 7_500_000,
      tds: 0,
    });
    const { form, selected } = compile({
      form: 'ITR-1',
      income,
      fragments: { form16: [summary] },
      regime: 'new',
    });
    expect(selected.total).toBe(12_480_000); // ₹1,24,800 after s.288B
    expect(form.ITR1_TaxComputation.GrossTaxLiability).toBe(1_24_805);
    expect(form.ITR1_TaxComputation.NetTaxLiability).toBe(1_24_805);
    expect(form.ITR1_TaxComputation.TotTaxPlusIntrstPay).toBe(1_24_805);
    expect(form.ITR1_TaxComputation.NetTaxLiability * 100 - selected.total).toBe(500);
  });

  it('writes every required ITR-3 TaxPayableOnTI field', () => {
    const summary = salarySummary({
      grossSalary: 130_000_000,
      salary17_1: 130_000_000,
      tds: 2_600_000,
    });
    const income = assembleIncome({
      salary: 130_000_000,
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
    const { form } = compile({ form: 'ITR-3', income, fragments: { form16: [summary] } });
    const payable = form.PartB_TTI.ComputationOfTaxLiability.TaxPayableOnTI;
    expect(Object.keys(payable).sort()).toEqual([
      'EducationCess',
      'GrossTaxLiability',
      'Rebate87A',
      'RebateOnAgriInc',
      'Surcharge25ofSI',
      'Surcharge25ofSIBeforeMarginal',
      'SurchargeOnAboveCrore',
      'SurchargeOnAboveCroreBeforeMarginal',
      'TaxAtNormalRatesOnAggrInc',
      'TaxAtSpecialRates',
      'TaxPayableOnRebate',
      'TaxPayableOnTotInc',
      'TotalSurcharge',
    ].sort());
    expect(payable).toMatchObject({
      TaxAtNormalRatesOnAggrInc: 63_750,
      TaxAtSpecialRates: 0,
      TaxPayableOnTotInc: 63_750,
      Rebate87A: 38_750,
      TaxPayableOnRebate: 25_000,
      TotalSurcharge: 0,
      EducationCess: 1_000,
      GrossTaxLiability: 26_000,
    });
  });

  it('writes the ITR-3 business flag and ProfBusGain from the computed business head', () => {
    const income = assembleIncome({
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
      presumptive: {
        applicable: true, section: '44AD', turnover: 100_000_000, profit: 80_000_000, cashShare: 0,
        noBooksSundryDebtors: 1_000, noBooksSundryCreditors: 500, noBooksStockInTrade: 2_000, noBooksCashBalance: 250,
      },
    });
    const { form } = compile({ form: 'ITR-3', income, fragments: {} });
    expect(form.PartA_GEN1.FilingStatus.IncFrmBusOrProf).toBe('Y');
    expect(form['PartB-TI'].ProfBusGain).toEqual({
      ProfGainNoSpecBus: 8_00_000,
      ProfGainSpecBus: 0,
      ProfGainSpecifiedBus: 0,
      ProfIncome115BBF: 0,
      TotProfBusGain: 8_00_000,
    });
  });

  it('does not mark ITR-3 as business-income when the business head is absent', () => {
    const summary = salarySummary({
      grossSalary: 130_000_000,
      salary17_1: 130_000_000,
      tds: 0,
    });
    const income = assembleIncome({
      salary: 130_000_000,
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
    const { form } = compile({ form: 'ITR-3', income, fragments: { form16: [summary] } });
    expect(form.PartA_GEN1.FilingStatus.IncFrmBusOrProf).toBe('N');
    expect(form['PartB-TI'].ProfBusGain.TotProfBusGain).toBe(0);
  });

  it('mirrors the ITR-3 tax block into TaxPayableOnTI when surcharge applies', () => {
    const summary = salarySummary({
      grossSalary: 800_000_000, // ₹80,00,000
      salary17_1: 800_000_000,
      tds: 0,
    });
    const income = assembleIncome({
      salary: 800_000_000,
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
    const { form } = compile({ form: 'ITR-3', income, fragments: { form16: [summary] } });
    const ctl = form.PartB_TTI.ComputationOfTaxLiability;
    // ITR-3 keeps all tax stations inside TaxPayableOnTI (its schema rejects
    // the ITR-2-style top-level copies).
    expect(ctl).not.toHaveProperty('TotalSurcharge');
    const payable = ctl.TaxPayableOnTI;
    expect(payable.TotalSurcharge).toBeGreaterThan(0);
    expect(payable).toMatchObject({
      Rebate87A: expect.any(Number),
      TaxPayableOnRebate: expect.any(Number),
      Surcharge25ofSI: 0,
      SurchargeOnAboveCrore: payable.TotalSurcharge,
      Surcharge25ofSIBeforeMarginal: 0,
      SurchargeOnAboveCroreBeforeMarginal: payable.TotalSurcharge,
      EducationCess: expect.any(Number),
      GrossTaxLiability: expect.any(Number),
    });
  });
});

describe('applySummaries - post-set-off special income', () => {
  it('reports Part B special income after the HP loss set-off, not the gross CG rows', () => {
    const hpLossFrag: HousePropertyFrag = {
      properties: [{
        type: 'self_occupied',
        address,
        owner: 'SE',
        sharePercent: 100,
        rentReceived: 0,
        municipalTaxes: 0,
        interestPaid: 20_000_000, // ₹2,00,000
        loan: {
          lenderType: 'B',
          lenderName: 'HDFC BANK',
          accountNo: 'HL123456',
          date: '2020-04-01',
          totalLoan: 5_000_000_000,
          outstanding: 4_000_000_000,
          interest: 20_000_000,
          qualifiesFor2L: true,
        },
      }],
    };
    const income = assembleIncome({
      salary: 0,
      dividend: 0,
      otherIncome: 0,
      houseProperty: -20_000_000,
      housePropertyNew: 0,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 50_000_000, ltcg112: 0 }, // ₹5,00,000
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const broker: BrokerRow = {
      symbol: 'INFY',
      segment: 'EQ_DELIVERY',
      qty: '10',
      buy_value: '0.00',
      sell_value: '500000.00',
      brokerage: '0.00',
      taxes: '0.00',
      pnl: '500000.00',
      isin: 'INE009A01021',
      buyDate: '2024-01-01',
      sellDate: '2025-09-10',
    };
    const { form } = compile({
      form: 'ITR-2',
      income,
      fragments: { houseProperty: hpLossFrag, broker: [broker] },
      regime: 'old',
    });
    const ti = form['PartB-TI'];
    expect(ti.CapGain.LongTerm.TotalLongTerm).toBe(5_00_000);
    expect(ti.CapGain.TotalCapGains).toBe(5_00_000);
    expect(ti.CurrentYearLoss).toBe(2_00_000);
    expect(ti.BalanceAfterSetoffLosses).toBe(3_00_000);
    expect(ti.IncChargeTaxSplRate111A112).toBe(3_00_000);
    expect(ti.IncChargeableTaxSplRates).toBe(3_00_000);
    expect(ti.TotalIncome).toBe(3_00_000);
    expect(ti.AggregateIncome).toBe(0);
  });
});

describe('applySummaries - current-year loss carried forward', () => {
  it('writes CurrentAYloss and carries the same figure into Part B-TI', () => {
    const hpLossFrag: HousePropertyFrag = {
      properties: [{
        type: 'self_occupied',
        address,
        owner: 'SE',
        sharePercent: 100,
        rentReceived: 0,
        municipalTaxes: 0,
        interestPaid: 20_000_000, // ₹2,00,000
        loan: {
          lenderType: 'B',
          lenderName: 'HDFC BANK',
          accountNo: 'HL123456',
          date: '2020-04-01',
          totalLoan: 5_000_000_000,
          outstanding: 4_000_000_000,
          interest: 20_000_000,
          qualifiesFor2L: true,
        },
      }],
    };
    const income = assembleIncome({
      salary: 0,
      dividend: 0,
      otherIncome: 0,
      houseProperty: -20_000_000,
      housePropertyNew: 0,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const { form } = compile({
      form: 'ITR-2',
      income,
      fragments: { houseProperty: hpLossFrag },
      regime: 'old',
    });
    expect(form.ScheduleCFL.CurrentAYloss.LossSummaryDetail.TotalHPPTILossCF).toBe(2_00_000);
    expect(form['PartB-TI'].CurrentYearLoss).toBe(0);
    expect(form['PartB-TI'].LossesOfCurrentYearCarriedFwd).toBe(2_00_000);
  });
});

describe('applySummaries - s.89, deduction and carry-forward boundaries', () => {
  const salaryOf = (grossPaise: number) => salarySummary({
    grossSalary: grossPaise,
    salary17_1: grossPaise,
    stdDedCalculated: 7_500_000,
    tds: 0,
  });

  it('clamps a full s.89 relief to the station-rounded gross (ITR-1)', () => {
    const gross = 134_567_000; // ₹13,45,670
    const income = assembleIncome({
      salary: gross,
      dividend: 0,
      otherIncome: 0,
      houseProperty: 0,
      housePropertyNew: 0,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
      agricultural: 0,
      relief89: 100_000_000, // ₹10,00,000, far above the pre-relief tax
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const { form } = compile({
      form: 'ITR-1',
      income,
      fragments: { form16: [salaryOf(gross)] },
      regime: 'new',
    });
    const tax = form.ITR1_TaxComputation;
    expect(tax.Section89).toBe(tax.GrossTaxLiability);
    expect(tax.NetTaxLiability).toBe(0);
    expect(tax.TotTaxPlusIntrstPay).toBe(0);
  });

  it('clamps a full s.89 relief to the station-rounded gross (ITR-2)', () => {
    const gross = 134_567_000;
    const income = assembleIncome({
      salary: gross,
      dividend: 0,
      otherIncome: 0,
      houseProperty: 0,
      housePropertyNew: 0,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
      agricultural: 0,
      relief89: 100_000_000,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const { form } = compile({
      form: 'ITR-2',
      income,
      fragments: { form16: [salaryOf(gross)] },
      regime: 'new',
    });
    const computation = form.PartB_TTI.ComputationOfTaxLiability;
    expect(computation.TaxRelief.Section89).toBe(computation.GrossTaxLiability);
    expect(computation.TaxRelief.TotTaxRelief).toBe(computation.GrossTaxLiability);
    expect(computation.NetTaxLiability).toBe(0);
    expect(computation.AggregateTaxInterestLiability).toBe(0);
  });

  it('carries the pre-clamp let-out loss above the ₹2L set-off cap', () => {
    const letOutFrag: HousePropertyFrag = {
      properties: [{
        type: 'let_out',
        address,
        owner: 'SE',
        sharePercent: 100,
        rentReceived: 0,
        municipalTaxes: 0,
        interestPaid: 50_000_000, // ₹5,00,000
      }],
    };
    const hp = normalizeHouseProperty(letOutFrag);
    expect(hp.old).toBe(-20_000_000); // s.71(3A) set-off cap
    expect(hp.preClampOld).toBe(-50_000_000); // the real loss for the year
    const gross = 200_000_000;
    const income = assembleIncome({
      salary: gross,
      dividend: 0,
      otherIncome: 0,
      houseProperty: hp.old,
      housePropertyNew: hp.new,
      hpPreClampNet: hp.preClampOld,
      deductionsOld: {},
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const { form } = compile({
      form: 'ITR-2',
      income,
      fragments: { form16: [salaryOf(gross)], houseProperty: letOutFrag },
      regime: 'old',
    });
    expect(form.ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff).toBe(2_00_000);
    expect(form.ScheduleCFL.CurrentAYloss.LossSummaryDetail.TotalHPPTILossCF).toBe(3_00_000);
    expect(form['PartB-TI'].LossesOfCurrentYearCarriedFwd).toBe(3_00_000);
  });
});

describe('applySummaries - 80G 10% adjusted-GTI limit', () => {
  const with80G = (eligible: number) => {
    const income = assembleIncome({
      salary: 100_000_000, // ₹10,00,000
      dividend: 0,
      otherIncome: 0,
      houseProperty: 0,
      housePropertyNew: 0,
      deductionsOld: { '80g': eligible },
      specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
      agricultural: 0,
      bflLoss: 0,
      capitalLossBf: 0,
      presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
    });
    const summary = salarySummary({
      grossSalary: 100_000_000,
      salary17_1: 100_000_000,
      stdDedCalculated: 5_000_000,
      tds: 0,
    });
    return compile({
      form: 'ITR-1',
      income,
      fragments: {
        form16: [summary],
        deductions: {
          section80G: [{
            doneeName: 'TRUST',
            doneePan: 'AAATR1234F',
            address,
            category: '100_appr',
            donationCash: 0,
            donationOther: eligible,
            eligible,
          }],
        },
      },
      regime: 'old',
    });
  };

  it('accepts limited eligible donations within 10% of adjusted GTI', () => {
    // Old salary ₹10,00,000 − ₹50,000 = ₹9,50,000; 10% = ₹95,000.
    const { form } = with80G(9_000_000); // ₹90,000
    expect(form.ITR1_IncomeDeductions.DeductUndChapVIA.Section80G).toBe(90_000);
  });

  it('refuses limited eligible donations above 10% of adjusted GTI', () => {
    expect(() => with80G(10_000_000)).toThrow(/80G.*10%.*adjusted GTI/i);
  });
});

describe('applySummaries — reconciliation', () => {
  it('fails on a ₹1 salary-block mismatch', () => {
    const base = populated();
    const corrupted = structuredClone(base.root);
    corrupted.ITR1_IncomeDeductions.IncomeFromSal += 1;
    expect(() => applySummaries(
      'ITR-1',
      base.sections,
      { tax: { ...base.selected, ...computeCG(goldenCgRows) }, interest: base.interest },
      corrupted,
    )).toThrow(/IncomeFromSal.*one-rupee drift/i);
  });

  it('fails when the form net tax is a full ₹10 step away from the engine total', () => {
    const base = populated();
    expect(() => applySummaries(
      'ITR-1',
      base.sections,
      {
        tax: { ...base.selected, ...computeCG(goldenCgRows), total: base.selected.total + 1_000 },
        interest: base.interest,
      },
      base.root,
    )).toThrow(/NetTaxLiability|station-rounding envelope/i);
  });

  it('fails when a section total is duplicated', () => {
    const base = populated();
    expect(() => applySummaries(
      'ITR-1',
      [...base.sections, base.sections[0]],
      { tax: { ...base.selected, ...computeCG(goldenCgRows) }, interest: base.interest },
      base.root,
    )).toThrow(/Duplicate section totals/i);
  });

  it('fails when an ITR-1 carries surcharge', () => {
    const base = populated();
    expect(() => applySummaries(
      'ITR-1',
      base.sections,
      { tax: { ...base.selected, ...computeCG(goldenCgRows), surcharge: 100 } as any, interest: base.interest },
      base.root,
    )).toThrow(/cannot carry surcharge/i);
  });
});
