import { formatRupees } from '../../components/MoneyFig/format';
import type { HouseCoOwnerAnswer, HouseLoanAnswer, ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';
import { houseProblem } from '../houseValidation';

interface Placed<T> {
  row: T;
  index: number;
}

export function checkHouseProperty(answers: ManualAnswers): SectionIssue[] {
  const issues: SectionIssue[] = [];
  const house = answers.house ?? [];
  const coByProperty = new Map<number, Array<Placed<HouseCoOwnerAnswer>>>();
  const loansByProperty = new Map<number, Array<Placed<HouseLoanAnswer>>>();

  (answers.houseCoOwners ?? []).forEach((row, index) => {
    const property = row.property;
    if (property === undefined || !Number.isInteger(property) || property < 1 || property > house.length) {
      issues.push({
        fieldId: `houseCoOwners.${index}.property`,
        message: `Co-owner row ${index + 1}: choose a property number between 1 and ${house.length}.`,
      });
      return;
    }
    coByProperty.set(property, [...(coByProperty.get(property) ?? []), { row, index }]);
  });
  (answers.houseLoans ?? []).forEach((row, index) => {
    const property = row.property;
    if (property === undefined || !Number.isInteger(property) || property < 1 || property > house.length) {
      issues.push({
        fieldId: `houseLoans.${index}.property`,
        message: `Loan row ${index + 1}: choose a property number between 1 and ${house.length}.`,
      });
      return;
    }
    loansByProperty.set(property, [...(loansByProperty.get(property) ?? []), { row, index }]);
  });

  house.forEach((row, index) => {
    const number = index + 1;
    const label = `Property ${number}`;
    const coOwners = coByProperty.get(number) ?? [];
    coOwners.forEach(({ row: co, index: coIndex }) => {
      const coLabel = `${label}, co-owner ${coIndex + 1}`;
      if (co.name?.trim() === undefined || co.name.trim() === '') {
        issues.push({ fieldId: `houseCoOwners.${coIndex}.name`, message: `${coLabel}: enter the name.` });
        return;
      }
      if (co.share === undefined || !Number.isFinite(co.share) || co.share <= 0 || co.share >= 100) {
        issues.push({
          fieldId: `houseCoOwners.${coIndex}.share`,
          message: `${coLabel}: the share must be more than 0 and less than 100.`,
        });
        return;
      }
      const pan = co.pan?.trim().toUpperCase();
      if (pan !== undefined && pan !== '' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        issues.push({
          fieldId: `houseCoOwners.${coIndex}.pan`,
          message: `${coLabel}: "${co.pan}" is not a PAN.`,
        });
      }
    });

    if (coOwners.length > 0 && row.share === undefined) {
      issues.push({
        fieldId: `house.${index}.share`,
        message: `${label}: enter your own share as well as the co-owners' shares.`,
      });
    }
    const sharePercent = row.share ?? 100;
    if (!Number.isFinite(sharePercent) || sharePercent <= 0 || sharePercent > 100) {
      issues.push({
        fieldId: `house.${index}.share`,
        message: `${label}: your share must be more than 0 and at most 100.`,
      });
    }
    if (sharePercent < 100 && coOwners.length === 0) {
      issues.push({
        fieldId: `house.${index}.share`,
        message: `${label}: your share is ${sharePercent}%, so add the other co-owner rows.`,
      });
    }
    const coTotal = coOwners.reduce((sum, { row: co }) => sum + (co.share ?? 0), 0);
    if (Math.abs(sharePercent + coTotal - 100) > 0.001) {
      issues.push({
        fieldId: `house.${index}.share`,
        message: `${label}: your share ${sharePercent}% plus the co-owners' ${coTotal}% must add to 100%.`,
      });
    }

    const loans = loansByProperty.get(number) ?? [];
    loans.forEach(({ row: loan, index: loanIndex }) => {
      const loanLabel = `${label}, loan ${loanIndex + 1}`;
      if (!loan.lenderType || !loan.lenderName?.trim() || !loan.accountNo?.trim() || !loan.date) {
        issues.push({
          fieldId: `houseLoans.${loanIndex}.lenderType`,
          message: `${loanLabel}: enter the lender type, name, account number and loan date.`,
        });
        return;
      }
      if (loan.totalLoan === undefined || loan.outstanding === undefined || loan.interest === undefined) {
        issues.push({
          fieldId: `houseLoans.${loanIndex}.totalLoan`,
          message: `${loanLabel}: enter the total loan, the outstanding amount and the interest.`,
        });
      }
    });
    const loanInterest = loans.reduce((sum, { row: loan }) => sum + (loan.interest ?? 0), 0);
    if (loans.length > 0 && row.interestPaid !== undefined && row.interestPaid !== loanInterest) {
      issues.push({
        fieldId: `house.${index}.interestPaid`,
        message: `${label}: the total interest (${formatRupees(row.interestPaid)}) and the loan rows (${formatRupees(loanInterest)}) disagree - correct one of them.`,
      });
    }
  });

  const problem = houseProblem(answers);
  if (problem === null) return issues;
  const field = problem.field;
  const rest = field === undefined
    ? issues
    : issues.filter((issue) => issue.fieldId !== field && issue.fieldId?.startsWith(`${field}.`) !== true);
  return [{ fieldId: field ?? null, message: problem.message }, ...rest];
}
