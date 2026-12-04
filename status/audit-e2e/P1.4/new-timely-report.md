# E2E report — P1.4 (New-regime variant, timely date)

- Worker session: sole audit worker for the P1.4 New timely run (Wave 2, final run approved by the founder); terminal `t3p`
- Model: `deploy/glm-5.3-flash`
- Date: 2026-12-04
- Browser context: `e2e-p1.4-new-timely` (isolated Playwright MCP context; the `browse` server was never used)
- Viewports: 1440×900 (whole run), 390×844 (Summary + one section screen)
- App: `http://localhost:4322/app` (production preview at commit `849dd0a`; `127.0.0.1` refuses on this machine — the preview listens on IPv6 only, so `localhost` was used)
- Test-only clock: pinned to **2026-07-15 10:00 IST** with Playwright `page.clock.install` + `page.clock.setFixedTime` on a blank tab **before** the app loaded, and it stayed pinned through the whole run (re-verified at the regime step: `2026-07-15T04:30:00.000Z`).

## Clock proof

| When | Evidence | Date shown |
|---|---|---|
| Blank tab, before app load | `shots/new-timely/00-clock-proof-blank.png` + in-page `new Date()` = `Wed Jul 15 2026 10:00:00 GMT+0530 (India Standard Time)` | 2026-07-15 |
| After the app loaded | `shots/new-timely/01-clock-proof-after-load.png` + in-page `new Date().toISOString()` = `2026-07-15T04:30:00.000Z` | 2026-07-15 |
| At the regime step (later) | in-page `new Date().toISOString()` = `2026-07-15T04:30:00.000Z` | 2026-07-15 |

The JSON itself carries the pinned date: `JSONCreationDate: "2026-07-15"` and `ItrFilingDueDate: "2026-07-31"`.

## Verdict

- Result: `filed`
- Form the app chose: `ITR-1` (sidebar from the Questions step: "Based on your answers, we will prepare ITR-1."; Your tax and Your file both repeat "You are filing ITR-1."; JSON `FormName: "ITR-1"`)
- Form the card expected: `ITR-1`
- Regime: `new` (selected and saved at the Old-or-new step; the tax rail reads "New regime" and the sidebar button offers "Switch to the Old regime")
- Reached Your tax: `yes`
- Reached Your file: `yes`
- Downloaded answers: `none` (no separate answers download on this screen)
- Downloaded return: `status/audit-e2e/P1.4/ITR-1-AY2026-27-new.json`

## Downloaded return artifact

