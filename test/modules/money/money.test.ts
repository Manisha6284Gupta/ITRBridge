import { describe, expect, it } from 'vitest';
import {
  addMoney,
  fromPaise,
  magnitude,
  MoneyError,
  moneySign,
  negate,
  parseAmount,
  parseAmountAt,
  ParseAmountError,
  splitMoney,
  toPaise,
  toRupees,
} from '../../../src/modules/money/money';

const READS: ReadonlyArray<readonly [string, string]> = [
  ['₹ 2,499.00', '2499.00'],
  ['(1,234.00)', '-1234.00'],
  ['1,23,456.78', '123456.78'],
  ['1.234,56', '1234.56'],
  ['1234,56', '1234.56'],
  ['0,5', '0.50'],
  ['1,23,456', '123456.00'],
  ['1,234', '1234.00'],
  ['-45', '-45.00'],
  [' 0 ', '0.00'],
  ['(₹ 410.00)', '-410.00'],
  ['Rs. 1,000.5', '1000.50'],
  ['− 7.25', '-7.25'],
];

describe('parseAmount', () => {
  it.each(READS)('reads %s as %s', (cell, expected) => {
    expect(parseAmount(cell)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '(1,234', '1.234', '₹', '-', '1,2,3', '1234,567'])(
    'rejects %j',
    (cell) => {
      expect(() => parseAmount(cell)).toThrow(ParseAmountError);
    },
  );
});

describe('parseAmountAt', () => {
  it.each([
    ['4.681', 3, '4.68'],
    ['4.685', 3, '4.69'],
    ['4.68', 2, '4.68'],
    ['-4.681', 3, '-4.68'],
    ['-4.685', 3, '-4.69'],
    ['1,234.567', 3, '1234.57'],
    ['0.0', 3, '0.00'],
  ])('reads %s at scale %i as %s', (cell, scale, expected) => {
    expect(parseAmountAt(cell, scale)).toBe(expected);
  });

  it('keeps a three-digit comma group a thousands group at every scale', () => {
    // A decimal comma carries one or two digits; a three-digit group is a
    // thousands group. At three decimals, reading "1,234" as 1.234 would make
    // a sale a thousand times too small, and the row would still reconcile -
    // so the rule is the same at every scale.
    expect(parseAmountAt('1,234', 3)).toBe('1234.00');
    expect(parseAmountAt('12,345', 3)).toBe('12345.00');
    expect(parseAmountAt('0,500', 3)).toBe('500.00');
    expect(parseAmountAt('1,23', 3)).toBe('1.23');
    expect(parseAmountAt('1,23,456.78', 3)).toBe('123456.78');
    expect(parseAmountAt('1,234', 2)).toBe('1234.00');
  });

  it('refuses a cell with more decimals than the declared scale', () => {
    expect(() => parseAmountAt('4.6815', 3)).toThrow(ParseAmountError);
    expect(() => parseAmountAt('4.6815', 3, true)).toThrow(ParseAmountError);
    expect(() => parseAmount('4.681')).toThrow(ParseAmountError);
  });

  it('rounds a float artifact of a stated-scale amount only when the profile allows it', () => {
    expect(parseAmountAt('771.5319999999999', 3, true)).toBe('771.53');
    expect(() => parseAmountAt('771.5319999999999', 3)).toThrow(ParseAmountError);
    // A genuine fourth decimal is not an artifact: 4.6815 is exactly halfway
    // between two three-decimal values, so rounding it would be a guess.
    expect(() => parseAmountAt('4.6815', 3, true)).toThrow(ParseAmountError);
    expect(() => parseAmountAt('4.68149', 3, true)).toThrow(ParseAmountError);
  });

  it('keeps parseAmount at two decimals', () => {
    expect(parseAmount('1234.56')).toBe('1234.56');
    expect(() => parseAmount('1234.567')).toThrow(ParseAmountError);
  });
});

describe('addMoney', () => {
  it('adds exact paise strings without float leaks', () => {
    expect(addMoney('0.10', '0.20')).toBe('0.30');
    expect(addMoney('123456.78', '0.22')).toBe('123457.00');
    expect(addMoney('-1.00', '0.50')).toBe('-0.50');
    expect(addMoney('-2.50', '-2.50')).toBe('-5.00');
  });
});

describe('negate', () => {
  it('flips the sign and keeps the paise-exact format', () => {
    expect(negate('45.19')).toBe('-45.19');
    expect(negate('-45.19')).toBe('45.19');
    expect(negate('0.00')).toBe('0.00');
  });
});

describe('moneySign', () => {
  it('reports the direction of the amount', () => {
    expect(moneySign('0.01')).toBe(1);
    expect(moneySign('-0.01')).toBe(-1);
    expect(moneySign('0.00')).toBe(1);
  });
});

describe('toPaise', () => {
  it('bridges parser decimal strings into integer paise', () => {
    expect(toPaise('1,23,456.78')).toBe(12345678);
    expect(toPaise('-0.01')).toBe(-1);
    expect(toPaise('0.00')).toBe(0);
  });

  it('fails loudly instead of guessing', () => {
    expect(() => toPaise('')).toThrow(ParseAmountError);
    expect(() => toPaise('4.681')).toThrow(ParseAmountError);
    // Beyond the JS safe-integer range: must refuse, never round silently.
    expect(() => toPaise('99999999999999999.99')).toThrow(RangeError);
  });
});

describe('fromPaise', () => {
  it('bridges integer paise back to a plain decimal string', () => {
    expect(fromPaise(-12345678)).toBe('-123456.78');
    expect(fromPaise(-1)).toBe('-0.01');
    expect(fromPaise(0)).toBe('0.00');
  });

  it('round-trips every parseAmount output exactly', () => {
    for (const [, expected] of READS) {
      expect(fromPaise(toPaise(expected))).toBe(expected);
    }
  });

  it('refuses a non-safe-integer paise value', () => {
    expect(() => fromPaise(2 ** 53)).toThrow(RangeError);
    expect(() => fromPaise(0.5)).toThrow(RangeError);
  });
});

describe('safe-paise boundary', () => {
  it('accepts exactly the safe limit and refuses one paisa beyond it', () => {
    expect(toPaise('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER);
    expect(() => toPaise('90071992547409.92')).toThrow(RangeError);
    expect(() => toPaise('-90071992547409.92')).toThrow(RangeError);
  });

  it('formats the safe limits and negative zero without a sign leak', () => {
    expect(fromPaise(Number.MAX_SAFE_INTEGER)).toBe('90071992547409.91');
    expect(fromPaise(-Number.MAX_SAFE_INTEGER)).toBe('-90071992547409.91');
    expect(fromPaise(-0)).toBe('0.00');
  });
});

describe('magnitude', () => {
  it('strips the sign and keeps the paise-exact format', () => {
    expect(magnitude('-1.25')).toBe('1.25');
    expect(magnitude('1.25')).toBe('1.25');
    expect(magnitude('0.00')).toBe('0.00');
  });
});

describe('splitMoney', () => {
  it('splits without losing a paisa', () => {
    expect(splitMoney('0.01', [0.5, 0.5])).toEqual(['0.00', '0.01']);
    expect(splitMoney('100.00', [0.33, 0.33, 0.34])).toEqual(['33.00', '33.00', '34.00']);
    expect(splitMoney('-1.00', [0.5, 0.5])).toEqual(['-0.50', '-0.50']);
  });
});

describe('toRupees', () => {
  it('converts paise to whole rupees with halves away from zero', () => {
    expect(toRupees(0)).toBe(0);
    expect(toRupees(49)).toBe(0);
    expect(toRupees(50)).toBe(1);
    expect(toRupees(149)).toBe(1);
    expect(toRupees(150)).toBe(2);
    expect(toRupees(5_000_000)).toBe(50_000);
    expect(toRupees(-18_000_000)).toBe(-180_000);
    expect(toRupees(-150)).toBe(-2);
  });

  it('rejects non-integer paise', () => {
    expect(() => toRupees(1.5)).toThrow(MoneyError);
  });
});
