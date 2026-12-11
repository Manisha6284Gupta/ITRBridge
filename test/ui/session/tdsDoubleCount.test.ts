import { describe, expect, it } from 'vitest';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { compilePipeline, PipelineError } from '../../../src/core/orchestrator';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { seedFrom26as } from '../../../src/ui/session/seed';
import { form16Summary } from '../../fixtures/compile';
import { COMPLETE_ANSWERS } from '../../fixtures/answers';
import type { DocumentSlots } from '../../../src/ui/session/record';
import type { Statement26asResult } from '../../../src/modules/parsers/statement26as';

/**
 * A Form 26AS reports employer tax deducted, and `seedFrom26as` keeps those rows apart from every
 * other deductor because the return writes them to two different schedules.
 *
 * The defect: every `tdsRows` entry was marked `head: 'other'`, so an employer's credit took the
 * non-salary path. ScheduleTDS1 is written from the Form 16 employers alone, which means the 26AS
 * copy of that tax never reached the salary schedule at all and could never be compared with the
 * certificate that states the same tax. A credit that exists on a paper and nowhere in the return is
 * the kind of thing this app may not do, even though the tax already paid still added up.
 *
 * The 26AS is `seedFrom26as`ed into the answers, which is the real path. The certificate is dropped
 * from the answers so the parsed Form 16 is the only source of salary, which is what the runner does
 * through `withoutSeededPapers`.
 */
const EMPLOYER_TDS = 5_000_000;

const statement = (salaryTds: Statement26asResult['salaryTds']): DocumentSlots => ({
  '26as': {
    name: '26as.pdf',
    warnings: [],
    result: {
      salaryTds,
      otherTds: [],
      tcs: [],
      advance: [],
      selfAssessment: [],
      warnings: [],
    },
  },
});

/** The same employer and the same tax as the Form 16 fixture. */
const employerCredit = {
  deductorName: 'ACME LTD',
  tan: 'HYDD01619C',
  section: '192',
  grossAmount: 60_000_000,
  amount: EMPLOYER_TDS,
  year: '2025-26',
};

const certificate: DocumentSlots = {
  form16: [{ name: 'form16.pdf', figures: 1, summary: form16Summary() }],
};

// The transcribed certificate goes, so the parsed Form 16 is the only source of salary. All three
// fields must go: `buildManualInputs` builds a certificate from any salary row that carries a gross.
const baseAnswers = {
  ...COMPLETE_ANSWERS,
  employerName: undefined,
  employerTan: undefined,
  grossSalary: undefined,
  tds: undefined,
};

const run = (salaryTds: Statement26asResult['salaryTds']) => {
  const seeded = seedFrom26as(statement(salaryTds), baseAnswers);
  return compilePipeline(buildManualInputs(seeded.answers, '2026-03-31', certificate), ALL_PLUGINS);
};

const certificateOnly = () =>
  compilePipeline(buildManualInputs(baseAnswers, '2026-03-31', certificate), ALL_PLUGINS);

describe('an employer credit on the 26AS meets the same employer on the Form 16', () => {
  it('raises no alert when both papers state the same employer tax', async () => {
    const result = await run([employerCredit]);

    expect(result.alerts.filter((alert) => alert.path.startsWith('tds.'))).toEqual([]);
  });

  it('marks the credit salary TDS, so it lands on the certificate’s own path', async () => {
    const seeded = seedFrom26as(statement([employerCredit]), baseAnswers);

    // The head is what selects ScheduleTDS1 over ScheduleTDS2; `other` is the bug.
    expect(seeded.answers.tdsRows?.[0].head).toBe('salary');
  });

  it('does not add the employer tax twice when the certificate states it too', async () => {
    const withBoth = await run([employerCredit]);
    const only = await certificateOnly();

    // The salary schedule is written from the Form 16 employers, so the 26AS copy of the same credit
    // must not raise the tax already paid above what the certificate states.
    expect(withBoth.forms.old.paid?.tds).toBe(only.forms.old.paid?.tds);
  });

  it('does report a 26AS credit that disagrees with the certificate', async () => {
    const result = await run([{ ...employerCredit, amount: EMPLOYER_TDS + 1_000_00 }]);

    expect(result.alerts.filter((alert) => alert.path === 'tds.salary')).toHaveLength(1);
  });
});

