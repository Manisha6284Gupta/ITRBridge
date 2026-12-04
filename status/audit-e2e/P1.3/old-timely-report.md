# E2E report — P1.3 (Old, timely 2026-07-15)

- Worker session: this audit session (sole audit worker)
- Terminal: t1
- Model: `deploy/glm-5.3-flash`
- Date: 2026-12-03
- Browser context: `e2e-p1.3-old-timely-2026-07-15` (isolated)
- Viewports: 1440×900 (whole run), 390×844 (Summary)
- App: `http://127.0.0.1:4322/app` (production preview, per run file)

## Verdict

- Result: **blocked**
- Form the app chose: `ITR-1` (announced at Questions and at Your tax; never finalised)
- Form the card expected: ITR-1
- Regime: `not reached`
- Reached Your tax: `yes`
- Reached Your file: `no`
- Downloaded answers: none
- Downloaded return: none

## Mocked clock (preflight)

- Method: Playwright `page.clock.install({ time: new Date('2026-07-15T10:00:00+05:30') })` + `page.clock.setFixedTime(...)` via `browser_run_code_unsafe`, on the blank isolated tab **before** the app loaded.
- Blank-tab check: `2026-07-15T04:30:00.000Z` (10:00 IST).
- After navigating to `http://127.0.0.1:4322/app`: `Wed Jul 15 2026 10:00:00 GMT+0530 (India Standard Time)`, `Date.now()` = `1784089800000` (exactly 2026-07-15T04:30:00Z).
- Clock survived the whole session including a mid-run page reload; re-checked after the crash and after reload — still 2026-07-15.
- Old-selectable check: **not reached** — the crash happens one screen before Old or new.
- No-234F check: **not reached** — same reason. No 234F fee was ever displayed anywhere in the run (no fee line appeared at Your tax either), but the regime step itself never opened.

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Preflight | Installed fixed clock 2026-07-15 10:00 IST on blank tab | `new Date()` reports 2026-07-15 | Confirmed on blank tab and after app load; survives reload | pass | clock values above |
| 2 | Start | Chose "Fill step by step" (no upload) | Facts screen (About you) | Questions screen shown | pass | — |
| 3 | Questions | Salary or pension; homes One; shares No; carried loss No; special situations left on "None of the above" | App announces ITR-1 | "Based on your answers, we will prepare ITR-1." | pass | — |
| 4 | Personal details | Typed PAN `CDEPM9012H`, return type No, Anil / Mehta, DOB 20/08/1985, father Suresh Mehta, email, mobile, 7 Hill View / Andheri West / Mumbai / Maharashtra / 400058, bank HDFC `12345678901` IFSC `HDFC0000001` Savings + confirm, capacity Self, place Mumbai | 6 of 6 complete, saved | All accepted; 6 of 6 filled; saved | pass | — |
| 5 | Your salary | Typed Orbit Consulting Pvt Ltd, gross 15,00,000, TDS **0**, salary before benefits 15,00,000, basic 7,50,000, prof tax 2,500, employer type Others, HRA No | Values accepted, gross check passes | Gross check "₹15,00,000 entered; ₹15,00,000 from 17(1)+17(2)+17(3)". Note: empty TDS field gives "This is required." until 0 is typed | pass | — |
| 6 | Your house | Typed self-occupied, interest 2,00,000, 7 Hill View / Mumbai / Maharashtra, home loan Yes; loan row: Bank, HDFC Bank, HL123456, 01/06/2020, total 40,00,000, outstanding 30,00,000, interest 2,00,000, buying/building Yes | House + loan rows visible and accepted | All accepted; app shows "self-occupied interest ₹1,80,000 of ₹2,00,000" and "Home-loan interest paid ₹2,00,000 (calculated from the Home loans rows)" | pass | — |
| 7 | Your house (mistake probe) | Share 90 with co-owner "No", pressed Continue | Loud message naming the row | Alert: "Property 1: your share is below 100%, so add the other co-owner rows."; focus moved to the share field; Continue blocked; header showed "your 90% share". Corrected to 100 and continued | pass | — |
| 8 | Your other income | Savings-account interest 6,000 | Accepted | Accepted | pass | — |
| 9 | Your savings | 80C Yes → 1,50,000; interest Yes → 6,000; 80D/80DDB/80E/disability/donations No | Accepted | Accepted; summary later shows "Your savings: ₹1,56,000" | pass | — |
| 10 | Tax already paid | Left the TDS-from-other-deductor row empty (no TDS in this profile); pressed Continue | Moves on | Moved to Your tax | pass | — |
| 11 | Your tax | Read totals | Totals shown, ITR-1 announced | See totals below. **"Your house" card shows Interest ₹0 / income from house property ₹0 — the ₹2,00,000 home-loan interest is missing from the summary card.** | note | 05-summary-1440.png |
| 12 | Your tax → continue | Pressed Continue at 1440×900 | Old or new screen | **App crashed: blank page. Console error `FormTotalsError: Ledger: Rentdetails.IncomeOfHP is not a rupee amount (-200000).`** | **fail** | 07-crash-blank-page.png |
| 13 | Reload | Reloaded the page | App recovers | Resume screen appears (saved data intact, clock still 2026-07-15) | pass | — |
| 14 | Resume filing | Pressed Resume filing | Returns to the flow | **Same crash, blank page, same FormTotalsError** | **fail** | 08-crash-resume-blank.png |
| 15 | Width check 390 | Summary at 390×844 | No overflow | scrollWidth 375 vs innerWidth 390 (no page overflow); two header elements scroll internally (`A.app-header__brand`, `SPAN.app-header__save-text`); no control covered; no Astro toolbar (scrollWidth 1440/1440 at desktop) | pass | 06-summary-390.png |
| 16 | Old or new | (blocked) | Old selectable, no 234F | **Never reached** | blocked | — |
| 17 | Your file / download | (blocked) | JSON downloads | Never reached; no JSON saved | blocked | — |

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.3-01 | F | blocker | Your tax → continue | Continue opens Old or new; regime and download reachable | Blank page; `FormTotalsError: Ledger: Rentdetails.IncomeOfHP is not a rupee amount (-200000)`. Reproduces on reload + Resume. Run blocked before Old or new | 07-crash-blank-page.png, 08-crash-resume-blank.png, console | house-property ledger reader (runner bundle) |
| P1.3-02 | F | major | Your tax | House card shows the ₹2,00,000 home-loan interest | "Your house" card shows Interest ₹0 and income from house property ₹0 while the house screen itself computed ₹1,80,000 of ₹2,00,000 | 05-summary-1440.png | house summary card |
| P1.3-03 | V | minor | Your salary | Empty TDS with TDS `0` on card | Leaving TDS empty blocks Continue with "This is required." until 0 is typed | console/step 5 | salary validation |
| P1.3-04 | X | note | House | No invented co-owner question beyond the card | The app does ask "Does anyone else own this property with you?" by default (No pre-selected). It is a real co-owner question, not an invented one for a partial share; the share-90 probe answers it correctly. Recorded for the PM to judge | step log | — |
| P1.3-05 | U | note | 390 width | Header readable | `.app-header__brand` and `.app-header__save-text` scroll internally at 390 (no page-level overflow) | 06-summary-390.png | header styles |

