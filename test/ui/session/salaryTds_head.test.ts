import { describe, expect, it } from 'vitest';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { seedFrom26as } from '../../../src/ui/session/seed';
import type { DocumentSlots } from '../../../src/ui/session/record';
import type { Statement26asResult } from '../../../src/modules/parsers/statement26as';

/**
 * A Form 26AS lists employer tax deducted in Part A, and every other deductor in Part A as well. The
 * reader keeps them apart (`salaryTds` / `otherTds`) because the return writes them to two different
 * schedules: ScheduleTDS1 for salaries and ScheduleTDS2 for the rest.
 *
 * `seedFrom26as` used to push both lists into `tdsRows`, and `buildManualInputs` marks every
 * `tdsRows` entry `head: 'other'`. So an employer's tax deducted arrived as non-salary TDS: it was
 * written to the wrong schedule, and the same tax already on the Form 16 as salary TDS was counted a
 * second time under another head. The engine's total stayed right, which is exactly why this could
 * have gone unnoticed, while the two schedules disagreed with the certificates.
 */
describe('a 26AS employer credit belongs to the salary head', () => {
  const statement = (over: Partial<Statement26asResult> = {}): DocumentSlots => ({
    '26as': {
      name: '26as.pdf',
      warnings: [],
      result: {
        salaryTds: [],
        otherTds: [],
        tcs: [],
        advance: [],
        selfAssessment: [],
        warnings: [],
        ...over,
      } satisfies Statement26asResult,
    },
  });

  const employerRow = {
    deductorName: 'ACME LTD',
    tan: 'HYDD01619C',
    section: '192',
    grossAmount: 12_000_000,
    amount: 900_000,
    year: '2025-26',
  };

  it('sends an employer credit to tds.salary, not tds.other', () => {
    const seeded = seedFrom26as(statement({ salaryTds: [employerRow] }), {});
    const inputs = buildManualInputs(seeded.answers, '2026-03-31');

    const row = inputs.tdsTcs?.rows?.find((entry) => entry.kind === 'tds');
    expect(row?.head).toBe('salary');
  });

  it('sends a non-employer credit to tds.other, as before', () => {
    const seeded = seedFrom26as(
      statement({
        otherTds: [{ ...employerRow, deductorName: 'HDFC BANK', tan: 'HDFC00001A', section: '194A' }],
      }),
      {},
    );
    const inputs = buildManualInputs(seeded.answers, '2026-03-31');

    const row = inputs.tdsTcs?.rows?.find((entry) => entry.kind === 'tds');
    expect(row?.head).toBe('other');
  });

  it('keeps the two apart in one statement that carries both', () => {
    const seeded = seedFrom26as(
      statement({
        salaryTds: [employerRow],
        otherTds: [{ ...employerRow, deductorName: 'HDFC BANK', tan: 'HDFC00001A', section: '194A' }],
      }),
      {},
    );
    const inputs = buildManualInputs(seeded.answers, '2026-03-31');

    const rows = inputs.tdsTcs?.rows?.filter((entry) => entry.kind === 'tds') ?? [];
    expect(rows.map((row) => row.head).sort()).toEqual(['other', 'salary']);
  });

  it('still records the employer credit, so no tax paid is lost', () => {
    const seeded = seedFrom26as(statement({ salaryTds: [employerRow] }), {});
    const inputs = buildManualInputs(seeded.answers, '2026-03-31');

    const row = inputs.tdsTcs?.rows?.find((entry) => entry.kind === 'tds');
    expect(row?.amount).toBe(900_000);
    expect(row?.deductorTan).toBe('HYDD01619C');
  });
});
