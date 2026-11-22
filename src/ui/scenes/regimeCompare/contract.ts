import type { CopyKey } from '../../session/copy.types';
import type { Regime, RegimeVM } from '../../session/vm';

/** A7 of the advisory: the recommendation is explained, never enforced. */
const REASON_KEYS: Record<string, CopyKey> = {
  lower_total: 'regime.reason.lowerTotal',
  belated_locked: 'regime.reason.belatedLocked',
  tie_default_new: 'regime.reason.tieDefaultNew',
};

export function reasonKey(code: string): CopyKey | null {
  return REASON_KEYS[code] ?? null;
}

/** Bar height in whole percent; a zero-tax pair is zero height, never NaN. */
export function barHeight(taxPaise: number, vm: RegimeVM): number {
  const worst = Math.max(...vm.cards.map((card) => card.taxPaise));
  if (worst <= 0) return 0;
  return Math.round((Math.max(taxPaise, 0) / worst) * 100);
}

export interface RegimeCompareProps {
  onNext: () => void;
  onBack?: () => void;
}

export type Picked = Regime | null;
