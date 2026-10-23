// Task 7: interest 234A/B/C, ported from the oracle's compute_interest_and_fee
// (itr-wala tax_engine.py L601-730). Pure date/money module: whole-calendar-month
// counting (period starts the day after the anchor; any part of a month counts),
// Rule 119A floors each interest base to ₹100, 1%/month, and payment dates stop
// the clock (s.234A, s.234B(2)). All amounts are integer paise.
import { assertMoney } from './compute';

export interface InterestArgs {
  dueDate: Date;
  /** Return filing date; defaults to now (the oracle defaults to "today"). */
  filingDate?: Date;
  /** Total tax liability for the regime (paise, already net of s.89 relief). */
  taxDue: number;
  /** TDS + TCS credits (paise). */
  tds: number;
  /** Advance-tax payments; items dated outside the FY behave as self-assessment. */
  advanceTax?: Array<{ date?: Date; amount: number }>;
  /** Self-assessment payments; undated items count at the filing date. */
  selfAssess?: Array<{ date?: Date; amount: number }>;
  age: 18 | 60 | 80;
  /** 44AD/44ADA single 15-Mar instalment (oracle single_presumptive_instalment). */
  presumptive: boolean;
  hasBusinessIncome: boolean;
}

export interface InterestResult {
  a234: number;
  b234: number;
  c234: number;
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

/** Rule 119A: floor the interest base down to a multiple of ₹100 (10,000 paise). */
const floor100 = (p: number): number => Math.floor(p / 10_000) * 10_000;

/** 1%/month of the floored base, exact integer paise (base is a ₹100 multiple). */
const monthInterest = (baseP: number, months: number): number => (floor100(baseP) * months) / 100;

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
  for (const a of args.advanceTax ?? []) assertMoney(a.amount, 'advanceTax amount');
  for (const a of args.selfAssess ?? []) assertMoney(a.amount, 'selfAssess amount');

  const due = args.dueDate;
  const filing = args.filingDate ?? new Date();
  // The due date always falls in the year after the FY ends; FY 2025-26 ↔
  // due dates 2026-07-31/2026-08-31.
  const y = due.getUTCFullYear() - 1;
  const fyEnd = at(y + 1, 2, 31);
  const fyStartT = at(y, 3, 1).getTime();
  const fyEndT = fyEnd.getTime();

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

  const advanceTotal = advance.reduce((a, p) => a + p.amount, 0);
  const liability = args.taxDue;
  const assessed = Math.max(0, liability - args.tds);
  const seniorExempt = args.age !== 18 && !args.hasBusinessIncome;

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
  if (assessed >= 1_000_000 && !seniorExempt) {
    // 234B: only when advance tax is below 90% of assessed tax; runs from 1 Apr.
    if (advanceTotal * 10 < assessed * 9) {
      b234 = stoppedInterest(Math.max(0, assessed - advanceTotal), late, fyEnd, filing);
    }

    // 234C: cumulative instalments — 15/45/75/100% by Jun/Sep/Dec/Mar with
    // 12%/36% Q1/Q2 safe harbours; eligible presumptive filers owe one
    // 15-Mar instalment. Integer-exact: compare paid×10000 vs assessed×bp.
    const checkpoints: Array<[Date, number, number, number | null]> = args.presumptive
      ? [[at(y + 1, 2, 15), 10_000, 1, null]]
      : [
          [at(y, 5, 15), 1_500, 3, 1_200],
          [at(y, 8, 15), 4_500, 3, 3_600],
          [at(y, 11, 15), 7_500, 3, null],
          [at(y + 1, 2, 15), 10_000, 1, null],
        ];
    const paidBy = (d: Date): number =>
      advance.filter((a) => a.date.getTime() <= d.getTime()).reduce((a, p) => a + p.amount, 0);
    for (const [cp, bp, months, safeBp] of checkpoints) {
      if (cp.getTime() > filing.getTime()) continue; // not yet due on the computation date
      const paid = paidBy(cp);
      if (safeBp !== null && paid * 10_000 >= assessed * safeBp) continue;
      const shortfallScaled = assessed * bp - paid * 10_000; // paise × 10,000
      if (shortfallScaled > 0) {
        // Rule 119A floor to ₹100: floor(shortfallScaled / 1e8) × 10,000 paise.
        c234 += (Math.floor(shortfallScaled / 100_000_000) * 10_000 * months) / 100;
      }
    }
  }

  return { a234, b234, c234 };
}
