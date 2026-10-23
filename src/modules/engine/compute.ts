// Both-regime computation (slabs, 87A, surcharge, cess) — ported
// behaviour-for-behaviour from the itr-wala oracle (tax_engine.py
// compute_regime / compute_surcharge / _with_absorption, engine v1.3.0).
// Integer math only: paise amounts, basis-point rates; s.288A/288B rounding is
// nearest ₹10 (= 1,000 paise), half up. The committed golden snapshot proves
// the port; on conflict the oracle wins, never a hand value.
import type { NormalizedIncome, RegimeOutcome, TaxResult } from '../types';
import {
  NEW_REGIME_SLABS_AY26,
  OLD_REGIME_SLABS,
  STD_DED_NEW,
  STD_DED_OLD,
  REBATE87A_NEW,
  REBATE87A_OLD,
  SURCHARGE_NEW,
  SURCHARGE_OLD,
  CESS_BP,
  RATE_VDA_BP,
  RATE_WINNINGS_BP,
  SURCHARGE_CAP_SPECIAL_BP,
  CAP_80C,
  CAP_80CCD_1B,
  NPS_80CCD2_BP,
  CAP_57IIA,
  CG,
  type Slab,
} from './constants';

export class EngineError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}

// Project rule: exempt agricultural income must be ≤ ₹5,000 (the engine has no
// partial-integration support; the oracle models no agricultural income at all).
const AGRI_CAP_P = 500_000;

const OLD_ONLY_DEDUCTIONS = ['80c', '80ccd_1b', '80d', '80tta_ttb', '80g', 'other'] as const;
const KNOWN_DEDUCTION_KEYS = new Set<string>([...OLD_ONLY_DEDUCTIONS, '80ccd_2']);

type RegimeKey = 'new' | 'old';

/** amount × rateBp / 10,000 rounded half-up — money stays integer paise. */
export function paiseMul(amountP: number, rateBp: number): number {
  return Math.round((amountP * rateBp) / 10_000);
}

/** num/den scaling with exact half-up rounding (num can exceed 2^53). */
function mulRatio(x: number, num: number, den: number): number {
  if (den <= 0) throw new EngineError('RATIO_DEN_ZERO', 'surcharge marginal-relief denominator is zero');
  if (x === 0) return 0;
  const xi = BigInt(Math.max(0, x));
  const ni = BigInt(Math.max(0, num));
  const di = BigInt(den);
  return Number((xi * ni + di / 2n) / di);
}

/** s.288A/288B: nearest ₹10 (= nearest 1,000 paise), half-up. */
function round10r(p: number): number {
  return Math.floor((p + 500) / 1_000) * 1_000;
}

/**
 * Display-station rounding: the oracle keeps raw floats through the pipeline
 * and rounds to whole rupees only at the output fields (round(slab_tax),
 * round(tax_special), round(cess)...). All TaxResult components sit on that
 * rupee grid; exact 50 paise rounds half-to-even (Python round semantics).
 */
export function rupeeRound(p: number): number {
  const q = Math.floor(p / 100);
  const r = p - q * 100;
  if (r < 50) return q * 100;
  if (r > 50) return (q + 1) * 100;
  return ((q % 2 === 0 ? q : q + 1) * 100);
}

function slabTax(slabIncomeP: number, slabs: Slab[]): number {
  let tax = 0;
  let lower = 0;
  for (const { upto, rateBp } of slabs) {
    if (upto === null || slabIncomeP <= upto) {
      tax += paiseMul(Math.max(0, slabIncomeP - lower), rateBp);
      break;
    }
    tax += paiseMul(upto - lower, rateBp);
    lower = upto;
  }
  return tax;
}

const pos = (x: number): number => Math.max(0, x);

export function assertMoney(value: unknown, label: string, allowNegative = false): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new EngineError('MONEY_NOT_INTEGER', `${label} must be an integer paise amount, got ${String(value)}`);
  }
  if (!allowNegative && value < 0) {
    throw new EngineError('MONEY_NEGATIVE', `${label} must be >= 0, got ${value}`);
  }
}

