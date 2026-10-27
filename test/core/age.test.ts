import { describe, expect, it } from 'vitest';
import { ageFromDob } from '../../src/core/age';

describe('ageFromDob (previous-year end 2026-03-31)', () => {
  it('turns 60 on 31 Mar 2026 (band 60)', () => expect(ageFromDob('1966-03-31', '2026-03-31')).toBe(60));
  it('turns 60 on 1 Apr 2026 (band 18 for FY 2025-26)', () => expect(ageFromDob('1966-04-01', '2026-03-31')).toBe(18));
  it('turns 80 on 31 Mar 2026 (band 80)', () => expect(ageFromDob('1946-03-31', '2026-03-31')).toBe(80));
  it('turns 80 on 1 Apr 2026 (band 60 for FY 2025-26)', () => expect(ageFromDob('1946-04-01', '2026-03-31')).toBe(60));
  it('rejects an invalid date', () => expect(() => ageFromDob('1966-02-30', '2026-03-31')).toThrow(/DOB/));
  it('rejects a DOB after the reference date', () => expect(() => ageFromDob('2026-04-01', '2026-03-31')).toThrow(/DOB/));
});
