import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { form16Summary } from '../../fixtures/compile';
import { COMPLETE_ANSWERS } from '../../fixtures/answers';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { withoutSeededPapers } from '../../../src/ui/session/documents';
import type { BrokerRow } from '../../../src/modules/types';
import {
  seedFrom26as,
  seedFromAis,
  seedFromBroker,
  seedFromDeductions,
  seedFromForm16,
  seedFromPrefill,
} from '../../../src/ui/session/seed';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/prefill');
const prefill = (): Record<string, unknown> =>
  JSON.parse(readFileSync(join(FIXTURES, 'sample_itr1.json'), 'utf8')) as Record<string, unknown>;

const prefillSlot = (raw: Record<string, unknown> = prefill()) => ({
  prefill: { name: 'prefill.json', raw, mapped: {}, fragments: {}, warnings: [] },
});

const slot = (summary = form16Summary()) => ({ name: 'form16.pdf', figures: 1, summary });

describe('seedFromForm16', () => {
  it('fills the salary, PAN and savings fields with their source', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ deductionsOld: { '80c': 15_000_000 } }))] },
      {},
    );

    expect(seeded.answers.salaryRows?.[0]).toMatchObject({
      employerName: 'ACME LTD',
      employerTan: 'HYDD01619C',
      tds: 5_000_000,
      exemptions: 0,
    });
    expect(seeded.answers.savings80C).toBe(15_000_000);
    expect(seeded.answers.pan).toBe('ABCPE1234F');
    expect(seeded.sources['salaryRows.0.tds']).toBe('form16');
    expect(seeded.sources['savings80C']).toBe('form16');
    expect(seeded.answers.savingsHasInvestments).toBe('yes');
  });

  it('keeps a typed answer and proposes the certificate value instead', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ deductionsOld: { '80c': 15_000_000 } }))] },
      { savings80C: 100 },
    );
    expect(seeded.answers.savings80C).toBe(100);
    expect(seeded.proposals).toContainEqual({
      path: 'savings80C',
      value: 15_000_000,
      source: 'form16',
    });
  });

  it('refuses a wrong year and a wrong PAN, and seeds the PAN when empty', () => {
    expect(() =>
      seedFromForm16({ form16: [slot(form16Summary({ fy: '2021-22' }))] }, {}),
    ).toThrow(/2025-26/);
    expect(() =>
      seedFromForm16({ form16: [slot()] }, { pan: 'ZZZZZ9999Z' }),
    ).toThrow(/PAN/);
    expect(seedFromForm16({ form16: [slot()] }, {}).answers.pan).toBe('ABCPE1234F');
  });

  it('seeds several Form 16s as several employer rows', () => {
    const seeded = seedFromForm16(
      {
        form16: [
          slot(),
          slot(form16Summary({ employerName: 'BETA LTD', employerTan: 'MUMB12345B', tds: 2_000_000 })),
        ],
      },
      {},
    );
    expect(seeded.answers.salaryRows).toHaveLength(2);
    expect(seeded.answers.salaryRows?.[1].employerName).toBe('BETA LTD');
  });

  // Task 8. Rows used to be matched by array position, so re-reading one certificate could write its
  // figures into another employer's row, and a second employer could overwrite the first.
  it('writes into the right employer’s row when that row is not the first', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ grossSalary: 12_000_000 }))] },
      {
        salaryRows: [
          { employerName: 'BETA LTD', employerTan: 'MUMB12345B', grossSalary: 6_000_000 },
          { employerName: 'ACME LTD', employerTan: 'HYDD01619C' },
        ],
      },
    );

    expect(seeded.answers.salaryRows?.[1].grossSalary).toBe(12_000_000);
    expect(seeded.answers.salaryRows?.[0].grossSalary).toBe(6_000_000);
  });

  it('matches on the TAN when the printed name changed between years', () => {
    // The same employer prints its name several ways across years; the TAN is the part that stays.
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ grossSalary: 12_000_000 }))] },
      { salaryRows: [{ employerName: 'Acme Limited', employerTan: 'HYDD01619C' }] },
    );

    expect(seeded.answers.salaryRows).toHaveLength(1);
    expect(seeded.answers.salaryRows?.[0].grossSalary).toBe(12_000_000);
  });

  it('reuses an empty row instead of adding one above the row it fills', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ employerName: 'NEWCO LTD', employerTan: 'DELH99999Z' }))] },
      { salaryRows: [{}, { employerName: 'BETA LTD', employerTan: 'MUMB12345B' }] },
    );

    expect(seeded.answers.salaryRows).toHaveLength(2);
    expect(seeded.answers.salaryRows?.[0].employerName).toBe('NEWCO LTD');
    expect(seeded.answers.salaryRows?.[1].employerName).toBe('BETA LTD');
  });

  it('drops every raw paper the answers now carry', () => {
    const documents = {
      form16: [{ name: 'form16.pdf', figures: 1, summary: form16Summary() }],
      prefill: { name: 'prefill.json', raw: {}, mapped: {}, fragments: {}, warnings: [] },
      broker: [{ name: 'broker.xlsx', rows: [], charges: [], warnings: [] }],
    };
    const inputs = buildManualInputs(COMPLETE_ANSWERS, '2026-07-01', withoutSeededPapers(documents));
    expect(inputs.form16).toBeUndefined();
    expect(inputs.prefill).toBeUndefined();
    expect(inputs.brokerRows).toBeUndefined();
  });

  it('keeps a deduction with no field loud', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ deductionsOld: { '80ee': 1_000_000 } }))] },
      {},
    );
    expect(seeded.warnings.join(' ')).toMatch(/80EE/);
  });

  it('opens the savings group an 80DDB amount belongs to', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ deductionsOld: { '80ddb': 4_000_000 } }))] },
      {},
    );
    expect(seeded.answers.savings80DdbAmount).toBe(4_000_000);
    expect(seeded.answers.savingsHas80DDB).toBe('yes');
    expect(seeded.warnings.join(' ')).not.toMatch(/no field/i);
  });
});

