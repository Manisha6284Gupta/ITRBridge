import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { buildManualInputs, type ManualAnswers } from '../../../src/ui/session/answers';

const TODAY = '2026-07-01';

const answers = (over: Partial<ManualAnswers> = {}): ManualAnswers => ({
  pan: 'ABCPE1234F',
  firstName: 'Ravi',
  lastName: 'Sharma',
  dob: '1990-01-15',
  fatherName: 'Suresh Sharma',
  capacity: 'S',
  place: 'Pune',
  tenIea: 'N',
  employerName: 'Acme Systems Pvt Ltd',
  grossSalary: 120000000,
  ...over,
});

describe('buildManualInputs', () => {
  it('maps the date of birth to the identity fragment', () => {
    const inputs = buildManualInputs(answers({ dob: '1988-02-29' }), TODAY);
    expect(inputs.manualIdentity?.dob).toBe('1988-02-29');
    expect(inputs.manualIdentity?.pan).toBe('ABCPE1234F');
  });

  it('collects the declaration facts the return cannot be filed without', () => {
    const inputs = buildManualInputs(answers(), TODAY);
    expect(inputs.verification).toEqual({
      fatherName: 'Suresh Sharma',
      capacity: 'S',
      place: 'Pune',
    });
  });

  it('maps the 10-IEA answer to the regime fragment', () => {
    expect(buildManualInputs(answers({ tenIea: 'Y' }), TODAY).regimeAnswer).toEqual({
      form10IeaEarlierAYOldRegime: 'Y',
    });
    expect(buildManualInputs(answers({ tenIea: 'NA' }), TODAY).regimeAnswer).toEqual({
      form10IeaEarlierAYOldRegime: 'NA',
    });
  });

  it('turns a typed salary into a manual certificate, never certificate data', () => {
    const inputs = buildManualInputs(answers(), TODAY);
    expect(inputs.manualCertificate).toMatchObject({
      employerName: 'Acme Systems Pvt Ltd',
      pan: 'ABCPE1234F',
      fy: '2025-26',
      grossSalary: 120000000,
      warnings: [],
    });
    expect(inputs.form16).toBeUndefined();
  });

  it('carries NPS with the basic-plus-DA the engine caps against', () => {
    const inputs = buildManualInputs(answers({ nps: 5000000, basicPlusDa: 60000000 }), TODAY);
    expect(inputs.manual?.deductionsOld).toMatchObject({ '80ccd_1': 5000000 });
    expect(inputs.manual?.basicPlusDa).toBe(60000000);
  });

  it('maps credits to the payment and TDS carriers', () => {
    const inputs = buildManualInputs(
      answers({ advanceTax: 1000000, selfAssessmentTax: 50000, otherTds: 200000 }),
      TODAY,
    );
    expect(inputs.taxPayments?.rows).toEqual([
      { kind: 'advance', date: TODAY, amount: 1000000, source: 'manual' },
      { kind: 'selfAssessment', date: TODAY, amount: 50000, source: 'manual' },
    ]);
    expect(inputs.tdsTcs?.rows[0]).toMatchObject({ kind: 'tds', amount: 200000, source: 'manual' });
  });

  it('maps the property count and pins today', () => {
    const inputs = buildManualInputs(answers({ houseProperties: 2 }), TODAY);
    expect(inputs.hpCount).toBe(2);
    expect(inputs.today).toBe(TODAY);
  });

  it('omits what the user did not answer instead of inventing zeroes', () => {
    const inputs = buildManualInputs(
      { pan: 'ABCPE1234F', firstName: 'Ravi', lastName: 'Sharma', dob: '1990-01-15' },
      TODAY,
    );
    expect(inputs.manualCertificate).toBeUndefined();
    expect(inputs.manual).toBeUndefined();
    expect(inputs.taxPayments).toBeUndefined();
    expect(inputs.tdsTcs).toBeUndefined();
    expect(inputs.hpCount).toBeUndefined();
    expect(inputs.verification).toBeUndefined();
  });

  it('carries the stored documents into the pipeline inputs', () => {
    const inputs = buildManualInputs(answers(), undefined, {
      form16: [{ name: 'form16.pdf', figures: 14, summary: { employerName: 'Acme' } }],
      broker: [{ name: 'broker.xlsx', rows: [{ symbol: 'INFY' }], charges: [], warnings: [] }],
      prefill: {
        name: 'prefill.json',
        raw: { personalInfo: { pan: 'ABCPE1234F' } },
        mapped: {},
        fragments: {},
        warnings: [],
      },
    });

    expect(inputs.form16).toHaveLength(1);
    expect(inputs.brokerRows).toHaveLength(1);
    expect(inputs.prefill).toEqual({ personalInfo: { pan: 'ABCPE1234F' } });
  });
});

describe('a full manual answer set', () => {
  it('compiles to a return that passes L2 on both sides', async () => {
    const result = await compilePipeline(buildManualInputs(answers(), TODAY), ALL_PLUGINS);

    expect(result.forms.old.runs.L2.errors).toEqual([]);
    expect(result.forms.new.runs.L2.errors).toEqual([]);
    expect(result.forms.old.runs.L2.pass).toBe(true);
    expect(result.forms.new.runs.L2.pass).toBe(true);
  });
});
