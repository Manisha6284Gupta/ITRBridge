import type { CopyKey } from '../../session/copy.types';
import type { FormKey } from '../../scenes/_contract';
import type { FormReasonCode } from '../../../modules/engine/gates';

/**
 * The sentence for each reason the form rule can give. Exhaustive on purpose: a new reason code
 * fails the compile until it has a sentence here, and `reasonKey` throws if one ever slips through
 * at runtime — a code printed to a person is exactly what §1 principle 4 forbids.
 */
const REASON_KEYS: Record<FormReasonCode, CopyKey> = {
  stcg111a: 'form.reason.stcg111a',
  ltcg112: 'form.reason.ltcg112',
  slabRateGain: 'form.reason.slabRateGain',
  ltcg112aAboveExempt: 'form.reason.ltcg112aAboveExempt',
  capitalLossThisYear: 'form.reason.capitalLossThisYear',
  capitalLossBroughtForward: 'form.reason.capitalLossBroughtForward',
  businessLossBroughtForward: 'form.reason.businessLossBroughtForward',
  lossCarriedForward: 'form.reason.lossCarriedForward',
  vda: 'form.reason.vda',
  winnings: 'form.reason.winnings',
  housesAboveTwo: 'form.reason.housesAboveTwo',
  intraday: 'form.reason.intraday',
  incomeAbove50L: 'form.reason.incomeAbove50L',
  manualDisqualifier: 'form.reason.manualDisqualifier',
  presumptiveWithinItr4: 'form.reason.presumptiveWithinItr4',
  presumptiveBlocked: 'form.reason.presumptiveBlocked',
  businessHead: 'form.reason.businessHead',
  noDisqualifiers: 'form.reason.noDisqualifiers',
};

export function reasonKey(code: FormReasonCode): CopyKey {
  const key = REASON_KEYS[code];
  if (key === undefined) throw new Error(`no sentence for form reason: ${String(code)}`);
  return key;
}

export interface VerdictProps {
  form: FormKey;
  /** The engine's own reason codes. An empty list means it recorded none. */
  reasons: FormReasonCode[];
}
