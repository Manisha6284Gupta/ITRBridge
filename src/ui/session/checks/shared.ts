import type { ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';

/** One source for the personal 80CCD(1) base rule, used by Salary and Other sources. */
export function personalNpsIssue(answers: ManualAnswers): SectionIssue | null {
  if (answers.nps === undefined || answers.basicPlusDa !== undefined) return null;
  return {
    fieldId: 'basicPlusDa',
    message: 'NPS needs basic plus DA before the engine can cap it.',
  };
}
