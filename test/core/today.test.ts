import { describe, expect, it } from 'vitest';
import { indiaToday } from '../../src/core/today';

// A filing date is an Indian civil date, not the date on the person's device.
process.env.TZ = 'UTC';

describe('indiaToday', () => {
  it('reads the Indian day even when the device is on another time zone', () => {
    const filing = new Date('2026-08-01T00:30:00+05:30');
    expect(filing.toISOString().slice(0, 10)).toBe('2026-07-31');
    expect(indiaToday(filing)).toBe('2026-08-01');
  });

  it('keeps the previous Indian day before midnight in India', () => {
    expect(indiaToday(new Date('2026-07-31T23:59:00+05:30'))).toBe('2026-07-31');
  });

  it('reads the new year at the start of January in India', () => {
    expect(indiaToday(new Date('2027-01-01T00:05:00+05:30'))).toBe('2027-01-01');
  });
});
