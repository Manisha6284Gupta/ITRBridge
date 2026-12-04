# E2E report — P1.3 (Old regime, timely 2026-07-15, post-fix rerun)

- Worker session: this audit session (sole audit worker)
- Terminal: t1 (reports to orchestrator terminal `t3p` via `hc send`)
- Model: `deploy/glm-5.3-flash`
- Date: 2026-12-04
- Browser context: `e2e-p1.3-old-timely-post-fix` (isolated, playwright MCP tab 1; tab 0 untouched)
- Viewports: 1440×900 (whole run), 390×844 (Your tax + Your savings)
- App: `http://localhost:4322/app` — the production `npm run preview` build at
  commit `849dd0a`. The brief says `127.0.0.1`; on this machine the preview
  server listens on IPv6 only (`::1:4322`), so `127.0.0.1` refused and
  `localhost` was used — the same single preview server (PID 23548,
  `astro.js preview`), not the dev server on 4321.

## Verdict

- Result: **filed**
- Form the app chose: `ITR-1` ("You are filing ITR-1." at Your tax; JSON
  `FormName: "ITR-1"`, `AssessmentYear: "2026"`)
- Form the card expected: ITR-1
- Regime: **old** (`OptOutNewTaxRegime: "Y"` — opted out of 115BAC into Old)
- Reached Your tax: `yes`
- Reached Your file: `yes`
- Downloaded answers: none (the app offers no separate answers download; the
  return JSON is the only download)
- Downloaded return: `status/audit-e2e/P1.3/ITR-1-AY2026-27-old-post-fix.json`
  (5982 bytes, SHA-256 `ca3a7f0cad4d6b898ab58dfc076787b86724236ecb0d3e75481c3a2725212ccb`,
  shown on screen and verified on disk)

Clean session: no saved return appeared, so "Start over" was not needed. Every
value was typed through the UI; no paper was uploaded; the "fill step by step"
door was used; no IndexedDB edit and no data-seeding API.

## Downloaded return artifact

- Exact path: `status/audit-e2e/P1.3/ITR-1-AY2026-27-old-post-fix.json`
- SHA-256: `ca3a7f0cad4d6b898ab58dfc076787b86724236ecb0d3e75481c3a2725212ccb`
- Size: 5982 bytes — matches the on-screen line "5982 bytes. SHA-256:
  ca3a7f0c…12ccb" byte for byte.
- Source: the actual ITR JSON offered by the UI's own download link on Your
  file (a `data:application/json` anchor with `download="ITR-1-AY2026-27.json"`
  → browser Download event → saved untouched via Playwright `saveAs`). Never
  hand-built or edited.
- Pre-fix evidence kept: `status/audit-e2e/P1.3/old-timely-report.md` and
  `shots/old-timely/` untouched (that run had no JSON to preserve).

## The gate (brief step 1) — PASSED

At the regime step with the pinned timely date 2026-07-15:

- **Old is selectable**: the Old regime card carries an enabled radio
  (`#regime-old`, `aria-label="Choose Old regime"`, `disabled=false`) and after
  selecting it the "Use this regime" button is enabled; clicking it saved Old
  and advanced to Fix these.
- **No 234F late fee appears**: the text "234F" and "late-filing fee" appear
  nowhere on Old or new or Fix these; the downloaded JSON carries
  `LateFilingFee234F: 0`, `ReturnFileSec: 11` (s.139(1) on-time return) and
  `ItrFilingDueDate: "2026-07-31"` — the timely date is recognised and no fee
  is charged. (The JSON does include s.234B/234C interest ₹5,900 + ₹7,440 =
  ₹13,340, which the estimate had shown on Your tax all along.)
- No product change was needed to pass the gate. The pre-fix blocker
  (`FormTotalsError … IncomeOfHP is not a rupee amount (-200000)`) did not
  recur: the Old or new screen rendered both regime columns and the full
  comparison table.

## House figures after choosing Old (brief step 3) — VERIFIED

Validation `P1.3-02` said the first Your tax visit shows the recommended New
side (Interest ₹0). After choosing Old, Your tax shows the Old side:

| Your tax card (Old regime active) | Shown | JSON field |
|---|---|---|
| Your house — Interest | **₹2,00,000** | `IntOnBorwCap: 200000` |
| Your house — Income from house property | **−₹2,00,000** | `IncomeOfHP: -200000`, `TotalIncomeChargeableUnHP: -200000` |
| Deductions | ₹1,56,000 | 80C 1,50,000 + 80TTA 6,000 |
| Taxable income | ₹10,97,500 | `TotalIncome: 1097500` |
| Estimated tax + interest & fees | ₹1,60,760 | `TotTaxPlusIntrstPay: 160760` |

