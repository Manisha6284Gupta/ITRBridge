// Task 7: interest 234A/B/C, ported from the oracle's compute_interest_and_fee
// (itr-wala tax_engine.py L601-730). Pure date/money module: whole-calendar-month
// counting (period starts the day after the anchor; any part of a month counts),
// Rule 119A floors each interest base to ₹100, payments stop the clock
// (s.234A, s.234B(2)). Every statutory value lives in INTEREST_234 (data).
// All amounts are integer paise.
import { EngineError, fmtRs, round10r } from './compute';
import { assertMoney } from '../money/money';
import { INTEREST_234 as I, SECTION_LABELS_FY26 as L } from './constants';

export interface InterestArgs {
  dueDate: Date;
  /** Return filing date; defaults to now (the oracle defaults to "today"). */
  filingDate?: Date;
  /** Total tax liability for the regime (paise, already net of s.89 relief). */
  taxDue: number;
  /** s.288A-rounded total income (paise) — the s.234F fee threshold. */
  totalIncome: number;
  /** Basic exemption for the selected regime (paise); no 234F at or below it. */
  basicExemption: number;
  /** TDS + TCS credits (paise). */
  tds: number;
  /** Advance-tax payments; items dated outside the FY behave as self-assessment. */
  advanceTax?: Array<{ date?: Date; amount: number }>;
  /** Self-assessment payments; undated items count at the filing date. */
  selfAssess?: Array<{ date?: Date; amount: number }>;
  age: 18 | 60 | 80;
  /** 44AD/44ADA single 15-Mar instalment (see compute.singlePresumptiveInstalment). */
  presumptive: boolean;
  hasBusinessIncome: boolean;
  /** Tax attributable to capital gains/dividend/winnings (paise) - D43. */
  specialRateTax?: number;
  /** Date that special-rate tax was paid; on/before FY-end exempts the 234C slice. */
  specialRateTaxPaidBy?: Date;
  /** Revised-return fact: s.234-I applies only inside its statutory window. */
  revisedReturn?: boolean;
  /** First filing date of the original return; defaults to `filingDate`. Drives 234F only. */
  originalFilingDate?: Date;
}

export interface InterestResult {
  a234: number;
  b234: number;
  c234: number;
  /** s.234F late-filing fee (paise): 0 on time/within the exemption, else ₹1,000/₹5,000. */
  f234: number;
  /** s.234-I revised-return fee (paise): 0 outside the window, else ₹1,000/₹5,000. */
  i234: number;
  /** Oracle `assumptions`: interpretation notes, verbatim and ordered. */
  assumptions: string[];
}

const at = (y: number, m: number, d: number): Date => new Date(Date.UTC(y, m, d));

/** Whole calendar months from the day after d1 through d2; any part counts. */
function monthsBetween(d1: Date, d2: Date): number {
  if (d2.getTime() <= d1.getTime()) return 0;
  const start = new Date(Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth(), d1.getUTCDate() + 1));
  let months = (d2.getUTCFullYear() - start.getUTCFullYear()) * 12 + (d2.getUTCMonth() - start.getUTCMonth());
  if (d2.getUTCDate() >= start.getUTCDate()) months += 1;
  return Math.max(months, 1);
}

/** Rule 119A: floor the interest base down to a multiple of ₹100 (data step). */
const floor119a = (p: number): number => Math.floor(p / I.rule119aStep) * I.rule119aStep;

/** Exact monthly interest on a floored base (integer by construction). */
const monthInterest = (baseP: number, months: number): number =>
  (floor119a(baseP) * months * I.rateBpPerMonth) / 10_000;

