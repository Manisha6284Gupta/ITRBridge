import { challanRowsFromFlat, type ChallanAnswer, type ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';

export function checkTdsTcs(answers: ManualAnswers): SectionIssue[] {
  const issues: SectionIssue[] = [];

  (answers.tdsRows ?? []).forEach((row, index) => {
    const { deductorName, deductorTan, section, grossAmount, tdsAmount, year } = row;
    if (deductorName && deductorTan && section && grossAmount !== undefined && tdsAmount !== undefined && year) {
      return;
    }
    const missing: string[] = [];
    if (!deductorName) missing.push('deductor name');
    if (!deductorTan) missing.push('TAN');
    if (!section) missing.push('section');
    if (grossAmount === undefined) missing.push('gross amount');
    if (tdsAmount === undefined) missing.push('tax deducted');
    if (!year) missing.push('year');
    const field = deductorName === undefined || deductorName === ''
      ? 'deductorName'
      : deductorTan === undefined || deductorTan === ''
        ? 'deductorTan'
        : section === undefined || section === ''
          ? 'section'
          : grossAmount === undefined
            ? 'grossAmount'
            : tdsAmount === undefined
              ? 'tdsAmount'
              : 'year';
    issues.push({
      fieldId: `tdsRows.${index}.${field}`,
      message: `TDS entry ${index + 1} needs the ${missing.join(', ')}.`,
    });
  });
  if ((answers.tdsRows ?? []).length === 0 && answers.otherTds !== undefined && answers.otherTds > 0) {
    issues.push({
      fieldId: 'otherTds',
      message: 'TDS from other sources needs the deductor’s name, TAN, section, gross amount and year. The amount alone cannot be recorded.',
    });
  }

  (answers.tcsRows ?? []).forEach((row, index) => {
    const { collectorName, collectorTan, grossAmount, tcsAmount, year } = row;
    if (collectorName && collectorTan && grossAmount !== undefined && tcsAmount !== undefined && year) {
      return;
    }
    const missing: string[] = [];
    if (!collectorName) missing.push('collector name');
    if (!collectorTan) missing.push('TAN');
    if (grossAmount === undefined) missing.push('gross amount');
    if (tcsAmount === undefined) missing.push('tax collected');
    if (!year) missing.push('year');
    const field = collectorName === undefined || collectorName === ''
      ? 'collectorName'
      : collectorTan === undefined || collectorTan === ''
        ? 'collectorTan'
        : grossAmount === undefined
          ? 'grossAmount'
          : tcsAmount === undefined
            ? 'tcsAmount'
            : 'year';
    issues.push({
      fieldId: `tcsRows.${index}.${field}`,
      message: `TCS entry ${index + 1} needs the ${missing.join(', ')}.`,
    });
  });
  if ((answers.tcsRows ?? []).length === 0 && answers.tcs !== undefined && answers.tcs > 0) {
    issues.push({
      fieldId: 'tcs',
      message: 'TCS needs the collector’s name, TAN, gross amount and year. The amount alone cannot be recorded.',
    });
  }

  const challan = (kind: 'advance' | 'selfAssessment', rows: ChallanAnswer[]): void => {
    const label = kind === 'advance' ? 'Advance tax' : 'Self-assessment tax';
    const prefix = kind === 'advance' ? 'advanceRows' : 'selfAssessmentRows';
    rows.forEach((row, index) => {
      if (
        row.amount !== undefined
        && row.bsrCode !== undefined
        && row.serial !== undefined
        && row.date !== undefined
      ) {
        return;
      }
      const field = row.amount === undefined
        ? 'amount'
        : row.bsrCode === undefined
          ? 'bsrCode'
          : row.serial === undefined
            ? 'serial'
            : 'date';
      issues.push({
        fieldId: `${prefix}.${index}.${field}`,
        message: `${label} payment ${index + 1} needs its amount, BSR code, challan serial and payment date.`,
      });
    });
  };
  challan('advance', challanRowsFromFlat(answers, 'advance'));
  challan('selfAssessment', challanRowsFromFlat(answers, 'selfAssessment'));
  return issues;
}