describe('seedFromPrefill', () => {
  it('fills identity, banks, challans, savings and other income', () => {
    const seeded = seedFromPrefill(prefillSlot(), {});

    expect(seeded.answers).toMatchObject({
      pan: 'ABCDE1234F',
      firstName: 'RAVI',
      middleName: 'K',
      lastName: 'SHARMA',
      dob: '1990-01-15',
      email: 'ravi@example.com',
      mobile: '9876543210',
      residenceNo: '12',
      localityOrArea: 'Kothrud',
      cityOrTownOrDistrict: 'PUNE',
      state: 'Maharashtra',
      pinCode: '411001',
      savings80C: 13_000_000,
      savings80Ccd1b: 3_000_000,
      savings80D: 2_200_000,
      savingsInterest: 500_000,
    });
    expect(seeded.answers.bankRows).toEqual([
      { bankName: 'HDFC BANK', accountNumber: '123456789012', ifsc: 'HDFC0001234' },
    ]);
    expect(seeded.answers.advanceRows).toEqual([
      { amount: 2_500_000, bsrCode: '6390340', serial: '01139', date: '2025-09-15' },
    ]);
    expect(seeded.answers.selfAssessmentRows).toEqual([
      { amount: 500_000, bsrCode: '6390340', serial: '09999', date: '2026-07-20' },
    ]);
    expect(seeded.answers.otherRows).toEqual([
      { kind: 'fd', amount: 1_700_000 },
      { kind: 'dividend', amount: 800_000 },
    ]);
    expect(seeded.sources['bankRows.0.ifsc']).toBe('prefill');
    expect(seeded.sources.savings80C).toBe('prefill');
    expect(seeded.answers).toMatchObject({
      savingsHasInvestments: 'yes',
      savingsHasInterest: 'yes',
      savingsHas80D: 'yes',
    });
  });

  it('seeds the employer and collector rows the prefill carries', () => {
    const seeded = seedFromPrefill(prefillSlot(), {});

    expect(seeded.answers.salaryRows?.[0]).toMatchObject({
      employerName: 'ACME PVT LTD',
      employerTan: 'MUMM12345A',
      grossSalary: 95_000_000,
      tds: 7_500_000,
    });
    expect(seeded.answers.tcsRows?.[0]).toMatchObject({
      collectorTan: 'MUMC11111C',
      tcsAmount: 300_000,
      year: '2025-26',
    });
  });

  it('offers a TDS row without a section as a visible proposal', () => {
    const seeded = seedFromPrefill(prefillSlot(), {});
    const proposal = seeded.proposals.find((entry) => entry.path === 'tdsRows');

    expect(seeded.answers.tdsRows).toBeUndefined();
    expect(proposal?.value).toEqual([
      expect.objectContaining({
        deductorTan: 'MUMB54321B',
        grossAmount: 10_000_000,
        tdsAmount: 1_200_000,
      }),
    ]);
    expect(proposal?.note).toMatch(/not the section/i);
  });

  it('keeps a typed answer and proposes the portal value instead', () => {
    const seeded = seedFromPrefill(prefillSlot(), {
      pan: 'ZZZZZ9999Z',
      savings80C: 1,
      salaryRows: [{ employerTan: 'MUMM12345A', employerName: 'MINE LTD' }],
    });

    expect(seeded.answers.pan).toBe('ZZZZZ9999Z');
    expect(seeded.answers.savings80C).toBe(1);
    expect(seeded.answers.salaryRows?.[0].employerName).toBe('MINE LTD');
    expect(seeded.proposals).toContainEqual({
      path: 'pan',
      value: 'ABCDE1234F',
      source: 'prefill',
    });
    expect(seeded.proposals).toContainEqual({
      path: 'savings80C',
      value: 13_000_000,
      source: 'prefill',
    });
    expect(seeded.proposals).toContainEqual({
      path: 'salaryRows.0.employerName',
      value: 'ACME PVT LTD',
      source: 'prefill',
    });
  });

  it('warns about address lines and keys it cannot place', () => {
    const seeded = seedFromPrefill(prefillSlot(), {});
    const warnings = seeded.warnings.join(' ');

    expect(warnings).toMatch(/Lotus Apartments/);
    expect(warnings).toMatch(/MG Road/);
    expect(warnings).toMatch(/unknownSection\.mysteryKey/);
  });
});

