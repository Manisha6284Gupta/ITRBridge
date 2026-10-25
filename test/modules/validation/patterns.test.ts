import { describe, expect, it } from 'vitest';
import { BSR_CODE, CHALLAN_SERIAL, TAN, isRealDate } from '../../../src/modules/validation/patterns';

describe('shared form patterns', () => {
  it('accepts a real ISO date and rejects an impossible one', () => {
    expect(isRealDate('2026-02-28')).toBe(true);
    expect(isRealDate('2026-02-31')).toBe(false);
    expect(isRealDate('2026/02/28')).toBe(false);
  });

  it('pins the BSR, challan and TAN shapes used by the form writers', () => {
    expect(BSR_CODE.test('0001234')).toBe(true);
    expect(BSR_CODE.test('123')).toBe(false);
    expect(CHALLAN_SERIAL.test('00001')).toBe(true);
    expect(CHALLAN_SERIAL.test('123456')).toBe(false);
    expect(TAN.test('HYDD01619C')).toBe(true);
    expect(TAN.test('BAD')).toBe(false);
  });
});
