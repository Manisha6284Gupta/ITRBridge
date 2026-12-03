# E2E consolidated findings

Status: clean P1.1 rerun complete; P1.2 is paused until the founder chooses its
regime. No other profile has run. Wave 2 has not started.

## Results

| Profile | Persona | Expected form | Form chosen | Regime | Verdict | Issues |
|---|---|---|---|---|---|---|
| P1.1 | Salaried engineer, Pune | ITR-1 | ITR-1 | new | filed with blocker (employer NPS set to 0 to finish) | 6 |
| P1.2 | Pensioner, Chennai | ITR-1 | not accepted | paused | contaminated — clean rerun after regime choice | 1 suspected |
| P1.3 | Manager with home loan, Mumbai | ITR-1 | — | — | not run | — |
| P1.4 | Teacher paying rent, Delhi | ITR-1 | — | — | not run | — |
| P2.1 | Salaried investor, Bengaluru | ITR-2 | — | — | not run | — |
| P2.2 | Retired investor, Pune | ITR-2 | — | — | not run | — |
| P2.3 | Senior manager above ₹50 L | ITR-2 | — | — | not run | — |
| P2.4 | Investor with old capital loss | ITR-2 | — | — | not run | — |
| P3.1 | Retail shop with share gains | ITR-3 | — | — | not run | — |
| P3.2 | Consultant with share gains | ITR-3 | — | — | not run | — |
| P3.3 | Wholesale trader above ₹50 L | ITR-3 | — | — | not run | — |
| P3.4 | Manufacturer with business loss | ITR-3 | — | — | not run | — |
| P4.1 | Kirana shop, Lucknow | ITR-4 | — | — | not run | — |
| P4.2 | Freelance architect, Pune | ITR-4 | — | — | not run | — |
| P4.3 | Shop with part-time salary | ITR-4 | — | — | not run | — |
| P4.4 | Cash-heavy trader with home loan | ITR-4 | — | — | not run | — |
| E1 | Facts say both business and professional | Both kept, or a clear refusal | — | — | not run | — |
| E2 | 44AD plus three homes | ITR-3 | — | — | not run | — |
| E3 | 44ADA at ₹70 L digital | ITR-4 | — | — | not run | — |
| E4 | 44AD at ₹3 Cr digital | ITR-4 | — | — | not run | — |

## P1.1 issues from the clean run

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.1-01 | F | blocker | Salary | Employer NPS `50,000` can be filed in the typing path | Any non-zero employer NPS is refused. The worker used `0` to finish, so the card's exact values were not filed. | `P1.1/shots/02-salary-nps-block.png` | Salary section employer-NPS validation |
| P1.1-02 | X | major | Salary | The refusal says what to change on this screen | It says “use the papers path” or “one employer”, although one private employer is filled and there is no on-screen fix. | `P1.1/shots/02-salary-nps-block.png` | Same as P1.1-01 |
| P1.1-03 | U | minor | Personal details | Heading and toggle agree | Heading says “Bank account (required)” while the toggle says “Hide Bank account (optional)”. | `P1.1/report.md` step 3 | Personal-details heading/toggle copy |
| P1.1-04 | X | minor | Your savings | New-regime 80TTA rule is stated at entry | 80TTA is accepted at entry; deductions later show `₹0` without an 80TTA explanation. | `P1.1/report.md` step 10 | Savings new-regime messaging |
| P1.1-05 | U | minor | 390px steps drawer | Open drawer does not block the page | Taps behind the drawer are intercepted until it is re-toggled; there is no close control. | `P1.1/report.md` steps 13–15 | Mobile spine drawer |
| P1.1-06 | X | minor | Tax Computation | Overview tax label matches the computation | Overview shows `₹5,000` as “Estimated Total Tax”; tax after rebate is `₹0` and the `₹5,000` is the 234F late fee. | `P1.1/shots/05-summary-390-computation-end.png` | Summary tax label copy |

The old P1.1 facts blocker is fixed by FACTS-1 and did not appear in this run.

## P1.2 — paused, old findings not accepted

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.2-02 | F | major (unconfirmed) | After download | The downloaded return stays available for review or correction | Opening **Your other income** showed “Build the return first.” at 25% with an empty IndexedDB session | `P1.2/report.md` step 15; `P1.2/shots/after-download-reset-1440.png` | `src/ui/scenes/_runner.tsx`, `src/ui/session/store.ts` |

Why P1.2 is not accepted:

- `P1.2/shots/summary-1440.png` shows the empty **About you** screen, not Summary.
- The report says gross `₹19,25,000` and salary `₹18,40,000`; the downloaded
  `ITR-1-AY2026-27.json` says `850,000` and `840,000`.
- The two workers shared one Playwright browser; another tab took focus and P1.1
  reported typed values landing in the wrong context.
- P1.2-01 (a ₹0 interest row kept silently) is not accepted from this run.

## Needs a decision

1. **P1.1-01:** decide how the manual path should handle employer NPS. The
   card's exact `₹50,000` value cannot be filed in the typing path.
2. **P1.2 regime:** the founder must choose **New or Old** before the clean
   rerun. The old-regime refusal itself is correct for a late AY 2026-27 return
   under s.115BAC(6); the app must not be changed for that.
3. **Old-regime profile cards:** cards that expect Old for this year need
   changing, not the app.

## Evidence index

- P1.1: `status/audit-e2e/P1.1/report.md`,
  `status/audit-e2e/P1.1/ITR-1-AY2026-27.json`, and nine shots in
  `status/audit-e2e/P1.1/shots/`.
- P1.2: old `report.md`, `console.txt`, `ITR-1-AY2026-27.json` and `shots/` are
  kept for reference but are not accepted.
