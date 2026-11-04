// Both-regime computation (slabs, 87A, surcharge, cess) — ported
// behaviour-for-behaviour from the itr-wala oracle (tax_engine.py
// compute_regime / compute_surcharge / _with_absorption, engine v1.3.0).
// Integer math only: paise amounts, basis-point rates; s.288A/288B rounding is
// nearest ₹10 (= 1,000 paise), half up. The committed golden snapshot proves
// the port; on conflict the oracle wins, never a hand value.
import type { HpLossSetOffByHead, LossFrag, NormalizedIncome, RegimeOutcome, SpecialRateRow, TaxResult } from '../types';
import { EngineError } from './errors';
import { applyLossSetOff, placeBFLossesBucketed } from './losses';

export { EngineError } from './errors';
import { assertMoney } from '../money/money';
import { toRupees } from '../money/money';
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
  CAP_80CCD_1_BP,
  CAP_80CCD_1_GTI_BP,
  NPS_80CCD2_BP,
  CAP_57IIA,
  CAP_80DD,
  CAP_80U,
  CAP_80DDB,
  CAP_80EE,
  CAP_80EEA,
  CAP_80EEB,
  CAP_HP_LOSS_SETOFF,
  CG,
  GATE_LIMITS,
  SECTION_LABELS_FY26 as L,
  type Slab,
} from './constants';

// Project rule: exempt agricultural income must be ≤ ₹5,000 (the engine has no
// partial-integration support; the oracle models no agricultural income at all) —
// the limit lives in GATE_LIMITS (single source, shared with the form gates).
const OLD_ONLY_DEDUCTIONS = [
  '80c', '80ccd_1', '80ccd_1b', '80d', '80e', '80tta_ttb', '80g',
  '80dd', '80u', '80ddb', '80ee', '80eea', '80eeb', '80ggc', '80gga', 'other',
] as const;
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
export function round10r(p: number): number {
  return Math.floor((p + 500) / 1_000) * 1_000;
}