const brokerRow: BrokerRow = {
  symbol: 'INFY',
  segment: 'EQ_DELIVERY',
  qty: '10',
  buy_value: '200000.00',
  sell_value: '500000.00',
  brokerage: '20.00',
  taxes: '100.00',
  stt: '50.00',
  pnl: '299980.00',
  isin: 'INE009A01021',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
  fmv31Jan2018: '1500.0000',
};

const brokerSlot = (rows = [brokerRow]) => ({
  broker: [{ name: 'broker.xlsx', rows, charges: [], warnings: [] }],
});

describe('seedFromBroker', () => {
  it('fills the share row and carries the hidden broker fields', () => {
    const seeded = seedFromBroker(brokerSlot(), {});

    expect(seeded.answers.shareSales?.[0]).toEqual({
      name: 'Infosys Limited',
      qty: '10',
      buyDate: '2024-01-01',
      sellDate: '2025-09-10',
      buyValue: 20_000_000,
      sellValue: 50_000_000,
      charges: 2_000,
      isin: 'INE009A01021',
      segment: 'EQ_DELIVERY',
      taxes: 10_000,
      stt: 5_000,
      fmv31Jan2018: '1500.0000',
    });
    expect(seeded.sources['shareSales.0.sellValue']).toBe('broker');
    expect(seeded.sources['shareSales.0.stt']).toBe('broker');
  });

  it('keeps a typed value and proposes the broker value instead', () => {
    const seeded = seedFromBroker(brokerSlot(), {
      shareSales: [{ ...brokerRowToAnswer(), charges: 1 }],
    });

    expect(seeded.answers.shareSales?.[0].charges).toBe(1);
    expect(seeded.proposals).toContainEqual({
      path: 'shareSales.0.charges',
      value: 2_000,
      source: 'broker',
    });
  });

  it('keeps an OTHER segment and warns when it has no asset class or STT split', () => {
    const seeded = seedFromBroker(
      brokerSlot([{ ...brokerRow, segment: 'OTHER', assetClass: undefined, stt: undefined }]),
      {},
    );

    expect(seeded.answers.shareSales?.[0].segment).toBe('OTHER');
    expect(seeded.warnings.join(' ')).toMatch(/asset class/i);
    expect(seeded.warnings.join(' ')).toMatch(/STT/);
  });
});

