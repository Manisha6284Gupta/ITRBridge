// Task 17: non-salary TDS/TCS. Salary TDS belongs to Task 14. Rows that lack
// the section/year/reference fields the form requires are loud leftovers (D19),
// never invented. TDS3 (taxpayer-deducted) is skeleton-empty in v1.
import type { FormKey, SectionPlugin } from '../_contract';
import type { TdsTcsFrag } from '../../modules/types';
import { toRupees } from '../../modules/money/money';
import { TAN } from '../../modules/validation/patterns';
import { isTdsSection } from '../../modules/validation/tdsSections';

type AnyRec = Record<string, any>;
type Row = TdsTcsFrag['rows'][number];

const need = (value: string | undefined, label: string, leftovers: string[]): string | null => {
  if (!value) {
    leftovers.push(`TDS/TCS: ${label} is missing - the row was not written.`);
    return null;
  }
  return value;
};

const YEAR_MIN = 2008;
/** Highest DeductedYr each form's schema allows; ITR-1 alone accepts the current year. */
const YEAR_MAX: Record<FormKey, number> = { 'ITR-1': 2025, 'ITR-2': 2024, 'ITR-3': 2024, 'ITR-4': 2024 };

/**
 * The paid screen stores the financial-year start ("2025" for 2025-26). ITR-2/3
 * schemas want an integer, ITR-1/4 a string, and ITR-2/3/4 stop at 2024. A year
 * the form cannot hold is left out of the row, loudly - never written invalid.
 */
const creditedYear = (
  form: FormKey,
  row: Row,
  raw: string | undefined,
  kind: 'deducted' | 'collected',
  leftovers: string[],
): string | number | undefined => {
  if (!raw) return undefined;
  const year = /^\d{4}$/.test(raw) ? parseInt(raw, 10) : NaN;
  if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX[form]) {
    const section = row.kind === 'tds' && row.tdsSection ? ` section ${row.tdsSection}` : '';
    leftovers.push(
      `TDS/TCS: ${row.kind === 'tds' ? 'TDS' : 'TCS'} row TAN ${row.deductorTan ?? 'unknown'}${section}: ${kind} year ${raw} cannot be written on ${form} (allowed ${YEAR_MIN}-${YEAR_MAX[form]}) - DeductedYr was left out; the credit is still claimed.`,
    );
    return undefined;
  }
  return form === 'ITR-2' || form === 'ITR-3' ? year : raw;
};

const validTan = (value: string | undefined, label: string, leftovers: string[]): string | null => {
  const tan = need(value, label, leftovers);
  if (tan === null) return null;
  if (!TAN.test(tan)) {
    leftovers.push(`TDS/TCS: ${label} "${tan}" is not a valid TAN.`);
    return null;
  }
  return tan;
};

const money = (value: number | undefined, label: string, leftovers: string[], required = true): number | null => {
  if (value === undefined) {
    if (required) leftovers.push(`TDS/TCS: ${label} is missing - the row was not written.`);
    return null;
  }
  if (!Number.isSafeInteger(value) || value < 0) {
    leftovers.push(`TDS/TCS: ${label} is not non-negative integer paise.`);
    return null;
  }
  return value;
};

const deductedOrClaimed = (row: Row, amount: number, label: string, leftovers: string[]): number => {
  if (row.deductedAmount === undefined) {
    leftovers.push(`TDS/TCS: ${label} deducted amount is missing - the claimed amount was used.`);
  }
  return money(row.deductedAmount, `${label} TDS deducted`, leftovers, false) ?? amount;
};

