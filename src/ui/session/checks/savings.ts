import type { ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';

const DONEE_FIELDS = ['doneeName', 'doneePan', 'addrDetail', 'city', 'state', 'pinCode', 'category'] as const;

export function checkSavings(answers: ManualAnswers): SectionIssue[] {
  const issues: SectionIssue[] = [];

  if (answers.savings80DdbAmount !== undefined) {
    if (answers.savings80DdbUserType === undefined) {
      issues.push({
        fieldId: 'savings80DdbUserType',
        message: '80DDB needs who was treated and which specified disease, not just an amount.',
      });
    } else if (answers.savings80DdbDisease === undefined) {
      issues.push({
        fieldId: 'savings80DdbDisease',
        message: '80DDB needs who was treated and which specified disease, not just an amount.',
      });
    }
  }

  (answers.donations ?? []).forEach((row, index) => {
    if ((row.cash ?? 0) + (row.other ?? 0) <= 0) return;
    const missing = DONEE_FIELDS.find((field) => row[field] === undefined);
    if (missing !== undefined) {
      issues.push({
        fieldId: `donations.${index}.${missing}`,
        message: `Donation ${index + 1} needs the donee name, PAN, address, city, state, PIN and category.`,
      });
      return;
    }
    if (!/^\d{6}$/.test(row.pinCode as string)) {
      issues.push({
        fieldId: `donations.${index}.pinCode`,
        message: `Donation ${index + 1}: the PIN "${row.pinCode}" is not six digits.`,
      });
    }
  });
  return issues;
}
