// Task 8: form eligibility gates — the decision procedure from the itr-wala
// reference form-selector.md (AY 2026-27), resolved with the plan's Task 8
// cascade. Every hit is recorded as a reason; the form is the final verdict.
// Resident-only engine: NR/RNOR is rejected upstream by the UI, not here.
import type { CGResult, NormalizedIncome } from '../types';
import { EngineError } from './compute';
import { assertMoney } from '../money/money';
import { CASH_SHARE_MAX_BP, CG, GATE_LIMITS, PRESUMPTIVE_CAPS, PRESUMPTIVE_MIN_BP } from './constants';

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
  /**
   * Losses of earlier years still carried forward (`LossFrag.cfl`), paise. ITR-1 and ITR-4 have no
   * ScheduleCFL, so any amount here rules them out (E5).
   */
  carriedForward: number;
  /**
   * This year's house-property loss that could not be set off, paise — the part that must be
   * carried forward (E6). Not the whole loss: a loss fully set off leaves nothing to record.
   */
  hpCurrentLoss: number;
  /** Manual ITR-1/4 blockers: foreign assets/RSU held, directorship, unlisted shares, 194N. */
  disqualifiers?: string[];
}

/**
 * Why a form was chosen, as stable codes. The sentence lives in the copy deck (`form.reason.*`),
 * so a person never reads an engine name or a section number (§1 principle 4). A code that has no
 * sentence is a loud failure in the screen, never a fallback printed verbatim.
 */
export type FormReasonCode =
  | 'stcg111a'
  | 'ltcg112'
  | 'slabRateGain'
  | 'ltcg112aAboveExempt'
  | 'capitalLossThisYear'
  | 'capitalLossBroughtForward'
  | 'businessLossBroughtForward'
  | 'lossCarriedForward'
  | 'vda'
  | 'winnings'
  | 'housesAboveTwo'
  | 'intraday'
  | 'incomeAbove50L'
  | 'manualDisqualifier'
  | 'presumptiveWithinItr4'
  | 'presumptiveBlocked'
  | 'businessHead'
  | 'noDisqualifiers';

