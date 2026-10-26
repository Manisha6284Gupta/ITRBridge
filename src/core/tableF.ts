// Core Table F set-off (review 2026-10-26): the ONLY owner of the cross-schedule
// rule that maps Schedule BFLA same-head set-off plus the current-year HP loss
// set-off onto Table F's two CG ranges. capGains applies these paise amounts to
// its own quarter fields; Task 20 reconciles Schedule BFLA against the same
// numbers. Cross-schedule reconciliation lives in core, never in a plugin.
import type { HpLossSetOffByHead, LossFrag } from '../modules/types';

export interface TableFSetOff {
  /** Set-off against ShortTermUnder20Per (STCG 111A @20%), paise. */
  stcg20: number;
  /** Set-off against LongTermUnder12_5Per (112A + 112 @12.5%), paise. */
  ltcg12_5: number;
}

export function tableFSetOff(
  loss: LossFrag | undefined,
  hpByHead: HpLossSetOffByHead | undefined,
): TableFSetOff {
  const bfla = loss?.bfla ?? [];
  const bflaTotal = (head: string): number =>
    bfla.filter((row) => row.head === head).reduce((total, row) => total + row.amount, 0);
  return {
    stcg20: bflaTotal('STCG20Per') + (hpByHead?.stcg111a ?? 0),
    ltcg12_5: bflaTotal('LTCG12_5Per') + (hpByHead?.ltcg112a ?? 0) + (hpByHead?.ltcg112 ?? 0),
  };
}