function validate(income: NormalizedIncome): void {
  assertMoney(income.salary, 'salary');
  assertMoney(income.salaryExemptAllowances ?? 0, 'salaryExemptAllowances');
  assertMoney(income.professionalTax ?? 0, 'professionalTax');
  assertMoney(income.dividend, 'dividend');
  assertMoney(income.otherIncome, 'otherIncome');
  assertMoney(income.stcgSlab ?? 0, 'stcgSlab');
  assertMoney(income.familyPension ?? 0, 'familyPension');
  assertMoney(income.employerNps ?? 0, 'employerNps');
  assertMoney(income.basicPlusDa ?? 0, 'basicPlusDa');
  assertMoney(income.houseProperty, 'houseProperty', true);
  assertMoney(income.housePropertyNew, 'housePropertyNew', true);
  assertMoney(income.agricultural, 'agricultural');
  assertMoney(income.capitalLossBf, 'capitalLossBf');
  assertMoney(income.bflLoss, 'bflLoss');
  assertMoney(income.specialPlus.stcg111a, 'specialPlus.stcg111a');
  assertMoney(income.specialPlus.ltcg112a, 'specialPlus.ltcg112a');
  assertMoney(income.specialPlus.ltcg112, 'specialPlus.ltcg112');
  assertMoney(income.specialPlus.vda ?? 0, 'specialPlus.vda');
  assertMoney(income.specialPlus.winnings ?? 0, 'specialPlus.winnings');
  assertMoney(income.presumptive.turnover, 'presumptive.turnover');
  assertMoney(income.presumptive.profit, 'presumptive.profit');
  assertMoney(income.presumptive.cashShare, 'presumptive.cashShare');
  if (income.presumptive.section !== undefined &&
      income.presumptive.section !== '44AD' && income.presumptive.section !== '44ADA') {
    throw new EngineError('PRESUMPTIVE_SECTION_UNSUPPORTED', "presumptive section must be '44AD' or '44ADA' (44AE unsupported — no oracle backing)");
  }
  if (income.agricultural > AGRI_CAP_P) {
    throw new EngineError('AGRI_PARTIAL_INTEGRATION_UNSUPPORTED', `agricultural income (${income.agricultural} paise) exceeds ₹5,000 — partial integration is outside engine scope`);
  }
  for (const [key, value] of Object.entries(income.deductionsOld)) {
    assertMoney(value, `deductionsOld.${key}`);
    if (value > 0 && !KNOWN_DEDUCTION_KEYS.has(key)) {
      throw new EngineError('UNKNOWN_DEDUCTION_KEY', `unknown Chapter VI-A key '${key}' — a typo must not silently cost a deduction`);
    }
  }
}

interface SurchargeTier {
  threshold: number;
  rateBp: number;
  belowBp: number;
  /** 'excl' tiers test total income EXCLUDING dividend/CG (clauses (c)/(d)). */
  measure: 'total' | 'excl';
}

function surchargeTier(regime: RegimeKey, ti: number, exclIncome: number): SurchargeTier | null {
  const [t50, r50] = SURCHARGE_NEW[0];
  const [t1cr, r15] = SURCHARGE_NEW[1];
  const [t2cr, r25] = SURCHARGE_NEW[2];
  const [t5cr, r37] = SURCHARGE_OLD[3];
  const cap = regime === 'new' ? 2500 : 3700;
  if (ti <= t50) return null;
  if (exclIncome > t5cr) return { threshold: t5cr, rateBp: Math.min(r37, cap), belowBp: r25, measure: 'excl' };
  if (exclIncome > t2cr) return { threshold: t2cr, rateBp: r25, belowBp: r15, measure: 'excl' };
  if (ti > t1cr) return { threshold: t1cr, rateBp: r15, belowBp: r50, measure: 'total' };
  return { threshold: t50, rateBp: r50, belowBp: 0, measure: 'total' };
}

interface SpecialBucket {
  key: '111a' | '112a' | '112' | 'vda' | 'winnings';
  /** income counted in total income: AFTER HP set-off, BEFORE exemption/absorption. */
  inTi: number;
  taxable: number;
  rateBp: number;
  tax: number;
  /** dividend/CG tax is never surcharged above 15%; VDA/winnings are outside that cap. */
  cap15: boolean;
}

/**
 * Surcharge on the (slab-tree / capped-15% CG / other-special) tax split plus
 * marginal relief; oracle compute_surcharge L504-581. Returns GROSS surcharge
 * and marginal relief RAW (paise); the caller folds them at the display grid.
 * `slabIncome` is the post-deduction slab-side income recomputed AT the
 * threshold; taxes at the threshold are rebuilt from scaled incomes.
 */
