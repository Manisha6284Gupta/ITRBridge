// Task 11: prefill.json mapper. The fixture is synthesized from the official
// Common Offline Utility prefill key maps (data/prefill/itr1_2024.json) with
// fictional values — the e-portal's own prefill is per-taxpayer PII and is
// never fetched. Validation is at this parse boundary: invalid values are
// omitted and reported with paths; unknown keys are surfaced, never dropped.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { mapPrefill } from '../../../src/modules/parsers/prefill';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/prefill');
const sample = (): Record<string, unknown> =>
  JSON.parse(readFileSync(join(FIXTURES, 'sample_itr1.json'), 'utf8')) as Record<string, unknown>;

describe('mapPrefill — the official-shape sample', () => {
  it('maps identity, credits, payments and Chapter VI-A claims to paise', () => {
    const r = mapPrefill(sample());
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);

    expect(r.fragments.identity).toEqual({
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
        stateCode: '19',
        countryCode: '91',
        pinCode: '411001',
      },
      banks: [{ bankName: 'HDFC BANK', accountNumber: '123456789012', ifsc: 'HDFC0001234' }],
    });

    expect(r.fragments.taxPayments?.rows).toEqual([
      { kind: 'advance', date: '2025-09-15', amount: 2_500_000, bsrCode: '6390340', serial: '01139', source: 'prefill' },
      { kind: 'selfAssessment', date: '2026-07-20', amount: 500_000, bsrCode: '6390340', serial: '09999', source: 'prefill' },
    ]);

    expect(r.fragments.tdsTcs?.rows).toEqual([
      {
        kind: 'tds',
        head: 'salary',
        deductorTan: 'MUMM12345A',
        deductorName: 'ACME PVT LTD',
        grossAmount: 95_000_000,
        deductedAmount: 7_500_000,
        amount: 7_500_000,
        source: 'prefill',
      },
      {
        kind: 'tds',
        head: 'other',
        deductorTan: 'MUMB54321B',
        grossAmount: 10_000_000,
        deductedAmount: 1_250_000,
        amount: 1_200_000,
        source: 'prefill',
      },
      { kind: 'tcs', head: 'other', deductorTan: 'MUMC11111C', amount: 300_000, source: 'prefill' },
    ]);

    expect(r.mapped).toEqual({
      dividend: 800_000,
      otherIncome: 1_700_000, // 2,000 other interest + 15,000 term-deposit interest
      deductionsOld: {
        '80c': 13_000_000, // 80C + 80CCC + 80CCD(1)
        '80ccd_1b': 3_000_000,
        '80d': 2_200_000,
        '80tta_ttb': 500_000,
      },
    });

    // Only the truly unmapped leaf is surfaced (zero-valued claims are dropped).
    expect(r.unknownKeys).toEqual(['unknownSection.mysteryKey']);
  });

  it('absent optional sections produce no fragments and no errors', () => {
    const r = mapPrefill({ personalInfo: { pan: 'ABCDE1234F' } });
    expect(r.ok).toBe(true);
    expect(r.fragments.taxPayments).toBeUndefined();
    expect(r.fragments.tdsTcs).toBeUndefined();
    expect(r.mapped).toEqual({});
  });
});

