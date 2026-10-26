// Task 17: tax payments (advance/self-assessment) and exempt agricultural
// income. TaxPayments is ITR-1 only; every other form uses ScheduleIT.
// Missing challan identity (BSR/serial) is a loud leftover, never a fake row.
import type { NormalizedIncome, TaxPaymentsFrag } from '../../modules/types';
import { toRupees } from '../../modules/money/money';
import { BSR_CODE, CHALLAN_SERIAL, isRealDate } from '../../modules/validation/patterns';
import type { FormKey, SectionPlugin } from '../_contract';

type AnyRec = Record<string, any>;

const requireText = (value: string | undefined, label: string, leftovers: string[]): string | null => {
  if (!value) {
    leftovers.push(`Tax payment: ${label} is missing - the row was not written.`);
    return null;
  }
  return value;
};

const paymentRows = (
  rows: TaxPaymentsFrag['rows'],
  form: FormKey,
  formObject: AnyRec,
  leftovers: string[],
): { total: number; advance: number; selfAssessment: number } => {
  const written: AnyRec[] = [];
  const split = { advance: 0, selfAssessment: 0 };
  for (const [index, row] of rows.entries()) {
    if (row.kind !== 'advance' && row.kind !== 'selfAssessment') {
      leftovers.push(`Tax payment ${index + 1}: unknown kind "${String(row.kind)}" - no form target.`);
      continue;
    }
    const bsr = requireText(row.bsrCode, `BSR code (row ${index + 1})`, leftovers);
    const serial = requireText(row.serial, `challan serial (row ${index + 1})`, leftovers);
    if (bsr === null || serial === null) continue;
    if (!BSR_CODE.test(bsr)) {
      leftovers.push(`Tax payment ${index + 1}: BSR code "${bsr}" is not 3 digits + 4 alphanumerics.`);
      continue;
    }
    if (!CHALLAN_SERIAL.test(serial)) {
      leftovers.push(`Tax payment ${index + 1}: challan serial "${serial}" is not 1-5 digits.`);
      continue;
    }
    if (!isRealDate(row.date)) {
      leftovers.push(`Tax payment ${index + 1}: date "${row.date}" is not a real YYYY-MM-DD date.`);
      continue;
    }
    if (!Number.isSafeInteger(row.amount) || row.amount < 0) {
      leftovers.push(`Tax payment ${index + 1}: amount is not non-negative integer paise.`);
      continue;
    }
    const amount = toRupees(row.amount);
    written.push({
      BSRCode: bsr,
      DateDep: row.date,
      SrlNoOfChaln: parseInt(serial, 10),
      Amt: amount,
    });
    split[row.kind] += amount;
  }

  const total = written.reduce((sum, row) => sum + row.Amt, 0);
  const target = form === 'ITR-1' ? formObject.TaxPayments : formObject.ScheduleIT;
  target.TaxPayment = written;
  target.TotalTaxPayments = total;
  // Section totals sit on the same rupee grid as the written rows.
  return {
    total: total * 100,
    advance: split.advance * 100,
    selfAssessment: split.selfAssessment * 100,
  };
};

const exemptRow = (amount: number): AnyRec => ({
  Category: 'AGRI',
  SubCategory: '10(1)',
  Description: 'Agricultural income',
  OthAmount: toRupees(amount),
});

const writeExempt = (
  form: FormKey,
  formObject: AnyRec,
  income: NormalizedIncome,
  leftovers: string[],
): void => {
  const amount = income.agricultural;
  if (amount <= 0) return;

  let gross = amount;
  let expenses = 0;
  if (form === 'ITR-2' || form === 'ITR-3') {
    const suppliedGross = income.agriculturalGross;
    const suppliedExpenses = income.agriculturalExpenses;
    if (suppliedGross === undefined || suppliedExpenses === undefined) {
      if (suppliedGross !== undefined || suppliedExpenses !== undefined) {
        leftovers.push(
          'Agricultural income: both gross receipts and expenses are required for ScheduleEI; the split was not written.',
        );
      } else {
        leftovers.push(
          'Agricultural income: gross/expense split not supplied; ScheduleEI reports the exempt net as gross with zero expenses.',
        );
      }
    } else if (
      !Number.isSafeInteger(suppliedGross)
      || !Number.isSafeInteger(suppliedExpenses)
      || suppliedGross < 0
      || suppliedExpenses < 0
      || suppliedExpenses > suppliedGross
      || suppliedGross - suppliedExpenses !== amount
    ) {
      leftovers.push(
        'Agricultural income: gross − expenses does not equal the exempt net; ScheduleEI uses the net with zero expenses.',
      );
    } else {
      gross = suppliedGross;
      expenses = suppliedExpenses;
    }
  }

  if (form === 'ITR-1') {
    const node = formObject.ITR1_IncomeDeductions.ExemptIncAgriOthUs10;
    node.ExemptIncAgriOthUs10Dtls = [exemptRow(amount)];
    node.ExemptIncAgriOthUs10Total = toRupees(amount);
    return;
  }
  if (form === 'ITR-2' || form === 'ITR-3') {
    const node = formObject.ScheduleEI;
    node.GrossAgriRecpt = toRupees(gross);
    node.ExpIncAgri = toRupees(expenses);
    node.NetAgriIncOrOthrIncRule7 = toRupees(amount);
    node.TotalExemptInc = toRupees(amount);
    node.Others = 0;
    node.IncNotChrgblToTax = 0;
    return;
  }
  const node = formObject.TaxExmpIntIncDtls.OthersInc;
  node.OthersIncDtls = [exemptRow(amount)];
  node.OthersTotalTaxExe = toRupees(amount);
};

export const taxes: SectionPlugin = {
  id: 'taxes',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['TaxPayments', 'ITR1_IncomeDeductions.ExemptIncAgriOthUs10'],
    'ITR-2': ['ScheduleIT', 'ScheduleEI'],
    'ITR-3': ['ScheduleIT', 'ScheduleEI'],
    'ITR-4': ['ScheduleIT', 'TaxExmpIntIncDtls'],
  },
  map(form, income, into) {
    const leftovers: string[] = [];
    const target = into as AnyRec;
    const payments = (income.fragments as { taxPayments?: TaxPaymentsFrag }).taxPayments;
    const paymentTotals = payments
      ? paymentRows(payments.rows, form, target, leftovers)
      : { total: 0, advance: 0, selfAssessment: 0 };
    writeExempt(form, target, income, leftovers);
    return {
      sectionTotals: {
        head: 'taxes',
        grossThisSection: paymentTotals.total,
        advance: paymentTotals.advance,
        selfAssessment: paymentTotals.selfAssessment,
      },
      leftovers,
    };
  },
};