const writeTdsItr1 = (formKey: FormKey, row: Row, form: AnyRec, leftovers: string[], total: { value: number }): void => {
  const tan = validTan(row.deductorTan, 'deductor TAN', leftovers);
  const name = need(row.deductorName, 'deductor name', leftovers);
  const section = need(row.tdsSection, 'TDS section (D19)', leftovers);
  if (section && !isTdsSection(formKey, section)) {
    leftovers.push(`TDS/TCS: TDS section "${section}" is not in the form enum.`);
    return;
  }
  const year = need(row.deductedYear, 'deducted year (D19)', leftovers);
  const gross = money(row.grossAmount, 'gross amount', leftovers);
  const amount = money(row.amount, 'TDS claimed', leftovers);
  if (!tan || !name || !section || !year || gross === null || amount === null) return;
  const deducted = deductedOrClaimed(row, amount, section, leftovers);
  form.TDSonOthThanSals.TDSonOthThanSal.push({
    EmployerOrDeductorOrCollectDetl: { TAN: tan, EmployerOrDeductorOrCollecterName: name },
    TDSSection: section,
    AmtForTaxDeduct: toRupees(gross),
    DeductedYr: year,
    TotTDSOnAmtPaid: toRupees(deducted),
    ClaimOutOfTotTDSOnAmtPaid: toRupees(amount),
  });
  total.value += amount;
};

const writeTdsItr4 = (formKey: FormKey, row: Row, form: AnyRec, leftovers: string[], total: { value: number }): void => {
  const tan = validTan(row.deductorTan, 'deductor TAN', leftovers);
  const section = need(row.tdsSection, 'TDS section (D19)', leftovers);
  if (section && !isTdsSection(formKey, section)) {
    leftovers.push(`TDS/TCS: TDS section "${section}" is not in the form enum.`);
    return;
  }
  const amount = money(row.amount, 'TDS claimed', leftovers);
  if (!tan || !section || amount === null) return;
  const deducted = deductedOrClaimed(row, amount, section, leftovers);
  const gross = money(row.grossAmount, 'gross amount', leftovers, false);
  const year = creditedYear(formKey, row, row.deductedYear, 'deducted', leftovers);
  form.TDSonOthThanSals.TDSonOthThanSalDtls.push({
    TANOfDeductor: tan,
    ...(year === undefined ? {} : { DeductedYr: year }),
    BroughtFwdTDSAmt: 0,
    TDSDeducted: toRupees(deducted),
    TDSSection: section,
    TDSClaimed: toRupees(amount),
    ...(gross === null ? {} : { GrossAmount: toRupees(gross) }),
    TDSCreditCarriedFwd: 0,
  });
  total.value += amount;
};

const writeTdsItr23 = (formKey: FormKey, row: Row, form: AnyRec, leftovers: string[], total: { value: number }): void => {
  const tan = validTan(row.deductorTan, 'deductor TAN', leftovers);
  const section = need(row.tdsSection, 'TDS section (D19)', leftovers);
  if (section && !isTdsSection(formKey, section)) {
    leftovers.push(`TDS/TCS: TDS section "${section}" is not in the form enum.`);
    return;
  }
  const amount = money(row.amount, 'TDS claimed', leftovers);
  if (!tan || !section || amount === null) return;
  const deducted = deductedOrClaimed(row, amount, section, leftovers);
  const gross = money(row.grossAmount, 'gross amount', leftovers, false);
  const year = creditedYear(formKey, row, row.deductedYear, 'deducted', leftovers);
  form.ScheduleTDS2.TDSOthThanSalaryDtls.push({
    TDSCreditName: 'S',
    TANOfDeductor: tan,
    TDSSection: section,
    ...(year === undefined ? {} : { DeductedYr: year }),
    ...(gross === null ? {} : { GrossAmount: toRupees(gross) }),
    TaxDeductCreditDtls: {
      TaxDeductedOwnHands: toRupees(deducted),
      TaxClaimedOwnHands: toRupees(amount),
    },
    AmtCarriedFwd: 0,
  });
  total.value += amount;
};

