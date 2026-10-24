// Task 14A: aggregate multiple Form 16 certificates. Employer rows stay
// separate (ScheduleS/TDS need one row each); only the heads are summed.
// Mixed years, duplicates and unreadable composition are loud, never silently
// averaged or dropped.
import type { Form16Summary } from '../modules/types';
import { assertMoney } from '../modules/money/money';

export interface Form16Set {
  employers: Form16Summary[];
  fy: string;
  grossSalary: number;
  exemptTotal: number;
  exemptRetirement: number;
  exemptAllowances: number;
  professionalTax: number;
  employerNps: number;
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
    throw new Error('Form 16 set: at least one certificate is required.');
  }
  const fy = summaries[0].fy;
  if (summaries.some((entry) => entry.fy !== fy)) {
    throw new Error(`Form 16 set mixes financial years (${summaries.map((entry) => entry.fy).join(', ')}).`);
  }

  const warnings: string[] = [];
  for (const entry of summaries) {
    const label = entry.employerName || 'employer';
    assertMoney(entry.grossSalary, `${label}.grossSalary`);
    assertMoney(entry.exemptTotal, `${label}.exemptTotal`);
    for (const key of ['exemptRetirement', 'exemptAllowances', 'professionalTax', 'employerNps', 'tds', 'salary17_1', 'perquisites17_2', 'profits17_3'] as const) {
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
        warnings.push(`Duplicate Form 16 upload detected for ${a.employerName} - remove one certificate.`);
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

  return {
    employers: summaries,
    fy,
    grossSalary: sumDefined(summaries, (entry) => entry.grossSalary),
    exemptTotal: sumDefined(summaries, (entry) => entry.exemptTotal),
    exemptRetirement: sumDefined(summaries, (entry) => entry.exemptRetirement),
    exemptAllowances: sumDefined(summaries, (entry) => entry.exemptAllowances),
    professionalTax: sumDefined(summaries, (entry) => entry.professionalTax),
    employerNps: sumDefined(summaries, (entry) => entry.employerNps),
    tds: sumDefined(summaries, (entry) => entry.tds),
    salary17_1: optional('salary17_1', '17(1)'),
    perquisites17_2: optional('perquisites17_2', '17(2)'),
    profits17_3: optional('profits17_3', '17(3)'),
    section10Items: [...section10Map.entries()].map(([code, amount]) => ({ code, amount })),
    deductionsOld,
    warnings: [...warnings, ...summaries.flatMap((entry) => entry.warnings)],
  };
}