/**
 * The same credit with no certificate for that employer: the salary schedule is written from
 * certificates alone, so nothing writes this credit there, and the non-salary schedule skips
 * salary rows. Without a typed stop the return compiles with the credit silently missing from
 * taxes paid. The credit must never be invented into ScheduleTDS1 from the 26AS gross amount
 * (`IncChrgSal` is required there), so the compile refuses and names the credit instead.
 */
describe('a 26AS salary credit with no matching certificate', () => {
  const otherCredit = {
    deductorName: 'OTHER LTD',
    tan: 'MUMB12345B',
    section: '192',
    grossAmount: 60_000_000,
    amount: EMPLOYER_TDS,
    year: '2025-26',
  };

  const refusalOf = async (promise: Promise<unknown>): Promise<PipelineError> => {
    let caught: unknown;
    try {
      await promise;
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(PipelineError);
    return caught as PipelineError;
  };

  it('refuses with a typed stop naming the credit when no Form 16 or manual certificate exists', async () => {
    const seeded = seedFrom26as(statement([employerCredit]), baseAnswers);
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', {});
    const error = await refusalOf(compilePipeline(inputs, ALL_PLUGINS));

    expect(error.code).toBe('manual_review_needed');
    expect(error.reasons.join(' ')).toContain('ACME LTD');
    expect(error.reasons.join(' ')).toContain('HYDD01619C');
    expect(error.reasons.join(' ')).toContain('₹50,000');
    expect(error.reasons.join(' ')).toMatch(/Form 16/i);
  });

  it('refuses when the only certificate belongs to a different employer', async () => {
    const seeded = seedFrom26as(statement([otherCredit]), baseAnswers);
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', certificate);
    const error = await refusalOf(compilePipeline(inputs, ALL_PLUGINS));

    expect(error.code).toBe('manual_review_needed');
    expect(error.reasons.join(' ')).toContain('OTHER LTD');
    expect(error.reasons.join(' ')).toContain('MUMB12345B');
    expect(error.reasons.join(' ')).toContain('₹50,000');
  });

  it('refuses when the names match but the TANs differ', async () => {
    const seeded = seedFrom26as(statement([{ ...employerCredit, tan: 'MUMB12345B' }]), baseAnswers);
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', certificate);
    const error = await refusalOf(compilePipeline(inputs, ALL_PLUGINS));

    expect(error.code).toBe('manual_review_needed');
    expect(error.reasons.join(' ')).toContain('MUMB12345B');
  });

  it('names only the unmatched credit when a matched credit is also present', async () => {
    const seeded = seedFrom26as(statement([employerCredit, otherCredit]), baseAnswers);
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', certificate);
    const error = await refusalOf(compilePipeline(inputs, ALL_PLUGINS));

    expect(error.reasons.join(' ')).toContain('OTHER LTD');
    expect(error.reasons.join(' ')).not.toContain('ACME LTD');
    expect(error.reasons.join(' ')).not.toContain('HYDD01619C');
  });

  it('still compiles when the certificate matches by name and carries no TAN', async () => {
    const seeded = seedFrom26as(statement([employerCredit]), baseAnswers);
    const noTan: DocumentSlots = {
      form16: [{ name: 'form16.pdf', figures: 1, summary: form16Summary({ employerTan: undefined }) }],
    };
    const result = await compilePipeline(buildManualInputs(seeded.answers, '2026-03-31', noTan), ALL_PLUGINS);

    // The credit is not refused; the salary schedule keeps its existing loud leftover for a
    // certificate with no TAN to write the row under.
    expect(result.forms.old.warnings.join(' ')).toMatch(/employer TAN missing/i);
  });

  it('keeps one credit only when the certificate matches the 26AS employer', async () => {
    const result = await run([employerCredit]);
    const form = (result.forms.old.json as Record<string, any>).ITR.ITR1;

    expect(form.TDSonSalaries.TDSonSalary).toHaveLength(1);
    expect(form.TDSonSalaries.TDSonSalary[0].TotalTDSSal).toBe(EMPLOYER_TDS / 100);
    expect(form.TDSonSalaries.TotalTDSonSalaries).toBe(EMPLOYER_TDS / 100);
  });
});
