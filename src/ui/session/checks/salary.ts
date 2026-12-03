import { normalizeHra } from '../../../core/hra';
import { formatRupees } from '../../components/MoneyFig/format';
import { salaryRowsFromFlat, type ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';
import { personalNpsIssue } from './shared';

export function checkSalary(answers: ManualAnswers): SectionIssue[] {
  const issues: SectionIssue[] = [];
  const hra = answers.hraReceived === 'yes'
    ? {
        placeOfwork: answers.hraPlace ?? '2',
        actualHra: answers.hraActual ?? 0,
        rentPaid: answers.hraRent ?? 0,
        basic: answers.basicPlusDa ?? 0,
        da: 0 as const,
        ...(answers.hraCommission === undefined ? {} : { commission: answers.hraCommission }),
      }
    : undefined;
  const hraExempt = hra === undefined ? 0 : normalizeHra(hra).exempt;
  const salaryRows = salaryRowsFromFlat(answers);

  salaryRows.forEach((row, index) => {
    const label = row.employerName?.trim() || `Employer ${index + 1}`;
    if (row.tds !== undefined && row.tds > 0 && row.employerTan === undefined) {
      issues.push({
        fieldId: `salaryRows.${index}.employerTan`,
        message: `${label}: employer TAN is needed when tax was deducted.`,
      });
    }
    if (row.employerName === undefined || row.grossSalary === undefined) {
      issues.push({
        fieldId: `salaryRows.${index}.${row.employerName === undefined ? 'employerName' : 'grossSalary'}`,
        message: `${label} needs a name and gross salary.`,
      });
    }
    const total = (row.exemptions ?? 0) + (index === 0 ? hraExempt : 0);
    const retirement = row.retirementExemptions ?? 0;
    if (retirement > total) {
      issues.push({
        fieldId: `salaryRows.${index}.retirementExemptions`,
        message: `${label}: retirement exemptions (${formatRupees(retirement)}) are more than the section-10 total (${formatRupees(total)}). Raise the section-10 total to at least ${formatRupees(retirement)}.`,
      });
    }
    if ((row.employerNps ?? 0) > 0 && answers.basicPlusDa === undefined) {
      issues.push({
        fieldId: 'basicPlusDa',
        message: `${label}: basic plus DA is needed when employer NPS is claimed.`,
      });
    }
  });

  const npsRows = salaryRows.filter((row) => (row.employerNps ?? 0) > 0);
  if (npsRows.length > 0) {
    const government = npsRows.filter(
      (row) => row.natureOfEmployment === 'CGOV' || row.natureOfEmployment === 'SGOV',
    );
    // ITR-1 hides the employer type, so a missing nature is unknown, not private; only a known
    // government and a known non-government mix is refused.
    const privateSector = npsRows.filter(
      (row) => row.natureOfEmployment !== undefined
        && row.natureOfEmployment !== 'CGOV'
        && row.natureOfEmployment !== 'SGOV',
    );
    if (government.length > 0 && privateSector.length > 0) {
      const first = salaryRows.findIndex((row) => (row.employerNps ?? 0) > 0);
      issues.push({
        fieldId: `salaryRows.${first}.natureOfEmployment`,
        message: 'This version cannot mix government and private employer NPS in one return; use the papers path or one employer.',
      });
    }
  }
  if (salaryRows.length > 0 && answers.pan === undefined) {
    issues.push({
      fieldId: 'pan',
      message: 'A salary certificate needs the PAN from Your details.',
    });
  }
  const npsIssue = personalNpsIssue(answers);
  if (npsIssue !== null) issues.push(npsIssue);
  return issues;
}
