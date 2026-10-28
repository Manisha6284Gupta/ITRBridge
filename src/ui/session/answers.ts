import type { PipelineInputs } from '../../core/orchestrator';
import type { Form16Summary } from '../../modules/types';

/**
 * What the user typed. Money is integer paise; nothing here is inferred, and an unanswered
 * field stays absent rather than defaulting to zero.
 */
export interface ManualAnswers {
  pan?: string;
  firstName?: string;
  lastName?: string;
  dob?: string;
  /** D45: the declaration is typed by the user, never mirrored from the PAN block. */
  fatherName?: string;
  capacity?: 'S' | 'R' | 'K' | 'A' | 'P';
  place?: string;
  tenIea?: 'Y' | 'N' | 'NA';
  employerName?: string;
  grossSalary?: number;
  /** Section-10 total from the certificate; the retirement part is typed, the rest is allowance. */
  exemptions?: number;
  retirementExemptions?: number;
  otherIncome?: number;
  dividend?: number;
  nps?: number;
  basicPlusDa?: number;
  advanceTax?: number;
  selfAssessmentTax?: number;
  otherTds?: number;
  houseProperties?: number;
}

const FILING_FY = '2025-26';

function positive(value: number | undefined): number | undefined {
  return value === undefined ? undefined : value;
}

/**
 * Answers → pipeline inputs. The manual path is a first-class filing route, so it carries the
 * same facts a document would: identity, a hand-typed certificate, deduction facts with their
 * base, credit rows and the declaration the schema demands.
 */
export function buildManualInputs(
  answers: ManualAnswers,
  today: string = new Date().toISOString().slice(0, 10),
): PipelineInputs {
  const inputs: PipelineInputs = { today };

  const identity: NonNullable<PipelineInputs['manualIdentity']> = {};
  if (answers.pan !== undefined) identity.pan = answers.pan;
  if (answers.dob !== undefined) identity.dob = answers.dob;
  if (answers.firstName !== undefined && answers.lastName !== undefined) {
    identity.name = { first: answers.firstName, last: answers.lastName };
  }
  if (Object.keys(identity).length > 0) inputs.manualIdentity = identity;

  if (answers.fatherName !== undefined && answers.capacity !== undefined && answers.place !== undefined) {
    inputs.verification = {
      fatherName: answers.fatherName,
      capacity: answers.capacity,
      place: answers.place,
    };
  }

  if (answers.tenIea !== undefined) {
    inputs.regimeAnswer = { form10IeaEarlierAYOldRegime: answers.tenIea };
  }

  if (answers.employerName !== undefined && answers.grossSalary !== undefined && answers.pan !== undefined) {
    const exemptTotal = answers.exemptions ?? 0;
    const exemptRetirement = answers.retirementExemptions ?? 0;
    if (exemptRetirement > exemptTotal) {
      throw new Error('Retirement exemptions cannot exceed the section-10 total.');
    }
    const certificate: Form16Summary = {
      employerName: answers.employerName,
      pan: answers.pan,
      fy: FILING_FY,
      grossSalary: answers.grossSalary,
      // The split decides old-regime deductibility, so the retirement part is the user's answer
      // and the remainder is allowance — never all one bucket.
      exemptTotal,
      exemptRetirement,
      exemptAllowances: exemptTotal - exemptRetirement,
      stdDedCalculated: 0,
      deductionsOld: {},
      salaryByQuarter: [],
      warnings: [],
    };
    inputs.manualCertificate = certificate;
  }

  const manual: NonNullable<PipelineInputs['manual']> = {};
  const otherIncome = positive(answers.otherIncome);
  const dividend = positive(answers.dividend);
  if (otherIncome !== undefined) manual.otherIncome = otherIncome;
  if (dividend !== undefined) manual.dividend = dividend;
  const nps = positive(answers.nps);
  const basicPlusDa = positive(answers.basicPlusDa);
  if (nps !== undefined) {
    if (basicPlusDa === undefined) {
      // The engine caps 80CCD(1) at a share of basic+DA; without the base it refuses loudly.
      throw new Error('NPS answered without basicPlusDa: the engine needs the base to cap it.');
    }
    manual.deductionsOld = { '80ccd_1': nps };
    manual.basicPlusDa = basicPlusDa;
  }

  if (Object.keys(manual).length > 0) inputs.manual = manual;

  const payments: NonNullable<NonNullable<PipelineInputs['taxPayments']>['rows']> = [];
  if (answers.advanceTax !== undefined) {
    payments.push({ kind: 'advance', date: today, amount: answers.advanceTax, source: 'manual' });
  }
  if (answers.selfAssessmentTax !== undefined) {
    payments.push({
      kind: 'selfAssessment',
      date: today,
      amount: answers.selfAssessmentTax,
      source: 'manual',
    });
  }
  if (payments.length > 0) inputs.taxPayments = { rows: payments };

  if (answers.otherTds !== undefined) {
    inputs.tdsTcs = {
      rows: [{ kind: 'tds', head: 'other', amount: answers.otherTds, source: 'manual' }],
    };
  }

  if (answers.houseProperties !== undefined) inputs.hpCount = answers.houseProperties;

  return inputs;
}
