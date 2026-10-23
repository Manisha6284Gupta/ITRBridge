// Task 11: prefill.json mapper. The e-filing portal's prefill export is input
// only (camelCase, no CG/business/112A slots); the whitelist comes from the
// official Common Offline Utility key maps (data/prefill/), the contract
// targets from data/prefill-map.json. This is the parse boundary: every value
// is validated, invalid ones are OMITTED and reported with their path, and
// unmapped keys are surfaced — never coerced, zeroed or dropped silently.
import prefillMap from '../../../data/prefill-map.json';
import { toPaise } from '../money/money';
import type {
  IdentityFrag,
  LossFrag,
  NormalizedIncome,
  TaxPaymentsFrag,
  TdsTcsFrag,
} from '../types';

export interface MapPrefillResult {
  mapped: Partial<NormalizedIncome>;
  fragments: {
    identity?: IdentityFrag;
    taxPayments?: TaxPaymentsFrag;
    tdsTcs?: TdsTcsFrag;
    loss?: LossFrag;
  };
  unknownKeys: string[];
  errors: string[];
  ok: boolean;
}

interface ScalarBinding {
  path: string;
  target: string;
}

interface RowBinding {
  rows: string[];
  target: string;
  fields: Record<string, string>;
}

type AnyRec = Record<string, unknown>;

const isObject = (value: unknown): value is AnyRec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
const TAN = /^[A-Z]{4}\d{5}[A-Z]$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,15}(\.\d{1,2})?$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MOBILE = /^\d{10,15}$/;
const DIGITS = /^\d{1,15}$/;

const isRealDate = (text: string): boolean => {
  if (!ISO_DATE.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
};

const absent = (value: unknown): boolean => value === undefined || value === null || value === '';

const SCALAR_TARGETS = new Set([
  'identity.pan',
  'identity.dob',
  'identity.name.first',
  'identity.name.middle',
  'identity.name.last',
  'identity.address.residenceNo',
  'identity.address.residenceName',
  'identity.address.roadOrStreet',
  'identity.address.localityOrArea',
  'identity.address.cityOrTownOrDistrict',
  'identity.address.stateCode',
  'identity.address.countryCode',
  'identity.address.pinCode',
  'identity.email',
  'identity.mobile',
  'income.dividend',
  'income.interest',
  'deductions.80c',
  'deductions.80ccd_1b',
  'deductions.80d',
  'deductions.80e',
  'deductions.80g',
  'deductions.80tta_ttb',
]);
const ROW_TARGETS = new Set(['identity.banks', 'taxPayments', 'tdsSalary', 'tdsOther', 'tcs']);

/** A typo in the mapping table must fail at load, not silently unmapped. */
function assertMap(): void {
  for (const binding of prefillMap.bindings as Array<ScalarBinding | RowBinding>) {
    if ('path' in binding) {
      if (!SCALAR_TARGETS.has(binding.target)) {
        throw new Error(`prefill-map: unknown scalar target "${binding.target}"`);
      }
      if (typeof binding.path !== 'string' || binding.path.trim() === '') {
        throw new Error(`prefill-map: target "${binding.target}" has an empty path`);
      }
    } else {
      if (!ROW_TARGETS.has(binding.target)) {
        throw new Error(`prefill-map: unknown row target "${binding.target}"`);
      }
      if (!Array.isArray(binding.rows) || binding.rows.length === 0) {
        throw new Error(`prefill-map: target "${binding.target}" declares no paths`);
      }
    }
  }
}
assertMap();

function getPath(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const part of path.split('.')) {
    if (!isObject(node)) return undefined;
    node = node[part];
  }
  return node;
}

/**
 * Resolve a row family: the first declared path that is present. A present
 * but non-array value is an error (never a silent skip); non-object rows are
 * reported and ignored.
 */
function resolveRows(
  root: unknown,
  paths: string[],
  errors: string[],
): { path: string; rows: AnyRec[] } | undefined {
  for (const path of paths) {
    const value = getPath(root, path.replace(/\[\]$/, ''));
    if (value === undefined) continue;
    const base = path.replace(/\[\]$/, '');
    if (!Array.isArray(value)) {
      errors.push(`${base}: expected an array of rows`);
      return undefined;
    }
    const rows = value.filter((row): row is AnyRec => isObject(row));
    if (rows.length !== value.length) {
      errors.push(`${base}: ${value.length - rows.length} row(s) are not objects and were ignored`);
    }
    return { path, rows };
  }
  return undefined;
}

