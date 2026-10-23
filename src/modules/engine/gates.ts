// Task 8: form eligibility gates — the decision procedure from the itr-wala
// reference form-selector.md (AY 2026-27), resolved with the plan's Task 8
// cascade. Every hit is recorded as a reason; the form is the final verdict.
// Resident-only engine: NR/RNOR is rejected upstream by the UI, not here.
import type { CGResult, NormalizedIncome } from '../types';
import { CG, GATE_LIMITS, PRESUMPTIVE_CAPS } from './constants';

export interface GateInput extends NormalizedIncome {
  /** F&O (non-speculative) turnover, paise — a business head even for a salaried user. */
  fnoTurnover: number;
  /** Intraday equity (speculative) turnover, paise — a business head. */
  intradayTurnover: number;
  /** computeCG(rows) over the SAME rows that produced `specialPlus` (row net carries losses). */
  capitalGains: CGResult;
  /** Number of house properties (manual input; >1 disqualifies ITR-1/4). */
  hpCount: number;
  /** The selected regime's total income (paise) — the engine's `taxableTotal`. */
  totalIncome: number;
  /** Manual ITR-1/4 blockers: foreign assets/RSU held, directorship, unlisted shares, 194N. */
  disqualifiers?: string[];
}

export type FormChoice =
  | { form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4'; reasons: string[] }
  | { error: string[] };

export function selectForm(input: GateInput): FormChoice {
  // Audit cases are out of scope (s.44AB): combined F&O + intraday turnover ≥ ₹1 Cr.
  if (input.fnoTurnover + input.intradayTurnover >= GATE_LIMITS.auditTurnover1Cr) {
    return {
      error: [
        'combined F&O and intraday turnover is ₹1 crore or more: audit under s.44AB is out of scope for this tool',
      ],
    };
  }
  // Partial integration of agricultural income above ₹5,000 is not modelled.
  if (input.agricultural > GATE_LIMITS.agriItrLimit) {
    return { error: ['agricultural income above ₹5,000 requires partial integration - out of scope for this engine'] };
  }

  const reasons: string[] = [];
  const rows = input.capitalGains.breakup;
  const business = input.presumptive.applicable || input.fnoTurnover > 0 || input.intradayTurnover > 0;

  // ITR-1/4 hard disqualifiers (form-selector.md): any 111A, any non-112A CG
  // (including slab-rate), any capital loss, VDA, winnings, B/F loss of any
  // head, >1 house property, total income > ₹50 L, manual answers.
  const sum112a = rows.filter((r) => r.kind === '112a').reduce((a, r) => a + r.net, 0);
  if (rows.some((r) => r.kind === '111a' && r.net !== 0)) reasons.push('any 111A STCG');
  if (rows.some((r) => r.kind === '112' && r.net !== 0)) reasons.push('s.112 LTCG');
  if ((input.stcgSlab ?? 0) !== 0) reasons.push('slab-rate capital gains or loss');
  if (sum112a > CG.LTCG112A_EXEMPT) reasons.push('112A gains above ₹1,25,000');
  if (rows.some((r) => r.net < 0)) reasons.push('current-year capital loss');
  if (input.capitalLossBf > 0) reasons.push('brought-forward capital loss');
  if (input.bflLoss > 0) reasons.push('brought-forward business loss');
  if ((input.specialPlus.vda ?? 0) > 0) reasons.push('VDA (crypto) income');
  if ((input.specialPlus.winnings ?? 0) > 0) reasons.push('lottery/game-show winnings');
  if (input.hpCount > 1) reasons.push('more than one house property');
  if (input.totalIncome > GATE_LIMITS.income50L) reasons.push('total income above ₹50,00,000');
  if ((input.disqualifiers ?? []).length > 0) reasons.push(`manual disqualifier(s): ${input.disqualifiers!.join(', ')}`);

  // ITR-4 presumptive eligibility: 44AD within its turnover cap (₹3 Cr when
  // cash receipts are ≤5% of turnover, else ₹2 Cr) or 44ADA within ₹75 L.
  const p = input.presumptive;
  const cashShareOk = p.cashShare * 20 <= p.turnover; // cash ≤ 5% of turnover
  const presumptiveOk = p.applicable
    && ((p.section === '44AD' && p.turnover <= (cashShareOk ? PRESUMPTIVE_CAPS.ad3cr : PRESUMPTIVE_CAPS.ad2cr))
      || (p.section === '44ADA' && p.turnover <= PRESUMPTIVE_CAPS.ada75l));

  if (business) {
    if (presumptiveOk && reasons.length === 0) {
      return { form: 'ITR-4', reasons: ['presumptive business within ITR-4 limits'] };
    }
    return { form: 'ITR-3', reasons: [...reasons, presumptiveOk ? 'presumptive but ITR-4 is blocked' : 'business head'] };
  }
  if (reasons.length > 0) return { form: 'ITR-2', reasons };
  return { form: 'ITR-1', reasons: ['no disqualifiers'] };
}
