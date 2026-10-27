// Task 14A: aggregate multiple Form 16 certificates. Employer rows stay
// separate (ScheduleS/TDS need one row each); only the heads are summed.
// Mixed years, duplicates and unreadable composition are loud, never silently
// averaged or dropped.
import type { Form16Summary } from '../modules/types';
import { assertMoney } from '../modules/money/money';
import { CAP_16II, RATE_16II_BP } from '../modules/engine/constants';
import { IncomeError } from './income';

const GOVERNMENT_EMPLOYERS = new Set(['CGOV', 'SGOV', 'PSU']);

export interface Form16Set {
  employers: Form16Summary[];
  fy: string;
  grossSalary: number;
  exemptTotal: number;
  exemptRetirement: number;
  exemptAllowances: number;
  professionalTax: number;
  employerNps: number;
  /** s.16(ii) claimed across certificates, paise. */
  entertainmentAllowance16iiClaimed: number;
  /** s.16(ii) allowed after the 5,000/20%-of-17(1) cap, paise. */
  entertainmentAllowance16ii: number;
  tds: number;
  salary17_1?: number;
  perquisites17_2?: number;
  profits17_3?: number;
  section10Items: Array<{ code: string; amount: number }>;
  deductionsOld: Form16Summary['deductionsOld'];
  warnings: string[];
}

const sumDefined = (summaries: Form16Summary[], pick: (entry: Form16Summary) => number | undefined): number =>
  summaries.reduce((sum, entry) => sum + (pick(entry) ?? 0), 0);

