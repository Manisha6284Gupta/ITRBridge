import { describe, expect, it } from 'vitest';
import { PipelineError } from '../../src/core/orchestrator';
import { compileSample, form16Summary } from '../fixtures/compile';

type AnyRec = Record<string, any>;

describe('manualCertificate', () => {
  it('writes the salary block and ScheduleS row without a PDF', async () => {
    const result = await compileSample({ form16: undefined, manualCertificate: form16Summary() });
    const itr1 = (result.forms.old.json as AnyRec).ITR.ITR1 as AnyRec;

    expect(result.forms.old.form).toBe('ITR-1');
    expect(itr1.ITR1_IncomeDeductions.IncomeFromSal ?? 0).toBeGreaterThan(0);
    expect(result.forms.old.runs.L2.pass).toBe(true);
  });

  it('accepts several hand-typed certificates as one manual source', async () => {
    const result = await compileSample({
      form16: undefined,
      manualCertificate: [
        form16Summary(),
        form16Summary({ employerName: 'BETA LTD', employerTan: 'MUMB12345B', tds: 2_000_000 }),
      ],
    });
    expect(result.forms.old.paid?.tds).toBe(7_000_000);
  });

  it('does not warn about a printed standard deduction on a hand-typed certificate', async () => {
    const result = await compileSample({ form16: undefined, manualCertificate: form16Summary() });
    expect(result.warnings.join(' ')).not.toMatch(/Form 16 prints a standard deduction/);
    expect(result.forms.old.warnings.join(' ')).not.toMatch(/Form 16 prints a standard deduction/);
  });

  it('produces the same salary figure as the parsed certificate would', async () => {
    const fromPdf = await compileSample();
    const fromManual = await compileSample({ form16: undefined, manualCertificate: form16Summary() });

    const salary = (side: typeof fromPdf.forms.old) =>
      (side.json as AnyRec).ITR.ITR1.ITR1_IncomeDeductions.IncomeFromSal;

    expect(salary(fromManual.forms.old)).toBe(salary(fromPdf.forms.old));
    expect(fromManual.forms.old.totals.taxableTotal).toBe(fromPdf.forms.old.totals.taxableTotal);
  });

  it('refuses a certificate and a PDF together instead of double-counting', async () => {
    await expect(
      compileSample({ manualCertificate: form16Summary() }),
    ).rejects.toBeInstanceOf(PipelineError);
    await expect(compileSample({ manualCertificate: form16Summary() })).rejects.toMatchObject({
      code: 'manual_review_needed',
    });
  });

  it('never labels the transcribed pay as certificate data', async () => {
    // A second, differently-sourced salary TDS is what makes reconciliation speak:
    // the alert must name the transcribed certificate `manual`, never `form16`.
    const result = await compileSample({
      form16: undefined,
      manualCertificate: form16Summary(),
      tdsTcs: { rows: [{ kind: 'tds', head: 'salary', amount: 4_000_000, source: 'prefill' }] },
    });
    const salaryTds = result.alerts.filter((alert) => alert.path === 'tds.salary');
    const sources = salaryTds.flatMap((alert) => [alert.used.source, alert.other.source]);

    expect(salaryTds.length).toBeGreaterThan(0);
    expect(sources).toContain('manual');
    expect(sources).not.toContain('form16');
  });

  it('treats a manual override of a transcribed figure as an edit, not a second source', async () => {
    // A transcribed certificate IS manual data, so the later manual value replaces it
    // instead of tripping reconcileSources' same-source duplicate guard.
    const result = await compileSample({
      form16: undefined,
      manualCertificate: form16Summary(),
      otherSources: { rows: [{ nature: 'DIV', amount: 5_000_000, source: 'manual' }] },
      manual: { otherIncome: 5_000_000 },
    });

    expect(result.alerts.filter((alert) => alert.path === 'reported.otherSources')).toEqual([]);
    expect(result.forms.old.runs.L1.pass).toBe(true);
  });

  it('marks the TDS explanation line as manual', async () => {
    const result = await compileSample({ form16: undefined, manualCertificate: form16Summary() });
    const tds = (result.forms.old.explain ?? []).find((ref) => ref.ruleId === 'tdsCredit');

    expect(tds?.inputs[0].source).toBe('manual');
  });
});
