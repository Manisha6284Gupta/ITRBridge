// Task 23: the utility import rejects non-ASCII bytes, so every outgoing
// string is sanitised before the JSON leaves the app. NBSP becomes an ordinary
// space; other non-ASCII characters are stripped. A string that would vanish
// entirely is a typed error, never a silently blanked field.
import { describe, expect, it } from 'vitest';
import { AsciiSanitizeError, sanitizeForUtility } from '../../src/core/asciiSanitizer';

describe('sanitizeForUtility', () => {
  it('turns a non-breaking space into an ordinary space', () => {
    expect(sanitizeForUtility({ name: 'Ravi\u00A0Kumar' })).toEqual({ name: 'Ravi Kumar' });
  });

  it('strips non-ASCII characters and keeps printable ASCII', () => {
    expect(sanitizeForUtility({ nam: 'Rāmeš ₹' })).toEqual({ nam: 'Rme ' });
    expect(sanitizeForUtility({ nam: 'Rāmeš ₹ 2026' })).toEqual({ nam: 'Rme  2026' });
  });

  it('walks nested objects and arrays', () => {
    expect(sanitizeForUtility({
      rows: [{ note: 'Rāmeš' }, { note: 'ok' }],
      meta: { city: 'Puṇe' },
    })).toEqual({
      rows: [{ note: 'Rme' }, { note: 'ok' }],
      meta: { city: 'Pue' },
    });
  });

  it('leaves non-string values untouched', () => {
    expect(sanitizeForUtility({
      count: 3,
      flag: true,
      nothing: null,
      amount: 1_250,
    })).toEqual({
      count: 3,
      flag: true,
      nothing: null,
      amount: 1_250,
    });
  });

  it('does not mutate the input', () => {
    const input = { nam: 'Rāmeš', nested: { city: 'Puṇe' } };
    const output = sanitizeForUtility(input);

    expect(output).not.toBe(input);
    expect(input).toEqual({ nam: 'Rāmeš', nested: { city: 'Puṇe' } });
    expect(output).toEqual({ nam: 'Rme', nested: { city: 'Pue' } });
  });

  it('keeps an already-empty string (absence is not a corrupt value)', () => {
    expect(sanitizeForUtility({ nam: '' })).toEqual({ nam: '' });
  });

  it('keeps a string that becomes a single space from NBSP', () => {
    expect(sanitizeForUtility({ nam: '\u00A0' })).toEqual({ nam: ' ' });
  });

  it('throws a typed error instead of blanking a non-ASCII-only field', () => {
    let thrown: unknown;
    try {
      sanitizeForUtility({ address: { city: '₹' } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AsciiSanitizeError);
    expect((thrown as AsciiSanitizeError).path).toBe('address.city');
    expect((thrown as AsciiSanitizeError).message).toMatch(/address\.city/);
  });

  it('names an array element in the error path', () => {
    let thrown: unknown;
    try {
      sanitizeForUtility({ rows: [{ note: 'ok' }, { note: 'Ω' }] });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AsciiSanitizeError);
    expect((thrown as AsciiSanitizeError).path).toBe('rows[1].note');
  });
});
