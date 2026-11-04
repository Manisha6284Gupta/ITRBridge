import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import type { Form16Summary, IdentityFrag } from '../../../src/modules/types';
import {
  applySeals,
  toGuideVM,
  toIslandVM,
  toRegimeVM,
  type ReviewRow,
} from '../../../src/ui/session/vm';

const identity: IdentityFrag = {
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
};

const summary: Form16Summary = {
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
};

const result = await compilePipeline(
  {
    form16: [summary],
    manualIdentity: identity,
    verification: { fatherName: 'K SHARMA', capacity: 'S', place: 'PUNE' },
    today: '2026-07-01',
  },
  ALL_PLUGINS,
);

describe('toIslandVM', () => {
  it('reads the paise of the side the user chose', () => {
    const oldSide = toIslandVM(result, 'old');
    const newSide = toIslandVM(result, 'new');

    expect(oldSide.taxPaise).toBe(result.forms.old.totals.total);
    expect(oldSide.totalIncomePaise).toBe(result.forms.old.totals.taxableTotal);
    expect(newSide.taxPaise).toBe(result.forms.new.totals.total);
    expect(newSide.form).toBe(result.forms.new.form);
  });
});

describe('toRegimeVM', () => {
  it('carries both cards and the engine recommendation', () => {
    const vm = toRegimeVM(result);

    expect(vm.cards.map((card) => card.regime)).toEqual(['old', 'new']);
    expect(vm.recommended.regime).toBe(result.recommended.regime);
    expect(vm.recommended.reasonCode).toBe(result.recommended.reasonCode);

    const recommended = vm.cards.find((card) => card.regime === vm.recommended.regime);
    expect(recommended?.reasonCode).toBe(result.recommended.reasonCode);
    const other = vm.cards.find((card) => card.regime !== vm.recommended.regime);
    expect(other?.reasonCode).toBe('');
  });
});

describe('toGuideVM', () => {
  it('copies L1 and L2 verbatim and leaves L3 pending', () => {
    const vm = toGuideVM(result, 'new', 'ITR1_ABCPE1234F_2026-27.json');

    expect(vm.l1).toBe(result.forms.new.runs.L1);
    expect(vm.l2).toBe(result.forms.new.runs.L2);
    expect(vm.l3).toBe(result.forms.new.runs.L3);
    expect(vm.l3Pending).toBe(true);
    expect(vm.fileName).toBe('ITR1_ABCPE1234F_2026-27.json');
    // §6.5: the screen may say what was checked only if the view carries it.
    expect(vm.checks).toBe(result.checks);
    expect(vm.checks.ran).toContain('L1');
  });

  it('carries the D12 alerts and the prefill refusals, so neither can go unseen', () => {
    const vm = toGuideVM(result, 'new', 'ITR1_ABCPE1234F_2026-27.json');

    expect(vm.alerts).toBe(result.alerts);
    expect(vm.prefillErrors).toBe(result.prefill.errors);
    expect(vm.prefillUnknownKeys).toBe(result.prefill.unknownKeys);
  });

  it('shows each warning once even when the side and the result both carry it', () => {
    const doubled = {
      ...result,
      warnings: ['same warning', 'same warning'],
      forms: {
        ...result.forms,
        new: { ...result.forms.new, warnings: ['same warning'] },
      },
    };

    expect(toGuideVM(doubled, 'new', 'x').warnings).toEqual(['same warning']);
  });
});

describe('applySeals', () => {
  const row = (id: string, state: ReviewRow['state'] = 'unsealed'): ReviewRow => ({
    id,
    labelKey: 'app.name',
    state,
  });

  it('defaults to unsealed and flips to sealed', () => {
    expect(applySeals([row('salary.basic')], []).map((entry) => entry.state)).toEqual(['unsealed']);
    expect(applySeals([row('salary.basic')], ['salary.basic']).map((entry) => entry.state)).toEqual([
      'sealed',
    ]);
  });

  it('never seals a row that is still asking', () => {
    expect(applySeals([row('salary.basic', 'ask')], ['salary.basic'])[0].state).toBe('ask');
  });
});
