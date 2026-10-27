// Task 24: end-to-end pipeline. One return from confirmed inputs through the
// engine, gates, plugin maps, summaries, sanitizer and the three validation
// layers. L3 runs against the AY-2024 fallback maps (D46): it proves the
// mechanism, not utility conformance, so only L1/L2 are pass gates here.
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
      today: '2026-10-27',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-1');
    expect(result.forms.new.form).toBe('ITR-1');
    for (const side of [result.forms.old, result.forms.new]) {
      expect(side.runs.L1.errors).toEqual([]);
      expect(side.runs.L1.pass).toBe(true);
      expect(side.runs.L2.errors).toEqual([]);
      expect(side.runs.L2.pass).toBe(true);
      // D46: the AY-2024 fallback reports AY-2026-only leaves; the run is a
      // mechanism smoke test, not a conformance pass gate.
      expect(side.runs.L3.errors.every((error) => /key-tree/.test(error))).toBe(true);
    }
    expect(result.recommended).toEqual(
      expect.objectContaining({ regime: expect.stringMatching(/old|new/) }),
    );
    expect(result.alerts).toEqual([]);
    expect((result.forms.old.json as any).ITR.ITR1.Refund.BankAccountDtls.AddtnlBankDetails[0])
      .toMatchObject({ BankAccountNo: '1234567890', AccountType: 'SB' });
  });

  it('does not add Form 16 line 7(a) to the house-property head', async () => {
    const result = await compilePipeline({
      form16: [summary({ reportedHouseProperty: 12_000_000 })],
      brokerRows: [cgRow()],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-10-27',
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
      verification,
      today: '2026-10-27',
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
      today: '2026-10-27',
    }, plugins);
    expect(result.prefill).toEqual({ unknownKeys: [], errors: [] });
  });

  it('builds an ITR-2 capital-gains-only return', async () => {
    const result = await compilePipeline({
      brokerRows: [cgRow({ buy_value: '100000.00', sell_value: '300000.00', pnl: '200000.00' })],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-10-27',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-2');
    expect(result.forms.old.runs.L1.pass).toBe(true);
    expect(result.forms.old.runs.L2.pass).toBe(true);
  });

  it('builds an ITR-3 presumptive return when ITR-4 is blocked', async () => {
    const result = await compilePipeline({
      form16: [summary({ grossSalary: 600_000_000, salary17_1: 600_000_000, basicSalary: 600_000_000, tds: 30_000_000 })],
      manual: {
        presumptive: {
          applicable: true,
          section: '44AD',
          turnover: 50_000_000,
          profit: 4_000_000,
          cashShare: 0,
        },
      },
      manualIdentity: identityFrag(),
      regimeAnswer: { form10IeaEarlierAYOldRegime: 'N' },
      verification,
      today: '2026-10-27',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-3');
    expect(result.forms.old.runs.L1.pass).toBe(true);
    expect(result.forms.old.runs.L2.pass).toBe(true);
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
      today: '2026-10-27',
    }, plugins);

    expect(result.forms.old.form).toBe('ITR-4');
    expect(result.forms.old.runs.L1.pass).toBe(true);
    expect(result.forms.old.runs.L2.pass).toBe(true);
  });

  it('hard-fails actual F&O business income with manual_review_needed', async () => {
    await expect(compilePipeline({
      brokerRows: [cgRow({ segment: 'FNO' })],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-10-27',
    }, plugins)).rejects.toMatchObject({ code: 'manual_review_needed' });
    await expect(compilePipeline({
      brokerRows: [cgRow({ segment: 'FNO' })],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-10-27',
    }, plugins)).rejects.toBeInstanceOf(PipelineError);
  });
});