/** Oracle display formatting for warning amounts: whole rupees, western thousands (Python f"{n:,}"). */
export function fmtRs(p: number): string {
  return (rupeeRound(p) / 100).toLocaleString('en-US');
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


function validate(income: NormalizedIncome): void {
  assertMoney(income.salary, 'salary');
  assertMoney(income.salaryExemptAllowances ?? 0, 'salaryExemptAllowances');
  assertMoney(income.professionalTax ?? 0, 'professionalTax');
  assertMoney(income.entertainmentAllowance16ii ?? 0, 'entertainmentAllowance16ii');
  assertMoney(income.dividend, 'dividend');
  assertMoney(income.otherIncome, 'otherIncome');
  assertMoney(income.stcgSlab ?? 0, 'stcgSlab');
  assertMoney(income.familyPension ?? 0, 'familyPension');
  assertMoney(income.employerNps ?? 0, 'employerNps');
  assertMoney(income.basicPlusDa ?? 0, 'basicPlusDa');
  if (pos(income.employerNps ?? 0) > 0 && pos(income.basicPlusDa ?? 0) === 0) {
    throw new EngineError(
      'NPS_BASIC_DA_REQUIRED',
      'Employer NPS (s.80CCD(2)) is claimed but basic+DA is missing/zero - the statutory cap cannot be tested; supply basic+DA.',
    );
  }
  assertMoney(income.houseProperty, 'houseProperty', true);
  assertMoney(income.housePropertyNew, 'housePropertyNew', true);
  assertMoney(income.agricultural, 'agricultural');
  assertMoney(income.capitalLossBf, 'capitalLossBf');
  assertMoney(income.bflLoss, 'bflLoss');
  assertMoney(income.tds ?? 0, 'tds');
  assertMoney(income.tcs ?? 0, 'tcs');
  assertMoney(income.relief89 ?? 0, 'relief89');
  assertMoney(income.hpSelfOccInterest ?? 0, 'hpSelfOccInterest');
  assertMoney(income.hpPreClampNet ?? 0, 'hpPreClampNet', true);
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
  if (income.agricultural > GATE_LIMITS.agriItrLimit) {
    throw new EngineError('AGRI_PARTIAL_INTEGRATION_UNSUPPORTED', `agricultural income (${income.agricultural} paise) exceeds ₹5,000 - partial integration is outside engine scope`);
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
  warnings: string[],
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
  if (dividends > 0 && rateBp > SURCHARGE_CAP_SPECIAL_BP) {
    warnings.push('Surcharge: dividend income attributed top-slab tax for the 15% surcharge cap (approximation; verify for incomes above 2 crore).');
  }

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
    if (buckets.some((b) => b.inTi > 0) && slabIncome > 0) {
      warnings.push('Surcharge marginal relief computed on a proportional income mix at the threshold - cross-check with the portal utility.');
    }
    return { gross: surchargeRaw, relief: Math.min(totalWithSurcharge - (taxAtThr + excess), surchargeRaw) };
  }
  return { gross: surchargeRaw, relief: 0 };
}

/**
 * Oracle single_presumptive_instalment: 44AD/44ADA section present, or the
 * FY 2025-26 legacy shape (no section, no other income). One rule, one source —
 * used by the warning channel here and the interest schedule (Task 24).
 */
export function singlePresumptiveInstalment(income: NormalizedIncome): boolean {
  const p = income.presumptive;
  if (!p.applicable || p.profit <= 0) return false;
  if (p.section !== undefined) return p.section === '44AD' || p.section === '44ADA';
  // shortcut: legacy no-section files infer "presumptive-only" from empty
  // income; the normalizer feeds an explicit section.
  return income.salary === 0 && income.dividend === 0 && income.otherIncome === 0
    && (income.familyPension ?? 0) === 0 && income.houseProperty === 0 && income.housePropertyNew === 0
    && (income.stcgSlab ?? 0) === 0 && income.specialPlus.stcg111a === 0
    && income.specialPlus.ltcg112a === 0 && income.specialPlus.ltcg112 === 0
    && (income.specialPlus.vda ?? 0) === 0 && (income.specialPlus.winnings ?? 0) === 0;
}

/** Salary head after s.16 deductions; shared by the engine and CYLA writer. */
export function salaryHeadNet(income: NormalizedIncome, regime: RegimeKey): number {
  const isNew = regime === 'new';
  const base = pos(income.salary - (isNew ? 0 : pos(income.salaryExemptAllowances ?? 0)));
  const std = Math.min(isNew ? STD_DED_NEW : STD_DED_OLD, base);
  const ptax = isNew ? 0 : pos(income.professionalTax ?? 0);
  const entertainment = isNew ? 0 : pos(income.entertainmentAllowance16ii ?? 0);
  return pos(base - std - ptax - entertainment);
}

function computeRegime(
  income: NormalizedIncome,
  age: 18 | 60 | 80,
  regime: RegimeKey,
  filedLate: boolean,
  hpSetOff = 0,
): {
  tax: TaxResult;
  hpSetOffApplied: number;
  hpCurLoss: number;
  hpCurLossSetOff: number;
  hpSetOffByHead: HpLossSetOffByHead;
  specialRows: SpecialRateRow[];
} {
  const isNew = regime === 'new';
  const slabs = isNew ? NEW_REGIME_SLABS_AY26 : OLD_REGIME_SLABS[age];
  const basicExemption = slabs[0].upto ?? 0;
  // Oracle warning channel (tax_engine.py): strings appended per regime in
  // compute order, verified verbatim by the golden sweep.
  const warnings: string[] = [];

  // Salary head: input is gross net of both-regime exempt-retirement amounts.
  // Exempt allowances (s.16) are an OLD-regime-only subtraction — the new
  // regime taxes them again (golden hra_exempt_old proves the split).
  if (isNew && pos(income.salaryExemptAllowances ?? 0) > 0) {
    warnings.push('New regime: HRA/LTA and other exempt allowances ignored (not available). Retirement exemptions (gratuity, leave encashment, commuted pension) stay exempt - those belong in salary.exempt_retirement, applied in both regimes.');
  }
  if (isNew && pos(income.professionalTax ?? 0) > 0) {
    warnings.push(`New regime: professional tax (${L.professionalTax}) not deductible - ignored.`);
  }
  if (isNew && pos(income.entertainmentAllowance16ii ?? 0) > 0) {
    warnings.push('New regime: entertainment allowance (s.16(ii)) not deductible - ignored.');
  }
  const salaryNet = salaryHeadNet(income, regime);

  const hpBeforeSetOff = isNew ? income.housePropertyNew : income.houseProperty;
  const hpSetOffApplied = Math.min(hpSetOff, Math.max(0, hpBeforeSetOff));
  const hp = hpBeforeSetOff - hpSetOffApplied;
  if (hpSetOffApplied < hpSetOff) {
    warnings.push(
      `BF house-property set-off of ${fmtRs(hpSetOff - hpSetOffApplied)} could not be absorbed in the ${regime} regime - carry it forward.`,
    );
  }
  const hpInterest = pos(income.hpSelfOccInterest ?? 0);
  // shortcut: the ₹30,000 test uses the SUM of self-occupied interest; two
  // small loans can fire where the oracle's per-property test stays silent.
  if (!isNew && hpInterest > 3_000_000) {
    warnings.push(`${L.homeLoanCap}: the 2,00,000 self-occupied cap assumes a loan taken on/after 1-Apr-1999 for purchase/construction completed within 5 years; for repair/renovation or pre-1999 loans the lawful cap is 30,000 - confirm the loan purpose before claiming.`);
  }
  if (isNew && hpInterest > 0) {
    warnings.push(`New regime: self-occupied home-loan interest (${L.homeLoan}) not deductible - ignored.`);
  }
  // New-regime let-out loss: the clamped pair cannot distinguish it from a
  // self-occupied loss, so the raw self-occupied interest presence gates it
  // (golden hp_loss_setoff_carryforward proves the note; house_property_self_occupied
  // proves its absence). Mixed self-occ + let-out-loss portfolios stay silent.
  if (isNew && hp === 0 && income.houseProperty < 0 && hpInterest === 0) {
    warnings.push('New regime: house-property loss cannot be set off against other heads - treated as 0; carry-forward not tracked here.');
  }
  // s.71(3A) clamp: needs the pre-clamp total, which the net pair cannot carry.
  if (!isNew && (income.hpPreClampNet ?? 0) < -CAP_HP_LOSS_SETOFF) {
    warnings.push(`House-property loss capped at 2,00,000 for set-off (${L.hpLossCap}); balance carries forward (not tracked here).`);
  }

  const fp = pos(income.familyPension ?? 0);
  const fpDed = fp > 0 ? Math.min(Math.round(fp / 3), CAP_57IIA[regime]) : 0;
  if (fp > 0) {
    warnings.push(`Family pension: ${L.familyPension} deduction of ${fmtRs(fpDed)} applied (one-third of the pension, capped - available in both regimes).`);
  }
  const otherTotal = income.otherIncome + income.dividend + fp - fpDed;

  if (pos(income.specialPlus.ltcg112) > 0) {
    warnings.push(`${L.otherLtcg} LTCG taxed at 12.5% without indexation. For land/building acquired on/before 22-Jul-2024, tax on that asset is capped at 20% of the INDEXED gain (${L.propertyCap}) - this engine cannot apply that cap; if 20% of the indexed gain is lower, this figure overstates the tax - use the offline utility or a CA for that asset.`);
  }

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
  const hpCurLoss = Math.max(0, -hpBeforeSetOff);
  const hpResidual = pos(-slabGrossRaw);
  const slabGross = pos(slabGrossRaw);
  // The slab pool absorbs first; the per-head split is Schedule CYLA row order
  // (Salary, business, STCG-slab, other sources) — presentational only.
  const hpSetOffByHead: HpLossSetOffByHead = {
    salary: 0,
    business: 0,
    stcgSlab: 0,
    otherSources: 0,
    stcg111a: 0,
    ltcg112a: 0,
    ltcg112: 0,
  };
  let slabAbsorb = hpCurLoss - hpResidual;
  for (const [key, value] of [
    ['salary', salaryNet],
    ['business', business],
    ['stcgSlab', stcgSlab],
    ['otherSources', otherTotal],
  ] as const) {
    if (slabAbsorb <= 0) break;
    const take = Math.min(slabAbsorb, value);
    hpSetOffByHead[key] += take;
    slabAbsorb -= take;
  }
  let setoff = 0;
  for (const key of ['111a', '112a', '112'] as const) {
    if (hpResidual - setoff <= 0) break;
    const take = Math.min(hpResidual - setoff, rem[key]);
    rem[key] -= take;
    setoff += take;
    if (key === '111a') hpSetOffByHead.stcg111a += take;
    else if (key === '112a') hpSetOffByHead.ltcg112a += take;
    else hpSetOffByHead.ltcg112 += take;
  }
  const specialNet = pos(specialTotal - setoff);
  if (setoff > 0) {
    warnings.push(`House-property loss of ${fmtRs(setoff)} set off against capital gains (${L.lossSetoff}) - mirror this in the current-year loss-adjustment schedule.`);
  }
  if (hpResidual - setoff > 0) {
    warnings.push(`House-property loss of ${fmtRs(hpResidual - setoff)} could not be set off this year - carry-forward (Schedule CFL) is not tracked here.`);
  }

  // Deductions. New regime: employer NPS (80CCD(2)) only, capped at 14% of
  // basic+DA; old: Chapter VI-A claims with statutory caps; both regimes cap
  // the total at the slab-side GTI (Ch-VI-A cannot strike special-rate income).
  const ded = new Map<string, number>();
  const basic = pos(income.basicPlusDa ?? 0);
  let nps = pos(income.employerNps ?? 0);
  if (nps > 0) {
    const npsBp = isNew
      ? NPS_80CCD2_BP.new
      : income.employerNpsGovernment === true
        ? NPS_80CCD2_BP.oldGovernment
        : NPS_80CCD2_BP.old;
    if (!isNew && income.employerNpsGovernment === undefined) {
      warnings.push(`Employer NPS (${L.employerNps}): employer category is unknown - 10% cap applied; confirm whether the employer is CGOV/SGOV (14%).`);
    }
    const cap = paiseMul(basic, npsBp);
    if (nps > cap) {
      warnings.push(`Employer NPS (${L.employerNps}) capped at ${npsBp / 100}% of basic+DA = ${fmtRs(round10r(cap))}.`);
    }
    nps = Math.min(nps, cap);
  }
  if (nps > 0) ded.set('80ccd_2', nps);
  let ccd1AllowedOut = 0;
  if (!isNew) {
    const c = Math.min(pos(income.deductionsOld['80c'] ?? 0), CAP_80C);
    if (c > 0) ded.set('80c', c);
    if (pos(income.deductionsOld['80c'] ?? 0) > CAP_80C) {
      warnings.push(`Eligible savings deduction (${L.savings}) capped at 1,50,000.`);
    }
    const ccd1Claim = pos(income.deductionsOld['80ccd_1'] ?? 0);
    if (ccd1Claim > 0) {
      const hasSalary = income.salary > 0;
      const ccd1Basic = pos(income.basicPlusDa ?? 0);
      if (hasSalary && ccd1Basic === 0) {
        throw new EngineError(
          'CCD1_BASIC_DA_REQUIRED',
          'Personal NPS (s.80CCD(1)) is claimed against salary but basic+DA is missing/zero - the 10% sub-cap cannot be tested; supply basic+DA.',
        );
      }
      const ccd1Base = hasSalary ? ccd1Basic : slabGross + specialNet;
      const ccd1Bp = hasSalary ? CAP_80CCD_1_BP : CAP_80CCD_1_GTI_BP;
      const ccd1Cap = paiseMul(ccd1Base, ccd1Bp);
      const ccd1Sub = Math.min(ccd1Claim, ccd1Cap);
      if (ccd1Claim > ccd1Cap) {
        warnings.push(`Personal NPS (s.80CCD(1)) capped at ${ccd1Bp / 100}% of ${hasSalary ? 'basic+DA' : 'gross total income'} = ${fmtRs(round10r(ccd1Cap))}.`);
      }
      const ccd1Allowed = Math.min(ccd1Sub, pos(CAP_80C - c));
      if (ccd1Sub > ccd1Allowed) {
        warnings.push('Chapter VI-A 80C/80CCC/80CCD(1) aggregate capped at 1,50,000.');
      }
      if (ccd1Allowed > 0) ded.set('80ccd_1', ccd1Allowed);
      ccd1AllowedOut = ccd1Allowed;
    }
    const ccd1b = Math.min(pos(income.deductionsOld['80ccd_1b'] ?? 0), CAP_80CCD_1B);
    if (ccd1b > 0) ded.set('80ccd_1b', ccd1b);
    for (const key of ['80d', '80e', '80tta_ttb', '80g', '80ggc', '80gga', 'other'] as const) {
      const v = pos(income.deductionsOld[key] ?? 0);
      if (v > 0) ded.set(key, v);
    }
    for (const [key, cap] of [
      ['80dd', CAP_80DD],
      ['80u', CAP_80U],
      ['80ddb', CAP_80DDB],
      ['80ee', CAP_80EE],
      ['80eea', CAP_80EEA],
      ['80eeb', CAP_80EEB],
    ] as const) {
      const v = pos(income.deductionsOld[key] ?? 0);
      const allowed = Math.min(v, cap);
      if (allowed > 0) ded.set(key, allowed);
      if (v > cap) {
        warnings.push(`${key} deduction (Rs ${toRupees(v)}) capped at Rs ${toRupees(cap)}.`);
      }
    }
  } else {
    // Old-regime-only keys the user claimed: surface loudly, never silently drop.
    // 80tta_ttb is excluded: the normalizer derives it (Task 5 rule), so the
    // engine cannot tell a user claim from an automatic derivation.
    const names: Array<[string, string]> = [
      ['80c', 'eligible savings'],
      ['80ccd_1', 'personal NPS (80CCD(1))'],
      ['80ccd_1b', 'personal NPS'],
      ['80d', 'medical insurance'],
      ['80e', 'education-loan interest'],
      ['80g', 'donations'],
      ['80dd', 'dependent disability'],
      ['80u', 'self disability'],
      ['80ddb', 'specified disease'],
      ['80ee', 'home-loan interest (80EE)'],
      ['80eea', 'affordable home-loan interest'],
      ['80eeb', 'electric-vehicle loan interest'],
      ['80ggc', 'political donations'],
      ['80gga', 'scientific-research donations'],
      ['other', 'other claimed deductions'],
    ];
    const skipped = names.filter(([k]) => pos(income.deductionsOld[k] ?? 0) > 0).map(([, n]) => n);
    if (skipped.length > 0) {
      warnings.push(`New regime: ${skipped.join(', ')} not deductible - ignored (compare with old regime!).`);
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
    const notes: string[] = [];
    if (isNew) {
      // 87A (new): the threshold and marginal relief test s.288A-rounded
      // SLAB-RATE income only; special-rate income is outside 87A. Neither
      // the rebate nor the relief ever touches taxSpecial.
      const slabIncomeRounded = round10r(slabIncome);
      if (slabIncomeRounded <= REBATE87A_NEW.incomeLe) {
        rebate = Math.min(taxSlab, REBATE87A_NEW.max);
      } else {
        const excess = slabIncomeRounded - REBATE87A_NEW.incomeLe;
        mr87a = Math.min(taxSlab, pos(taxSlab - excess));
      }
    } else if (taxableTotal <= REBATE87A_OLD.incomeLe) {
      // Old regime: 111A/112 tax stays rebate-eligible; 112A (s.112A(6)) and
      // VDA/winnings are excluded from the rebate base.
      const tax112a = buckets.filter((b) => b.key === '112a').reduce((a, b) => a + b.tax, 0);
      const taxNo87a = buckets.filter((b) => !b.cap15).reduce((a, b) => a + b.tax, 0);
      rebate = Math.min(pos(taxSlab + taxSpecial - tax112a - taxNo87a), REBATE87A_OLD.max);
      if (rebate > 0 && taxNo87a > 0) {
        notes.push(`Old regime: ${L.rebate} rebate NOT applied against VDA/winnings tax - the claim is arguable but unsupported, and the utility treats special-rate income as outside the rebate.`);
      }
      if (rebate > taxSlab && (t['111a'] > 0 || t['112'] > 0)) {
        notes.push(`Old regime: ${L.rebate} rebate applied against ${L.stcg}/${L.otherLtcg} tax. Statute and ITAT rulings support this, but CPC has disputed similar claims in processing (CBDT Circular 13/2025 takes the department's side); verify the portal accepts the figure before filing.`);
      }
    }
    return {
      buckets,
      taxSpecial,
      rebate,
      mr87a,
      notes,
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
  warnings.push(...chosen.notes);
  // Special-rate income is outside 87A: it can push TOTAL income past the
  // ceiling while the slab-rate income (and therefore the rebate) stays put.
  if (isNew && specialNet > 0 && taxableTotal > REBATE87A_NEW.incomeLe
      && round10r(slabIncome) <= REBATE87A_NEW.incomeLe) {
    warnings.push('Special-rate income is outside 87A; only slab-rate income is tested.');
  }

  // --- Surcharge with the 15% CG/dividend cap and marginal relief ---
  const dividends = pos(income.dividend);
  const cgInTi = chosen.buckets.filter((b) => b.cap15).reduce((a, b) => a + b.inTi, 0);
  const exclIncome = pos(taxableTotal - dividends - cgInTi);
  const tier = surchargeTier(regime, taxableTotal, exclIncome);
  const surcharge = tier === null
    ? { gross: 0, relief: 0 }
    : applySurcharge(tier, after, slabIncome, chosen.buckets, dividends, slabs, taxableTotal, exclIncome, warnings);
  // Oracle keeps the raw net through cess/total; the DISPLAYED field is
  // round(gross) − round(relief) (the two golden fields folded).
  const surchargeRaw = surcharge.gross - surcharge.relief;

  const cess = paiseMul(pos(after + surchargeRaw), CESS_BP);
  // s.89(1) relief is a transcribed Form 10E figure, netted after cess
  // (portal order) and capped at the pre-relief tax. It shrinks the assessed
  // tax that drives 234A/B/C (Explanation 1 to s.234B): callers pass this
  // post-relief `total` to computeInterest.
  const preRelief = pos(after + surchargeRaw + cess);
  const relief89 = Math.min(pos(income.relief89 ?? 0), preRelief);
  if (relief89 > 0) {
    warnings.push(`Relief under ${L.salaryRelief} of ${fmtRs(relief89)} applied - Form 10E must be e-filed BEFORE the return, or CPC disallows the relief and raises a demand.`);
  }
  const total = round10r(pos(preRelief - relief89));

  // Oracle compute()-level notes: single-March presumptive instalment shapes.
  const singlePresumptive = singlePresumptiveInstalment(income);
  const mixedPresumptive = singlePresumptive
    && (salaryNet > 0 || otherTotal > 0 || winnings > 0 || hp > 0
      || pos(income.specialPlus.stcg111a) + pos(income.specialPlus.ltcg112a) + pos(income.specialPlus.ltcg112) + vda + stcgSlab > 0);
  if (mixedPresumptive && total - pos(income.tds ?? 0) - pos(income.tcs ?? 0) >= 1_000_000) {
    warnings.push(`Mixed presumptive and other income: the engine uses a statutory March-only interpretation for ${L.defermentInterest}. AY 2026-27 official utility calculation components charge early-quarter interest on other income. Reconcile instalment interest with the selected official return utility or a CA before using the final payable/refund or regime savings.`);
  }
  if (income.presumptive.applicable && income.presumptive.profit > 0) {
    if (!singlePresumptive) {
      warnings.push('Presumptive section not supplied: using quarterly advance-tax instalments. Confirm eligibility and set presumptive_section to 44AD or 44ADA for the single March instalment. 44AE is unsupported.');
    } else if (income.presumptive.section === undefined) {
      warnings.push('Legacy FY 2025-26 presumptive-only input: retaining the single March instalment. Confirm 44AD/44ADA eligibility and record presumptive_section.');
    }
  }
  if (!isNew && filedLate) {
    warnings.push(`Belated return (${L.belated}): the old regime CANNOT be opted - ${L.regimeElection} requires the choice in a return filed by the ${L.onTimeReturn} due date. Old-regime figures are informational only.`);
  }

  // TaxResult components sit on the oracle's rupee display grid (round() at
  // each output station); `total` alone is s.288B-rounded at paise precision.
  return {
    tax: {
      taxableTotal,
      slabTax: rupeeRound(taxSlab),
      specialTaxTotal: rupeeRound(chosen.taxSpecial),
      rebate87a: rupeeRound(chosen.rebate) + rupeeRound(chosen.mr87a),
      surcharge: rupeeRound(surcharge.gross) - rupeeRound(surcharge.relief),
      cess: rupeeRound(cess),
      total,
      relief89: rupeeRound(relief89),
      special: {
        '111a': rem['111a'],
        '112a': rem['112a'],
        '112': rem['112'],
      },
      ccd1Allowed: ccd1AllowedOut,
      warnings,
    },
    // The engine's own buckets, so Schedule SI states the section each figure was taxed under
    // without recomputing a rate or an exemption anywhere else (E3).
    specialRows: chosen.buckets
      .filter((bucket) => bucket.inTi > 0)
      .map((bucket) => ({
        key: bucket.key,
        income: bucket.inTi,
        rateBp: bucket.rateBp,
        // Exact paise: ScheduleSI rounds the rows to the rupee and must make them add up, so the
        // rounding cannot be done before it.
        tax: bucket.tax,
      })),
    hpSetOffApplied,
    hpCurLoss,
    hpCurLossSetOff: hpCurLoss - Math.max(0, hpResidual - setoff),
    hpSetOffByHead,
  };
}

export function computeBothRegimes(
  income: NormalizedIncome,
  opts: {
    age: 18 | 60 | 80;
    filedLate?: boolean;
    /** Detailed B/F set-off; required when bflLoss/capitalLossBf is non-zero. */
    loss?: LossFrag;
    form?: 'ITR-2' | 'ITR-3';
  },
): RegimeOutcome {
  validate(income);
  if (!opts.loss && (income.bflLoss > 0 || income.capitalLossBf > 0)) {
    throw new EngineError(
      'LOSS_BUCKETS_REQUIRED',
      'Brought-forward loss is present but no loss buckets were supplied - tax cannot be computed without the set-off detail.',
    );
  }
  if (opts.loss && !opts.form) {
    throw new EngineError('LOSS_FORM_REQUIRED', 'A loss form (ITR-2/ITR-3) is required to apply B/F set-off.');
  }
  if (
    opts.loss
    && opts.loss.bfla.length === 0
    && opts.loss.cfl.length === 0
    && (income.bflLoss > 0 || income.capitalLossBf > 0)
  ) {
    throw new EngineError(
      'LOSS_BUCKETS_REQUIRED',
      'Brought-forward loss is present but no BFLA/CFL rows were supplied - supply the set-off/carry-forward rows.',
    );
  }
  if (opts.loss && opts.form) placeBFLossesBucketed(opts.form, opts.loss);
  const effective = opts.loss && opts.form
    ? applyLossSetOff(income, opts.loss, opts.form)
    : income;
  if (effective !== income) validate(effective);
  const hpSetOff = opts.loss?.bfla.find((row) => row.head === 'HP')?.amount ?? 0;
  const filedLate = opts.filedLate ?? false;
  const oldResult = computeRegime(effective, opts.age, 'old', filedLate, hpSetOff);
  const newResult = computeRegime(effective, opts.age, 'new', filedLate, hpSetOff);
  const old = oldResult.tax;
  const nw = newResult.tax;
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
  const applied = opts.loss?.bfla.filter((row) => row.amount > 0) ?? [];
  const lossSetOff = applied.length === 0
    ? undefined
    : {
        total: applied.reduce((sum, row) => sum + row.amount, 0),
        totalRupees: applied.reduce((sum, row) => sum + toRupees(row.amount), 0),
        byHead: applied.map((row) => ({ head: row.head, amount: row.amount })),
      };
  return {
    old,
    new: nw,
    selected,
    reasonCode,
    specialRows: { old: oldResult.specialRows, new: newResult.specialRows },
    ...(lossSetOff === undefined ? {} : { lossSetOff }),
    ...(hpSetOff === 0 ? {} : {
      hpBfLossSetOff: { old: oldResult.hpSetOffApplied, new: newResult.hpSetOffApplied },
    }),
    ...(oldResult.hpCurLoss === 0 && newResult.hpCurLoss === 0 ? {} : {
      hpCurLoss: { old: oldResult.hpCurLoss, new: newResult.hpCurLoss },
      hpCurLossSetOff: { old: oldResult.hpCurLossSetOff, new: newResult.hpCurLossSetOff },
      hpCurLossSetOffByHead: {
        old: oldResult.hpSetOffByHead,
        new: newResult.hpSetOffByHead,
      },
    }),
  };
}