The pre-fix blocker P1.3-01 is fixed (the negative loss flows through the
regime comparison and the ledger), and the pre-fix P1.3-02 symptom is resolved
on the Old side (the New-side zero on the first visit remains expected New
behaviour, per the validation).

## The eight checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Timely clock pinned 2026-07-15 10:00 IST before app load | pass | values below |
| 2 | Gate: Old selectable, no 234F | pass | shots 06, 07; JSON `LateFilingFee234F: 0`, `ReturnFileSec: 11` |
| 3 | Mistake probe (share 90) | pass | shots 03, 04 |
| 4 | Old regime chosen and saved | pass | shots 07, 09; JSON `OptOutNewTaxRegime: "Y"` |
| 5 | Old house figures on Your tax | pass | shot 08; JSON −200000 |
| 6 | Figures screen vs JSON agree | pass | shot 08, 10; JSON |
| 7 | JSON downloads; on-screen hash matches file | pass | shot 10; SHA verified |
| 8 | 390×844 width check | pass | shots 11, 12 |

### 1. Mocked clock (preflight)

- Method: Playwright `page.clock.install({ time: new Date('2026-07-15T10:00:00+05:30') })`
  + `page.clock.setFixedTime(...)` via `browser_run_code_unsafe`, on the blank
  isolated tab **before** the app loaded (same pattern as the P1.2 post-fix
  run and the blocked P1.3 run).
- Blank-tab check: `Wed Jul 15 2026 10:00:00 GMT+0530 (India Standard Time)`,
  `Date.now()` = `1784089800000`.
- After app load: identical (`Wed Jul 15 2026 10:00:00 GMT+0530 …`,
  epoch `1784089800000`).
- Re-checked at the end of the run: still `2026-07-15 10:00 IST`. The clock
  held through the whole session, including view-port changes and navigation.

### 4. Old regime choice

- The Old regime card shows "Estimated tax + interest & fees ₹1,60,760 ·
  Taxable income ₹10,97,500" with "Choose this regime"; New is marked
  "Recommended" and "This side costs less tax." (₹1,07,346 / ₹14,31,000).