export function aggregateForm16(summaries: Form16Summary[]): Form16Set {
  if (summaries.length === 0) {
    throw new IncomeError('FORM16_UNUSABLE', 'Form 16 set: at least one certificate is required.');
  }
  const fy = summaries[0].fy;
  if (summaries.some((entry) => entry.fy !== fy)) {
    throw new IncomeError(
      'FORM16_UNUSABLE',
      `Form 16 set mixes financial years (${summaries.map((entry) => entry.fy).join(', ')}).`,
    );
  }

  const warnings: string[] = [];
  for (const entry of summaries) {
    const label = entry.employerName || 'employer';
    assertMoney(entry.grossSalary, `${label}.grossSalary`);
    assertMoney(entry.exemptTotal, `${label}.exemptTotal`);
    for (const key of ['exemptRetirement', 'exemptAllowances', 'professionalTax', 'employerNps', 'entertainmentAllowance', 'basicSalary', 'tds', 'salary17_1', 'perquisites17_2', 'profits17_3'] as const) {
      const value = entry[key];
      if (value !== undefined) assertMoney(value, `${label}.${key}`);
    }
    for (const item of entry.section10Items ?? []) assertMoney(item.amount, `${label}.section10.${item.code}`);
    for (const [key, value] of Object.entries(entry.deductionsOld)) {
      if (value !== undefined) assertMoney(value, `${label}.deductionsOld.${key}`);
    }
  }
  for (let i = 0; i < summaries.length; i += 1) {
    for (let j = i + 1; j < summaries.length; j += 1) {
      const a = summaries[i];
      const b = summaries[j];
      if (
        a.employerName === b.employerName
        && (a.employerTan ?? '') === (b.employerTan ?? '')
        && a.grossSalary === b.grossSalary
      ) {
        // A duplicate would double both the salary and the TDS credit.
        throw new IncomeError(
          'FORM16_UNUSABLE',
          `Duplicate Form 16 upload detected for ${a.employerName} - remove one certificate.`,
        );
      }
    }
  }

  const otherEmployer = summaries.reduce((sum, entry) => sum + (entry.otherEmployerSalary ?? 0), 0);
  if (otherEmployer > 0) {
    warnings.push(
      summaries.length === 1
        ? `Form 16 line 1(e) reports other-employer salary (${otherEmployer} paise) but only one certificate was supplied - add the missing Form 16(s).`
        : `Form 16 line 1(e) totals ${otherEmployer} paise across the uploaded certificates - confirm every employer is included.`,
    );
  }

  const optional = (key: 'salary17_1' | 'perquisites17_2' | 'profits17_3', label: string): number | undefined => {
    const missing = summaries.filter((entry) => entry[key] === undefined);
    if (missing.length > 0) {
      warnings.push(
        `Salary ${label} composition missing for ${missing.map((entry) => entry.employerName).join(', ')} - confirm the certificate(s).`,
      );
      return undefined;
    }
    return summaries.reduce((sum, entry) => sum + (entry[key] as number), 0);
  };

  const tdsMissing = summaries.filter((entry) => entry.tds === undefined);
  if (tdsMissing.length > 0) {
    warnings.push(
      `TDS is unavailable for ${tdsMissing.map((entry) => entry.employerName).join(', ')} - the TDS total is partial; confirm the certificate(s).`,
    );
  }
  const retirementMissing = summaries.filter((entry) => entry.exemptRetirement === undefined);
  if (retirementMissing.length > 0) {
    warnings.push(
      `Section 10 retirement exemptions are unavailable for ${retirementMissing.map((entry) => entry.employerName).join(', ')} - confirm the certificate(s).`,
    );
  }

  const section10Map = new Map<string, number>();
  for (const entry of summaries) {
    for (const item of entry.section10Items ?? []) {
      section10Map.set(item.code, (section10Map.get(item.code) ?? 0) + item.amount);
    }
  }

  const deductionsOld: Form16Summary['deductionsOld'] = {};
  for (const entry of summaries) {
    for (const [key, value] of Object.entries(entry.deductionsOld)) {
      if (value === undefined) continue;
      const bucket = key as keyof Form16Summary['deductionsOld'];
      deductionsOld[bucket] = (deductionsOld[bucket] ?? 0) + value;
    }
  }

  // s.16(ii): one employee-level cap across certificates, and only the
  // government/PSU employers' basic salary may form the 20% limb. The Act
  // measures salary exclusive of allowances/benefits/perquisites.
  let entertainmentClaimed = 0;
  let entertainmentEligibleClaim = 0;
  let entertainmentBase = 0;
  for (const entry of summaries) {
    const claim = entry.entertainmentAllowance ?? 0;
    if (claim === 0) continue;
    entertainmentClaimed += claim;
    const label = entry.employerName || 'employer';
    if (!entry.natureOfEmployment || !GOVERNMENT_EMPLOYERS.has(entry.natureOfEmployment)) {
      warnings.push(
        `${label}: s.16(ii) entertainment allowance (${claim} paise) is allowed only to CGOV/SGOV/PSU employees - not deducted.`,
      );
      continue;
    }
    const basic = entry.basicSalary;
    if (basic === undefined || basic <= 0) {
      warnings.push(
        `${label}: s.16(ii) entertainment allowance is claimed but basic salary is unreadable - not deducted; enter basic salary.`,
      );
      continue;
    }
    entertainmentEligibleClaim += claim;
    entertainmentBase += basic;
  }
  const entertainmentCap = Math.min(
    CAP_16II,
    Math.round((entertainmentBase * RATE_16II_BP) / 10_000),
  );
  const entertainmentAllowed = Math.min(entertainmentEligibleClaim, entertainmentCap);
  if (entertainmentEligibleClaim > entertainmentCap) {
    warnings.push(
      `s.16(ii) entertainment allowance capped at ${entertainmentCap} paise (₹5,000 / 20% of basic salary).`,
    );
  }

  return {
    employers: summaries,
    fy,
    grossSalary: sumDefined(summaries, (entry) => entry.grossSalary),
    exemptTotal: sumDefined(summaries, (entry) => entry.exemptTotal),
    exemptRetirement: sumDefined(summaries, (entry) => entry.exemptRetirement),
    exemptAllowances: sumDefined(summaries, (entry) => entry.exemptAllowances),
    professionalTax: sumDefined(summaries, (entry) => entry.professionalTax),
    employerNps: sumDefined(summaries, (entry) => entry.employerNps),
    entertainmentAllowance16iiClaimed: entertainmentClaimed,
    entertainmentAllowance16ii: entertainmentAllowed,
    tds: sumDefined(summaries, (entry) => entry.tds),
    salary17_1: optional('salary17_1', '17(1)'),
    perquisites17_2: optional('perquisites17_2', '17(2)'),
    profits17_3: optional('profits17_3', '17(3)'),
    section10Items: [...section10Map.entries()].map(([code, amount]) => ({ code, amount })),
    deductionsOld,
    warnings: [...warnings, ...summaries.flatMap((entry) => entry.warnings)],
  };
}
