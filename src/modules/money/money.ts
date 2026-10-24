// Paise-exact money strings. Amounts are decimal strings ("1234.56"); every
// operation runs on integer paise (BigInt), never on floats. Formatting always
// returns two decimals with a plain "-" sign and no thousands separators.

export class ParseAmountError extends Error {
  constructor(cell: string) {
    super(`Cannot read the amount "${cell}".`);
    this.name = 'ParseAmountError';
  }
}

/** Trust-boundary validator for integer-paise contract values (engine/core/gates). */
export class MoneyError extends Error {
  constructor(
    public code: 'MONEY_NOT_INTEGER' | 'MONEY_NEGATIVE',
    message: string,
  ) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function assertMoney(value: unknown, label: string, allowNegative = false): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new MoneyError('MONEY_NOT_INTEGER', `${label} must be an integer paise amount, got ${String(value)}`);
  }
  if (!allowNegative && value < 0) {
    throw new MoneyError('MONEY_NEGATIVE', `${label} must be >= 0, got ${value}`);
  }
}

/**
 * Filing-boundary conversion: integer paise -> whole rupees, nearest rupee,
 * halves away from zero. Internal contract values stay paise; the compiled
 * ITR JSON is rupee-denominated (schema maxima are rupees).
 */
export function toRupees(paise: number): number {
  assertMoney(paise, 'toRupees', true);
  const value = BigInt(paise);
  const sign = value < 0n ? -1 : 1;
  const abs = value < 0n ? -value : value;
  const whole = abs / 100n + (abs % 100n >= 50n ? 1n : 0n);
  return sign * parseInt(whole.toString(), 10);
}

const PAISE = 100n;

/** Strip currency marks and separators; unify the unicode minus. */
function clean(cell: string): string {
  return cell
    .normalize('NFC')
    .replace(/(?:₹|rs\.?|inr)/gi, '')
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/\u2212/g, '-')
    .trim();
}

/** Indian/western thousands out; a decimal comma stays when it is the last mark. */
function normalizeDecimal(value: string, scale: number): string | null {
  if (!value.includes(',')) return value;
  const hasDot = value.includes('.');
  const fraction = `\\d{1,${scale}}`;

  if (hasDot) {
    if (value.lastIndexOf(',') > value.lastIndexOf('.')) {
      // "1.234,56": dots group, comma is decimal.
      return new RegExp(`^\\d{1,3}(?:\\.\\d{3})*,${fraction}$`).test(value)
        ? value.replace(/\./g, '').replace(',', '.')
        : null;
    }
    // "1,23,456.78" (Indian) or "1,234.56" (western).
    const grouped =
      new RegExp(`^\\d{1,2}(?:,\\d{2})*,\\d{3}(?:\\.${fraction})?$`).test(value) ||
      new RegExp(`^\\d{1,3}(?:,\\d{3})+(?:\\.${fraction})?$`).test(value);
    return grouped ? value.replace(/,/g, '') : null;
  }

  // Commas only: one comma with one or two trailing digits is a decimal
  // comma; anything else is a thousands group. The rule is the same at every
  // scale, because a three-digit group is a thousands group and never a
  // three-decimal comma - reading "1,234" as 1.234 would make a sale a
  // thousand times too small, and the row would still reconcile.
  if (/^\d+,\d{1,2}$/.test(value)) return value.replace(',', '.');
  const grouped =
    /^\d{1,2}(?:,\d{2})*,\d{3}$/.test(value) || /^\d{1,3}(?:,\d{3})+$/.test(value);
  return grouped ? value.replace(/,/g, '') : null;
}

function powerOfTen(exponent: number): bigint {
  let result = 1n;
  for (let index = 0; index < exponent; index += 1) result *= 10n;
  return result;
}

/** An exact decimal string at `scale` places as an integer, e.g. "4.681" at 3 -> 4681n. */
function toUnits(value: string, scale: number): bigint {
  const [whole, fraction = ''] = value.split('.');
  const padded = fraction.padEnd(scale, '0');
  return BigInt(whole) * powerOfTen(scale) + (padded === '' ? 0n : BigInt(padded));
}

function formatPaise(paise: bigint): string {
  const negative = paise < 0n;
  const absolute = negative ? -paise : paise;
  const whole = absolute / PAISE;
  const fraction = absolute % PAISE;
  return `${negative ? '-' : ''}${whole}.${fraction.toString().padStart(2, '0')}`;
}

/**
 * A profile may declare that its file states more than two decimals. Values are
 * still booked in paise: the extra decimals are rounded half away from zero.
 */
const MIN_SCALE = 2;
const MAX_SCALE = 4;

function checkedScale(scale: number): void {
  if (!Number.isInteger(scale) || scale < MIN_SCALE || scale > MAX_SCALE) {
    throw new Error(`Money scale must be ${MIN_SCALE}, ${MAX_SCALE - 1} or ${MAX_SCALE}.`);
  }
}

/**
 * Round an integer stated at `scale` decimals to a paise string (half away
 * from zero, so -4.685 at three decimals is -4.69).
 */
export function unitsToPaise(units: bigint, scale: number): string {
  checkedScale(scale);
  const factor = powerOfTen(scale - 2);
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const rounded = factor === 1n ? absolute : (absolute + factor / 2n) / factor;
  return formatPaise(negative ? -rounded : rounded);
}

/**
 * The value a float artifact represents at the declared scale, or null when the
 * extra digits carry real precision. A double that prints 771.5319999999999
 * states 771.532; 4.6815 states a genuine fourth decimal and is refused.
 */