function applySurcharge(
  tier: SurchargeTier,
  after: number,
  slabIncome: number,
  buckets: SpecialBucket[],
  dividends: number,
  slabs: Slab[],
  taxableTotal: number,
  exclIncome: number,
): { gross: number; relief: number } {
  const { rateBp, belowBp, threshold, measure } = tier;
  const apply = (slabAmt: number, cap15Amt: number, restAmt: number, rBp: number): number => {
    // Dividend sits in slab income; when the tier rate exceeds the 15% special
    // cap, the top-slab-rate tax attributed to it moves into the capped bucket.
    const dAt = dividends > 0 && rBp > SURCHARGE_CAP_SPECIAL_BP
      ? Math.min(paiseMul(dividends, slabs[slabs.length - 1].rateBp), slabAmt + restAmt)
      : 0;
    return paiseMul(slabAmt + restAmt - dAt, 10_000 + rBp)
         + paiseMul(cap15Amt + dAt, 10_000 + Math.min(rBp, SURCHARGE_CAP_SPECIAL_BP));
  };

  const cgTax = buckets.filter((b) => b.cap15).reduce((a, b) => a + b.tax, 0);
  const restTax = buckets.filter((b) => !b.cap15).reduce((a, b) => a + b.tax, 0);
  const slabSideTax = pos(after - cgTax - restTax);
  const surchargeRaw = apply(slabSideTax, cgTax, restTax, rateBp) - after;

  // Marginal relief: the taxpayer's mix recomputed AT the threshold. Total
  // tiers shrink every bucket by its IN-TI amount (oracle L560-561, NOT by the
  // taxable amount — differs whenever the 112A exemption or BE absorption made
  // taxable ≠ in_ti); exclusive tiers shrink only the excluded side while
  // dividend/CG buckets stay constant.
  let slabAtThr: number;
  let cap15AtThr: number;
  let restAtThr: number;
  if (measure === 'total') {
    const excessAgg = taxableTotal - threshold;
    const inTiShrink = (b: SpecialBucket): number => pos(b.taxable - mulRatio(b.inTi, excessAgg, taxableTotal));
    slabAtThr = slabTax(mulRatio(slabIncome, threshold, taxableTotal), slabs);
    cap15AtThr = buckets.filter((b) => b.cap15).reduce((a, b) => a + paiseMul(inTiShrink(b), b.rateBp), 0);
    restAtThr = buckets.filter((b) => !b.cap15).reduce((a, b) => a + paiseMul(inTiShrink(b), b.rateBp), 0);
  } else {
    const den = Math.max(1, exclIncome);
    const excessAgg = exclIncome - threshold;
    const inTiShrink = (b: SpecialBucket): number => pos(b.taxable - mulRatio(b.inTi, excessAgg, den));
    const slabExcl = pos(slabIncome - dividends);
    slabAtThr = slabTax(mulRatio(slabExcl, threshold, den) + Math.min(dividends, slabIncome), slabs);
    cap15AtThr = buckets.filter((b) => b.cap15).reduce((a, b) => a + paiseMul(b.taxable, b.rateBp), 0);
    restAtThr = buckets.filter((b) => !b.cap15).reduce((a, b) => a + paiseMul(inTiShrink(b), b.rateBp), 0);
  }
  const taxAtThr = apply(slabAtThr, cap15AtThr, restAtThr, belowBp);
  const excess = measure === 'total' ? taxableTotal - threshold : exclIncome - threshold;
  const totalWithSurcharge = after + surchargeRaw;
  // Gross and relief are returned RAW; the display fold happens once at the
  // TaxResult boundary (round each separately, like the oracle's two fields).
  if (totalWithSurcharge > taxAtThr + excess) {
    return { gross: surchargeRaw, relief: Math.min(totalWithSurcharge - (taxAtThr + excess), surchargeRaw) };
  }
  return { gross: surchargeRaw, relief: 0 };
}

