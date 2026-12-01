import type { ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';
import type { FilingFacts } from '../record';

export function checkLosses(
  answers: ManualAnswers,
  facts?: Pick<FilingFacts, 'business' | 'carriedLoss'>,
): SectionIssue[] {
  const issues: SectionIssue[] = [];
  if ((answers.losses ?? []).length === 0 && facts?.carriedLoss === true) {
    issues.push({
      fieldId: 'losses',
      message: 'You said you have a loss carried forward, but the losses screen has no row. Add it, or go back and change that fact.',
    });
  }
  (answers.losses ?? []).forEach((row, index) => {
    const missing = (['head', 'fromAy', 'amount', 'filedOn'] as const).find((field) => row[field] === undefined);
    if (missing !== undefined) {
      issues.push({
        fieldId: `losses.${index}.${missing}`,
        message: `Loss ${index + 1} needs its head, the year it was made, the amount and the date that year's return was filed.`,
      });
      return;
    }
    if (row.amount !== undefined && row.amount <= 0) {
      issues.push({
        fieldId: `losses.${index}.amount`,
        message: `Loss ${index + 1}: the amount must be more than zero.`,
      });
    }
    if (row.head === 'BusProfExclSpecProf' && answers.businessKind === undefined) {
      issues.push({
        fieldId: 'businessKind',
        message: `Loss ${index + 1}: a business loss carried forward needs a business entered on the business screen.`,
      });
    }
  });
  return issues;
}
