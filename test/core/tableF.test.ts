// Core Table F set-off: the single owner of the BFLA/CYLA -> Table F mapping.
// capGains applies these paise amounts to its own quarter fields; Task 20
// reconciles Schedule BFLA against the same numbers.
import { describe, expect, it } from 'vitest';
import { tableFSetOff } from '../../src/core/tableF';
import type { HpLossSetOffByHead, LossFrag } from '../../src/modules/types';

const hp = (overrides: Partial<HpLossSetOffByHead> = {}): HpLossSetOffByHead => ({
  salary: 0,
  business: 0,
  stcgSlab: 0,
  otherSources: 0,
  stcg111a: 0,
  ltcg112a: 0,
  ltcg112: 0,
  ...overrides,
});

describe('tableFSetOff', () => {
  it('is zero without loss or HP context', () => {
    expect(tableFSetOff(undefined, undefined)).toEqual({ stcg20: 0, ltcg12_5: 0 });
  });

  it('sums the same-head BFLA set-off and the current-year HP set-off per range', () => {
    const loss: LossFrag = {
      cylaBuckets: [],
      bfla: [
        { head: 'STCG20Per', amount: 100 },
        { head: 'LTCG12_5Per', amount: 200 },
        { head: 'HP', amount: 300 },
      ],
      cfl: [],
    };
    expect(tableFSetOff(loss, hp({ stcg111a: 5, ltcg112a: 6, ltcg112: 7 }))).toEqual({
      stcg20: 105,
      ltcg12_5: 213,
    });
  });

  it('ignores BFLA heads that have no Table F range', () => {
    const loss: LossFrag = {
      cylaBuckets: [],
      bfla: [{ head: 'OthSrcExclRaceHorse', amount: 100 }],
      cfl: [],
    };
    expect(tableFSetOff(loss, hp({ salary: 50 }))).toEqual({ stcg20: 0, ltcg12_5: 0 });
  });
});
