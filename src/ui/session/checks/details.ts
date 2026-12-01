import { bankRowsFromFlat, validBankAccountNumber, type ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';

const BANK_FIELDS = ['bankName', 'accountNumber', 'ifsc', 'accountType'] as const;

export function checkDetails(answers: ManualAnswers): SectionIssue[] {
  const issues: SectionIssue[] = [];
  const banks = bankRowsFromFlat(answers);

  const seen = new Map<string, number>();
  banks.forEach((row, index) => {
    const number = row.accountNumber?.trim();
    if (number === undefined || number === '') return;
    const first = seen.get(number);
    if (first !== undefined) {
      issues.push({
        fieldId: `bankRows.${index}.accountNumber`,
        message: `Bank account ${index + 1} repeats the number of bank account ${first + 1}. Bank account numbers must be different.`,
      });
      return;
    }
    seen.set(number, index);
  });

  banks.forEach((row, index) => {
    const label = `Bank account ${index + 1}`;
    const missing = BANK_FIELDS.find((field) => row[field] === undefined);
    if (missing !== undefined) {
      issues.push({
        fieldId: `bankRows.${index}.${missing}`,
        message: `${label} needs the name, number, IFSC and type.`,
      });
      return;
    }
    if (row.accountConfirmed === false) {
      issues.push({
        fieldId: `bankRows.${index}.confirmAccountNumber`,
        message: `Confirm the account number for ${label.toLowerCase()}.`,
      });
      return;
    }
    if (!validBankAccountNumber(row.accountNumber as string)) {
      issues.push({
        fieldId: `bankRows.${index}.accountNumber`,
        message: `${label} has an invalid account number.`,
      });
      return;
    }
    if ((row.bankName as string).length > 125) {
      issues.push({
        fieldId: `bankRows.${index}.bankName`,
        message: `${label}: the bank name is longer than 125 characters.`,
      });
      return;
    }
    if ((row.accountNumber as string).length > 20) {
      issues.push({
        fieldId: `bankRows.${index}.accountNumber`,
        message: `${label}: the account number is longer than 20 characters.`,
      });
    }
  });

  if (answers.revised === 'yes') {
    if (answers.originalAckNumber === undefined || !/^\d{15}$/.test(answers.originalAckNumber)) {
      issues.push({
        fieldId: 'originalAckNumber',
        message: 'A revised return needs the 15-digit acknowledgement number of the original return.',
      });
    }
    if (answers.originalFiledDate === undefined) {
      issues.push({
        fieldId: 'originalFiledDate',
        message: 'A revised return needs the date the original return was filed.',
      });
    }
  }
  return issues;
}
