import { describe, expect, it } from 'vitest';
import { form16Summary } from '../../fixtures/compile';
import { COMPLETE_ANSWERS } from '../../fixtures/answers';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { withoutForm16 } from '../../../src/ui/session/documents';
import { seedFromForm16 } from '../../../src/ui/session/seed';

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

  it('drops the raw Form 16 when the answers carry it, and keeps the other papers', () => {
    const documents = {
      form16: [{ name: 'form16.pdf', figures: 1, summary: form16Summary() }],
      prefill: { name: 'prefill.json', raw: {}, mapped: {}, fragments: {}, warnings: [] },
    };
    const inputs = buildManualInputs(COMPLETE_ANSWERS, '2026-07-01', withoutForm16(documents));
    expect(inputs.form16).toBeUndefined();
    expect(inputs.prefill).toBeDefined();
    expect(inputs.manualCertificate).toBeDefined();
  });

  it('keeps a deduction with no field loud', () => {
    const seeded = seedFromForm16(
      { form16: [slot(form16Summary({ deductionsOld: { '80ee': 1_000_000 } }))] },
      {},
    );
    expect(seeded.warnings.join(' ')).toMatch(/80EE/);
  });
});
