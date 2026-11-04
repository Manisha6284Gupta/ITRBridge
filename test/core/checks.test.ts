import { describe, expect, it } from 'vitest';
import { leftOutSchedules } from '../../src/core/checks';

describe('leftOutSchedules', () => {
  it('names a schedule that had content and was removed', () => {
    expect(
      leftOutSchedules(
        { ScheduleSI: { TotSplRateInc: 1 } },
        {},
        { ScheduleSI: {} },
      ),
    ).toEqual(['ScheduleSI']);
  });

  it('does not name a schedule that was never composed', () => {
    // The skeleton pre-fills every optional schedule, so an unchanged one is absent by design:
    // naming it would make every return look incomplete.
    expect(leftOutSchedules({ ScheduleSI: {} }, {}, { ScheduleSI: {} })).toEqual([]);
  });

  it('does not name a schedule the file kept', () => {
    expect(
      leftOutSchedules(
        { ScheduleSI: { TotSplRateInc: 1 } },
        { ScheduleSI: { TotSplRateInc: 1 } },
        { ScheduleSI: {} },
      ),
    ).toEqual([]);
  });

  it('names only the removed ones when the file keeps the rest', () => {
    expect(
      leftOutSchedules(
        { ScheduleSI: { TotSplRateInc: 1 }, ScheduleAL: { MovableAsset: {} } },
        { ScheduleSI: { TotSplRateInc: 1 } },
        { ScheduleSI: {}, ScheduleAL: {} },
      ),
    ).toEqual(['ScheduleAL']);
  });
});
