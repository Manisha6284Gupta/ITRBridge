# E2E report — P1.3 (New regime, timely 2026-07-15, post-fix rerun)

- Worker session: this audit session (sole audit worker)
- Terminal: this audit worker terminal (reports to orchestrator `t3p` via `hc send`)
- Model: `deploy/glm-5.3-flash`
- Date: 2026-12-04
- Browser context: `e2e-p1.3-new-timely-post-fix` (isolated, playwright MCP tab 2;
  tab 1 — the Old run's context — untouched)
- Viewports: 1440×900 (whole run), 390×844 (Your tax + Your savings)
- App: `http://localhost:4322/app` — the production `npm run preview` build at
  commit `849dd0a` (verified HTTP 200 before the run). `127.0.0.1` refuses on
  this machine; `localhost` used, per the brief's note. No dev server, no rebuild.

## Verdict

- Result: **filed**
- Form the app chose: `ITR-1` ("You are filing ITR-1." on Your tax; JSON
  `FormName: "ITR-1"`, `AssessmentYear: "2026"`)
- Form the card expected: ITR-1
- Regime: **new** (New confirmed selectable at the regime step and chosen;
  JSON `OptOutNewTaxRegime: "N"` — stayed in 115BAC, no opt-out)
- Reached Your tax: `yes`
- Reached Your file: `yes`
- Downloaded answers: none (the app offers no separate answers download; the
  return JSON is the only download)
- Downloaded return: `status/audit-e2e/P1.3/ITR-1-AY2026-27-new-post-fix.json`
  (5849 bytes, SHA-256
  `cceef258569779eb32db33355d584e90577ca0879e658d1e5b44fcdaaba7a25b`,
  shown on screen and verified on disk)

Clean session in the isolated context: no saved return appeared at first load,
so "Start over" was not needed. Every value was typed through the UI; no paper
was uploaded; the "fill step by step" door was used; no IndexedDB edit and no
data-seeding API.

## Downloaded return artifact

- Exact path: `status/audit-e2e/P1.3/ITR-1-AY2026-27-new-post-fix.json`
- SHA-256: `cceef258569779eb32db33355d584e90577ca0879e658d1e5b44fcdaaba7a25b`
- Size: 5849 bytes — matches the on-screen line "5849 bytes. SHA-256:
  cceef258…a25b" byte for byte.
- Source: the actual ITR JSON offered by the UI's own download link on Your
  file (a `data:application/json` anchor with
  `download="ITR-1-AY2026-27.json"` → browser Download event → saved untouched
  via Playwright `saveAs`). Never hand-built or edited.
- Pre-fix/Old evidence kept untouched: `old-timely-report.md`,
  `old-timely-post-fix-report.md`, `ITR-1-AY2026-27-old-post-fix.json`,
  `shots/old-timely*/`.

## The gate (brief step 2) — PASSED

At the regime step ("Which regime costs you less") with the pinned timely date
2026-07-15:

- **New is selectable and was confirmed selected**: the New card ("Recommended
  · This side costs less tax.", ₹1,07,346 / taxable ₹14,31,000) carries an
  enabled radio (`Choose New regime`, `disabled=false`); selecting it enabled
  "Use this regime"; clicking it saved New and advanced to Fix these. The rail
  and the sidebar thereafter read "New regime · ₹1,07,346".
- **No 234F / late-filing fee appears anywhere**: the text "234F" and the
  phrase "late-filing fee" appear nowhere on Your tax, Old or new, Fix these
  or Your file. The only fee mention is a standing footnote: "Estimated total
  tax includes interest and any late-filing or revised-return fee. The 234-I
  fee is not yet audited; verify it before you file."
- Exact JSON values after download: `LateFilingFee234F: 0`,
  `ReturnFileSec: 11` (s.139(1) on-time return), `ItrFilingDueDate:
  "2026-07-31"`, `JSONCreationDate: "2026-07-15"` — the timely date is
  recognised and no fee is charged. (Estimate includes s.234B ₹3,940 +
  s.234C ₹4,970 = ₹8,910 interest, shown on Your tax all along as part of
  "Estimated tax + interest & fees".)
- The pre-fix blank-page blocker (Old-side ledger throw) never appeared: the
  regime step rendered the full line-by-line table immediately.

## New-regime house figures (brief step 3) — THE KEY CHECK — PASSED

The Old self-occupied interest is **not** deducted under New:

| Where | Figure |
|---|---|
| Your tax (first visit, New side) — Your house: Interest | **₹0** |
| Your tax (first visit, New side) — Income from house property | **₹0** |
| Your tax (after choosing New) — same two rows | **₹0 / ₹0** (unchanged) |
| Fix these warning (exact text) | "New regime: house-property loss cannot be set off against other heads - treated as 0; carry-forward not tracked here." |
| JSON `Rentdetails.IncomeOfHP` | **0** (not −200000) |
| JSON `Rentdetails.IntOnBorwCap` | 0 |
| JSON `Section24B.TotalInterestUs24B` | **200000** — the ₹2,00,000 interest is recorded as paid, but the deducted house income is 0 |
| JSON `TotalIncome` | 1431000 (no house loss subtracted) |

This matches the CBDT schema and the P1.3 validation (a New-side `IncomeOfHP`
of zero is correct; the −200000 loss belongs to the Old regime only). **Not a
blocker — the New-regime house figure is right.**

## The eight checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Timely clock pinned 2026-07-15 10:00 IST before app load | pass | values below |
| 2 | Gate: New selectable/confirmed, no 234F | pass | shots 06, 07; JSON `LateFilingFee234F: 0`, `ReturnFileSec: 11` |
| 3 | Mistake probe (share 90) | pass | shots 03, 04 |
| 4 | New regime chosen and saved | pass | shots 07; JSON `OptOutNewTaxRegime: "N"` |
| 5 | New house figures (interest NOT deducted) | pass | shots 05, 08, 10; JSON `IncomeOfHP: 0`, `IntOnBorwCap: 0`, `TotalInterestUs24B: 200000` |
| 6 | Figures screen vs JSON agree | pass | shots 05, 09, 10; JSON |
| 7 | JSON downloads; on-screen hash matches file | pass | shot 09; SHA verified on disk |
| 8 | 390×844 width check | pass | shots 11, 12 |

### 1. Mocked clock (preflight)

- Method: Playwright `page.clock.install({ time: new
  Date('2026-07-15T10:00:00+05:30') })` + `page.clock.setFixedTime(...)` via
  `browser_run_code_unsafe`, on the blank isolated tab **before** the app
  loaded (same pattern as the Old post-fix run).
- Blank-tab check: `Wed Jul 15 2026 10:00:00 GMT+0530 (India Standard Time)`,
  `Date.now()` = `1784089800000`.
- After app load: identical (same string, epoch `1784089800000`).
- Re-checked after both 390 checks, after restoring 1440 and after a full
  reload of `/app`: still `2026-07-15 10:00 IST`. The clock held through the
  whole session, including viewport changes and navigation.

### 4. New regime choice

- The New card is marked "Recommended" and "This side costs less tax."
  (₹1,07,346 / taxable ₹14,31,000) against Old ₹1,60,760 / ₹10,97,500; the
  analyser line reads "New regime saves ₹53,414 on tax liability."
- Chose New (that is this run's regime), pressed Use this regime; the sidebar
  switched to "New regime · ₹1,07,346" and the run advanced to Fix these.

### 5. New house figures — see the table above.

### 6. Figures — see "Totals shown by the app" below.

### 7. Download

- Your file shows "Download — ITR-1-AY2026-27.json · 5849 bytes · SHA-256
  cceef258…a25b", three file-check layers PASSED, and the six acknowledged
  warnings listed.
- The saved file hashes to exactly that value on disk.

### 8. Width check (390×844)

- Your tax (Summary): `scrollWidth` 375 vs `innerWidth` 390 — no page-level
  horizontal overflow; no Astro dev toolbar (production preview); stats, tabs
  and cards readable.
- Your savings section: `scrollWidth` 375 vs 390 — no overflow; gate questions
  and amounts readable.
- Navigation at 390 works through the steps dropdown (desktop rail buttons
  hidden there — same design choice recorded in the Old run, not re-litigated).

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Preflight | Installed fixed clock 2026-07-15 10:00 IST on blank tab in isolated context | `new Date()` reports 2026-07-15 | Confirmed on blank tab, after app load, after 390 checks and after reload | pass | clock values above |
| 2 | Start | Chose "Fill step by step" | Facts screen | About you (Questions + Personal details) | pass | — (no shot taken) |
| 3 | Questions | Salary or pension; One home; shares No; carried loss No; special situations "None of the above"; Save | ITR-1 announced | "Based on your answers, we will prepare ITR-1." | pass | — |
| 4 | Personal details | PAN CDEPM9012H, return type No, Anil/Mehta, DOB 20/08/1985, father Suresh Mehta, email, mobile 9876543212, 7 Hill View/Andheri West/Mumbai/Maharashtra/400058, bank HDFC 12345678901 (confirmed) HDFC0000001 Savings, capacity Self, place Mumbai | 6 of 6 complete | 6 of 6, saved | pass | — (no shot taken) |
| 5 | Your salary | Orbit Consulting Pvt Ltd; gross 15,00,000; TDS 0; before benefits 15,00,000; basic 7,50,000; benefits 0; profit 0; s.10 0; retirement 0; prof tax 2,500; entertainment 0; NPS 0; employer type Others; HRA No; basic+DA 7,50,000 | Gross check passes | "Gross salary check: ₹15,00,000 entered; ₹15,00,000 from 17(1) + 17(2) + 17(3)." | pass | — |
| 6 | Your house | Self-occupied; interest 2,00,000; 7 Hill View/Mumbai/Maharashtra; loan row Bank/HDFC Bank/HL123456/2020-06-01/40,00,000/30,00,000/2,00,000/buying Yes | House + loan accepted | Accepted (after loan date fixed, see note below); "your 100% share" shown after correction | pass | — |
| 7 | Your house (mistake probe) | Share 90, co-owner No, Continue | Loud message naming the row | Alert: "Property 1: your share is below 100%, so add the other co-owner rows."; focus moved to the share field (`#section-house-0-share`, `aria-invalid`); Continue blocked. Corrected to 100 | pass | 03-probe-share90.png, 04-probe-share90-error.png |
| 8 | Your other income | Savings-account interest 6,000 | Accepted | Accepted; advanced to What you can save | pass | — |
| 9 | Your savings | 80C Yes → 1,50,000; interest Yes → 6,000; 80D/80DDB/80E/disability/donations No | Accepted | Saved; 80TTA note says the deduction "belongs to the old regime only — the new regime gives no deduction for it." | pass | — |
| 10 | Tax already paid | Left everything empty (no TDS in this profile); Continue | Moves on | Moved to Your tax | pass | — |
| 11 | Your tax (first visit) | Read totals | ITR-1; New-side figures | Gross 15,06,000; Deductions 0; Taxable 14,31,000; Estimate 1,07,346; house card Interest ₹0, house income ₹0 (New side — the key correct behaviour) | pass | 05-your-tax-1440.png |
| 12 | Old or new (GATE) | Pressed Continue at Your tax; checked fee text | Screen renders; New selectable; no 234F | Rendered with both regimes and the full line-by-line table; New card enabled and "Recommended"; no 234F/late-fee text anywhere | pass | 06-regime-step.png |
| 13 | Old or new | Selected New; Use this regime | New saved | Sidebar "New regime · ₹1,07,346"; moved to Fix these | pass | 07-new-selected.png |
| 14 | Fix these | Read six warnings; ticked all six acknowledgement boxes; Continue | Continue enabled | Enabled; continued to Your file | pass | 08-fix-these.png |
| 15 | Your file | Read download line + file checks | JSON offered with hash | "5849 bytes. SHA-256 cceef258…a25b"; LAYER 1/2/3 PASSED | pass | 09-your-file.png |
| 16 | Your file | Clicked the download link, saved the browser download | Actual UI download | Saved as `ITR-1-AY2026-27-new-post-fix.json`; 5849 bytes; SHA-256 matches on-screen hash | pass | — |
| 17 | Your tax (New side) | Navigated back to Your tax | New house figures still 0 | Interest ₹0; Income from house property ₹0; deductions 0; taxable 14,31,000; estimate 1,07,346 | pass | 10-your-tax-new-side.png |
| 18 | Width check 390 | Your tax + Your savings at 390×844 | No overflow, no toolbar | scrollWidth 375 vs innerWidth 390 on both; no astro-dev-toolbar; steps dropdown navigates | pass | 11-your-tax-390.png, 12-savings-390.png |
| 19 | After 390 + reload | Restored 1440×900; reloaded /app | Session survives, clock holds | "Continue where you left off — 83% complete (5 of 6 ready)", New regime sidebar ₹1,07,346; clock still 2026-07-15 10:00 IST | pass | 13-session-survives-reload.png |

### Note inside step 6 (my typing, not an app defect)

My first Loan-date typing used `01/06/2020`; the date field (`type="date"`)
kept its required `yyyy-MM-dd` format, so Continue was blocked with
"This is required." and "Please fill in these before you continue: Loan
date", with focus on the loan-date field. The app behaved correctly (loud,
named, focused); I re-entered the date as `2020-06-01` and continued. This
produced the only console warning of the run (see below). Recorded here for
completeness, not counted as an issue.

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.3-09 | F | minor | Old or new (compare table) | Compare-table sub-figures agree with the compiled return | Table shows "Slab Tax & 87A ₹94,654 / Cess, interest & fees ₹12,692"; JSON has 94,650 / 12,696 — a ₹4 display difference in each, offsetting, totals identical (₹1,07,346 both). Looks like display rounding in the compare table only | 06-regime-step.png; JSON ITR1_TaxComputation | regime compare rendering |

No functional, validation-blocking, UI-overflow or edge defects found in this
run. The gate passes (New selectable, no 234F), and the key New-regime house
check passes (interest ₹2,00,000 recorded as paid but house income deducted =
0, on screen and in the JSON). The pre-fix blocker (blank page at Old or new)
never appeared.

## Mistake probe

- Where: Your house → Property 1 → "Your share (%)"
- Wrong value typed: `90` (co-owner answer: No)
- Message shown: "Property 1: your share is below 100%, so add the other co-owner rows."
- Appeared at: alert above the footer on the section
- Field focused: the "Your share (%)" field (`#section-house-0-share`,
  `aria-invalid="true"`, `document.activeElement`)
- Blocked Continue: `yes` — the app stayed on Your house
- Corrected value: `100`
- Corrected result: `passed`

## Console and network

```
Console: 0 errors. 1 warning —
  "The specified value "01/06/2020" does not conform to the required format, "yyyy-MM-dd""
  (from my own loan-date typing before I re-entered it as 2020-06-01; no app error,
  no warning at any other step — the pre-fix FormTotalsError never appeared).
Network (non-static): 1 request — GET https://ifsc.razorpay.com/HDFC0000001 => 200 OK.
No failed requests.
```

## Width check (390×844)

- Summary (Your tax): stats, tabs and cards stack cleanly; `scrollWidth` 375 vs
  `innerWidth` 390 — no horizontal overflow; nothing covered; no Astro toolbar.
- Section (Your savings): gate questions, 80C and interest amounts readable;
  `scrollWidth` 375 vs 390 — no overflow.
- Evidence: `shots/new-timely-post-fix/11-your-tax-390.png`,
  `12-savings-390.png`

## Totals shown by the app (New regime; JSON agrees)

| Figure | Value |
|---|---|
| Gross total income | Screen stat "Gross income ₹15,06,000" (before s.16); JSON `GrossTotIncome` 14,31,000 (15,00,000 salary + 6,000 interest − 75,000 s.16) |
| Total deductions | ₹0 (screen "Deductions ₹0"; JSON `TotalChapVIADeductions` 0 — 80C 1,50,000 and 80TTA 6,000 allowed only in Old) |
| Taxable income | ₹14,31,000 (`TotalIncome`) |
| Tax before cess | ₹94,650 (`TotalTaxPayable`; compare table's display cell reads ₹94,654 — see P1.3-09) |
| Cess | ₹3,786 (`EducationCess`; 4% of 94,650) |
| Total tax | ₹98,436 (`GrossTaxLiability`/`NetTaxLiability`) + interest ₹8,910 (234B 3,940 + 234C 4,970) + **234F ₹0** = ₹1,07,346 (`TotTaxPlusIntrstPay`) |
| TDS/TCS | ₹0 |
| Advance/self-assessment tax | ₹0 |
| Refund or payable | Balance payable ₹1,07,346 (`BalTaxPayable` 1,07,346; `RefundDue` 0) |

Screen figures (Your tax, New): Gross income ₹15,06,000 · Deductions ₹0 ·
Taxable income ₹14,31,000 · Estimated tax + interest & fees ₹1,07,346 ·
Taxes paid ₹0. Copied, not recomputed. Estimate carries the app's note: "This
figure comes from an unaudited reading of the 234-I rule. Verify it before you
file."

## Not checked

- Import into the government utility: out of scope (Your file gives guidance only).
- Paper readers: out of scope by plan.
- Tax-law correctness of figures: out of scope (engine and goldens are the
  truth). The s.234B/234C interest inside the estimate is unaudited by the app
  itself and was not re-derived here.
- The Old-regime side beyond the compare table: this run files New; the Old
  side's own filing was covered by the separate Old post-fix run.
- Pre-fix notes P1.3-04 (co-owner question exists and is answered by the share
  probe) and P1.3-05 (header internal scroll at 390) were re-observed as
  unchanged behaviour, not re-litigated.

## Time

- Started: ~12:43 IST
- Finished: ~12:58 IST
- Longest wait: none over a few seconds; the regime step rendered immediately
  where the pre-fix run crashed.

## Sign-off

- Report written by: this audit session (sole worker)
- No product code changed: `yes`
- No commit made: `yes`
