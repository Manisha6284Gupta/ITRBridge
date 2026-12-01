import type { ManualAnswers } from './answers';
import type { FilingFacts } from './record';
import type { SectionId } from './sections';
import { checkBusiness } from './checks/business';
import { checkDetails } from './checks/details';
import { checkHouseProperty } from './checks/houseProperty';
import { checkLosses } from './checks/losses';
import { checkOtherSources } from './checks/otherSources';
import { checkSavings } from './checks/savings';
import { checkSalary } from './checks/salary';
import { checkTdsTcs } from './checks/tdsTcs';

/** A cross-field problem. `fieldId` is the answer path the screen can focus, e.g. `salaryRows.0.tds`. */
export interface SectionIssue {
  fieldId: string | null;
  message: string;
}

/** The rules one section can check on Continue, and the compile-time guard uses the same list. */
export function sectionIssues(
  id: SectionId,
  answers: ManualAnswers,
  facts?: Pick<FilingFacts, 'business' | 'carriedLoss'>,
): SectionIssue[] {
  switch (id) {
    case 'details': return checkDetails(answers);
    case 'salary': return checkSalary(answers);
    case 'house': return checkHouseProperty(answers);
    case 'other':
    case 'shares': return checkOtherSources(answers);
    case 'savings': return checkSavings(answers);
    case 'business': return checkBusiness(answers, facts);
    case 'losses': return checkLosses(answers, facts);
    case 'paid': return checkTdsTcs(answers);
  }
}