## Mistake probe

- Where: Your house → Property 1 → "Your share (%)"
- Wrong value typed: `90` (co-owner answer: No)
- Message shown: "Property 1: your share is below 100%, so add the other co-owner rows."
- Appeared at: inline alert above the footer (also visible in Fix these presumably)
- Field focused: the "Your share (%)" field (marked invalid, focus moved to it)
- Blocked Continue: `yes`
- Corrected value: `100`
- Corrected result: `passed`

## Console and network

```
[ERROR] FormTotalsError: Ledger: Rentdetails.IncomeOfHP is not a rupee amount (-200000).
    at ye (.../_astro/_runner.DUxBP2A7.js:2:241746) ... (twice: once on Continue at Your tax, once on Resume filing)
[WARNING] The specified value "01/06/2020" does not conform to the required format, "yyyy-MM-dd". (twice, from typing the loan date as DD/MM/YYYY into a native date input)
Network: GET https://ifsc.razorpay.com/HDFC0000001 => 200 OK (only non-static request; no failed requests seen)
```

## Width check (390×844)

- Summary: scrollWidth 375 vs innerWidth 390 — no page-level horizontal overflow; no control covered; content stacks normally. Only the two header elements scroll within themselves.
- Section: the only section reached at 390 was Summary (the run was blocked before the Old or new screen).
- Astro toolbar: absent at both widths (`astro-dev-toolbar` not found), production preview as expected.
- Evidence: shots/old-timely/06-summary-390.png, 05-summary-1440.png

## Totals shown by the app (Your tax, before the Old/new choice)

| Figure | Value |
|---|---|
| Gross income | ₹15,06,000 |
| Deductions | ₹0 |
| Taxable income | ₹14,31,000 |
| Tax + interest & fees (estimate) | ₹1,07,346 |
| Taxes paid | ₹0 |
| Refund or payable | not shown (regime step not reached) |

App note shown at Your tax: "Savings interest of ₹6,000 is an 80TTA/80TTB deduction. It is not allowed under the new regime — the return shows it only in the old-regime comparison." Estimate label: "This figure comes from an unaudited reading of the 234-I rule. Verify it before you file."

## Not checked

- Old-selectable confirmation and the no-234F confirmation at the regime step — blocked by P1.3-01 one screen earlier. No 234F line appeared anywhere it was visible, but the run cannot prove the timely-date behaviour.
- Downloaded answers / downloaded ITR JSON and its SHA-256 — the Your file step was never reached; no JSON exists to hash. Per the run's stop rule I did not hand-build one.
- Regime analyser, Fix these, ITR form finalisation, totals after choosing Old.

## Time

- Started: ~19:40 IST
- Finished: ~20:35 IST
- Longest wait: reload + resume cycle, a few seconds each; no long waits.

## Sign-off

- Report written by: this audit session (sole worker)
- No product code changed: `yes`
- No commit made: `yes`
