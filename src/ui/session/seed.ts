import type { Form16Summary } from '../../modules/types';
import { formatRupees } from '../components/MoneyFig/format';
import { copy } from './copy';
import {
  FILING_FY,
  salaryRowsFromFlat,
  type ManualAnswers,
  type SalaryRowAnswer,
} from './answers';
import type { DocumentSlots } from './record';
import { stateName } from './states';
import type { AnswerProposal, AnswerSource } from './store';

export interface SeedResult {
  answers: ManualAnswers;
  sources: Record<string, AnswerSource>;
  proposals: AnswerProposal[];
  /** Paper values that have no field yet; shown on the receipt, never dropped. */
  warnings: string[];
}

function blank(value: unknown): boolean {
  return (
    value === undefined
    || value === null
    || (typeof value === 'string' && value.trim() === '')
    || (Array.isArray(value) && value.length === 0)
  );
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** A no-home deduction, by the plain name a person reads. */
const NO_FIELD_DEDUCTION: Record<string, string> = {
  '80ddb': '80DDB medical treatment',
  '80ee': '80EE home-loan interest',
  '80eea': '80EEA home-loan interest',
  '80eeb': '80EEB electric-vehicle loan interest',
  '80g': '80G donations',
  '80gga': '80GGA research donations',
  '80ggc': '80GGC political donations',
  other: 'another Chapter VI-A deduction',
};

/**
 * A Form 16 seeds the visible answers. It fills only empty fields; a field the person has already
 * answered becomes a proposal, and a PAN mismatch is a refusal. It does not write anything to the
 * session; the caller decides when to save the result.
 */
export function seedFromForm16(documents: DocumentSlots, answers: ManualAnswers): SeedResult {
  const next: ManualAnswers = { ...answers };
  const sources: Record<string, AnswerSource> = {};
  const proposals: AnswerProposal[] = [];
  const warnings: string[] = [];
  const slots = documents.form16 ?? [];
  if (slots.length === 0) return { answers: next, sources, proposals, warnings };

  const summaries = slots.map((slot) => slot.summary as Form16Summary);
  for (const summary of summaries) {
    if (summary.fy !== FILING_FY) {
      throw new Error(`Form 16 belongs to ${summary.fy}; this return is ${FILING_FY}.`);
    }
  }

  const firstPan = summaries[0].pan;
  if (answers.pan !== undefined && answers.pan !== firstPan) {
    throw new Error(`The Form 16 carries PAN ${firstPan}; Your details has ${answers.pan}.`);
  }
  if (answers.pan === undefined && firstPan !== undefined) {
    next.pan = firstPan;
    sources.pan = 'form16';
  }

  const rows = [...salaryRowsFromFlat(answers)];
  summaries.forEach((summary, index) => {
    const row: SalaryRowAnswer = rows[index] === undefined ? {} : { ...rows[index] };
    const fields: Partial<SalaryRowAnswer> = {
      employerName: summary.employerName,
      employerTan: summary.employerTan,
      grossSalary: summary.grossSalary,
      tds: summary.tds,
      salary17_1: summary.salary17_1,
      basicSalary: summary.basicSalary,
      perquisites17_2: summary.perquisites17_2,
      profits17_3: summary.profits17_3,
      exemptions: summary.exemptTotal,
      retirementExemptions: summary.exemptRetirement,
      professionalTax: summary.professionalTax,
      entertainmentAllowance: summary.entertainmentAllowance,
      employerNps: summary.employerNps,
      employerAddress: summary.employerAddress?.addrDetail,
      employerCity: summary.employerAddress?.cityOrTownOrDistrict,
      employerState:
        summary.employerAddress === undefined
          ? undefined
          : stateName(summary.employerAddress.stateCode),
      natureOfEmployment: summary.natureOfEmployment,
      section10Items: summary.section10Items,
    };
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      const path = `salaryRows.${index}.${key}`;
      const current = row[key as keyof SalaryRowAnswer];
      if (blank(current)) {
        (row as Record<string, unknown>)[key] = value;
        sources[path] = 'form16';
      } else if (!same(current, value)) {
        proposals.push({ path, value, source: 'form16' });
      }
    }
    rows[index] = row;
    if ((summary.employerNps ?? 0) > 0) {
      warnings.push(copy('seed.form16.employerNps'));
    }
  });
  if (rows.length > 0) next.salaryRows = rows;

  const setTop = (key: keyof ManualAnswers, value: unknown): void => {
    if (value === undefined) return;
    const current = next[key];
    if (blank(current)) {
      (next as Record<string, unknown>)[key] = value;
      sources[key] = 'form16';
    } else if (!same(current, value)) {
      proposals.push({ path: key, value, source: 'form16' });
    }
  };

  const deductions: Record<string, number> = {};
  for (const summary of summaries) {
    for (const [key, value] of Object.entries(summary.deductionsOld ?? {})) {
      if (value !== undefined) deductions[key] = (deductions[key] ?? 0) + value;
    }
  }
  setTop('savings80C', deductions['80c']);
  setTop('savings80Ccd1b', deductions['80ccd_1b']);
  setTop('savingsInterest', deductions['80tta_ttb']);
  setTop('nps', deductions['80ccd_1']);
  setTop('savings80D', deductions['80d']);
  setTop('savings80DD', deductions['80dd']);
  setTop('savings80U', deductions['80u']);
  setTop('savings80E', deductions['80e']);
  if ((deductions['80ccd_1'] ?? 0) > 0 && answers.basicPlusDa === undefined) {
    warnings.push(copy('seed.form16.personalNps'));
  }
  for (const [key, value] of Object.entries(deductions)) {
    if (value === undefined || value === 0) continue;
    if (
      key === '80c'
      || key === '80ccd_1'
      || key === '80ccd_1b'
      || key === '80tta_ttb'
      || key === '80d'
      || key === '80dd'
      || key === '80u'
      || key === '80e'
    ) {
      continue;
    }
    warnings.push(
      copy('seed.form16.noField', {
        what: NO_FIELD_DEDUCTION[key] ?? key,
        amount: formatRupees(value),
      }),
    );
  }

  return { answers: next, sources, proposals, warnings };
}
