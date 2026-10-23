// Task 6: schedule-view capital-gains row calculator. The engine's own
// absorption path in compute.ts stays raw; this module produces NOMINAL
// rupee-grid bucket taxes (before basic-exemption absorption and s.71 set-off —
// never equal to TaxResult.specialTaxTotal) for schedule display, plus the
// breakup rows Task 13 plugin writers feed to Schedule CG / 112A.
// Money = integer paise; losses pass through negative.
import type { CGResult, CGRow } from '../types';
import { assertMoney } from '../money/money';
import { paiseMul, rupeeRound } from './compute';
import { CG } from './constants';

export function computeCG(rows: CGRow[]): CGResult {
  const breakup = rows.map((r) => {
    assertMoney(r.sale, `${r.kind} sale`);
    assertMoney(r.cost, `${r.kind} cost`);
    assertMoney(r.expenses, `${r.kind} expenses`);
    return { ...r, net: r.sale - r.cost - r.expenses };
  });
  const bucketNet = (kind: CGRow['kind']): number =>
    breakup.filter((r) => r.kind === kind).reduce((a, r) => a + r.net, 0);
  return {
    stcg111aTax: rupeeRound(paiseMul(Math.max(0, bucketNet('111a')), CG.STCG111A_BP)),
    // Aggregate exemption (s.112A(2)): one ₹1,25,000 slice across ALL rows.
    ltcg112aTax: rupeeRound(paiseMul(Math.max(0, bucketNet('112a') - CG.LTCG112A_EXEMPT), CG.LTCG112A_BP)),
    ltcg112Tax: rupeeRound(paiseMul(Math.max(0, bucketNet('112')), CG.LTCG112_BP)),
    breakup,
  };
}
