// Task 24: end-to-end pipeline. One return from confirmed inputs through the
// engine, gates, plugin maps, summaries, sanitizer and the three validation
// layers. L3 runs against the AY-2026 utility field map, so L1, L2 and L3 are
// all pass gates here.
import { describe, expect, it } from 'vitest';
import { compilePipeline, PipelineError } from '../../src/core/orchestrator';
import type { Form16Summary, IdentityFrag } from '../../src/modules/types';
import { businessBooks } from '../../src/sections/businessBooks';
import { businessPresumptive } from '../../src/sections/businessPresumptive';
import { capGains } from '../../src/sections/capGains';
import { deductions } from '../../src/sections/deductions';
import { houseProperty } from '../../src/sections/houseProperty';
import { identity } from '../../src/sections/identity';
import { lossoffset } from '../../src/sections/lossoffset';
import { otherSources } from '../../src/sections/otherSources';
import { salary } from '../../src/sections/salary';
import { taxes } from '../../src/sections/taxes';
import { tdsTcs } from '../../src/sections/tdsTcs';

const plugins = [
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
];

const identityFrag = (): IdentityFrag => ({
  pan: 'ABCPE1234F',
  name: { first: 'RAVI', middle: 'K', last: 'SHARMA' },
  dob: '1990-01-15',
  mobile: '9876543210',
  email: 'ravi@example.com',
  address: {
    residenceNo: '12',
    localityOrArea: 'KOTHRUD',
    cityOrTownOrDistrict: 'PUNE',
    stateCode: '27',
    countryCode: '91',
    pinCode: '411038',
  },
  banks: [{
    bankName: 'HDFC BANK',
    accountNumber: '1234567890',
    ifsc: 'HDFC0001234',
    accountType: 'SB',
    useForRefund: true,
  }],
});

const verification = {
  fatherName: 'K SHARMA',
  capacity: 'S',
  place: 'PUNE',
};

const summary = (overrides: Partial<Form16Summary> = {}): Form16Summary => ({
  employerName: 'ACME LTD',
  employerTan: 'HYDD01619C',
  pan: 'ABCPE1234F',
  fy: '2025-26',
  grossSalary: 120_000_000,
  salary17_1: 120_000_000,
  basicSalary: 120_000_000,
  perquisites17_2: 0,
  profits17_3: 0,
  exemptTotal: 0,
  exemptRetirement: 0,
  stdDedCalculated: 5_000_000,
  deductionsOld: {},
  salaryByQuarter: [],
  warnings: [],
  tds: 5_000_000,
  employerAddress: {
    addrDetail: 'ACME HOUSE',
    cityOrTownOrDistrict: 'HYDERABAD',
    stateCode: '36',
  },
  natureOfEmployment: 'PE',
  ...overrides,
});

/** A delivery-equity row: INR 1,00,000 cost, INR 1,50,000 sale, long-term. */
const cgRow = (overrides: Record<string, string> = {}) => ({
  symbol: 'INFY',
  segment: 'EQ_DELIVERY' as const,
  qty: '10',
  buy_value: '100000.00',
  sell_value: '150000.00',
  brokerage: '0.00',
  taxes: '0.00',
  pnl: '50000.00',
  isin: 'INE009A01021',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
  ...overrides,
});

