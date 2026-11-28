import type { ManualAnswers } from './answers';
import { STATES } from './states';

export interface HouseProblem {
  field?: string;
  message: string;
}

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const number = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const rows = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => row !== null && typeof row === 'object')
    : [];
const decimal = (value: number | undefined): boolean =>
  value !== undefined && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
const accountNumber = (value: string): boolean =>
  !/^0+$/.test(value) &&
  /^[a-zA-Z0-9]([\/-]?(((\d*[1-9]\d*)*[a-zA-Z\/-])|(\d*[1-9]\d*[a-zA-Z]*))+)*[0-9]*$/.test(value);

/** Page-level checks shared with the converter, so an invalid house never reaches compilation. */
export function houseProblem(values: Partial<ManualAnswers>): HouseProblem | null {
  const properties = rows(values.house);
  if (properties.length === 0) return null;
  const coOwners = rows(values.houseCoOwners);
  const loans = rows(values.houseLoans);
  const bad = (field: string | undefined, message: string): HouseProblem => ({ field, message });

  for (const [index, row] of coOwners.entries()) {
    const property = number(row.property);
    if (property === undefined || !Number.isInteger(property) || property < 1 || property > properties.length) {
      return bad(`houseCoOwners.${index}.property`, `Co-owner ${index + 1}: choose a property from the list.`);
    }
  }
  for (const [index, row] of loans.entries()) {
    const property = number(row.property);
    if (property === undefined || !Number.isInteger(property) || property < 1 || property > properties.length) {
      return bad(`houseLoans.${index}.property`, `Home loan ${index + 1}: choose a property from the list.`);
    }
  }

  const selfOccupiedCategories = new Set<string>();
  for (const [index, row] of properties.entries()) {
    const label = `Property ${index + 1}`;
    const base = `house.${index}`;
    if (row.type !== 'self_occupied' && row.type !== 'let_out') {
      return bad(`${base}.type`, `${label}: choose whether this is the home you live in or a let-out property.`);
    }
    if (text(row.addrDetail) === '') return bad(`${base}.addrDetail`, `${label}: enter the address.`);
    if (text(row.addrDetail).length > 50) return bad(`${base}.addrDetail`, `${label}: the address must be 50 characters or fewer.`);
    if (text(row.city) === '') return bad(`${base}.city`, `${label}: enter the city.`);
    if (text(row.city).length > 50) return bad(`${base}.city`, `${label}: the city must be 50 characters or fewer.`);
    if (!STATES.some((state) => state.name === row.state)) return bad(`${base}.state`, `${label}: choose a state.`);
    if (row.type === 'let_out' && number(row.rent) === undefined) {
      return bad(`${base}.rent`, `${label}: enter the rent received, including zero if it was vacant.`);
    }

    const ownShare = number(row.share) ?? 100;
    if (!decimal(ownShare) || ownShare <= 0 || ownShare > 100) {
      return bad(`${base}.share`, `${label}: your share must be more than 0 and at most 100, with at most two decimals.`);
    }
    const own = coOwners
      .map((co, coIndex) => ({ co, coIndex }))
      .filter(({ co }) => number(co.property) === index + 1);
    for (const { co, coIndex } of own) {
      const name = text(co.name);
      if (name === '') return bad(`houseCoOwners.${coIndex}.name`, `${label}, co-owner ${coIndex + 1}: enter the name.`);
      if (name.length > 125) return bad(`houseCoOwners.${coIndex}.name`, `${label}, co-owner ${coIndex + 1}: the name must be 125 characters or fewer.`);
      const share = number(co.share);
      if (!decimal(share) || share === undefined || share <= 0 || share >= 100) {
        return bad(`houseCoOwners.${coIndex}.share`, `${label}, co-owner ${coIndex + 1}: the share must be more than 0 and less than 100, with at most two decimals.`);
      }
      const pan = text(co.pan).toUpperCase();
      if (pan !== '' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        return bad(`houseCoOwners.${coIndex}.pan`, `${label}, co-owner ${coIndex + 1}: enter a valid PAN or leave it blank.`);
      }
    }
    if (own.length > 0 && number(row.share) === undefined) {
      return bad(`${base}.share`, `${label}: enter your own share as well as the co-owners' shares.`);
    }
    if (ownShare < 100 && own.length === 0) {
      return bad(`${base}.share`, `${label}: your share is below 100%, so add the other co-owner rows.`);
    }
    const coTotal = own.reduce((sum, { co }) => sum + (number(co.share) ?? 0), 0);
    if (Math.abs(ownShare + coTotal - 100) > 0.001) {
      return bad(`${base}.share`, `${label}: your share plus the co-owners' shares must add to 100%.`);
    }

    const propertyLoans = loans
      .map((loan, loanIndex) => ({ loan, loanIndex }))
      .filter(({ loan }) => number(loan.property) === index + 1);
    let loanInterest = 0;
    for (const { loan, loanIndex } of propertyLoans) {
      const loanLabel = `${label}, home loan ${loanIndex + 1}`;
      const field = `houseLoans.${loanIndex}`;
      if (loan.lenderType !== 'B' && loan.lenderType !== 'I') return bad(`${field}.lenderType`, `${loanLabel}: choose the lender type.`);
      if (text(loan.lenderName) === '') return bad(`${field}.lenderName`, `${loanLabel}: enter the lender name.`);
      if (text(loan.lenderName).length > 125) return bad(`${field}.lenderName`, `${loanLabel}: the lender name must be 125 characters or fewer.`);
      const account = text(loan.accountNo);
      if (account === '' || account.length > 20 || !accountNumber(account)) {
        return bad(`${field}.accountNo`, `${loanLabel}: enter a valid loan account number of at most 20 characters.`);
      }
      if (typeof loan.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(loan.date)) {
        return bad(`${field}.date`, `${loanLabel}: enter the loan date.`);
      }
      const total = number(loan.totalLoan);
      const outstanding = number(loan.outstanding);
      const interest = number(loan.interest);
      if (total === undefined || outstanding === undefined || interest === undefined || total < 0 || outstanding < 0 || interest < 0) {
        return bad(field, `${loanLabel}: enter the total loan, outstanding amount and interest.`);
      }
      if (outstanding > total) return bad(`${field}.outstanding`, `${loanLabel}: the outstanding amount cannot be greater than the total loan.`);
      if (row.type === 'self_occupied' && loan.qualifiesFor2L !== 'yes' && loan.qualifiesFor2L !== 'no') {
        return bad(`${field}.qualifiesFor2L`, `${loanLabel}: say whether this loan was for buying or building.`);
      }
      loanInterest += interest;
    }
    if (propertyLoans.length > 0 && number(row.interestPaid) !== undefined && number(row.interestPaid) !== loanInterest) {
      return bad(`${base}.interestPaid`, `${label}: the total interest and the home-loan rows disagree.`);
    }
    if (row.type === 'self_occupied' && (propertyLoans.length > 0 ? loanInterest : (number(row.interestPaid) ?? 0)) > 0) {
      const loanCategories = new Set(propertyLoans.map(({ loan }) => loan.qualifiesFor2L));
      if (loanCategories.size > 1) {
        return bad(undefined, `${label}: the home loans mix purchase/construction with repair or pre-1999 purposes. One aggregate cap cannot apply.`);
      }
      const category = propertyLoans.length > 0
        ? propertyLoans[0].loan.qualifiesFor2L === 'yes' ? 'buy' : 'other'
        : row.loanPurpose;
      if (category !== 'buy' && category !== 'other') {
        return bad(`${base}.loanPurpose`, `${label}: say whether the loan was for buying or building.`);
      }
      selfOccupiedCategories.add(category);
    }
  }

  if (selfOccupiedCategories.size > 1) {
    return bad(undefined, 'Self-occupied homes mix purchase/construction loans with repair or pre-1999 loans. One aggregate interest cap cannot apply; correct the loan purpose or use the income-tax utility.');
  }
  return null;
}