/** Required prefill field: a null/blank value is an error, never a dropped row. */
function requirePresent(value: unknown, path: string, errors: string[]): boolean {
  if (absent(value)) {
    errors.push(`${path}: required value is missing`);
    return false;
  }
  return true;
}

/** One rupee→paise conversion; plain amounts with at most 2 decimals only. */
function moneyAt(value: unknown, path: string, errors: string[]): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'number' && typeof value !== 'string') {
    errors.push(`${path}: money must be a number, got ${typeof value}`);
    return undefined;
  }
  const text = String(value);
  if (!MONEY.test(text)) {
    errors.push(`${path}: money "${text}" must be a plain rupee amount with at most 2 decimals`);
    return undefined;
  }
  try {
    return toPaise(text);
  } catch {
    errors.push(`${path}: money "${text}" is outside the safe paise range`);
    return undefined;
  }
}

function textAt(
  value: unknown,
  path: string,
  errors: string[],
  pattern: RegExp,
  label: string,
): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    errors.push(`${path}: ${label} must be a non-empty string`);
    return undefined;
  }
  const text = value.trim();
  if (!pattern.test(text)) {
    errors.push(`${path}: ${label} "${text}" has an invalid format`);
    return undefined;
  }
  return text;
}

/** Case-insensitive identifiers (PAN/TAN/IFSC/BSR are printed uppercase). */
function upperAt(
  value: unknown,
  path: string,
  errors: string[],
  pattern: RegExp,
  label: string,
): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    errors.push(`${path}: ${label} must be a non-empty string`);
    return undefined;
  }
  const text = value.trim().toUpperCase();
  if (!pattern.test(text)) {
    errors.push(`${path}: ${label} "${text}" has an invalid format`);
    return undefined;
  }
  return text;
}

function leafPaths(value: unknown, prefix: string, out: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) leafPaths(item, `${prefix}[]`, out);
    return;
  }
  if (isObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      leafPaths(child, prefix === '' ? key : `${prefix}.${key}`, out);
    }
    return;
  }
  if (value !== undefined && value !== null) out.push(prefix);
}