const writeTcs = (
  form: FormKey,
  formObject: AnyRec,
  row: Row,
  leftovers: string[],
  total: { value: number },
): void => {
  const tan = validTan(row.deductorTan, 'collector TAN', leftovers);
  const amount = money(row.amount, 'TCS claimed', leftovers);
  if (!tan || amount === null) return;
  if (form === 'ITR-1' || form === 'ITR-4') {
    const name = need(row.deductorName, 'collector name', leftovers);
    if (!name) return;
    if (form === 'ITR-1') {
      const collectedYear = need(row.collectedYear, 'collection year', leftovers);
      if (!collectedYear) return;
      const gross = money(row.grossAmount, 'gross amount', leftovers);
      if (gross === null) return;
      formObject.ScheduleTCS.TCS.push({
        EmployerOrDeductorOrCollectDetl: { TAN: tan, EmployerOrDeductorOrCollecterName: name },
        AmtTaxCollected: toRupees(gross),
        CollectedYr: collectedYear,
        TotalTCS: toRupees(amount),
        AmtTCSClaimedThisYear: toRupees(amount),
      });
    } else {
      formObject.ScheduleTCS.TCS.push({
        EmployerOrDeductorOrCollectDetl: { TAN: tan, EmployerOrDeductorOrCollecterName: name },
        Amtfrom26AS: toRupees(amount),
        TotalTCS: toRupees(amount),
        AmtTCSClaimedThisYear: toRupees(amount),
      });
    }
  } else {
    const year = creditedYear(form, row, row.collectedYear, 'collected', leftovers);
    formObject.ScheduleTCS.TCS.push({
      TCSCreditOwner: '1',
      EmployerOrDeductorOrCollectTAN: tan,
      ...(year === undefined ? {} : { DeductedYr: year }),
      BroughtFwdTDSAmt: 0,
      TCSCurrFYDtls: { TCSAmtCollOwnHand: toRupees(amount), TCSAmtCollSpouseOrOthrHand: 0 },
      TCSClaimedThisYearDtls: { TCSAmtCollOwnHand: toRupees(amount) },
      AmtCarriedFwd: 0,
    });
  }
  total.value += amount;
};

export const tdsTcs: SectionPlugin = {
  id: 'tdsTcs',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['TDSonOthThanSals', 'ScheduleTCS'],
    'ITR-2': ['ScheduleTDS2', 'ScheduleTCS'],
    'ITR-3': ['ScheduleTDS2', 'ScheduleTCS'],
    'ITR-4': ['TDSonOthThanSals', 'ScheduleTCS'],
  },
  map(form, income, into) {
    const leftovers: string[] = [];
    const target = into as AnyRec;
    const rows = (income.fragments as { tdsTcs?: TdsTcsFrag }).tdsTcs?.rows ?? [];
    const tdsTotal = { value: 0 };
    const tcsTotal = { value: 0 };

    for (const row of rows) {
      if (row.kind === 'tds') {
        if (row.head !== 'other') continue; // salary TDS is Task 14's row
        if (form === 'ITR-1') writeTdsItr1(form, row, target, leftovers, tdsTotal);
        else if (form === 'ITR-4') writeTdsItr4(form, row, target, leftovers, tdsTotal);
        else writeTdsItr23(form, row, target, leftovers, tdsTotal);
      } else {
        writeTcs(form, target, row, leftovers, tcsTotal);
      }
    }

    let tdsRupeeTotal = 0;
    if (form === 'ITR-1' || form === 'ITR-4') {
      const rowsWritten = target.TDSonOthThanSals.TDSonOthThanSal
        ?? target.TDSonOthThanSals.TDSonOthThanSalDtls
        ?? [];
      tdsRupeeTotal = rowsWritten
        .reduce((sum: number, row: AnyRec) => sum + (row.ClaimOutOfTotTDSOnAmtPaid ?? row.TDSClaimed ?? 0), 0);
      target.TDSonOthThanSals.TotalTDSonOthThanSals = tdsRupeeTotal;
    } else {
      tdsRupeeTotal = target.ScheduleTDS2.TDSOthThanSalaryDtls
        .reduce((sum: number, row: AnyRec) => sum + (row.TaxDeductCreditDtls?.TaxClaimedOwnHands ?? 0), 0);
      target.ScheduleTDS2.TotalTDSonOthThanSals = tdsRupeeTotal;
    }
    const tcsRupeeTotal = target.ScheduleTCS.TCS
      .reduce((sum: number, row: AnyRec) => sum
        + (row.AmtTCSClaimedThisYear ?? row.TCSClaimedThisYearDtls?.TCSAmtCollOwnHand ?? 0), 0);
    target.ScheduleTCS.TotalSchTCS = tcsRupeeTotal;
    return {
      sectionTotals: {
        head: 'tdsTcs',
        grossThisSection: (tdsRupeeTotal + tcsRupeeTotal) * 100,
        tds: tdsRupeeTotal * 100,
        tcs: tcsRupeeTotal * 100,
      },
      leftovers,
    };
  },
};