/** Incremental payment-stop loop shared by 234A/234B; `cum` prevents double-charging. */
function stoppedInterest(
  baseP: number,
  stops: Array<{ date: Date; amount: number }>,
  anchor: Date,
  filing: Date,
): number {
  let outstanding = baseP;
  let interest = 0;
  let cum = 0;
  for (const s of stops) {
    const pdate = s.date.getTime() > filing.getTime() ? filing : s.date;
    if (outstanding > 0) {
      const m = monthsBetween(anchor, pdate);
      interest += monthInterest(outstanding, Math.max(0, m - cum));
      cum = Math.max(cum, m);
    }
    outstanding = Math.max(0, outstanding - s.amount);
  }
  if (outstanding > 0) {
    const m = monthsBetween(anchor, filing);
    interest += monthInterest(outstanding, Math.max(0, m - cum));
  }
  return interest;
}

export function computeInterest(args: InterestArgs): InterestResult {
  assertMoney(args.taxDue, 'taxDue');
  assertMoney(args.tds, 'tds');
  assertMoney(args.specialRateTax ?? 0, 'specialRateTax');
  for (const a of args.advanceTax ?? []) assertMoney(a.amount, 'advanceTax amount');
  for (const a of args.selfAssess ?? []) assertMoney(a.amount, 'selfAssess amount');

  const due = args.dueDate;
  if (due.getUTCFullYear() !== I.dueYear) {
    throw new EngineError(
      'UNSUPPORTED_FY',
      `due date must fall in ${I.dueYear} (FY 2025-26 is the only supported year), got ${due.toISOString().slice(0, 10)}`,
    );
  }
  const filing = args.filingDate ?? new Date();
  // FY 2025-26: checkpoints fall in the income year (Jun/Sep/Dec) and 15-Mar
  // of the next; `y` is the income year's start year.
  const y = due.getUTCFullYear() - 1;
  const fyEnd = at(y + 1, 2, 31);
  const fyStartT = at(y, 3, 1).getTime();
  const fyEndT = fyEnd.getTime();
  const specialTax = Math.max(0, args.specialRateTax ?? 0);
  // D43: one FY-end test; the statute asks for the next instalment, but the
  // per-instalment payment trail is not captured. Upgrade when Task 24 supplies it.
  const specialExempt = specialTax > 0
    && args.specialRateTaxPaidBy !== undefined
    && args.specialRateTaxPaidBy.getTime() <= fyEndT;

  // Advance tax = payments dated inside the FY (s.211); outside/undated ones
  // behave like self-assessment payments for interest purposes.
  const advance: Array<{ date: Date; amount: number }> = [];
  const late: Array<{ date: Date; amount: number }> = [];
  for (const a of args.advanceTax ?? []) {
    if (a.date && a.date.getTime() >= fyStartT && a.date.getTime() <= fyEndT) {
      advance.push({ date: a.date, amount: a.amount });
    } else {
      late.push({ date: a.date ?? filing, amount: a.amount });
    }
  }
  for (const a of args.selfAssess ?? []) late.push({ date: a.date ?? filing, amount: a.amount });
  late.sort((a, b) => a.date.getTime() - b.date.getTime());

  // Oracle `assumptions` order: date/advance notes, the two base notes, then
  // the senior and presumptive notes at their decision points.
  const assumptions: string[] = [];
  if (args.filingDate === undefined) {
    assumptions.push(`filing_date not provided - defaulted to today (${filing.toISOString().slice(0, 10)}).`);
  }
  const strayTotal = (args.advanceTax ?? [])
    .filter((a) => !(a.date && a.date.getTime() >= fyStartT && a.date.getTime() <= fyEndT))
    .reduce((a, p) => a + p.amount, 0);
  if (strayTotal > 0) {
    assumptions.push(
      `Advance-tax payments of ${fmtRs(strayTotal)} dated outside FY ${I.fyLabel} (or undated) treated as self-assessment payments for interest purposes (${L.advanceTax}).`,
    );
  }
  assumptions.push(
    `TDS treated as reducing advance-tax liability (${L.advanceCredits}).`,
    specialExempt
      ? `Tax on capital gains/dividend/winnings (${fmtRs(specialTax)}) treated as paid by FY-end; 234C excludes the shortfall attributable to it.`
      : `Instalment interest (${L.defermentInterest}) does not model income-timing exceptions for capital gains, dividends or winnings; verify that interest separately.`,
  );

  const advanceTotal = advance.reduce((a, p) => a + p.amount, 0);
  const liability = args.taxDue;
  const assessed = Math.max(0, liability - args.tds);
  const seniorExempt = args.age !== 18 && !args.hasBusinessIncome;
  if (seniorExempt) {
    assumptions.push(
      `Senior citizen with no business income: no advance-tax liability (${L.seniorExemption}); ${L.advanceInterest}/${L.defermentInterest} waived.`,
    );
  }

  // 234A: 1%/month on the balance unpaid from the day after the due date,
  // stopping at self-assessment payment dates (no senior/₹10k gates).
  let a234 = 0;
  const upToDue = late.filter((p) => p.date.getTime() <= due.getTime()).reduce((a, p) => a + p.amount, 0);
  const unpaidAtDue = Math.max(0, liability - args.tds - advanceTotal - upToDue);
  if (filing.getTime() > due.getTime() && unpaidAtDue > 0) {
    a234 = stoppedInterest(
      unpaidAtDue,
      late.filter((p) => p.date.getTime() > due.getTime()),
      due,
      filing,
    );
  }

  let b234 = 0;
  let c234 = 0;
  if (assessed >= I.advanceTaxMin && !seniorExempt) {
    // 234B: only when advance tax is below 90% of assessed tax; runs from 1 Apr.
    if (advanceTotal * 10_000 < assessed * I.advanceRatioBp) {
      b234 = stoppedInterest(Math.max(0, assessed - advanceTotal), late, fyEnd, filing);
    }

    // 234C: cumulative instalments; safe harbours compare paid×10000 vs
    // assessed×safeBp, shortfalls floor to the 119A step before charging.
    // D43: the special-rate slice comes out of the 234C base only.
    const cAssessed = specialExempt ? Math.max(0, assessed - specialTax) : assessed;
    const checkpoints = args.presumptive ? [I.presumptiveInstalment] : I.instalments;
    if (args.presumptive) {
      assumptions.push(`Eligible presumptive income: single 100% advance-tax installment by 15 Mar (${L.defermentInterest}).`);
    }
    const paidBy = (d: Date): number =>
      advance.filter((a) => a.date.getTime() <= d.getTime()).reduce((a, p) => a + p.amount, 0);
    for (const cp of checkpoints) {
      const cpDate = at(y + cp.yearOffset, cp.month, cp.day);
      if (cpDate.getTime() > filing.getTime()) continue; // not yet due on the computation date
      const paid = paidBy(cpDate);
      if (cp.safeBp !== null && paid * 10_000 >= cAssessed * cp.safeBp) continue;
      const shortfallScaled = cAssessed * cp.bp - paid * 10_000; // paise × 10,000
      if (shortfallScaled > 0) {
        const flooredP = Math.floor(shortfallScaled / (I.rule119aStep * 10_000)) * I.rule119aStep;
        c234 += (flooredP * cp.months * I.rateBpPerMonth) / 10_000;
      }
    }
  }

  const originalFiling = args.originalFilingDate ?? filing;
  /** s.234F: no fee at or below the basic exemption; ₹1,000 up to ₹5L, else ₹5,000. */
  const f234 = originalFiling.getTime() > due.getTime() && args.totalIncome > args.basicExemption
    ? (args.totalIncome <= I.fee234f.incomeCutoff ? I.fee234f.low : I.fee234f.high)
    : 0;

  /** s.234-I: revised return filed inside the 1 Jan – 31 Mar 2027 window for AY 2026-27. */
  const i234 = args.revisedReturn
    && filing.getTime() >= new Date(`${I.fee234i.windowStart}T00:00:00Z`).getTime()
    && filing.getTime() <= new Date(`${I.fee234i.windowEnd}T00:00:00Z`).getTime()
    ? (args.totalIncome <= I.fee234i.incomeCutoff ? I.fee234i.low : I.fee234i.high)
    : 0;

  return { a234: round10r(a234), b234: round10r(b234), c234: round10r(c234), f234, i234, assumptions };
}