- Exact path: `status/audit-e2e/P1.4/ITR-1-AY2026-27-new.json`
- SHA-256: `eb1a912a9fbff2a1a02d7b2c6b3bf5fe4319046dc5940803c2554dcad7e17d81`
- Bytes: 4443 — the same size and hash the Your-file screen printed before the download ("4443 bytes. SHA-256: eb1a912a…").
- Source: the actual ITR JSON downloaded through the UI (clicked the "Download — ITR-1-AY2026-27.json" link; the browser's download event delivered the file, saved as-is). Never a hand-built or edited JSON.
- The P1.4 Old evidence (`old-timely-report.md`, `ITR-1-AY2026-27-old.json`, `shots/old-timely/`) was not touched.

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Start | Pinned clock to 2026-07-15 10:00 IST, proved it on the blank tab, chose "Fill step by step" | Facts screen | App loaded fresh at Start (no saved return); landed on the facts screen | pass | shots 00, 01 |
| 2 | Questions | Salary or pension; homes None; shares No; carried loss No; special situations left on "None of the above"; Save questions | All four answered, ITR-1 preview | "4 of 4 questions answered"; "Based on your answers, we will prepare ITR-1." | pass | — |
| 3 | Personal details | PAN DEFPN3456J, return type No, Priya Nair, DOB 05/11/1992, father Krishnan Nair, email, mobile 9876543213, Delhi address 110016, HDFC bank 12345678901/HDFC0000001 savings + confirm box, capacity Self, place New Delhi; Save details | 6 of 6 complete | "6 of 6 required details filled"; bank confirm field validated and collapsed when both numbers matched | pass | — |
| 4 | Salary | Employer Green Valley School; gross 18,00,000; TDS 0; salary before benefits 18,00,000; basic 9,00,000; benefits 0; profit 0; s.10 exemptions 0; retirement 0; prof. tax 2,500; entertainment 0; employer NPS 0; HRA Yes; HRA received 3,60,000; rent paid 4,00,000 (mistake probe); Metro; commission 0; basic+DA 9,00,000 | Probe behaviour recorded | See Mistake probe — Continue was **not** blocked, no message anywhere | pass (behaviour recorded) | shots 02, 03 |
| 5 | Salary (corrected) | Rent corrected to 3,00,000; Continue | Advance to other income | Advanced; helper showed "HRA least-of-three: actual ₹3,60,000, rent limit ₹3,00,000, salary limit ₹4,50,000. Exempt ₹3,00,000." on re-open (see note below) | pass | — |
| 6 | Other income | Savings-account interest 7,000; Continue | Row saved | Advanced to Deductions | pass | — |
| 7 | Savings | 80C Yes 1,50,000; interest Yes 7,000 (80TTA field); 80D Yes 25,000 senior No; 80DDB No; 80E No; disability No; donations Yes — Help Trust, PAN ABCDE1234F, 1 Charity Road, New Delhi, Delhi, 110001, 100% allowed, cash 10,000, other 0; Continue | All saved | Advanced to Tax already paid; the 80TTA field itself warns "This deduction belongs to the old regime only — the new regime gives no deduction for it." | pass | shot 04 |
| 8 | Tax already paid | All zeros; nothing to enter; Continue | Advance | Advanced to Your tax | pass | — |
| 9 | Your tax (before regime) | Read totals | Totals shown | Gross 18,07,000 / Deductions ₹0 / Taxable 17,32,000 / Est. tax+interest & fees 1,66,026 / Taxes paid 0. Rail already said "New regime" (the app defaults to New before the choice). | pass | shot 05 |
| 10 | Old or new (gate) | Confirmed New is selectable with the pinned timely date; chose New; "Use this regime" | New selectable and saved; no 234F fee anywhere; sidebar reads New regime | New radio enabled, selected, saved. **No 234F / late-filing fee appears anywhere** — the comparison table row is literally "Cess, interest & fees" with ₹19,622 for New and no fee line; JSON `LateFilingFee234F: 0`. After saving, the tax rail reads "New regime". | pass | shot 06 |
| 11 | Fix these | Read the six checks; ticked all six acknowledgements; Continue | New-regime warnings explained | All six were New-regime treatment notes (HRA/LTA ignored, prof. tax ignored, savings/80D/donations ignored, TDS s.209, 234C, 80G cash cap). No blocker. | pass | shot 07 |
| 12 | Your file | Read the file checks; clicked the download link | ITR-1 JSON downloads | "Your return file", 4443 bytes, SHA-256 eb1a912a…; Layer 1/2/3 all passed; six warnings echoed; downloaded through the UI and saved as the artifact | pass | shot 08 |
| 13 | Your tax (final) | Re-read all four tabs | Figures stable, match JSON | Overview + Tax Computation + Tax Credits + Regime Analyser all consistent with the JSON (see Totals) | pass | shots 09–12 |
| 14 | Width check | 390×844 at Your tax (Summary) and the regime section | Same content, no overflow | No horizontal overflow (`scrollWidth 390 = clientWidth 390`); steps collapse behind a "Step n of 8" menu; both screens readable | pass | shots 13, 14 |

Note on step 5: the HRA least-of-three helper line is rendered when the salary section is re-opened (it showed `rent limit ₹3,10,000` with the wrong rent `4,00,000`, and `rent limit ₹3,00,000` after the correction). It is an on-screen explainer, not a validation message.

## New-regime treatment — the key checks (screen AND JSON evidence)

| Check | Expected | Screen evidence | JSON evidence | Result |
|---|---|---|---|---|
| Form is ITR-1 | ITR-1 | "You are filing ITR-1." on Your tax and Your file | `Form_ITR1.FormName: "ITR-1"` | pass |
| `OptOutNewTaxRegime` is `"N"` | `"N"` (opt-out flag No = staying in New) | Regime step saved New; rail says New regime | `FilingStatus.OptOutNewTaxRegime: "N"` | pass |
| HRA exemption not counted | 0/absent, though HRA details were entered | Regime table "Salary Std Ded + HRA": Old ₹4,10,000 vs New ₹75,000 (standard deduction only); fix-these says "HRA/LTA and other exempt allowances ignored (not available)" | `DeductionUs16: 75000` (std. deduction only); there is **no** 10(13A) HRA exemption field anywhere in the JSON; gross and net salary are both flat 18,00,000 | pass |
| 80C not deducted | 0 | Regime table "Chapter VI-A Deductions": Old ₹1,84,000 vs New ₹0 | `Section80C: 0` in both `UsrDeductUndChapVIA` and `DeductUndChapVIA` | pass |
| 80D not deducted | 0 | Fix-these: "eligible savings, medical insurance… not deductible" | `Section80D: 0` | pass |
| 80G not deducted | 0 | Fix-these: donations not deductible; the 80G cash-cap warning is acknowledged only | `Section80G: 0` | pass |
| 80TTA not deducted | 0 | Savings screen warns 80TTA "belongs to the old regime only"; Your-tax note repeats it | `Section80TTA: 0` | pass |
| `TotalChapVIADeductions` 0 | 0 | Deductions card on Your tax: ₹0 | `TotalChapVIADeductions: 0` (both objects) | pass |
| Entered amounts appear only as old-regime comparison | Old column only | Regime table Old column shows ₹1,84,000 Chapter VI-A and ₹4,10,000 salary row; Your-tax note: "the return shows it only in the old-regime comparison" | Not in the return JSON at all (no old-regime values inside the ITR-1 JSON — the comparison lives only on screen) | pass |
| Savings interest counted once as income | In `IncomeOthSrc` and gross total, once | Your tax "Your other income ₹7,000"; income mix lists Salary 18,00,000 + Other 7,000 | `IncomeOthSrc: 7000`, one row `OthSrcNatureDesc: "SAV"` in `OthersIncDtlsOthSrc`; `GrossTotIncome: 1732000` = 17,25,000 + 7,000 — counted exactly once | pass |
| No double counting anywhere | Screen = JSON | Every figure on Your tax / Tax Computation / Tax Credits / Regime Analyser matches the JSON below | — | pass |

Screen totals vs JSON, one to one: gross income 18,07,000 (JSON GrossSalary 18,00,000 + IncomeOthSrc 7,000), deductions ₹0 (= TotalChapVIADeductions 0), taxable 17,32,000 (= TotalIncome), tax before cess 1,46,400 (= TotalTaxPayable / TaxPayableOnRebate), cess 5,856 (= EducationCess), total tax+interest 1,66,026 (= TotTaxPlusIntrstPay), taxes paid 0 (= TotalTaxesPaid), payable 1,66,026 (= BalTaxPayable), refund 0 (= RefundDue).

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.4N-01 | V | major | Salary (mistake probe) | Rent paid above HRA received should be refused or capped with a message naming the two amounts | Silently accepted: rent `4,00,000` against HRA received `3,60,000` passed Continue with **no message anywhere** (no inline error, no Summary warning, no Fix-these row), and Continue was not blocked | shots 02, 03 | — |
| P1.4N-02 | U | minor | Regime step | The pinned timely date should be visible where the regime is chosen | The screen shows the comparison and "no 234F fee" outcome but never shows the filing date or the due date it is using (the date only appears inside the downloaded JSON) | shot 06 | — |

No blocker. No New-regime treatment check failed, so the run continued to the end.

## Mistake probe

- Where: Salary section, "Rent paid" field (HRA received already `3,60,000`)
- Wrong value typed: `4,00,000`
- Message shown: `none`
- Appeared at: nowhere — not inline, not on Summary, not on Fix these
- Field focused: `none`
- Blocked Continue: `no` — the app advanced straight to "Your other income"
- Behaviour class: **silently accepted with no message**
- Corrected value: `3,00,000`
- Corrected result: passed (advanced; HRA helper on re-open showed "actual ₹3,60,000, rent limit ₹3,00,000, salary limit ₹4,50,000. Exempt ₹3,00,000.")

## Gate check — regime step at the pinned timely date

- New selectable: yes (radio enabled; the screen recommends New since it costs less)
- New selected and saved: yes ("Use this regime" enabled after choosing New; the step then shows ✓ and the app moved to Fix these)
- 234F / late-filing fee: **none appears anywhere** — no fee line on the regime screen, no fee row on Fix these, no fee warning on Your file, and `LateFilingFee234F: 0` in the JSON
- Sidebar after saving: the tax rail reads "New regime" (visible on every later screen), and the sidebar offers "Switch to the Old regime"

## Console and network

```
Console: none seen (0 errors, 0 warnings across the whole run, checked at the end with all:true).
Network: 1 non-static request — GET https://ifsc.razorpay.com/HDFC0000001 => 200 OK (the IFSC lookup; the app's own note says only the IFSC leaves the browser). No failed requests.
```

## Width check (390×844)

- Summary (Your tax): all five figures stack in one column, fully readable; the income-mix chart and head cards flow below; the four tabs stay reachable; the footer Continue stays visible. No overflow (`scrollWidth 390 = clientWidth 390`), nothing covered.
- Section (Old or new / regime step): the regime cards stack Old above New, the comparison table scrolls inside its own area, "Use this regime" reachable; the rail collapses to a "Step 6 of 8" button that opens the steps list. No overflow.
- Evidence: `shots/new-timely/14-390-summary.png`, `shots/new-timely/13-390-regime-section.png`

## Totals shown by the app

| Figure | Value |
|---|---|
| Gross total income | ₹18,07,000 |
| Total deductions | ₹0 |
| Taxable income | ₹17,32,000 |
| Tax before cess | ₹1,46,400 |
| Cess | ₹5,856 |
| Total tax | ₹1,52,256 (NetTaxLiability); app's "Total tax, interest & fees" ₹1,66,026 |
| TDS/TCS | ₹0 |
| Advance/self-assessment tax | ₹0 |
| Refund or payable | −₹1,66,026 (payable) |

Copy of the interest lines the app shows: "Interest on tax (234A/234B/234C) ₹13,770" (JSON: 234A 0, 234B 6,090, 234C 7,680; late fee 0). The app flags this estimate as coming from an unaudited reading of the 234-I rule — recorded as shown, not recomputed.

## Not checked

- The government utility import (D29-class check): out of scope for this audit; the app itself says the utility's validation runs on import.
- The tax figure's correctness against law: the plan says tax-law accuracy is not re-derived in this audit; the engine and goldens are the truth.
- Upload/paper-reading path: this run is the manual "fill step by step" path only, per the brief.

## Time

- Started: 13:20 (clock pinned; app loaded 13:24 IST)
- Finished: 13:36
- Longest wait: none — no screen took more than a couple of seconds

## Sign-off

- Report written by: the P1.4 New timely audit worker (sole worker for this run)
- Session model: `deploy/glm-5.3-flash`
- No product code changed: `yes`
- No commit made: `yes`