function floatNoiseUnits(value: string, scale: number): bigint | null {
  const match = /^(\d+)\.(\d+)$/.exec(value);
  if (!match) return null;
  const fraction = match[2];
  if (fraction.length <= scale) return null;
  const raw = BigInt(match[1]) * powerOfTen(fraction.length) + BigInt(fraction);
  const factor = powerOfTen(fraction.length - scale);
  const rounded = (raw + factor / 2n) / factor;
  const stated = rounded * factor;
  const difference = raw > stated ? raw - stated : stated - raw;
  // Below 10^-(scale+6): the extra digits are the binary float's tail, not a
  // fourth/fifth decimal the file meant to state.
  return difference * 1_000_000n < powerOfTen(fraction.length - scale) ? rounded : null;
}

/**
 * Parse one cell into an exact integer at `scale` decimals. With
 * `allowFloatNoise`, a value whose extra digits are only the binary-float tail
 * of a stated-scale amount is rounded to that amount; otherwise more decimals
 * than the scale are an error, never a silent round.
 */
export function parseAmountUnits(cell: string, scale: number, allowFloatNoise = false): bigint {
  checkedScale(scale);
  let value = clean(cell);
  if (value === '') throw new ParseAmountError(cell);

  let negative = false;
  if (value.startsWith('(') && value.endsWith(')')) {
    negative = true;
    value = value.slice(1, -1);
  }
  if (value.startsWith('(') || value.includes(')')) throw new ParseAmountError(cell);
  if (value.startsWith('-')) {
    negative = !negative;
    value = value.slice(1);
  }
  if (value.endsWith('-')) {
    negative = !negative;
    value = value.slice(0, -1);
  }
  if (value.includes('-')) throw new ParseAmountError(cell);

  value = normalizeDecimal(value, scale) ?? '';
  let units: bigint;
  if (new RegExp(`^\\d+(?:\\.\\d{1,${scale}})?$`).test(value)) {
    units = toUnits(value, scale);
  } else {
    const artifact = allowFloatNoise ? floatNoiseUnits(value, scale) : null;
    if (artifact === null) throw new ParseAmountError(cell);
    units = artifact;
  }
  return negative ? -units : units;
}

/**
 * Parse a cell that states up to `scale` decimals, rounded to the paisa.
 * A blank cell or more decimals than the scale is an error, never a silent zero.
 */
export function parseAmountAt(cell: string, scale: number, allowFloatNoise = false): string {
  return unitsToPaise(parseAmountUnits(cell, scale, allowFloatNoise), scale);
}

/**
 * Parse one cell into a paise-exact decimal string. Accepts ₹/Rs./INR marks,
 * parenthesized negatives, leading/trailing minus, Indian (1,23,456.78) and
 * western (1,234.56) grouping, and a decimal comma when it is unambiguous.
 * A blank cell or more than two decimals is an error, never a silent zero.
 */
export function parseAmount(cell: string): string {
  return parseAmountAt(cell, 2);
}

const paiseOf = (amount: string): bigint => parseAmountUnits(amount, 2);

/** Decimal string addition without float leaks: "0.10" + "0.20" = "0.30". */
export function addMoney(a: string, b: string): string {
  return formatPaise(paiseOf(a) + paiseOf(b));
}

/** Flip the direction; zero stays zero (never "-0.00"). */
export function negate(amount: string): string {
  return formatPaise(-paiseOf(amount));
}

/** Absolute paise string: "-1.00" -> "1.00". */
export function magnitude(amount: string): string {
  const paise = paiseOf(amount);
  return formatPaise(paise < 0n ? -paise : paise);
}

/** 1 for money to the seller, -1 for money away; zero counts as positive. */
export function moneySign(amount: string): 1 | -1 {
  return parseAmount(amount).startsWith('-') ? -1 : 1;
}

/**
 * Split one amount across shares (summing to 1) in integer paise. Earlier
 * parts take the floor; the last part takes the remainder, so the parts always
 * sum back to the amount exactly (the GST split's "no lost paisa" rule).
 */
export function splitMoney(amount: string, shares: number[]): string[] {
  if (shares.length === 0) throw new Error('splitMoney needs at least one share.');
  if (shares.some((share) => !(share >= 0))) throw new Error('splitMoney shares cannot be negative.');
  const totalPaise = paiseOf(amount);
  const total = totalPaise < 0n ? -totalPaise : totalPaise;
  const sign = totalPaise < 0n ? -1n : 1n;
  let allocated = 0n;
  return shares.map((share, index) => {
    const part =
      index === shares.length - 1
        ? total - allocated
        : (total * BigInt(Math.round(share * 10_000))) / 10_000n;
    if (part < 0n) throw new Error('splitMoney shares exceed the amount.');
    allocated += part;
    return formatPaise(sign * part);
  });
}

// --- Paise adapter (ITRBridge): the only bridge between parser decimal
// strings and engine integer paise. Both directions fail loudly on values a
// JS number cannot carry exactly; they never round silently. ---

const MAX_SAFE_PAISE = BigInt(Number.MAX_SAFE_INTEGER);

/** Parser decimal string -> engine integer paise. */
export function toPaise(amount: string): number {
  const units = parseAmountUnits(amount, 2);
  if (units > MAX_SAFE_PAISE || units < -MAX_SAFE_PAISE) {
    throw new RangeError(`Amount "${amount}" exceeds the safe paise range.`);
  }
  return Number(units);
}

/** Engine integer paise -> plain decimal string (two decimals, no separators). */
export function fromPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Paise must be a safe integer, got ${paise}.`);
  }
  return formatPaise(BigInt(paise));
}
