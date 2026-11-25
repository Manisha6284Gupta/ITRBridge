import { describe, expect, it } from 'vitest';
import { localToday } from '../../src/core/today';

describe('localToday', () => {
  it('reads the calendar day in this computer\'s time zone', () => {
    expect(localToday(new Date(2026, 7, 1, 0, 30))).toBe('2026-08-01');
    expect(localToday(new Date(2026, 0, 2, 9, 5))).toBe('2026-01-02');
    expect(localToday(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('does not take the day from the world clock', () => {
    // In India this instant is still 31 July in UTC, but the local day is 1 August.
    const india = new Date('2026-08-01T00:30:00+05:30');
    expect(localToday(india)).toBe(
      `${india.getFullYear()}-${String(india.getMonth() + 1).padStart(2, '0')}-${String(india.getDate()).padStart(2, '0')}`,
    );
  });
});
