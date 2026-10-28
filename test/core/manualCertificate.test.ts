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
    const result = await compileSample({ form16: undefined, manualCertificate: form16Summary() });
    const sources = result.alerts.flatMap((alert) => [alert.used.source, alert.other.source]);

    expect(sources).not.toContain('form16');
  });

  it('marks the TDS explanation line as manual', async () => {
    const result = await compileSample({ form16: undefined, manualCertificate: form16Summary() });
    const tds = (result.forms.old.explain ?? []).find((ref) => ref.ruleId === 'tdsCredit');

    expect(tds?.inputs[0].source).toBe('manual');
  });
});
