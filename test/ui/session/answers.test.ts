import { describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { buildManualInputs, clearCurrentYearTenIea, trimHouseRows, type ManualAnswers, type ShareSaleAnswer } from '../../../src/ui/session/answers';
import { lookupSecurity } from '../../../src/ui/session/securities';
import { withoutSeededPapers } from '../../../src/ui/session/documents';
import type { BrokerRow, Form16Summary } from '../../../src/modules/types';

const certificate = (inputs: ReturnType<typeof buildManualInputs>): Form16Summary =>
  inputs.manualCertificate as Form16Summary;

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

  it('maps the current-year 10-IEA facts only beside an earlier-year N', () => {
    expect(buildManualInputs(answers({
      tenIea: 'N',
      tenIeaCurrAY: 'Y',
      tenIeaCurrAck: '123456789012345',
      tenIeaCurrDate: '2026-07-10',
    }), TODAY).regimeAnswer).toEqual({
      form10IeaEarlierAYOldRegime: 'N',
      form10IeaCurrAYOldRegime: 'Y',
      form10IeaCurrAckNumber: '123456789012345',
      form10IeaCurrDate: '2026-07-10',
    });
    expect(buildManualInputs(answers({
      tenIea: 'Y',
      tenIeaCurrAY: 'Y',
      tenIeaCurrAck: '123456789012345',
      tenIeaCurrDate: '2026-07-10',
    }), TODAY).regimeAnswer).toEqual({
      form10IeaEarlierAYOldRegime: 'Y',
    });
  });

  it('drops the current-year 10-IEA answers when the earlier-year answer leaves No', () => {
    const filled: ManualAnswers = {
      ...answers({ tenIea: 'N', tenIeaCurrAY: 'Y', tenIeaCurrAck: '123456789012345', tenIeaCurrDate: '2026-07-10' }),
    };
    expect(clearCurrentYearTenIea(filled)).toBe(filled);
    for (const tenIea of ['Y', 'NA'] as const) {
      const cleared = clearCurrentYearTenIea({ ...filled, tenIea });
      expect(cleared.tenIea).toBe(tenIea);
      expect(cleared.tenIeaCurrAY).toBeUndefined();
      expect(cleared.tenIeaCurrAck).toBeUndefined();
      expect(cleared.tenIeaCurrDate).toBeUndefined();
    }
    const bare = answers({ tenIea: 'Y' });
    expect(clearCurrentYearTenIea(bare)).toBe(bare);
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

  it('builds one certificate per employer row and keeps the old flat salary as one row', () => {
    const two = buildManualInputs(
      {
        ...answers(),
        salaryRows: [
          { employerName: 'A', grossSalary: 100, tds: 0 },
          { employerName: 'B', grossSalary: 200, tds: 0 },
        ],
      },
      TODAY,
    );
    expect(Array.isArray(two.manualCertificate)).toBe(true);
    expect(two.manualCertificate).toHaveLength(2);

    const flat = buildManualInputs(answers(), TODAY);
    expect(Array.isArray(flat.manualCertificate)).toBe(false);
    expect(flat.manualCertificate).toMatchObject({ employerName: 'Acme Systems Pvt Ltd' });
  });

  it('puts one HRA exemption on the first certificate only', () => {
    const inputs = buildManualInputs(
      {
        ...answers(),
        salaryRows: [
          { employerName: 'A', grossSalary: 100_000_000, tds: 0 },
          { employerName: 'B', grossSalary: 20_000_000, tds: 0 },
        ],
        hraReceived: 'yes',
        hraActual: 2_400_000,
        hraRent: 2_400_000,
        hraPlace: '2',
        basicPlusDa: 6_000_000,
      },
      TODAY,
    );
    const certificates = inputs.manualCertificate as Form16Summary[];
    expect(certificates[0].exemptTotal).toBe(1_800_000);
    expect(certificates[0].section10Items).toContainEqual({ code: '10(13A)', amount: 1_800_000 });
    expect(certificates[1].exemptTotal).toBe(0);
    expect(certificates[1].section10Items).toBeUndefined();
  });

  it('refuses positive employer TDS without a TAN and keeps a zero answer', async () => {
    expect(() => buildManualInputs(answers({ tds: 100 }), TODAY)).toThrow(/TAN/);
    const zero = buildManualInputs(answers({ tds: 0 }), TODAY);
    expect(certificate(zero).tds).toBe(0);
    const result = await compilePipeline(zero, ALL_PLUGINS);
    expect(result.warnings.join(' ')).not.toMatch(/TDS unavailable|TAN missing/i);
  });

  it('carries TDS, HRA and the extra salary deductions into the certificate', () => {
    const inputs = buildManualInputs(
      answers({
        tds: 5_000_000,
        employerTan: 'DELH12345A',
        professionalTax: 200_000,
        basicSalary: 6_000_000,
        entertainmentAllowance: 100_000,
        employerNps: 1_000_000,
        basicPlusDa: 6_000_000,
        natureOfEmployment: 'CGOV',
        hraReceived: 'yes',
        hraActual: 2_400_000,
        hraRent: 2_400_000,
        hraPlace: '2',
        hraCommission: 100_000,
      }),
      TODAY,
    );

    expect(inputs.manualCertificate).toMatchObject({
      employerTan: 'DELH12345A',
      tds: 5_000_000,
      professionalTax: 200_000,
      basicSalary: 6_000_000,
      entertainmentAllowance: 100_000,
      employerNps: 1_000_000,
      exemptTotal: 1_790_000,
    });
    expect(inputs.hra).toEqual({
      placeOfwork: '2',
      actualHra: 2_400_000,
      rentPaid: 2_400_000,
      basic: 6_000_000,
      da: 0,
      commission: 100_000,
    });
    expect(inputs.manual?.employerNpsGovernment).toBe(true);
    expect(inputs.manual?.employerNps).toBeUndefined();
    expect(certificate(inputs).section10Items).toContainEqual({
      code: '10(13A)',
      amount: 1_790_000,
    });
  });

  it('carries NPS with the basic-plus-DA the engine caps against', () => {
    const inputs = buildManualInputs(answers({ nps: 5000000, basicPlusDa: 60000000 }), TODAY);
    expect(inputs.manual?.deductionsOld).toMatchObject({ '80ccd_1': 5000000 });
    expect(inputs.manual?.basicPlusDa).toBe(60000000);
  });

  it('sets employer NPS government from the rows, or leaves it unknown when a nature is missing', () => {
    const government = buildManualInputs(
      answers({
        basicPlusDa: 100,
        salaryRows: [
          { employerName: 'A', grossSalary: 100, tds: 0, employerNps: 100, natureOfEmployment: 'CGOV' },
        ],
      }),
      TODAY,
    );
    expect(government.manual?.employerNpsGovernment).toBe(true);

    const priv = buildManualInputs(
      answers({
        basicPlusDa: 100,
        salaryRows: [
          { employerName: 'A', grossSalary: 100, tds: 0, employerNps: 100, natureOfEmployment: 'PE' },
        ],
      }),
      TODAY,
    );
    expect(priv.manual?.employerNpsGovernment).toBe(false);

    const unknown = buildManualInputs(
      answers({
        basicPlusDa: 100,
        salaryRows: [
          { employerName: 'A', grossSalary: 100, tds: 0, employerNps: 100 },
        ],
      }),
      TODAY,
    );
    expect(unknown.manual?.employerNpsGovernment).toBeUndefined();
  });

  it('maps several challans and refuses a partial one', () => {
    const two = buildManualInputs(
      {
        ...answers(),
        advanceRows: [
          { amount: 100_000, bsrCode: '0012345', serial: '11111', date: '2026-03-31' },
          { amount: 200_000, bsrCode: '0012345', serial: '22222', date: '2026-03-31' },
        ],
      },
      TODAY,
    );
    expect(two.taxPayments?.rows).toHaveLength(2);
    expect(() =>
      buildManualInputs({ ...answers(), advanceRows: [{ amount: 100 }] }, TODAY),
    ).toThrow(/Advance tax payment/);
  });

  it('maps a typed challan with the three fields the writer needs', () => {
    const inputs = buildManualInputs(
      answers({
        advanceTax: 1000000,
        advanceTaxBsr: '0012345',
        advanceTaxSerial: '12345',
        advanceTaxDate: '2026-03-31',
        selfAssessmentTax: 50000,
        selfAssessmentTaxBsr: '0012345',
        selfAssessmentTaxSerial: '54321',
        selfAssessmentTaxDate: '2026-07-01',
        tdsRows: [{
          deductorName: 'HDFC Bank',
          deductorTan: 'MUMA12345B',
          section: '94A',
          grossAmount: 2_000_000,
          tdsAmount: 200_000,
          year: '2025-26',
        }],
        tcsRows: [{
          collectorName: 'ABC Ltd',
          collectorTan: 'MUMA12345C',
          grossAmount: 2_000_000,
          tcsAmount: 30_000,
          year: '2025-26',
        }],
      }),
      TODAY,
    );

    expect(inputs.taxPayments?.rows).toEqual([
      {
        kind: 'advance',
        date: '2026-03-31',
        amount: 1000000,
        bsrCode: '0012345',
        serial: '12345',
        source: 'manual',
      },
      {
        kind: 'selfAssessment',
        date: '2026-07-01',
        amount: 50000,
        bsrCode: '0012345',
        serial: '54321',
        source: 'manual',
      },
    ]);
    expect(inputs.tdsTcs?.rows).toEqual([
      {
        kind: 'tds',
        head: 'other',
        deductorTan: 'MUMA12345B',
        deductorName: 'HDFC Bank',
        grossAmount: 2_000_000,
        amount: 200_000,
        tdsSection: '94A',
        deductedYear: '2025',
        source: 'manual',
      },
      {
        kind: 'tcs',
        head: 'other',
        deductorTan: 'MUMA12345C',
        deductorName: 'ABC Ltd',
        grossAmount: 2_000_000,
        amount: 30_000,
        collectedYear: '2025',
        source: 'manual',
      },
    ]);
  });

  it('refuses an old bare TDS amount by name', () => {
    expect(() => buildManualInputs(answers({ otherTds: 200000 }), TODAY)).toThrow(
      /needs the deductor.*TAN.*section.*gross.*year/i,
    );
  });

  it('refuses an old bare TCS amount by name', () => {
    expect(() => buildManualInputs(answers({ tcs: 30000 }), TODAY)).toThrow(
      /needs the collector.*TAN.*gross.*year/i,
    );
  });

  it('refuses a TDS row that is missing one of the writer fields', () => {
    expect(() => buildManualInputs(
      answers({
        tdsRows: [{
          deductorName: 'HDFC Bank',
          deductorTan: 'MUMA12345B',
          section: '94A',
          tdsAmount: 200_000,
          year: '2025-26',
        }],
      }),
      TODAY,
    )).toThrow(/TDS entry 1.*gross amount/i);
  });

  it('refuses a TCS row that is missing one of the writer fields', () => {
    expect(() => buildManualInputs(
      answers({
        tcsRows: [{
          collectorName: 'ABC Ltd',
          collectorTan: 'MUMA12345C',
          tcsAmount: 30_000,
          year: '2025-26',
        }],
      }),
      TODAY,
    )).toThrow(/TCS entry 1.*gross amount/i);
  });

  it('refuses a typed payment without its challan fields', () => {
    expect(() => buildManualInputs(answers({ advanceTax: 1000 }), TODAY)).toThrow(/BSR code/i);
  });

  it('maps the savings boxes to the keys the caps live on', () => {
    const inputs = buildManualInputs(
      answers({
        savings80C: 18000000,
        savings80Ccd1b: 5000000,
        savingsInterest: 1000000,
      }),
      TODAY,
    );

    expect(inputs.manual?.deductionsOld).toEqual({
      '80c': 18000000,
      '80ccd_1b': 5000000,
      '80tta_ttb': 1000000,
    });
  });

  it('composes 80C rows from read receipts that print a number', () => {
    const inputs = buildManualInputs(answers({ savings80C: 5000000 }), TODAY, {
      deductions: [{
        name: 'lic.pdf',
        proofs: [{ section: '80C', amount: 5000000, identificationNo: 'LIC-77', warnings: [], page: 1 }],
        warnings: [],
      }],
    });

    expect(inputs.deductionsDetail?.section80C).toEqual([{ identificationNo: 'LIC-77', amount: 5000000 }]);
  });

  it('keeps read deduction proofs through the seeded-papers strip, so rows compose at compile', () => {
    const documents = {
      form16: [{ name: 'form16.pdf', figures: 1, summary: { employerName: 'Acme' } }],
      deductions: [{
        name: 'lic.pdf',
        proofs: [{ section: '80C', amount: 5000000, identificationNo: 'LIC-77', warnings: [], page: 1 }],
        warnings: [],
      }],
    };
    const inputs = buildManualInputs(
      answers({ savings80C: 5000000 }),
      TODAY,
      withoutSeededPapers(documents),
    );

    expect(inputs.form16).toBeUndefined();
    expect(inputs.deductionsDetail?.section80C).toEqual([{ identificationNo: 'LIC-77', amount: 5000000 }]);
  });

  it('composes no insurer row when both tiers are answered, because the paper names no tier', () => {
    const inputs = buildManualInputs(
      answers({ savings80D: 2000000, savings80DParents: 1000000 }),
      TODAY,
      {
        deductions: [{
          name: 'health.pdf',
          proofs: [{
            section: '80D', amount: 2000000, insurerName: 'Star Health', policyNo: 'P-5', warnings: [], page: 1,
          }],
          warnings: [],
        }],
      },
    );

    expect(inputs.deductionsDetail?.section80D?.insurers).toBeUndefined();
  });

  it('composes no 80C row from a receipt that prints no number', () => {
    const inputs = buildManualInputs(answers({ savings80C: 5000000 }), TODAY, {
      deductions: [{
        name: 'lic.pdf',
        proofs: [{ section: '80C', amount: 5000000, warnings: [], page: 1 }],
        warnings: [],
      }],
    });

    expect(inputs.deductionsDetail?.section80C).toBeUndefined();
  });

  it('composes 80D insurer rows onto the tier the answers name', () => {
    const inputs = buildManualInputs(
      answers({ savings80D: 2000000, savings80DSenior: 'N' }),
      TODAY,
      {
        deductions: [{
          name: 'health.pdf',
          proofs: [{
            section: '80D', amount: 2000000, insurerName: 'Star Health', policyNo: 'P-5', warnings: [], page: 1,
          }],
          warnings: [],
        }],
      },
    );

    expect(inputs.deductionsDetail?.section80D?.insurers).toEqual([
      { tier: 'selfFamily', senior: false, insurerName: 'Star Health', policyNo: 'P-5', amount: 2000000 },
    ]);
  });

  // P2.1-FIX-01: the engine sees the eligible amount, not the raw answer — the
  // form writer caps the same claim by age, and the raw figure breaks the totals tie.
  it('caps a non-senior savings-interest claim at the 80TTA limit', () => {
    const inputs = buildManualInputs(
      answers({ dob: '1988-02-14', savingsInterest: 1_200_000 }),
      TODAY,
    );
    expect(inputs.manual?.deductionsOld?.['80tta_ttb']).toBe(1_000_000);
  });

  it('caps at the 80TTB limit by the engine age band, not the filing date', () => {
    const claim = { savingsInterest: 6_000_000 };
    // 60 exactly on the previous-year end (2026-03-31): the ₹50,000 80TTB cap.
    expect(
      buildManualInputs(answers({ dob: '1966-03-31', ...claim }), TODAY)
        .manual?.deductionsOld?.['80tta_ttb'],
    ).toBe(5_000_000);
    // Turns 60 the day after the year ends: 59 for AY 2026-27, so ₹10,000 —
    // even though the filing date 2026-07-01 would call this person 60.
    expect(
      buildManualInputs(answers({ dob: '1966-04-01', ...claim }), TODAY)
        .manual?.deductionsOld?.['80tta_ttb'],
    ).toBe(1_000_000);
  });

  it('maps the property count and pins today', () => {
    const inputs = buildManualInputs(answers({ houseProperties: 2 }), TODAY);
    expect(inputs.hpCount).toBe(2);
    expect(inputs.today).toBe(TODAY);
  });

  it('drops the houses and references beyond the About count', () => {
    const trimmed = trimHouseRows(
      answers({
        house: [{ addrDetail: 'One' }, { addrDetail: 'Two' }],
        houseCoOwners: [
          { property: 1, name: 'One owner', share: 50 },
          { property: 2, name: 'Two owner', share: 50 },
        ],
        houseLoans: [
          { property: 1, lenderName: 'One lender', interest: 1000 },
          { property: 2, lenderName: 'Two lender', interest: 2000 },
        ],
      }),
      1,
    );

    expect(trimmed.house).toEqual([{ addrDetail: 'One' }]);
    expect(trimmed.houseCoOwners).toEqual([{ property: 1, name: 'One owner', share: 50 }]);
    expect(trimmed.houseLoans).toEqual([{ property: 1, lenderName: 'One lender', interest: 1000 }]);
    expect(trimHouseRows(answers({ house: [{}, {}, {}, {}] }), 3).house).toHaveLength(3);
  });

  it('uses the Indian calendar day when no date is given', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-08-01T00:30:00+05:30'));
      expect(buildManualInputs(answers(), undefined).today).toBe('2026-08-01');
    } finally {
      vi.useRealTimers();
    }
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
  it('caps 80C at ₹1,50,000 in the old regime', async () => {
    const result = await compilePipeline(
      buildManualInputs(answers({ savings80C: 18000000 }), TODAY, {
        deductions: [{
          name: 'elss.pdf',
          proofs: [{ section: '80C', amount: 18000000, identificationNo: 'ELSS-9', warnings: [], page: 1 }],
          warnings: [],
        }],
      }),
      ALL_PLUGINS,
    );

    const root = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    // The claim stays as typed; the allowed block carries the cap. The rows tie to the raw claim.
    expect(root.ITR1_IncomeDeductions.UsrDeductUndChapVIA.Section80C).toBe(180_000);
    expect(root.ITR1_IncomeDeductions.DeductUndChapVIA.Section80C).toBe(150_000);
    expect(root.Schedule80C.Schedule80CDtls).toEqual([{ IdentificationNo: 'ELSS-9', Amount: 180_000 }]);
    expect(root.Schedule80C.TotalAmt).toBe(180_000);
  });

  // P1.1-01: the 80TTA/80TTB claim maps to the old return only; the new return
  // keeps the schema-correct zero. The explanation lives in the UI (field help
  // and the review note), never in a changed figure.
  it('keeps an 80TTA claim out of the new return, at zero, not counted', async () => {
    const result = await compilePipeline(
      buildManualInputs(answers({ savingsInterest: 800_000 }), TODAY),
      ALL_PLUGINS,
    );

    const oldRoot = (result.forms.old.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    const newRoot = (result.forms.new.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;
    expect(oldRoot.ITR1_IncomeDeductions.DeductUndChapVIA.Section80TTA).toBe(8_000);
    expect(newRoot.ITR1_IncomeDeductions.UsrDeductUndChapVIA.Section80TTA).toBe(0);
    expect(newRoot.ITR1_IncomeDeductions.DeductUndChapVIA.Section80TTA).toBe(0);
  });

  it('compiles to a return that passes L2 on both sides', async () => {
    const result = await compilePipeline(buildManualInputs(answers(), TODAY), ALL_PLUGINS);

    expect(result.forms.old.runs.L2.errors).toEqual([]);
    expect(result.forms.new.runs.L2.errors).toEqual([]);
    expect(result.forms.old.runs.L2.pass).toBe(true);
    expect(result.forms.new.runs.L2.pass).toBe(true);
  });

  it('writes 80DDB to both the tax claim and the schedule', async () => {
    const inputs = buildManualInputs(
      answers({
        savings80DdbUserType: '1',
        savings80DdbDisease: 'h',
        savings80DdbAmount: 4_000_000,
      }),
      TODAY,
    );

    expect(inputs.deductionsDetail?.section80DDB).toEqual({
      usrType: '1',
      disease: 'h',
      amount: 4_000_000,
    });
    const before = await compilePipeline(buildManualInputs(answers(), TODAY), ALL_PLUGINS);
    const after = await compilePipeline(
      buildManualInputs(
        answers({
          savings80DdbUserType: '1',
          savings80DdbDisease: 'h',
          savings80DdbAmount: 4_000_000,
        }),
        TODAY,
      ),
      ALL_PLUGINS,
    );
    expect(after.forms.old.totals.total).toBeLessThan(before.forms.old.totals.total);
  });

  it('refuses an 80DDB amount with no patient or disease', () => {
    expect(() =>
      buildManualInputs(answers({ savings80DdbAmount: 4_000_000 }), TODAY),
    ).toThrow(/80DDB/);
  });

  // P2.1-FIX-01 regression: the complete first-run saved answers must compile on
  // both regimes with the 80TTA claim capped before the engine. Before the fix
  // this failed with: "ITR-2.TotalIncome: s.288A-rounded 209650000 paise does
  // not tie to the engine's 209450000 paise." The answers are inlined because
  // the saved-answer file lives under status/, which git does not track; the
  // commit must be green on a fresh clone.
  it('compiles the saved P2.1 answers on both ITR-2 sides with New recommended', async () => {
    // The complete first-run answers of status/audit-e2e/P2.1
    // (itrbridge-answers-refused.json), verbatim.
    const savedAnswers: ManualAnswers = {
      houseProperties: 0,
      pan: 'EFGPS7890K',
      revised: 'no',
      firstName: 'Karan',
      lastName: 'Singh',
      dob: '1988-02-14',
      fatherName: 'Jasbir Singh',
      email: 'karan.singh@example.com',
      mobile: '9876543214',
      residenceNo: '9 Palm Grove',
      localityOrArea: 'Indiranagar',
      cityOrTownOrDistrict: 'Bengaluru',
      state: 'Karnataka',
      pinCode: '560038',
      bankRows: [{
        accountType: 'SB',
        bankName: 'HDFC BANK',
        accountNumber: '12345678901',
        accountConfirmed: true,
        ifsc: 'HDFC0000001',
      }],
      capacity: 'S',
      place: 'Bengaluru',
      salaryRows: [{
        employerName: 'Nimbus Tech Pvt Ltd',
        grossSalary: 200_000_000,
        tds: 20_000_000,
        employerTan: 'MUMA12345B',
        salary17_1: 200_000_000,
        basicSalary: 100_000_000,
        perquisites17_2: 0,
        profits17_3: 0,
        exemptions: 0,
        retirementExemptions: 0,
        professionalTax: 250_000,
        entertainmentAllowance: 0,
        employerNps: 0,
        employerAddress: 'Nimbus House',
        employerCity: 'Bengaluru',
        employerState: 'Karnataka',
        natureOfEmployment: 'OTH',
      }],
      hraReceived: 'no',
      basicPlusDa: 100_000_000,
      otherRows: [{ kind: 'savings', amount: 1_200_000 }],
      shareSales: [
        {
          name: 'Infosys Limited',
          qty: '100',
          buyValue: 10_000_000,
          sellValue: 15_000_000,
          charges: 100_000,
          buyDate: '2025-10-01',
          sellDate: '2026-02-01',
        },
        {
          name: 'Reliance Industries Limited',
          qty: '100',
          buyValue: 20_000_000,
          sellValue: 30_000_000,
          charges: 200_000,
          buyDate: '2023-05-01',
          sellDate: '2026-02-01',
        },
      ],
      savingsHasInvestments: 'no',
      savingsHasInterest: 'yes',
      savingsInterest: 1_200_000,
      savingsHas80D: 'no',
      savingsHas80DDB: 'no',
      savingsHas80E: 'no',
      savingsHasDisability: 'no',
      savingsHasDonations: 'no',
    };
    const inputs = buildManualInputs(savedAnswers, '2026-07-15');
    const result = await compilePipeline(inputs, ALL_PLUGINS);

    expect(result.forms.old.form).toBe('ITR-2');
    expect(result.forms.new.form).toBe('ITR-2');
    expect(result.forms.old.runs.L1.pass).toBe(true);
    expect(result.forms.old.runs.L2.pass).toBe(true);
    expect(result.forms.old.runs.L3.pass).toBe(true);
    expect(result.forms.new.runs.L1.pass).toBe(true);
    expect(result.forms.new.runs.L2.pass).toBe(true);
    expect(result.forms.new.runs.L3.pass).toBe(true);
    expect(result.forms.old.totals.taxableTotal).toBe(209_650_000);
    expect(result.forms.new.totals.taxableTotal).toBe(208_400_000);
    expect(result.recommended.regime).toBe('new');
  });
});

const brokerShare: BrokerRow = {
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

const manualShare: ShareSaleAnswer = {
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
};

describe('a seeded broker share', () => {
  it('finds a security by symbol and by ISIN', () => {
    expect(lookupSecurity('INFY')?.isin).toBe('INE009A01021');
    expect(lookupSecurity('ine009a01021')?.symbol).toBe('INFY');
  });

  it('compiles to the same broker row as the papers path', () => {
    const fromManual = buildManualInputs(answers({ shareSales: [manualShare] }), TODAY);
    const fromBroker = buildManualInputs(answers(), TODAY, {
      broker: [{ name: 'broker.xlsx', rows: [brokerShare], charges: [], warnings: [] }],
    });

    expect(fromManual.brokerRows).toEqual(fromBroker.brokerRows);
    expect(fromManual.brokerRows?.[0]).toMatchObject({
      symbol: 'INFY',
      segment: 'EQ_DELIVERY',
      isin: 'INE009A01021',
      taxes: '100.00',
      stt: '50.00',
      fmv31Jan2018: '1500.0000',
    });
  });

  it('keeps an OTHER row’s segment and asset class', () => {
    const inputs = buildManualInputs(
      answers({
        shareSales: [
          {
            ...manualShare,
            name: 'Unlisted Co',
            isin: 'INE000A01001',
            segment: 'OTHER',
            assetClass: 'UNLISTED_SHARES',
          },
        ],
      }),
      TODAY,
    );

    expect(inputs.brokerRows?.[0]).toMatchObject({
      symbol: 'Unlisted Co',
      segment: 'OTHER',
      assetClass: 'UNLISTED_SHARES',
    });
  });

  it('keeps taxes without an STT split loud, never silently deducted', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        answers({ shareSales: [{ ...manualShare, stt: undefined, taxes: 10_000 }] }),
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.warnings.join(' ')).toMatch(/STT/i);
  });
});

describe('other income kinds', () => {
  it('maps each kind to its nature and scalar', () => {
    const inputs = buildManualInputs(
      answers({
        otherRows: [
          { kind: 'savings', amount: 500_000 },
          { kind: 'fd', amount: 1_500_000 },
          { kind: 'dividend', amount: 800_000 },
          { kind: 'familyPension', amount: 2_000_000 },
          { kind: 'taxRefund', amount: 100_000 },
          { kind: 'other', amount: 300_000 },
        ],
      }),
      TODAY,
    );

    expect(inputs.manual).toMatchObject({
      otherIncome: 2_400_000,
      dividend: 800_000,
      familyPension: 2_000_000,
    });
    expect(inputs.otherSources?.rows).toEqual([
      { nature: 'SAV', amount: 500_000, source: 'manual' },
      { nature: 'IFD', amount: 1_500_000, source: 'manual' },
      { nature: 'DIV', amount: 800_000, source: 'manual' },
      { nature: 'FAP', amount: 2_000_000, source: 'manual' },
      { nature: 'TAX', amount: 100_000, source: 'manual' },
      { nature: 'OTH', amount: 300_000, source: 'manual' },
    ]);
  });

  it('reads the old two boxes as rows when no kinds were asked', () => {
    const inputs = buildManualInputs(
      answers({ otherIncome: 1_700_000, dividend: 800_000 }),
      TODAY,
    );

    expect(inputs.manual).toMatchObject({ otherIncome: 1_700_000, dividend: 800_000 });
    expect(inputs.otherSources?.rows).toEqual([
      { nature: 'OTH', amount: 1_700_000, source: 'manual' },
      { nature: 'DIV', amount: 800_000, source: 'manual' },
    ]);
  });

  it('carries the dividend receipt date through to the schedule rows', () => {
    const inputs = buildManualInputs(
      answers({
        otherRows: [
          { kind: 'dividend', amount: 800_000, receivedOn: '2025-05-10' },
          { kind: 'savings', amount: 500_000 },
        ],
      }),
      TODAY,
    );

    expect(inputs.otherSources?.rows).toEqual([
      { nature: 'DIV', amount: 800_000, source: 'manual', receivedOn: '2025-05-10' },
      { nature: 'SAV', amount: 500_000, source: 'manual' },
    ]);
  });
});
