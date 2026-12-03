import { otherRowsFromFlat, type ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';
import { lookupSecurity } from '../securities';
import { personalNpsIssue } from './shared';

export function checkOtherSources(answers: ManualAnswers): SectionIssue[] {
  const issues: SectionIssue[] = [];

  otherRowsFromFlat(answers).forEach((row, index) => {
    if (row.kind === undefined && row.amount !== undefined) {
      issues.push({
        fieldId: `otherRows.${index}.kind`,
        message: 'Other income needs a kind before it can be written.',
      });
    }
    if (row.kind !== undefined && row.amount !== undefined && row.amount <= 0) {
      issues.push({
        fieldId: `otherRows.${index}.amount`,
        message: `Other income row ${index + 1}: the amount must be more than zero. Enter an amount or remove the row.`,
      });
    }
  });

  (answers.shareSales ?? []).forEach((row, index) => {
    const name = row.name?.trim();
    if (name === undefined || name === '') {
      issues.push({
        fieldId: `shareSales.${index}.name`,
        message: `Share sale ${index + 1} needs the share or fund name.`,
      });
      return;
    }
    const security = lookupSecurity(row.isin ?? name) ?? lookupSecurity(name);
    if (security?.isin === undefined && row.isin === undefined) {
      issues.push({
        fieldId: `shareSales.${index}.name`,
        message: `Share sale ${index + 1}: "${name}" is not in the securities list, so its ISIN cannot be looked up. Correct the name or remove the row.`,
      });
    }
  });

  const npsIssue = personalNpsIssue(answers);
  if (npsIssue !== null) issues.push(npsIssue);
  return issues;
}