function brokerRowToAnswer() {
  return {
    name: 'Infosys Limited',
    qty: '10',
    buyDate: '2024-01-01',
    sellDate: '2025-09-10',
    buyValue: 20_000_000,
    sellValue: 50_000_000,
    charges: 2_000,
    isin: 'INE009A01021',
    segment: 'EQ_DELIVERY' as const,
    taxes: 10_000,
    stt: 5_000,
    fmv31Jan2018: '1500.0000',
  };
}

const aisSlot = (rows: Array<{ nature: string; amount: number; receivedOn?: string }> = [
  { nature: 'SAV', amount: 1_250_000 },
  { nature: 'DIV', amount: 800_000 },
]) => ({
  ais: { name: 'ais.csv', rows: rows.map((row) => ({ ...row, source: 'ais' })), warnings: [] },
});

describe('seedFromAis', () => {
  it('seeds AIS rows into other income, so the taxable figure changes', () => {
    const documents = aisSlot();

    const seeded = seedFromAis(documents, {});
    expect(seeded.answers.otherRows).toEqual([
      { kind: 'savings', amount: 1_250_000 },
      { kind: 'dividend', amount: 800_000 },
    ]);

    // The scalar and the schedule rows both come from otherRows (answers.ts:866-884), so this one
    // list is what makes the read reach the return. Signature: (answers, today, documents).
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', documents);
    expect(inputs.manual?.otherIncome).toBe(1_250_000);
    expect(inputs.manual?.dividend).toBe(800_000);
  });

  it('carries an AIS payout date onto the dividend row (synthetic fixture)', () => {
    // SYNTHETIC AIS-SHAPE FIXTURE (D26: no filled AIS sample exists).
    const documents = aisSlot([{ nature: 'DIV', amount: 800_000, receivedOn: '2025-07-05' }]);
    const seeded = seedFromAis(documents, {});
    expect(seeded.answers.otherRows).toEqual([
      { kind: 'dividend', amount: 800_000, receivedOn: '2025-07-05' },
    ]);
  });

  it('keeps a row the classifier did not recognise, as other income', () => {
    const seeded = seedFromAis(aisSlot([{ nature: 'OTH', amount: 120_000 }]), {});
    expect(seeded.answers.otherRows).toEqual([{ kind: 'other', amount: 120_000 }]);
  });

  it('adds nothing when there is no AIS slot', () => {
    const seeded = seedFromAis({}, {});
    expect(seeded.answers.otherRows).toBeUndefined();
  });
});

const statement = () => ({
  salaryTds: [
    { deductorName: 'Acme Systems', tan: 'AAAA12345B', section: '192B', grossAmount: 80_000_00, amount: 80_000, year: '2025-26' },
  ],
  otherTds: [
    { deductorName: 'HDFC Bank', tan: 'BBBB67890C', section: '194A', grossAmount: 2_500_00, amount: 2_500, year: '2025-26' },
  ],
  tcs: [
    { collectorName: 'Dealer', tan: 'CCCC11223D', grossAmount: 1_500_00, amount: 1_500, year: '2025-26' },
  ],
  advance: [{ bsrCode: '0001234', serial: '00123', date: '01/03/2026', amount: 40_000_00 }],
  selfAssessment: [],
  warnings: [],
});

const statementSlot = (result: ReturnType<typeof statement> = statement()) => ({
  '26as': { name: '26as.pdf', result, warnings: [] },
});