describe('compilePipeline - ITR-1 salaried + 112A', () => {
  it('builds both regime sides through L1 and L2', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-1');
    expect(result.forms.new.form).toBe('ITR-1');
    for (const side of [result.forms.old, result.forms.new]) {
      expect(side.runs.L1.errors).toEqual([]);
      expect(side.runs.L1.pass).toBe(true);
      expect(side.runs.L2.errors).toEqual([]);
      expect(side.runs.L2.pass).toBe(true);
      // L3 now compares against the AY-2026 field map extracted from the
      // official 1.2.5 utility.
      expect(side.runs.L3.errors).toEqual([]);
      expect(side.runs.L3.pass).toBe(true);
    }
    expect(result.recommended).toEqual(
      expect.objectContaining({ regime: expect.stringMatching(/old|new/) }),
    );
    expect(result.alerts).toEqual([]);
    expect((result.forms.old.json as any).ITR.ITR1.Refund.BankAccountDtls.AddtnlBankDetails[0])
      .toMatchObject({ BankAccountNo: '1234567890', AccountType: 'SB' });
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.ITR1_IncomeDeductions.IncomeFromSal).toBe(1_150_000);
    expect(itr1.LTCG112A.LongCap112A).toBe(50_000);
    expect(itr1.ITR1_IncomeDeductions.IncomeOthSrc ?? 0).toBe(0);
    expect(itr1.ITR1_IncomeDeductions.DeductionUs57iia ?? 0).toBe(0);
  });

  it('does not add Form 16 line 7(a) to the house-property head', async () => {
    const result = await compilePipeline({
      form16: [summary({ reportedHouseProperty: 12_000_000 })],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.warnings.some((warning) => /120000.*house-property/i.test(warning))).toBe(true);
    const incomeBlock = (result.forms.old.json as any).ITR.ITR1.ITR1_IncomeDeductions;
    expect(incomeBlock.TotalIncomeChargeableUnHP ?? 0).toBe(0);
    expect(incomeBlock.IncomeFromHP ?? 0).toBe(0);
  });

  it('reports a source mismatch without blocking the return', async () => {
    const result = await compilePipeline({
      form16: [summary({ deductionsOld: { '80c': 15_000_000 } })],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      manual: { deductionsOld: { '80c': 10_000_000 } },
      // The winning manual side carries rows that tie to its claim, so the return is not blocked.
      deductionsDetail: { section80C: [{ identificationNo: 'ELSS-1', amount: 10_000_000 }] },
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.alerts).toContainEqual({
      path: 'deductionsOld.80c',
      used: { source: 'manual', value: 10_000_000 },
      other: { source: 'form16', value: 15_000_000 },
    });
    expect(result.forms.old.runs.L1.pass).toBe(true);
    expect(result.forms.old.json).toMatchObject({
      ITR: { ITR1: { ITR1_IncomeDeductions: { UsrDeductUndChapVIA: { Section80C: 100_000 } } } },
    });
  });

  it('builds without prefill and reports no unknown keys', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);
    expect(result.prefill).toEqual({ unknownKeys: [], errors: [] });
  });

  it('writes house-property, other-sources and 80C detail schedules', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      houseProperty: {
        properties: [{
          type: 'let_out',
          address: {
            addrDetail: 'FLAT 2',
            cityOrTownOrDistrict: 'PUNE',
            stateCode: '27',
            countryCode: '91',
            pinCode: 411001,
          },
          owner: 'SE',
          sharePercent: 100,
          rentReceived: 2_400_000,
          municipalTaxes: 0,
          interestPaid: 0,
        }],
      },
      otherSources: {
        rows: [{ nature: 'IFD', amount: 2_000_000, source: 'manual' }],
      },
      deductionsDetail: {
        section80C: [{ identificationNo: 'ELSS-1', amount: 2_000_000 }],
      },
      manual: {
        houseProperty: 1_680_000,
        housePropertyNew: 1_680_000,
        otherIncome: 2_000_000,
        deductionsOld: { '80c': 2_000_000 },
      },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
      hpCount: 1,
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-1');
    expect(result.forms.old.runs.L1.pass).toBe(true);
    expect(result.forms.old.runs.L2.pass).toBe(true);
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.ITR1_IncomeDeductions.IncomeOthSrc).toBe(20_000);
    expect(itr1.ITR1_IncomeDeductions.TotalIncomeChargeableUnHP).toBe(16_800);
    expect(itr1.ITR1_IncomeDeductions.UsrDeductUndChapVIA.Section80C).toBe(20_000);
    expect(itr1.Schedule80C.Schedule80CDtls).toEqual([{ IdentificationNo: 'ELSS-1', Amount: 20_000 }]);
    expect(itr1.Schedule80C.TotalAmt).toBe(20_000);
  });

  it('builds an ITR-1 with 80G details and passes L3', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      manualIdentity: identityFrag(),
      verification,
      deductionsDetail: {
        section80G: [{
          doneeName: 'HELP FOUNDATION',
          doneePan: 'ABCDE1234F',
          address: {
            addrDetail: '1 Charity Road',
            cityOrTownOrDistrict: 'PUNE',
            stateCode: '27',
            pinCode: 411001,
          },
          category: '100',
          donationCash: 100_000,
          donationOther: 0,
        }],
      },
      manual: { deductionsOld: { '80g': 100_000 } },
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-1');
    expect(result.forms.old.runs.L3.pass).toBe(true);
    expect(result.forms.old.runs.L3.errors).toEqual([]);
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.Schedule80G.Don100Percent.DoneeWithPan[0].DoneePAN).toBe('ABCDE1234F');
  });

  it('writes a typed TDS row into the TDS schedule', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      manualIdentity: identityFrag(),
      verification,
      tdsTcs: {
        rows: [{
          kind: 'tds',
          head: 'other',
          deductorTan: 'MUMA12345B',
          deductorName: 'HDFC Bank',
          grossAmount: 2_000_000,
          amount: 200_000,
          tdsSection: '94A',
          deductedYear: '2025',
          source: 'manual',
        }],
      },
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-1');
    expect(result.forms.old.runs.L3.pass).toBe(true);
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.TDSonOthThanSals.TDSonOthThanSal[0]).toMatchObject({
      EmployerOrDeductorOrCollectDetl: {
        TAN: 'MUMA12345B',
        EmployerOrDeductorOrCollecterName: 'HDFC Bank',
      },
      TDSSection: '94A',
      AmtForTaxDeduct: 20_000,
      DeductedYr: '2025',
      TotTDSOnAmtPaid: 2_000,
      ClaimOutOfTotTDSOnAmtPaid: 2_000,
    });
  });

  it('writes a typed TCS row into the TCS schedule', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      manualIdentity: identityFrag(),
      verification,
      tdsTcs: {
        rows: [{
          kind: 'tcs',
          head: 'other',
          deductorTan: 'MUMA12345C',
          deductorName: 'ABC Ltd',
          grossAmount: 2_000_000,
          amount: 30_000,
          collectedYear: '2025',
          source: 'manual',
        }],
      },
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-1');
    expect(result.forms.old.runs.L3.pass).toBe(true);
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.ScheduleTCS.TCS[0]).toMatchObject({
      EmployerOrDeductorOrCollectDetl: {
        TAN: 'MUMA12345C',
        EmployerOrDeductorOrCollecterName: 'ABC Ltd',
      },
      AmtTaxCollected: 20_000,
      CollectedYr: '2025',
      TotalTCS: 300,
      AmtTCSClaimedThisYear: 300,
    });
  });

  it('surfaces invalid prefill values but still builds from the valid sources', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      prefill: { personalInfo: { pan: 'not-a-pan' } },
      verification,
      today: '2026-07-01',
    }, plugins);
    expect(result.prefill.errors.length).toBeGreaterThan(0);
    expect(result.forms.old.runs.L1.pass).toBe(true);
  });

  it('alerts when manual capital gains differ from the broker row set', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manual: { specialPlus: { stcg111a: 0, ltcg112a: 4_000_000, ltcg112: 0 } },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.alerts).toContainEqual({
      path: 'specialPlus.ltcg112a',
      used: { source: 'broker', value: 5_000_000 },
      other: { source: 'manual', value: 4_000_000 },
    });
    expect(result.forms.old.runs.L1.pass).toBe(true);
  });

  it('writes manual TDS rows and advance-tax rows as credits', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      tdsTcs: {
        rows: [{
          kind: 'tds',
          head: 'other',
          deductorTan: 'HYDD01619C',
          deductorName: 'BANK',
          grossAmount: 5_000_000,
          amount: 500_000,
          tdsSection: '94A',
          deductedYear: '2025',
          source: 'manual',
        }],
      },
      taxPayments: {
        rows: [{
          kind: 'advance',
          date: '2026-01-15',
          amount: 1_000_000,
          bsrCode: '0001234',
          serial: '1',
          source: 'manual',
        }],
      },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.runs.L1.pass).toBe(true);
    const paid = (result.forms.old.json as any).ITR.ITR1.TaxPaid.TaxesPaid;
    expect(paid.TDS).toBe(55_000);
    expect(paid.AdvanceTax).toBe(10_000);
  });

  it('refuses a non-resident or non-individual identity', async () => {
    await expect(compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: { ...identityFrag(), residentialStatus: 'NRI' },
      verification,
      today: '2026-07-01',
    }, plugins)).rejects.toMatchObject({ code: 'manual_review_needed' });
  });

  it('hard-fails a manually overridden salary component', async () => {
    await expect(compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      manual: { salary: 100_000_000 },
      verification,
      today: '2026-07-01',
    }, plugins)).rejects.toMatchObject({ code: 'manual_review_needed' });
  });

  it('hard-fails non-zero other-sources income without detail rows', async () => {
    await expect(compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manual: { dividend: 5_000_000 },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins)).rejects.toMatchObject({ code: 'manual_review_needed' });
  });

  it('hard-fails non-zero slab-rate short-term capital gains without a schedule writer', async () => {
    const refused = compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manual: { stcgSlab: 5_000_000 },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    await expect(refused).rejects.toMatchObject({ code: 'manual_review_needed' });
    await expect(refused).rejects.toThrow(
      /^Slab-rate short-term capital gains \(debt funds etc\.\) have no schedule writer in v1 - manual review\.$/,
    );
  });

  it('builds an ITR-2 capital-gains-only return', async () => {
    const result = await compilePipeline({
      brokerRows: [cgRow({ buy_value: '100000.00', sell_value: '300000.00', pnl: '200000.00' })],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-2');
    for (const side of [result.forms.old, result.forms.new]) {
      expect(side.runs.L1.pass).toBe(true);
      expect(side.runs.L2.pass).toBe(true);
    }
    const itr2 = (result.forms.old.json as any).ITR.ITR2;
    expect(itr2['PartB-TI'].CapGain.TotalCapGains).toBe(200_000);
    expect(itr2.ScheduleCGFor23.SumOfCGIncm).toBe(200_000);
  });

  it('builds an ITR-3 presumptive return when ITR-4 is blocked', async () => {
    // The short-term gain blocks ITR-4. The salary is kept below ₹50,00,000 because at or above
    // that a statement of assets is required and the pipeline refuses (E2).
    const result = await compilePipeline({
      form16: [summary({ grossSalary: 400_000_000, salary17_1: 400_000_000, basicSalary: 400_000_000, tds: 30_000_000 })],
      brokerRows: [{
        symbol: 'INFY',
        segment: 'EQ_DELIVERY' as const,
        qty: '10',
        buy_value: '200000.00',
        sell_value: '250000.00',
        brokerage: '0.00',
        taxes: '0.00',
        pnl: '50000.00',
        isin: 'INE009A01021',
        buyDate: '2025-01-10',
        sellDate: '2025-09-10',
      }],
      manual: {
        presumptive: {
          applicable: true,
          section: '44AD',
          turnover: 50_000_000,
          profit: 4_000_000,
          cashShare: 0,
          noBooksSundryDebtors: 100_000,
          noBooksSundryCreditors: 50_000,
          noBooksStockInTrade: 200_000,
          noBooksCashBalance: 25_000,
        },
      },
      manualIdentity: identityFrag(),
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'N' },
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-3');
    for (const side of [result.forms.old, result.forms.new]) {
      expect(side.runs.L1.pass).toBe(true);
      expect(side.runs.L2.pass).toBe(true);
    }
    const itr3 = (result.forms.old.json as any).ITR.ITR3;
    expect(itr3['PartB-TI'].ProfBusGain.TotProfBusGain).toBe(40_000);
    expect(itr3.PARTA_PL.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(40_000);
  });

  it('builds an ITR-4 presumptive return', async () => {
    const result = await compilePipeline({
      form16: [summary({ grossSalary: 80_000_000, salary17_1: 80_000_000, basicSalary: 80_000_000, tds: 0 })],
      manual: {
        presumptive: {
          applicable: true,
          section: '44AD',
          turnover: 200_000_000,
          profit: 16_000_000,
          cashShare: 0,
        },
      },
      manualIdentity: identityFrag(),
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'N' },
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-4');
    for (const side of [result.forms.old, result.forms.new]) {
      expect(side.runs.L1.pass).toBe(true);
      expect(side.runs.L2.pass).toBe(true);
    }
    const itr4 = (result.forms.old.json as any).ITR.ITR4;
    expect(itr4.ScheduleBP.PersumptiveInc44AD.TotPersumptiveInc44AD).toBe(160_000);
  });

  it('locks a belated return to the new regime', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-10-27',
    }, plugins);

    expect(result.recommended).toEqual({ regime: 'new', reasonCode: 'belated_locked' });
    expect((result.forms.old.json as any).ITR.ITR1.ITR1_TaxComputation.IntrstPay.LateFilingFee234F)
      .toBe(5_000);
  });

  it('does not lock a timely original return revised inside the s.234-I window', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      revisedReturn: { originalAckNumber: '123456789012345', originalFiledOn: '2026-07-15' },
      today: '2027-01-15',
    }, plugins);

    expect(result.recommended.reasonCode).not.toBe('belated_locked');
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.ITR1_TaxComputation.IntrstPay.LateFilingFee234F).toBe(0);
    expect(itr1.ITR1_TaxComputation.IntrstPay.FeeFurnish234I).toBe(5_000);
    expect(itr1.FilingStatus.ReturnFileSec).toBe(17);
  });

  it('charges 234F and 234-I when the original return was itself belated', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      revisedReturn: { originalAckNumber: '123456789012345', originalFiledOn: '2026-08-15' },
      today: '2027-01-15',
    }, plugins);

    expect(result.recommended.reasonCode).toBe('belated_locked');
    const itr1 = (result.forms.old.json as any).ITR.ITR1;
    expect(itr1.ITR1_TaxComputation.IntrstPay.LateFilingFee234F).toBe(5_000);
    expect(itr1.ITR1_TaxComputation.IntrstPay.FeeFurnish234I).toBe(5_000);
  });

  it('refuses an ITR-4 return without the Form 10-IEA answer', async () => {
    await expect(compilePipeline({
      form16: [summary({ grossSalary: 80_000_000, salary17_1: 80_000_000, basicSalary: 80_000_000, tds: 0 })],
      manual: {
        presumptive: {
          applicable: true,
          section: '44AD',
          turnover: 200_000_000,
          profit: 16_000_000,
          cashShare: 0,
        },
      },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins)).rejects.toMatchObject({ code: 'manual_review_needed' });
  });

  it('accepts loss rows and a matching manual total without a duplicate-source crash', async () => {
    const result = await compilePipeline({
      form16: [summary()],
      brokerRows: [cgRow()],
      loss: {
        cylaBuckets: [{ head: 'LTCG12_5Per', currentYear: 5_000_000 }],
        bfla: [{ head: 'LTCG12_5Per', amount: 50_000 }],
        cfl: [],
      },
      manual: { bflLoss: 50_000 },
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-2');
    expect(result.forms.old.runs.L1.pass).toBe(true);
  });

  it('hard-fails actual F&O and intraday business income with manual_review_needed', async () => {
    for (const segment of ['FNO', 'EQ_INTRADAY'] as const) {
      await expect(compilePipeline({
        brokerRows: [cgRow({ segment })],
        manualIdentity: identityFrag(),
        verification,
        today: '2026-07-01',
      }, plugins)).rejects.toMatchObject({ code: 'manual_review_needed' });
    }
    const fnoRefusal = compilePipeline({
      brokerRows: [cgRow({ segment: 'FNO' })],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
    }, plugins);
    await expect(fnoRefusal).rejects.toBeInstanceOf(PipelineError);
    await expect(fnoRefusal).rejects.toThrow(/business income is not supported/i);
  });
});

describe('compilePipeline - age band from DOB (D27)', () => {
  it('refuses a return without a date of birth', async () => {
    const refused = compilePipeline({
      form16: [summary()],
      manualIdentity: { ...identityFrag(), dob: undefined },
      verification,
      today: '2026-07-01',
    }, plugins);

    await expect(refused).rejects.toMatchObject({ code: 'manual_review_needed' });
    await expect(refused).rejects.toThrow(/date of birth/i);
  });

  it('uses the 60-band old-regime slabs when the taxpayer turns 60 on 31 Mar 2026', async () => {
    const result = await compilePipeline({
      form16: [summary({ grossSalary: 65_000_000, salary17_1: 65_000_000, basicSalary: 65_000_000, stdDedCalculated: 5_000_000, tds: 0 })],
      manualIdentity: { ...identityFrag(), dob: '1966-03-31' },
      verification,
      today: '2026-07-01',
    }, plugins);

    expect(result.forms.old.totals.slabTax).toBe(3_000_000);
  });
});

