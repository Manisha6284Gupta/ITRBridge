// Shared compile fixtures for the Task 10 core contracts. Every expectation is
// a real pipeline run with a pinned `today` (AGENTS: never hand-build a result).
import { compilePipeline, type PipelineInputs, type PipelineResult } from '../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../src/forms/plugins';
import type { Form16Summary, IdentityFrag } from '../../src/modules/types';

export const identityFrag = (): IdentityFrag => ({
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
  banks: [
    {
      bankName: 'HDFC BANK',
      accountNumber: '1234567890',
      ifsc: 'HDFC0001234',
      accountType: 'SB',
      useForRefund: true,
    },
  ],
});

export const verification = { fatherName: 'K SHARMA', capacity: 'S', place: 'PUNE' };

export const form16Summary = (overrides: Partial<Form16Summary> = {}): Form16Summary => ({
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
  employerAddress: { addrDetail: 'ACME HOUSE', cityOrTownOrDistrict: 'HYDERABAD', stateCode: '36' },
  natureOfEmployment: 'PE',
  ...overrides,
});

export function compileSample(inputs: Partial<PipelineInputs> = {}): Promise<PipelineResult> {
  return compilePipeline(
    {
      form16: [form16Summary()],
      manualIdentity: identityFrag(),
      verification,
      today: '2026-07-01',
      ...inputs,
    },
    ALL_PLUGINS,
  );
}
