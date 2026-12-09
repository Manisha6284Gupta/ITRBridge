import {
  CASH_SHARE_MAX_BP,
  PRESUMPTIVE_CAPS,
  PRESUMPTIVE_MIN_BP,
} from '../../../modules/engine/constants';
import { formatRupees } from '../../components/MoneyFig/format';
import { BUSINESS_NATURES } from '../businessNatures';
import type { ManualAnswers } from '../answers';
import type { SectionIssue } from '../checks';
import type { FilingFacts } from '../record';

export function checkBusiness(
  answers: ManualAnswers,
  facts?: Pick<FilingFacts, 'business' | 'professional' | 'carriedLoss'>,
): SectionIssue[] {
  if (answers.businessKind === undefined) {
    return facts?.business === true || facts?.professional === true
      ? [{
        fieldId: 'businessKind',
        message: 'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
      }]
      : [];
  }
  const issues: SectionIssue[] = [];

  if (answers.businessKind === 'books') {
    return [{
      fieldId: 'businessKind',
      message: 'This version cannot build a return for a business that keeps account books. Nothing was built.',
    }];
  }
  if (answers.businessTurnover === undefined || answers.businessProfit === undefined) {
    return [{
      fieldId: answers.businessTurnover === undefined ? 'businessTurnover' : 'businessProfit',
      message: 'The presumptive business needs the money received and the profit you are declaring.',
    }];
  }
  const turnover = answers.businessTurnover;
  const profit = answers.businessProfit;
  const cash = answers.businessCash ?? 0;
  if (cash > turnover) {
    issues.push({
      fieldId: 'businessCash',
      message: `Cash receipts (${formatRupees(cash)}) cannot be more than the money received in total (${formatRupees(turnover)}).`,
    });
  }
  // Income u/s 44AD/44ADA is a percentage of receipts, so it cannot exceed them
  // (ITR-3 rules 102/103, ITR-4 rules 8/13). Equal is allowed.
  if (profit > turnover) {
    issues.push({
      fieldId: 'businessProfit',
      message: `The profit you are declaring (${formatRupees(profit)}) cannot be more than the money received (${formatRupees(turnover)}).`,
    });
  }
  if (turnover === 0 && profit === 0) {
    issues.push({
      fieldId: 'businessTurnover',
      message: 'The facts say there is business income, but the receipts and profit are both zero. Enter the figures or change that fact.',
    });
  }
  if (answers.businessName?.trim() === undefined || answers.businessName.trim() === '') {
    issues.push({ fieldId: 'businessName', message: 'The presumptive business needs its name.' });
  }
  const nature = BUSINESS_NATURES.find((row) => row.code === answers.businessNature);
  if (nature === undefined) {
    issues.push({ fieldId: 'businessNature', message: 'Choose what the business does from the list.' });
    return issues;
  }
  const isAd = answers.businessKind === '44AD';
  if (isAd ? !nature.ad : !nature.ada) {
    issues.push({
      fieldId: 'businessNature',
      message: `That work is not allowed under ${answers.businessKind}. Choose another description or use the full business return.`,
    });
  }
  const cashOk = cash * 10_000 <= turnover * CASH_SHARE_MAX_BP;
  const floorOk = isAd
    ? profit * 10_000 >= cash * PRESUMPTIVE_MIN_BP.ad44Cash
      + (turnover - cash) * PRESUMPTIVE_MIN_BP.ad44Digital
    : profit * 10_000 >= turnover * PRESUMPTIVE_MIN_BP.ada44;
  if (!floorOk) {
    issues.push({
      fieldId: 'businessProfit',
      message: 'The profit you declared is below the 44AD/44ADA minimum. That case needs the full business return, and this version does not build it yet. Nothing was built.',
    });
  }
  const cap = isAd
    ? (cashOk ? PRESUMPTIVE_CAPS.ad3cr : PRESUMPTIVE_CAPS.ad2cr)
    : (cashOk ? PRESUMPTIVE_CAPS.ada75l : PRESUMPTIVE_CAPS.ada50l);
  if (turnover > cap) {
    issues.push({
      fieldId: 'businessTurnover',
      message: `The receipts you entered (${formatRupees(turnover)}) are above the 44AD/44ADA presumptive limit (${formatRupees(cap)}). That case needs the full business return, and this version does not build it yet. Nothing was built.`,
    });
  }
  return issues;
}