describe('seedFrom26as', () => {
  it('seeds TDS, TCS and advance tax so the tax already paid reaches the return', () => {
    const documents = statementSlot();
    const seeded = seedFrom26as(documents, {});

    expect(seeded.answers.tdsRows).toHaveLength(2);
    expect(seeded.answers.tdsRows?.[0]).toMatchObject({
      deductorName: 'Acme Systems',
      deductorTan: 'AAAA12345B',
      section: '192B',
      tdsAmount: 80_000,
      year: '2025-26',
    });
    expect(seeded.answers.tcsRows).toHaveLength(1);
    expect(seeded.answers.advanceRows?.[0]).toMatchObject({ serial: '00123', bsrCode: '0001234' });

    // The proof the read reaches the return: the credits survive the engine's own checks.
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', documents);
    expect(inputs.tdsTcs?.rows).toHaveLength(3);
    expect(inputs.taxPayments?.rows).toHaveLength(1);
  });

  it('refuses to write a row the engine would throw on, and says which field is missing', () => {
    const incomplete = statement();
    incomplete.salaryTds = [{ ...incomplete.salaryTds[0], deductorName: '' }];

    const seeded = seedFrom26as(statementSlot(incomplete), {});

    expect(seeded.answers.tdsRows).toHaveLength(1);
    expect(seeded.warnings.join(' ')).toMatch(/deductor name/i);
    // Nothing is written that would fail the whole return.
    expect(() =>
      buildManualInputs(seeded.answers, '2026-03-31', statementSlot(incomplete)),
    ).not.toThrow();
  });

  it('does not count a payment without a BSR code, and says so', () => {
    const noBsr = statement();
    noBsr.advance = [{ ...noBsr.advance[0], bsrCode: '' }];

    const seeded = seedFrom26as(statementSlot(noBsr), {});

    expect(seeded.answers.advanceRows).toBeUndefined();
    expect(seeded.warnings.join(' ')).toMatch(/BSR/i);
  });

  it('adds nothing when there is no 26AS slot', () => {
    const seeded = seedFrom26as({}, {});
    expect(seeded.answers.tdsRows).toBeUndefined();
  });
});

const proofsSlot = (
  proofs: Array<{ section: string; amount?: number; warnings?: string[]; page?: number }>,
) => ({
  deductions: [
    {
      name: 'proofs.pdf',
      proofs: proofs.map((proof, index) => ({
        section: proof.section,
        amount: proof.amount,
        warnings: proof.warnings ?? [],
        page: proof.page ?? index + 1,
      })),
      warnings: [],
    },
  ],
});

describe('seedFromDeductions', () => {
  it('totals the readable receipts and puts the figure in the deduction answer', () => {
    const documents = proofsSlot([
      { section: '80C', amount: 2_500_000 },
      { section: '80C', amount: 5_000_000 },
      { section: '80D', amount: 2_180_000 },
    ]);

    const seeded = seedFromDeductions(documents, {});

    expect(seeded.answers.savings80C).toBe(7_500_000);
    expect(seeded.answers.savings80D).toBe(2_180_000);
    expect(seeded.answers.savingsHasInvestments).toBe('yes');
    expect(seeded.answers.savingsHas80D).toBe('yes');
    expect(seeded.sources['savings80C']).toBe('deductions');

    // The proof the read reaches the return: the Chapter VI-A figure moves.
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', documents);
    expect(inputs.manual?.deductionsOld?.['80c']).toBe(7_500_000);
    expect(inputs.manual?.deductionsOld?.['80d']).toBe(2_180_000);
  });

  it('names the receipt it could not read and leaves that section alone', () => {
    const documents = proofsSlot([
      { section: 'unknown', warnings: ['This receipt does not say which section it belongs to.'] },
      { section: '80C', amount: 2_500_000 },
    ]);

    const seeded = seedFromDeductions(documents, {});

    expect(seeded.answers.savings80C).toBe(2_500_000);
    expect(seeded.answers.savings80D).toBeUndefined();
    expect(seeded.warnings.join(' ')).toMatch(/which section it belongs to/i);
  });

  it('warns that the 80D cap needs the ages a receipt cannot state', () => {
    const seeded = seedFromDeductions(proofsSlot([{ section: '80D', amount: 2_180_000 }]), {});
    expect(seeded.warnings.join(' ')).toMatch(/80D cap depends/i);
  });

  it('keeps a figure the person already typed and proposes the receipt value', () => {
    const seeded = seedFromDeductions(proofsSlot([{ section: '80C', amount: 2_500_000 }]), {
      savings80C: 100,
    });

    expect(seeded.answers.savings80C).toBe(100);
    expect(seeded.proposals).toContainEqual({
      path: 'savings80C',
      value: 2_500_000,
      source: 'deductions',
    });
  });

  it('adds nothing when there is no deductions slot', () => {
    const seeded = seedFromDeductions({}, {});
    expect(seeded.answers.savings80C).toBeUndefined();
  });
});