export function mapPrefill(json: unknown): MapPrefillResult {
  const errors: string[] = [];
  const mapped: Partial<NormalizedIncome> = {};
  const fragments: MapPrefillResult['fragments'] = {};

  if (!isObject(json)) {
    return {
      mapped,
      fragments,
      unknownKeys: [],
      errors: ['<root>: prefill JSON must be an object'],
      ok: false,
    };
  }

  const scalars = (prefillMap.bindings as Array<ScalarBinding | RowBinding>).filter(
    (binding): binding is ScalarBinding => 'path' in binding,
  );
  const rows = (prefillMap.bindings as Array<ScalarBinding | RowBinding>).filter(
    (binding): binding is RowBinding => 'rows' in binding,
  );

  const identity: IdentityFrag = {};
  const name: NonNullable<IdentityFrag['name']> = { first: '', last: '' };
  const address: NonNullable<IdentityFrag['address']> = {};
  const deductions: Record<string, number> = {};
  let dividend: number | undefined;
  let interest: number | undefined;

  for (const binding of scalars) {
    const value = getPath(json, binding.path);
    if (value === undefined || value === null || value === '') continue;
    switch (binding.target) {
      case 'identity.pan':
        identity.pan = upperAt(value, binding.path, errors, PAN, 'PAN');
        break;
      case 'identity.dob': {
        const dob = textAt(value, binding.path, errors, ISO_DATE, 'date');
        if (dob !== undefined && !isRealDate(dob)) {
          errors.push(`${binding.path}: date "${String(value)}" is not a real ISO date`);
        } else if (dob !== undefined) {
          identity.dob = dob;
        }
        break;
      }
      case 'identity.email':
        identity.email = textAt(value, binding.path, errors, EMAIL, 'email');
        break;
      case 'identity.mobile': {
        const mobile = textAt(value, binding.path, errors, MOBILE, 'mobile');
        if (mobile !== undefined) identity.mobile = mobile;
        break;
      }
      case 'identity.name.first':
      case 'identity.name.middle':
      case 'identity.name.last':
        if (typeof value !== 'string' || value.trim() === '') {
          errors.push(`${binding.path}: name part must be a non-empty string`);
          break;
        }
        if (binding.target.endsWith('first')) name.first = value.trim();
        else if (binding.target.endsWith('middle')) name.middle = value.trim();
        else name.last = value.trim();
        break;
      case 'identity.address.residenceNo':
      case 'identity.address.residenceName':
      case 'identity.address.roadOrStreet':
      case 'identity.address.localityOrArea':
      case 'identity.address.cityOrTownOrDistrict':
        if (typeof value !== 'string' && typeof value !== 'number') {
          errors.push(`${binding.path}: address part must be text`);
          break;
        }
        address[binding.target.split('.').pop() as keyof NonNullable<IdentityFrag['address']>] = String(value).trim();
        break;
      case 'identity.address.stateCode':
      case 'identity.address.countryCode':
      case 'identity.address.pinCode': {
        const text = textAt(value, binding.path, errors, DIGITS, 'code');
        if (text !== undefined) {
          address[binding.target.split('.').pop() as keyof NonNullable<IdentityFrag['address']>] = text;
        }
        break;
      }
      case 'income.dividend': {
        const amount = moneyAt(value, binding.path, errors);
        if (amount !== undefined) dividend = (dividend ?? 0) + amount;
        break;
      }
      case 'income.interest': {
        const amount = moneyAt(value, binding.path, errors);
        if (amount !== undefined) interest = (interest ?? 0) + amount;
        break;
      }
      default:
        if (binding.target.startsWith('deductions.')) {
          const key = binding.target.slice('deductions.'.length);
          const amount = moneyAt(value, binding.path, errors);
          if (amount !== undefined) deductions[key] = (deductions[key] ?? 0) + amount;
        }
    }
  }

  if (name.first !== '' || name.last !== '') {
    if (name.first === '' || name.last === '') {
      errors.push('personalInfo.assesseeName: first and last name must both be present');
    } else {
      identity.name = name.middle === undefined ? { first: name.first, last: name.last } : name;
    }
  }
  if (Object.keys(address).length > 0) identity.address = address;
  if (Object.keys(identity).length > 0) fragments.identity = identity;

  const banks: NonNullable<IdentityFrag['banks']> = [];
  const payments: TaxPaymentsFrag['rows'] = [];
  const tdsTcs: TdsTcsFrag['rows'] = [];  const seenPayments = new Set<string>();

  for (const binding of rows) {
    const resolved = resolveRows(json, binding.rows, errors);
    if (resolved === undefined) continue;
    const source = resolved.path;
    const list = resolved.rows;
    list.forEach((row, index) => {
      const base = `${source.replace(/\[\]$/, '')}[${index}]`;
      switch (binding.target) {
        case 'identity.banks': {
          const accountValue = getPath(row, binding.fields.accountNumber);
          const ifscValue = getPath(row, binding.fields.ifsc);
          if (!requirePresent(accountValue, `${base}.${binding.fields.accountNumber}`, errors)) return;
          if (!requirePresent(ifscValue, `${base}.${binding.fields.ifsc}`, errors)) return;
          const accountNumber = upperAt(accountValue, `${base}.${binding.fields.accountNumber}`, errors, DIGITS, 'account number');
          const ifsc = upperAt(ifscValue, `${base}.${binding.fields.ifsc}`, errors, IFSC, 'IFSC');
          if (accountNumber === undefined || ifsc === undefined) return;
          const bankNameValue = getPath(row, binding.fields.bankName);
          const bankName = typeof bankNameValue === 'string' ? bankNameValue.trim() : undefined;
          banks.push(bankName ? { bankName, accountNumber, ifsc } : { accountNumber, ifsc });
          return;
        }
        case 'taxPayments': {
          const dateValue = getPath(row, binding.fields.date);
          const amountValue = getPath(row, binding.fields.amount);
          if (!requirePresent(dateValue, `${base}.${binding.fields.date}`, errors)) return;
          if (!requirePresent(amountValue, `${base}.${binding.fields.amount}`, errors)) return;
          const date = textAt(dateValue, `${base}.${binding.fields.date}`, errors, ISO_DATE, 'date');
          if (date !== undefined && !isRealDate(date)) {
            errors.push(`${base}.${binding.fields.date}: date "${String(dateValue)}" is not a real ISO date`);
            return;
          }
          const amount = moneyAt(amountValue, `${base}.${binding.fields.amount}`, errors);
          if (date === undefined || amount === undefined) return;
          const bsrCodeValue = getPath(row, binding.fields.bsrCode);
          const bsrCode = bsrCodeValue === undefined
            ? undefined
            : upperAt(bsrCodeValue, `${base}.${binding.fields.bsrCode}`, errors, DIGITS, 'BSR code');
          const serialValue = getPath(row, binding.fields.serial);
          const serial = serialValue === undefined
            ? undefined
            : upperAt(serialValue, `${base}.${binding.fields.serial}`, errors, DIGITS, 'challan serial');
          const kind = date <= prefillMap.fyEnd ? 'advance' : 'selfAssessment';
          const key = [kind, date, amount, bsrCode ?? '', serial ?? ''].join('|');
          if (seenPayments.has(key)) {
            errors.push(`${base}: duplicate payment row (same kind/date/amount/challan) - row ignored`);
            return;
          }
          seenPayments.add(key);
          const payment: TaxPaymentsFrag['rows'][number] = { kind, date, amount, source: 'prefill' };
          if (bsrCode !== undefined) payment.bsrCode = bsrCode;
          if (serial !== undefined) payment.serial = serial;
          payments.push(payment);
          return;
        }
        case 'tdsSalary':
        case 'tdsOther':
        case 'tcs': {
          const tanValue = getPath(row, binding.fields.tan);
          if (!requirePresent(tanValue, `${base}.${binding.fields.tan}`, errors)) return;
          const tan = upperAt(tanValue, `${base}.${binding.fields.tan}`, errors, TAN, 'TAN');
          if (tan === undefined) return;
          const preferredValue = getPath(row, binding.fields.amount);
          const fallbackValue = binding.fields.amountFallback === undefined
            ? undefined
            : getPath(row, binding.fields.amountFallback);
          if (!requirePresent(preferredValue, `${base}.${binding.fields.amount}`, errors)
            && (binding.fields.amountFallback === undefined
              || !requirePresent(fallbackValue, `${base}.${binding.fields.amountFallback}`, errors))) {
            return;
          }
          const preferred = moneyAt(preferredValue, `${base}.${binding.fields.amount}`, errors);
          const fallback = binding.fields.amountFallback === undefined
            ? undefined
            : moneyAt(fallbackValue, `${base}.${binding.fields.amountFallback}`, errors);
          const amount = preferred ?? fallback;
          if (amount === undefined) {
            errors.push(`${base}: credit amount is missing`);
            return;
          }
          const nameValue = binding.fields.deductorName === undefined
            ? undefined
            : getPath(row, binding.fields.deductorName);
          const deductorName = typeof nameValue === 'string' && nameValue.trim() !== ''
            ? nameValue.trim()
            : undefined;
          const grossAmount = binding.fields.grossAmount === undefined
            ? undefined
            : moneyAt(getPath(row, binding.fields.grossAmount), `${base}.${binding.fields.grossAmount}`, errors);
          const deductedAmount = binding.fields.deductedAmount === undefined
            ? undefined
            : moneyAt(getPath(row, binding.fields.deductedAmount), `${base}.${binding.fields.deductedAmount}`, errors);
          const rowOut: TdsTcsFrag['rows'][number] = {
            kind: binding.target === 'tcs' ? 'tcs' : 'tds',
            head: binding.target === 'tdsSalary' ? 'salary' : 'other',
            deductorTan: tan,
            amount,
            source: 'prefill',
          };
          if (deductorName !== undefined) rowOut.deductorName = deductorName;
          if (grossAmount !== undefined) rowOut.grossAmount = grossAmount;
          if (deductedAmount !== undefined) rowOut.deductedAmount = deductedAmount;
          tdsTcs.push(rowOut);
          return;
        }
        default:
          return;
      }
    });
  }

  if (banks.length > 0) {
    fragments.identity = { ...(fragments.identity ?? {}), banks };
  }
  if (payments.length > 0) fragments.taxPayments = { rows: payments };
  if (tdsTcs.length > 0) fragments.tdsTcs = { rows: tdsTcs };

  if (dividend !== undefined) mapped.dividend = dividend;
  if (interest !== undefined) mapped.otherIncome = interest;
  const claims: NonNullable<NormalizedIncome['deductionsOld']> = {};
  for (const [key, amount] of Object.entries(deductions)) {
    if (amount > 0) claims[key] = amount;
  }
  if (Object.keys(claims).length > 0) mapped.deductionsOld = claims;

  // Unknown keys: every leaf not covered by a scalar path or a row family.
  const leaves: string[] = [];
  leafPaths(json, '', leaves);
  const scalarPaths = new Set(scalars.map((binding) => binding.path));
  const rowBases = rows.flatMap((binding) => binding.rows.map((path) => path.replace(/\[\]$/, '')));
  const unknownKeys = [...new Set(leaves)].filter((leaf) => {
    if (scalarPaths.has(leaf)) return false;
    return !rowBases.some((base) => leaf === base || leaf.startsWith(`${base}.`) || leaf.startsWith(`${base}[]`));
  });

  return { mapped, fragments, unknownKeys, errors, ok: errors.length === 0 };
}