- Chose Old deliberately (that is the card's regime), pressed Use this regime;
  the context rail switched to "Old regime · ₹1,60,760".
- Fix these showed six warnings (all acknowledged): deduction detail schedules
  aggregate-only; TDS-as-advance-tax (s.209); s.234C income-timing caveat;
  New-regime professional-tax note; New-regime house-property-loss note;
  New-regime eligible-savings note. All six are "compare with old regime"
  style notes; none blocked.

### 5. Old house figures — see the table above.

### 6. Figures — see "Totals shown by the app" below.

### 7. Download

- Your file shows "Download — ITR-1-AY2026-27.json · 5982 bytes · SHA-256
  ca3a7f0c…12ccb", three file-check layers PASSED.
- The saved file hashes to exactly that value.

### 8. Width check (390×844)

- Your tax: `scrollWidth` 375 vs `innerWidth` 390 — no page-level horizontal
  overflow; no Astro dev toolbar (production preview); stats, tabs and cards
  readable.
- Your savings section: `scrollWidth` 375 vs 390 — no overflow; gate questions
  and amounts readable.
- Navigation at 390 works through the "Step N of 8" steps dropdown
  (`details.spine__steps`); the desktop rail buttons are hidden there, which is
  a design choice, not an obstruction (recorded as a note, P1.3-05).

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Preflight | Installed fixed clock 2026-07-15 10:00 IST on blank tab | `new Date()` reports 2026-07-15 | Confirmed on blank tab, after app load and at the end | pass | clock values above |
| 2 | Start | Chose "Fill step by step" | Facts screen | About you (Questions + Personal details) | pass | 01-start.png |
| 3 | Questions | Salary or pension; One home; shares No; carried loss No; special situations "None of the above"; Save | ITR-1 announced | "Based on your answers, we will prepare ITR-1." | pass | — |
| 4 | Personal details | PAN CDEPM9012H, return type No, Anil/Mehta, DOB 20/08/1985, father Suresh Mehta, email, mobile 9876543212, 7 Hill View/Andheri West/Mumbai/Maharashtra/400058, bank HDFC 12345678901 (confirmed) HDFC0000001 Savings, capacity Self, place Mumbai | 6 of 6 complete | 6 of 6, saved | pass | 02-personal-details-done.png |
| 5 | Your salary | Orbit Consulting Pvt Ltd; gross 15,00,000; TDS 0; before benefits 15,00,000; basic 7,50,000; benefits 0; profit 0; s.10 0; retirement 0; prof tax 2,500; entertainment 0; NPS 0; employer type Others; HRA No; basic+DA 7,50,000 | Gross check passes | "Gross salary check: ₹15,00,000 entered; ₹15,00,000 from 17(1) + 17(2) + 17(3)." | pass | — |
| 6 | Your house | Self-occupied; interest 2,00,000; 7 Hill View/Mumbai/Maharashtra; share 100; co-owner No; home loan Yes → loan row Bank/HDFC Bank/HL123456/2020-06-01/40,00,000/30,00,000/2,00,000/buying Yes | House + loan accepted | "self-occupied interest ₹2,00,000 of ₹2,00,000"; "Home-loan interest paid ₹2,00,000 (calculated from the Home loans rows)" | pass | — |
| 7 | Your house (mistake probe) | Share 90, co-owner No, Continue | Loud message naming the row | Alert: "Property 1: your share is below 100%, so add the other co-owner rows."; focus moved to the share field (`aria-invalid`); Continue blocked. Corrected to 100 | pass | 03-probe-share90.png, 04-probe-share90-error.png |
| 8 | Your other income | Savings-account interest 6,000 | Accepted | Accepted; advanced to What you can save | pass | — |
| 9 | Your savings | 80C Yes → 1,50,000; interest Yes → 6,000; 80D/80DDB/80E/disability/donations No | Accepted | Saved; "The most allowed is ₹10,000, or ₹50,000 from age 60. This deduction belongs to the old regime only…" | pass | — |
| 10 | Tax already paid | Left everything empty (no TDS in this profile); Continue | Moves on | Moved to Your tax | pass | — |
| 11 | Your tax (first visit) | Read totals | ITR-1; New-side figures expected | Gross 15,06,000; Deductions 0; Taxable 14,31,000; Estimate 1,07,346; house card Interest ₹0 (New side — expected per validation) | pass | 05-your-tax-1440.png |
| 12 | Old or new (GATE) | Pressed Continue at Your tax | Screen renders; Old selectable; no 234F | **Rendered with both regimes and the full line-by-line table** (pre-fix: blank page crash). Old card enabled; no 234F/late-fee text anywhere | pass | 06-old-or-new-gate.png |
| 13 | Old or new | Selected Old; Use this regime | Old saved | Rail switched to "Old regime · ₹1,60,760"; moved to Fix these | pass | 07-old-selected.png |
| 14 | Fix these | Read six warnings; ticked all six acknowledgement boxes; Continue | Continue enabled | Enabled; continued to Your file | pass | 09-fix-these.png |
| 15 | Your file | Read download line + file checks | JSON offered with hash | "5982 bytes. SHA-256 ca3a7f0c…12ccb"; LAYER 1/2/3 PASSED | pass | 10-your-file.png |
| 16 | Your file | Clicked the download link, saved the browser download | Actual UI download | Saved as `ITR-1-AY2026-27-old-post-fix.json`; 5982 bytes; SHA-256 matches on-screen hash | pass | — |
| 17 | Your tax (Old side) | Navigated back to Your tax | Old house figures now shown | Interest **₹2,00,000**; income from house property **−₹2,00,000**; deductions 1,56,000; taxable 10,97,500; estimate 1,60,760 | pass | 08-your-tax-old-side.png |
| 18 | Width check 390 | Your tax + Your savings at 390×844 | No overflow, no toolbar | scrollWidth 375 vs innerWidth 390 on both; no astro-dev-toolbar; steps dropdown navigates | pass | 11-your-tax-390.png, 12-savings-390.png |
| 19 | After download | Restored 1440×900; returned to Your file | Session survives | Download line, full hash and 3 PASSED layers still shown | pass | 13-your-file-after-390.png |

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.3-06 | X | note | Old or new | — | The analyser says "New regime saves ₹53,414 on tax liability." and marks New "Recommended" while the card's taxpayer chooses Old for legal/other reasons. Copy could acknowledge that cheaper is not always the choice; no functional defect | 06-old-or-new-gate.png | regime compare copy |
| P1.3-07 | X | note | Fix these | — | Two of the six warnings are prefixed "New regime:" (professional tax, house-property loss, eligible savings) although Old is the chosen regime; they read as comparison notes, which is their intent, but the "New regime:" prefix on an Old filing can confuse a first-time reader | 09-fix-these.png | warnings copy |
| P1.3-08 | V | minor | Your salary | Empty TDS accepted as 0 on the card | Leaving TDS empty blocks Continue with "This is required." until 0 is typed (same as pre-fix P1.3-03; unchanged behaviour, recorded once more) | step 5 | salary validation |

No functional, validation-blocking, UI-overflow or edge defects found in this
run. The pre-fix blockers P1.3-01 (blank page before Old or new) and P1.3-02
(house figures zero on the Old side) are verified fixed; P1.3-04 and P1.3-05
from the pre-fix run remain notes for the PM (co-owner question exists and is
answered by the share probe; header elements scroll internally at 390 with no
page overflow — same behaviour observed here).

## Mistake probe

- Where: Your house → Property 1 → "Your share (%)"
- Wrong value typed: `90` (co-owner answer: No)
- Message shown: "Property 1: your share is below 100%, so add the other co-owner rows."
- Appeared at: alert above the footer on the section
- Field focused: the "Your share (%)" field (`#section-house-0-share`, `aria-invalid="true"`, `document.activeElement`)
- Blocked Continue: `yes` — the app stayed on Your house
- Corrected value: `100`
- Corrected result: `passed`

## Console and network

```
Console: 1 error — "Failed to load resource: the server responded with a status of 404 (Not Found) @ http://localhost:4322/favicon.ico" (favicon only; no app errors, no warnings across the whole run — the pre-fix FormTotalsError never appeared).
Network (non-static): 1 request — GET https://ifsc.razorpay.com/HDFC0000001 => 200 OK.
No failed requests.
```

## Width check (390×844)

- Summary (Your tax): stats, tabs and cards stack cleanly; `scrollWidth` 375 vs
  `innerWidth` 390 — no horizontal overflow; nothing covered; no Astro toolbar.
- Section (Your savings): gate questions, 80C and interest amounts readable;
  `scrollWidth` 375 vs 390 — no overflow.
- Evidence: `shots/old-timely-post-fix/11-your-tax-390.png`,
  `12-savings-390.png`

## Totals shown by the app (Old regime, Your tax after choosing Old; JSON agrees)

| Figure | Value |
|---|---|
| Gross total income | ₹12,53,500 (`GrossTotIncome`: 14,25,000 salary + 6,000 interest − 2,00,000 house loss − s.16 75,000+2,500 … screen shows Gross income ₹15,06,000 before s.16; JSON `GrossTotIncome` 12,53,500) |
| Total deductions | ₹1,56,000 (80C 1,50,000 + 80TTA 6,000; screen "Deductions ₹1,56,000"; JSON `TotalChapVIADeductions` 1,56,000) |
| Taxable income | ₹10,97,500 (`TotalIncome`) |
| Tax before cess | ₹1,41,750 (`TotalTaxPayable`; screen shows the combined estimate) |
| Cess | ₹5,670 (`EducationCess`; 4% of 1,41,750) |
| Total tax | ₹1,47,420 (`GrossTaxLiability`/`NetTaxLiability`) + interest ₹13,340 (234B 5,900 + 234C 7,440) + **234F ₹0** = ₹1,60,760 (`TotTaxPlusIntrstPay`) |
| TDS/TCS | ₹0 |
| Advance/self-assessment tax | ₹0 |
| Refund or payable | Balance payable ₹1,60,760 (`BalTaxPayable` 1,60,760; `RefundDue` 0) |

Screen figures (Your tax, Old): Gross income ₹15,06,000 · Deductions ₹1,56,000
· Taxable income ₹10,97,500 · Estimated tax + interest & fees ₹1,60,760 ·
Taxes paid ₹0. Copied, not recomputed. Estimate carries the app's note: "This
figure comes from an unaudited reading of the 234-I rule. Verify it before you
file."

## Not checked

- Import into the government utility: out of scope (Your file gives guidance only).
- Paper readers: out of scope by plan.
- Tax-law correctness of figures: out of scope (engine and goldens are the
  truth). The s.234B/234C interest inside the estimate is unaudited by the app
  itself and was not re-derived here.
- The pre-fix notes P1.3-04 (co-owner question) and P1.3-05 (header internal
  scroll at 390) were re-observed as unchanged behaviour, not re-litigated.

## Time

- Started: ~12:22 IST
- Finished: ~12:40 IST
- Longest wait: none over a few seconds; the regime step rendered immediately
  where the pre-fix run crashed.

## Sign-off

- Report written by: this audit session (sole worker)
- No product code changed: `yes`
- No commit made: `yes`