function computeRegime(income: NormalizedIncome, age: 18 | 60 | 80, regime: RegimeKey): TaxResult {
  const isNew = regime === 'new';
  const slabs = isNew ? NEW_REGIME_SLABS_AY26 : OLD_REGIME_SLABS[age];
  const basicExemption = slabs[0].upto ?? 0;

  // Salary head: input is gross net of both-regime exempt-retirement amounts.
  // Exempt allowances (s.16) are an OLD-regime-only subtraction — the new
  // regime taxes them again (golden hra_exempt_old proves the split).
  const exemptAllowances = isNew ? 0 : pos(income.salaryExemptAllowances ?? 0);
  const base = pos(income.salary - exemptAllowances);
  const std = Math.min(isNew ? STD_DED_NEW : STD_DED_OLD, base);
  const ptax = isNew ? 0 : pos(income.professionalTax ?? 0);
  const salaryNet = pos(base - std - ptax);

  const hp = isNew ? income.housePropertyNew : income.houseProperty;

  const fp = pos(income.familyPension ?? 0);
  const fpDed = fp > 0 ? Math.min(Math.round(fp / 3), CAP_57IIA[regime]) : 0;
  const otherTotal = income.otherIncome + income.dividend + fp - fpDed;

  const rem = {
    '111a': pos(income.specialPlus.stcg111a),
    '112a': pos(income.specialPlus.ltcg112a),
    '112': pos(income.specialPlus.ltcg112),
  };
  const vda = pos(income.specialPlus.vda ?? 0);
  const winnings = pos(income.specialPlus.winnings ?? 0);
  const business = pos(income.presumptive.profit);
  const stcgSlab = pos(income.stcgSlab ?? 0);

  const specialTotal = rem['111a'] + rem['112a'] + rem['112'] + vda + winnings;
  const slabGrossRaw = salaryNet + hp + stcgSlab + otherTotal + business;

  // s.71: a HP loss beyond the other slab heads sets off against 111A/112A/112
  // (income stage) — never VDA/winnings; any remainder carries forward.
  const hpResidual = pos(-slabGrossRaw);
  const slabGross = pos(slabGrossRaw);
  let setoff = 0;
  for (const key of ['111a', '112a', '112'] as const) {
    if (hpResidual - setoff <= 0) break;
    const take = Math.min(hpResidual - setoff, rem[key]);
    rem[key] -= take;
    setoff += take;
  }
  const specialNet = pos(specialTotal - setoff);

  // Deductions. New regime: employer NPS (80CCD(2)) only, capped at 14% of
  // basic+DA; old: Chapter VI-A claims with statutory caps; both regimes cap
  // the total at the slab-side GTI (Ch-VI-A cannot strike special-rate income).
  const ded = new Map<string, number>();
  const basic = pos(income.basicPlusDa ?? 0);
  let nps = pos(income.employerNps ?? 0);
  if (basic > 0) nps = Math.min(nps, paiseMul(basic, isNew ? NPS_80CCD2_BP.new : NPS_80CCD2_BP.old));
  if (nps > 0) ded.set('80ccd_2', nps);
  if (!isNew) {
    const c = Math.min(pos(income.deductionsOld['80c'] ?? 0), CAP_80C);
    if (c > 0) ded.set('80c', c);
    const ccd1b = Math.min(pos(income.deductionsOld['80ccd_1b'] ?? 0), CAP_80CCD_1B);
    if (ccd1b > 0) ded.set('80ccd_1b', ccd1b);
    for (const key of ['80d', '80tta_ttb', '80g', 'other'] as const) {
      const v = pos(income.deductionsOld[key] ?? 0);
      if (v > 0) ded.set(key, v);
    }
  }
  const dedTotal = Math.min([...ded.values()].reduce((a, b) => a + b, 0), slabGross);
  const slabIncome = pos(slabGross - dedTotal);

  // s.288A: thresholds and the 87A tests see the rounded total income.
  const taxableTotal = round10r(slabIncome + specialNet);
  const unusedBE = pos(basicExemption - slabIncome);
  const taxSlab = slabTax(slabIncome, slabs);

  const withAbsorption = (order: Array<'111a' | '112a' | '112'>) => {
    // Residents absorb the unused basic exemption into 111A/112A/112 — never
    // VDA/winnings. The 112A ₹1.25L exemption is tax-stage: it reduces the
    // bucket's taxable amount but does NOT leave total income.
    const t: Record<'111a' | '112a' | '112', number> = {
      '111a': rem['111a'],
      '112a': pos(rem['112a'] - CG.LTCG112A_EXEMPT),
      '112': rem['112'],
    };
    let ube = unusedBE;
    for (const key of order) {
      if (ube <= 0) break;
      const take = Math.min(ube, t[key]);
      t[key] -= take;
      ube -= take;
    }
    const buckets: SpecialBucket[] = [
      { key: '111a', inTi: rem['111a'], taxable: t['111a'], rateBp: CG.STCG111A_BP, cap15: true, tax: 0 },
      { key: '112a', inTi: rem['112a'], taxable: t['112a'], rateBp: CG.LTCG112A_BP, cap15: true, tax: 0 },
      { key: '112', inTi: rem['112'], taxable: t['112'], rateBp: CG.LTCG112_BP, cap15: true, tax: 0 },
      { key: 'vda', inTi: vda, taxable: vda, rateBp: RATE_VDA_BP, cap15: false, tax: 0 },
      { key: 'winnings', inTi: winnings, taxable: winnings, rateBp: RATE_WINNINGS_BP, cap15: false, tax: 0 },
    ];
    for (const b of buckets) b.tax = paiseMul(b.taxable, b.rateBp);
    const taxSpecial = buckets.reduce((a, b) => a + b.tax, 0);

    let rebate = 0;
    let mr87a = 0;
    if (isNew) {
      // 87A (new): threshold on TOTAL income; rebate offsets SLAB-RATE tax
      // only; above the limit, marginal relief (min of slab tax, shortfall).
      if (taxableTotal <= REBATE87A_NEW.incomeLe) {
        rebate = Math.min(taxSlab, REBATE87A_NEW.max);
      } else {
        const excess = taxableTotal - REBATE87A_NEW.incomeLe;
        mr87a = Math.min(taxSlab, pos(taxSlab + taxSpecial - excess));
      }
    } else if (taxableTotal <= REBATE87A_OLD.incomeLe) {
      // Old regime: 111A/112 tax stays rebate-eligible; 112A (s.112A(6)) and
      // VDA/winnings are excluded from the rebate base.
      const tax112a = buckets.filter((b) => b.key === '112a').reduce((a, b) => a + b.tax, 0);
      const taxNo87a = buckets.filter((b) => !b.cap15).reduce((a, b) => a + b.tax, 0);
      rebate = Math.min(pos(taxSlab + taxSpecial - tax112a - taxNo87a), REBATE87A_OLD.max);
    }
    return {
      buckets,
      taxSpecial,
      rebate,
      mr87a,
      after: pos(taxSlab + taxSpecial - rebate - mr87a),
    };
  };

  // Absorption order: highest-rate-first is always optimal in the new regime;
  // in the old, 87A interactions make no fixed order best — try all six
  // permutations deterministically and keep the cheapest lawful result.
  const baseOrder: Array<'111a' | '112a' | '112'> = ['111a', '112a', '112'];
  let chosen = withAbsorption(baseOrder);
  if (!isNew && unusedBE > 0) {
    for (const a of baseOrder) {
      for (const b of baseOrder) {
        if (b === a) continue;
        const c = baseOrder.filter((k) => k !== a && k !== b);
        const candidate = withAbsorption([a, b, c[0]]);
        if (candidate.after < chosen.after) chosen = candidate;
      }
    }
  }

  const after = chosen.after;

  // --- Surcharge with the 15% CG/dividend cap and marginal relief ---
  const dividends = pos(income.dividend);
  const cgInTi = chosen.buckets.filter((b) => b.cap15).reduce((a, b) => a + b.inTi, 0);
  const exclIncome = pos(taxableTotal - dividends - cgInTi);
  const tier = surchargeTier(regime, taxableTotal, exclIncome);
  const surcharge = tier === null
    ? { gross: 0, relief: 0 }
    : applySurcharge(tier, after, slabIncome, chosen.buckets, dividends, slabs, taxableTotal, exclIncome);
  // Oracle keeps the raw net through cess/total; the DISPLAYED field is
  // round(gross) − round(relief) (the two golden fields folded).
  const surchargeRaw = surcharge.gross - surcharge.relief;

  const cess = paiseMul(pos(after + surchargeRaw), CESS_BP);
  const total = round10r(pos(after + surchargeRaw + cess));

  // TaxResult components sit on the oracle's rupee display grid (round() at
  // each output station); `total` alone is s.288B-rounded at paise precision.
  return {
    taxableTotal,
    slabTax: rupeeRound(taxSlab),
    specialTaxTotal: rupeeRound(chosen.taxSpecial),
    rebate87a: rupeeRound(chosen.rebate) + rupeeRound(chosen.mr87a),
    surcharge: rupeeRound(surcharge.gross) - rupeeRound(surcharge.relief),
    cess: rupeeRound(cess),
    total,
  };
}

export function computeBothRegimes(
  income: NormalizedIncome,
  opts: { age: 18 | 60 | 80; filedLate?: boolean },
): RegimeOutcome {
  validate(income);
  const old = computeRegime(income, opts.age, 'old');
  const nw = computeRegime(income, opts.age, 'new');
  let selected: 'old' | 'new';
  let reasonCode: string;
  if (opts.filedLate) {
    // s.115BAC(6): opting out needs a return filed by the s.139(1) due date.
    // Old-regime figures stay informational (the oracle warns the same way).
    selected = 'new';
    reasonCode = 'belated_locked';
  } else if (nw.total < old.total) {
    selected = 'new';
    reasonCode = 'lower_total';
  } else if (old.total < nw.total) {
    selected = 'old';
    reasonCode = 'lower_total';
  } else {
    selected = 'new'; // tie → new (oracle: better = "new" if n <= o or belated)
    reasonCode = 'tie_default_new';
  }
  return { old, new: nw, selected, reasonCode };
}
