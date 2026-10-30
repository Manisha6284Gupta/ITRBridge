import { describe, expect, it } from 'vitest';
import { barPercent, estimate, formatTyping, groupIndian, readAmount } from '../../../../src/ui/scenes/_landingPage/calc';
import { STEPS, pickForm, stepAt } from '../../../../src/ui/scenes/_landingPage/data';

describe('the landing calculator', () => {
  it('groups rupees the Indian way as the reader types', () => {
    expect(groupIndian('')).toBe('');
    expect(groupIndian('12')).toBe('12');
    expect(groupIndian('1234')).toBe('1,234');
    expect(groupIndian('120000')).toBe('1,20,000');
    expect(groupIndian('1200000')).toBe('12,00,000');
    expect(groupIndian('10000000')).toBe('1,00,00,000');
  });

  it('keeps only digits, so a stray letter never lands in the box', () => {
    expect(formatTyping('12k000')).toBe('12,000');
    expect(formatTyping('12,00,000')).toBe('12,00,000');
    // What is shown must still be readable by the engine, or typing would break the figures.
    expect(readAmount(formatTyping('1200000'))).toEqual({ paise: 120000000 });
  });

  it('reads rupees into integer paise, and tolerates commas', () => {
    expect(readAmount('1200000')).toEqual({ paise: 120000000 });
    expect(readAmount('12,00,000')).toEqual({ paise: 120000000 });
    expect(readAmount('150000.50')).toEqual({ paise: 15000050 });
  });

  it('refuses what it cannot read instead of guessing a zero', () => {
    expect(readAmount('')).toEqual({ error: 'empty' });
    expect(readAmount('12k')).toEqual({ error: 'notANumber' });
    expect(readAmount('-5')).toEqual({ error: 'notANumber' });
    expect(readAmount('123456789')).toEqual({ error: 'tooLarge' });
  });

  it('settles both rules for an income', () => {
    const out = estimate(120000000, 15000000);
    expect(out.newTotal).toBeGreaterThanOrEqual(0);
    expect(out.oldTotal).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(out.newTotal)).toBe(true);
    expect(Number.isInteger(out.oldTotal)).toBe(true);
  });

  it('leaves no tax on an income below the new-rule exemption', () => {
    expect(estimate(70000000, 0).newTotal).toBe(0);
  });

  it('lets the engine cap 80C, so the page cannot overstate a deduction', () => {
    const atCap = estimate(150000000, 15000000);
    const overCap = estimate(150000000, 50000000);
    expect(overCap.oldTotal).toBe(atCap.oldTotal);
  });

  it('scales a bar against the taller side, never above 100', () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(100, 50)).toBe(100);
    expect(barPercent(0, 0)).toBe(0);
  });
});

describe('the scroll stage', () => {
  it('shows the first step at the start and the last at the end', () => {
    expect(stepAt(0)).toBe(0);
    expect(stepAt(1)).toBe(STEPS.length - 1);
  });

  it('advances once per quarter of the track', () => {
    expect(stepAt(0.1)).toBe(0);
    expect(stepAt(0.3)).toBe(1);
    expect(stepAt(0.55)).toBe(2);
    expect(stepAt(0.99)).toBe(3);
  });

  it('survives a junk progress value', () => {
    expect(stepAt(Number.NaN)).toBe(0);
    expect(stepAt(-1)).toBe(0);
    expect(stepAt(2)).toBe(STEPS.length - 1);
  });

  it('gives every step all four detail groups', () => {
    for (const step of STEPS) {
      expect(step.give.length).toBeGreaterThan(0);
      expect(step.read.length).toBeGreaterThan(0);
      expect(step.write.length).toBeGreaterThan(0);
      expect(step.refuse.length).toBeGreaterThan(0);
    }
  });
});

describe('the form picker', () => {
  it('suggests ITR-1 for salary and interest only', () => {
    expect(pickForm(['salary', 'other']).form).toBe('ITR-1');
  });

  it('moves to ITR-2 for capital gains, and says why', () => {
    const pick = pickForm(['salary', 'capital']);
    expect(pick.form).toBe('ITR-2');
    expect(pick.reasons.length).toBeGreaterThan(0);
  });

  it('puts books business in ITR-3', () => {
    expect(pickForm(['business']).form).toBe('ITR-3');
  });

  it('keeps presumptive income in ITR-4 only while nothing else disqualifies it', () => {
    expect(pickForm(['presumptive']).form).toBe('ITR-4');
    expect(pickForm(['presumptive', 'crypto']).form).toBe('ITR-3');
  });

  it('asks for nothing when nothing is ticked', () => {
    expect(pickForm([])).toEqual({ form: null, reasons: [] });
  });

  it('never lists more than three reasons', () => {
    expect(pickForm(['capital', 'crypto', 'foreign', 'agri']).reasons.length).toBeLessThanOrEqual(3);
  });
});
