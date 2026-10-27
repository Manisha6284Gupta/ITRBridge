// Task 24: the Form 16 -> NormalizedIncome bridge. Salary is the certificate's
// gross less the both-regime retirement exemptions; salary TDS stays with the
// salary plugin (never double-credited), and line 7(a)/7(b) are reported facts
// that are never added to a head. An unreadable exemption split is refused.
import type { Form16Summary, NormalizedIncome } from '../modules/types';
import { toRupees } from '../modules/money/money';
import { aggregateForm16, type Form16Set } from './form16Set';
import { IncomeError } from './income';

export interface Form16Income {
  income: Partial<NormalizedIncome>;
  reported: { houseProperty?: number; otherSources?: number };
  warnings: string[];
}

/** Bridge an already-aggregated certificate set (multi-employer, Task 14A). */
export function mapForm16Set(set: Form16Set): Form16Income {
  if (set.employers.some((entry) => entry.exemptRetirement === undefined)) {
    throw new IncomeError(
      'FORM16_UNUSABLE',
      'Form 16: the section-10 retirement exemption split is unreadable - salary cannot be derived without it.',
    );
  }
  if (set.exemptRetirement > set.grossSalary) {
    throw new IncomeError(
      'FORM16_UNUSABLE',
      `Form 16: retirement exemptions (${set.exemptRetirement} paise) exceed gross salary (${set.grossSalary} paise).`,
    );
  }

  const deductionsOld: Record<string, number> = {};
  for (const [key, value] of Object.entries(set.deductionsOld)) {
    if (value !== undefined && value !== 0) deductionsOld[key] = value;
  }

  const reportedHouseProperty = set.employers.reduce((sum, entry) => sum + (entry.reportedHouseProperty ?? 0), 0);
  const reportedOtherSources = set.employers.reduce((sum, entry) => sum + (entry.reportedOtherSources ?? 0), 0);
  const warnings = [...set.warnings];
  for (const entry of set.employers) {
    const split = (entry.exemptRetirement ?? 0) + (entry.exemptAllowances ?? 0);
    if (entry.exemptTotal !== split) {
      warnings.push(
        `Form 16 ${entry.employerName}: the printed section-10 total (${entry.exemptTotal} paise) differs from the retirement+allowance split (${split} paise) - confirm the certificate.`,
      );
    }
  }
  if (reportedHouseProperty !== 0) {
    warnings.push(
      `Form 16 reports ₹${toRupees(reportedHouseProperty)} house-property income already offered for TDS - add it to that head if applicable.`,
    );
  }
  if (reportedOtherSources !== 0) {
    warnings.push(
      `Form 16 reports ₹${toRupees(reportedOtherSources)} other-sources income already offered for TDS - add it to that head if applicable.`,
    );
  }

  return {
    income: {
      salary: set.grossSalary - set.exemptRetirement,
      salaryExemptAllowances: set.exemptAllowances,
      professionalTax: set.professionalTax,
      employerNps: set.employerNps,
      entertainmentAllowance16ii: set.entertainmentAllowance16ii,
      deductionsOld,
    },
    reported: { houseProperty: reportedHouseProperty, otherSources: reportedOtherSources },
    warnings,
  };
}

/** Bridge one confirmed certificate. */
export function mapForm16Income(summary: Form16Summary): Form16Income {
  return mapForm16Set(aggregateForm16([summary]));
}