describe('mapPrefill — validation at the boundary', () => {
  const withPrefill = (mutate: (root: Record<string, unknown>) => void): Record<string, unknown> => {
    const root = sample();
    mutate(root);
    return root;
  };

  it('rejects a non-object root', () => {
    const r = mapPrefill([{ personalInfo: {} }]);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/must be an object/);
    expect(r.mapped).toEqual({});
  });

  it('omits and reports a bad PAN without dropping the rest', () => {
    const r = mapPrefill(withPrefill((root) => {
      (root.personalInfo as Record<string, unknown>).pan = 'abc';
    }));
    expect(r.fragments.identity?.pan).toBeUndefined();
    expect(r.errors.some((e) => /personalInfo\.pan/.test(e))).toBe(true);
    expect(r.fragments.identity?.mobile).toBe('9876543210');
    expect(r.ok).toBe(false);
  });

  it('rejects a bad TAN inside a TDS row', () => {
    const r = mapPrefill(withPrefill((root) => {
      const rows = (root.form26as as Record<string, Record<string, Array<Record<string, Record<string, unknown>>>>>)
        .tdsOnSalaries.tdsOnSalary;
      rows[0].employerOrDeductorOrCollectDetl.tan = 'BAD';
    }));
    expect(r.errors.some((e) => /tan/.test(e))).toBe(true);
    // Only the bad row is dropped; the other credit rows survive.
    expect(r.fragments.tdsTcs?.rows).toHaveLength(2);
    expect(r.fragments.tdsTcs?.rows.some((row) => row.head === 'salary')).toBe(false);
  });

  it('rejects a bad IFSC and a three-decimal amount', () => {
    const r = mapPrefill(withPrefill((root) => {
      const bank = (root.bankAccountDtls as Record<string, Array<Record<string, unknown>>>).addtnlBankDetails;
      bank[0].ifsccode = 'HDFC123';
      (root.form26as as Record<string, unknown>).intrstFrmTermDeposit = 15000.125;
    }));
    expect(r.errors.some((e) => /ifsccode/.test(e))).toBe(true);
    expect(r.errors.some((e) => /intrstFrmTermDeposit/.test(e))).toBe(true);
    expect(r.fragments.identity?.banks).toBeUndefined();
  });

  it('rejects a non-ISO date and a negative amount', () => {
    const r = mapPrefill(withPrefill((root) => {
      const payments = (root.form26as as Record<string, Record<string, Array<Record<string, unknown>>>>)
        .taxPayments.taxPayment;
      payments[0].dateDep = '15/09/2025';
      payments[1].amt = -5000;
    }));
    expect(r.errors.some((e) => /dateDep/.test(e))).toBe(true);
    expect(r.errors.some((e) => /amt/.test(e))).toBe(true);
    expect(r.fragments.taxPayments?.rows ?? []).toHaveLength(0);
  });

  it('reports a duplicate payment row instead of booking it twice', () => {
    const r = mapPrefill(withPrefill((root) => {
      const payments = (root.form26as as Record<string, Record<string, Array<Record<string, unknown>>>>)
        .taxPayments.taxPayment;
      payments[1] = { ...payments[0] };
    }));
    expect(r.errors.some((e) => /duplicate payment row/i.test(e))).toBe(true);
    expect(r.fragments.taxPayments?.rows).toHaveLength(1);
  });

  it('accepts a numeric-string amount through exactly one paise conversion', () => {
    const r = mapPrefill(withPrefill((root) => {
      (root.form26as as Record<string, unknown>).intrstFrmTermDeposit = '15000.50';
    }));
    expect(r.mapped.otherIncome).toBe(1_700_050);
    expect(r.ok).toBe(true);
  });

  it('reports a present-but-empty payment row instead of dropping it silently', () => {
    const r = mapPrefill(withPrefill((root) => {
      const payments = (root.form26as as Record<string, Record<string, Array<Record<string, unknown>>>>)
        .taxPayments.taxPayment;
      payments[0] = {};
    }));
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => /taxPayment\[0\].*required value is missing/.test(e))).toBe(true);
    expect(r.fragments.taxPayments?.rows).toHaveLength(1);
  });

  it('reports a mapped family that is not an array instead of skipping it', () => {
    const r = mapPrefill(withPrefill((root) => {
      (root.form26as as Record<string, unknown>).taxPayments = { taxPayment: 'not-an-array' };
    }));
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => /taxPayments\.taxPayment: expected an array/.test(e))).toBe(true);
  });

  it('reports out-of-range money instead of throwing', () => {
    const r = mapPrefill(withPrefill((root) => {
      (root.form26as as Record<string, unknown>).intrstFrmTermDeposit = 999999999999999;
    }));
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => /safe paise range/.test(e))).toBe(true);
  });
});