export type FormChoice =
  | { form: 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4'; reasons: FormReasonCode[] }
  | { error: string[] };

export function selectForm(input: GateInput): FormChoice {
  // Trust boundary: the six money inputs and the HP count are validated here —
  // a NaN/invalid total would silently read as "below the ₹50L cap".
  assertMoney(input.totalIncome, 'totalIncome');
  assertMoney(input.fnoTurnover, 'fnoTurnover');
  assertMoney(input.intradayTurnover, 'intradayTurnover');
  assertMoney(input.agricultural, 'agricultural');
  assertMoney(input.bflLoss, 'bflLoss');
  assertMoney(input.capitalLossBf, 'capitalLossBf');
  assertMoney(input.carriedForward, 'carriedForward');
  assertMoney(input.hpCurrentLoss, 'hpCurrentLoss');
  assertMoney(input.stcgSlab ?? 0, 'stcgSlab');
  assertMoney(input.specialPlus.vda ?? 0, 'vda');
  assertMoney(input.specialPlus.winnings ?? 0, 'winnings');
  assertMoney(input.presumptive.turnover, 'presumptive.turnover');
  assertMoney(input.presumptive.profit, 'presumptive.profit');
  assertMoney(input.presumptive.cashShare, 'presumptive.cashShare');
  if (!Number.isInteger(input.hpCount) || input.hpCount < 0) {
    throw new EngineError('HPCOUNT_NOT_INTEGER', `hpCount must be a non-negative integer, got ${String(input.hpCount)}`);
  }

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

  const reasons: FormReasonCode[] = [];
  const rows = input.capitalGains.breakup;
  const business = input.presumptive.applicable || input.fnoTurnover > 0 || input.intradayTurnover > 0;

  // The form verdict must key on the same CG rows the engine taxes — an
  // incoherent caller pairing silently selects on different numbers.
  const sumKind = (kind: '111a' | '112a' | '112'): number =>
    rows.filter((r) => r.kind === kind).reduce((a, r) => a + r.net, 0);
  const declared: Array<['111a' | '112a' | '112', number, number]> = [
    ['111a', sumKind('111a'), input.specialPlus.stcg111a],
    ['112a', sumKind('112a'), input.specialPlus.ltcg112a],
    ['112', sumKind('112'), input.specialPlus.ltcg112],
  ];
  for (const [kind, fromRows, fromSpecial] of declared) {
    if (fromRows !== fromSpecial) {
      throw new EngineError(
        'CG_INCOHERENT',
        `capitalGains rows total ${fromRows} paise for ${kind} but specialPlus has ${fromSpecial} - build both from one row set`,
      );
    }
  }

  // ITR-1/4 hard disqualifiers (form-selector.md): any 111A, any non-112A CG
  // (including slab-rate), any capital loss, VDA, winnings, B/F loss of any
  // head, >1 house property, total income > ₹50 L, manual answers.
  const sum112a = rows.filter((r) => r.kind === '112a').reduce((a, r) => a + r.net, 0);
  // ITR-1/4's ₹50L cap excludes positive 112A up to the ₹1.25L exemption
  // (ITR-4 rule #267). A negative 112A is never added back.
  const gateIncome = input.totalIncome - Math.min(Math.max(0, sum112a), CG.LTCG112A_EXEMPT);
  if (rows.some((r) => r.kind === '111a' && r.net !== 0)) reasons.push('stcg111a');
  if (rows.some((r) => r.kind === '112' && r.net !== 0)) reasons.push('ltcg112');
  if ((input.stcgSlab ?? 0) !== 0) reasons.push('slabRateGain');
  if (sum112a > CG.LTCG112A_EXEMPT) reasons.push('ltcg112aAboveExempt');
  if (rows.some((r) => r.net < 0)) reasons.push('capitalLossThisYear');
  if (input.capitalLossBf > 0) reasons.push('capitalLossBroughtForward');
  if (input.bflLoss > 0) reasons.push('businessLossBroughtForward');
  // A carried-forward loss, or this year's unabsorbed house-property loss, has to be written in
  // ScheduleCFL. ITR-1 and ITR-4 have no such schedule, so either one rules them out (E5, E6).
  if (input.carriedForward + input.hpCurrentLoss > 0) reasons.push('lossCarriedForward');
  if ((input.specialPlus.vda ?? 0) > 0) reasons.push('vda');
  if ((input.specialPlus.winnings ?? 0) > 0) reasons.push('winnings');
  if (input.hpCount > 2) reasons.push('housesAboveTwo');
  // Intraday (speculative) income has no ITR-4 schedule; ITR-3 only
  // (form-selector.md "common mistakes": ITR-4 filed by an intraday trader).
  if (input.intradayTurnover > 0) reasons.push('intraday');
  if (gateIncome > GATE_LIMITS.income50L) reasons.push('incomeAbove50L');
  if ((input.disqualifiers ?? []).length > 0) reasons.push('manualDisqualifier');

  // ITR-4 presumptive eligibility: 44AD within ₹3 Cr when cash receipts are
  // ≤5% of turnover else ₹2 Cr; 44ADA within ₹75 L when cash ≤5% else ₹50 L;
  // AND at least the statutory minimum profit (44AD 8% cash / 6% digital,
  // 44ADA 50%) — below the floor the filer is not a valid presumptive filer.
  const p = input.presumptive;
  const cashShareOk = p.cashShare * 10_000 <= p.turnover * CASH_SHARE_MAX_BP;
  const minProfitOk = p.section === '44AD'
    ? p.profit * 10_000 >= p.cashShare * PRESUMPTIVE_MIN_BP.ad44Cash + (p.turnover - p.cashShare) * PRESUMPTIVE_MIN_BP.ad44Digital
    : p.section === '44ADA'
      ? p.profit * 10_000 >= p.turnover * PRESUMPTIVE_MIN_BP.ada44
      : false;
  const within44AdaCap = p.turnover <= PRESUMPTIVE_CAPS.ada50l
    || (cashShareOk && p.turnover <= PRESUMPTIVE_CAPS.ada75l);
  // Profit above turnover is refused (ITR-3 rules 102/103, ITR-4 rules 8/13),
  // so ITR-4 is never chosen for a return the plugin will refuse.
  const presumptiveOk = p.applicable && minProfitOk && p.profit <= p.turnover
    && ((p.section === '44AD' && p.turnover <= (cashShareOk ? PRESUMPTIVE_CAPS.ad3cr : PRESUMPTIVE_CAPS.ad2cr))
      || (p.section === '44ADA' && within44AdaCap));

  if (business) {
    if (presumptiveOk && reasons.length === 0) {
      return { form: 'ITR-4', reasons: ['presumptiveWithinItr4'] };
    }
    return { form: 'ITR-3', reasons: [...reasons, presumptiveOk ? 'presumptiveBlocked' : 'businessHead'] };
  }
  if (reasons.length > 0) return { form: 'ITR-2', reasons };
  return { form: 'ITR-1', reasons: ['noDisqualifiers'] };
}
