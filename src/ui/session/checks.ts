import type { ManualAnswers } from './answers';
import { salaryRowsFromFlat } from './answers';
import { copy } from './copy';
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

type FactsPick = Pick<
  FilingFacts,
  'business' | 'professional' | 'salary' | 'house' | 'shares' | 'carriedLoss'
>;

/** A section an About-you answer opened may not be left empty. */
function openedEmpty(
  id: SectionId,
  answers: ManualAnswers,
  facts: FactsPick | undefined,
): SectionIssue[] {
  if (facts === undefined) return [];
  if (id === 'salary' && facts.salary === true && salaryRowsFromFlat(answers).length === 0) {
    return [{
      fieldId: 'salaryRows',
      message: 'You said you have a salary or a pension, but the salary screen has no employer. Add one, or go back and change that fact.',
    }];
  }
  if (id === 'house' && facts.house > 0 && (answers.house ?? []).length !== facts.house) {
    return [{
      fieldId: 'houseProperties',
      message: copy('section.house.countMismatch', { count: facts.house }),
    }];
  }
  if (id === 'shares' && facts.shares === true && (answers.shareSales ?? []).length === 0) {
    return [{
      fieldId: 'shareSales',
      message: 'You said you sold shares or mutual funds, but the shares screen has no sale. Add it, or go back and change that fact.',
    }];
  }
  return [];
}

/** The rules one section can check on Continue, and the compile-time guard uses the same list. */
export function sectionIssues(
  id: SectionId,
  answers: ManualAnswers,
  facts?: FactsPick,
): SectionIssue[] {
  switch (id) {
    case 'details': return checkDetails(answers);
    case 'salary': return [...openedEmpty('salary', answers, facts), ...checkSalary(answers)];
    case 'house': return [...openedEmpty('house', answers, facts), ...checkHouseProperty(answers)];
    // Shares shares the other-income screen; the rule must not fire there.
    case 'other': return checkOtherSources(answers);
    case 'shares': return [...openedEmpty('shares', answers, facts), ...checkOtherSources(answers)];
    case 'savings': return checkSavings(answers);
    case 'business': return checkBusiness(answers, facts);
    case 'losses': return checkLosses(answers, facts);
    case 'paid': return checkTdsTcs(answers);
  }
}
