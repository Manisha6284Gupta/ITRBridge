# E2E report — P1.1

- Worker session: `ses_dc8c2abf3ffe9ESkUEIeDjOglt`
- Terminal: hc pane for this session (ITRBridge workspace)
- Model: `deploy/glm-5.3-flash`
- Date: 2026-12-02
- Browser context: `e2e-p1.1-salary` (isolated playwright MCP context, no shared tabs)
- Viewports: 1440×900 (whole run), 390×844 (Your tax + Your other income + Your file)
- App: `http://localhost:4321/app`

## Verdict

- Result: `filed` (reached Your file and downloaded the return) — **with one blocker recorded on the salary screen; the run completed only after a documented deviation (employer NPS set to 0 instead of the card's 50,000)**
- Form the app chose: `ITR-1` (matches the card)
- Form the card expected: `ITR-1`
- Regime: `new` (chosen on Old or new; old regime was locked out as a belated return)
- Reached Your tax: `yes`
- Reached Your file: `yes`
- Downloaded answers: none (the app offers no answers export on Your file; only the ITR-1 JSON is downloadable)
- Downloaded return: `status/audit-e2e/P1.1/ITR-1-AY2026-27.json` (4,409 bytes; SHA-256 shown on screen matched)

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Start | Opened `/app` in isolated context `e2e-p1.1-salary`; no saved return appeared; clicked "Fill step by step → Start answering" | Facts/Questions screen | Went to About you → Questions | pass | — |
| 2 | Questions (facts) | Answered Salary / None homes / No shares / No carried loss; "None of the above" already ticked; saved | "We will prepare ITR-1"; Continue enabled | 4 of 4 answered, app said "Based on your answers, we will prepare ITR-1" | pass | — |
| 3 | Personal details | Typed PAN ABCPE1234F, return type No, name, DOB 15/04/1990, father, mobile, email, address (Maharashtra, 411038), capacity Self, place Pune; added bank HDFC 12345678901 / HDFC0000001 Savings; confirm box appeared and accepted the repeat; saved | 6 of 6 complete; Continue enabled | 6 of 6; bank row showed "HDFC BANK · ••••8901 · HDFC0000001", Primary + Refunding tags | pass | — |
| 4 | Salary (mistake probe) | Filled employer row per card but set retirement exemptions `50,000` with section-10 total `0`; pressed Continue | Message naming the field and both amounts; blocked Continue | Alert: "Acme Systems Pvt Ltd: retirement exemptions (₹50,000) are more than the section-10 total (₹0). Raise the section-10 total to at least ₹50,000." Field marked invalid and focused; Continue stayed on screen | pass | shots/01-salary-mistake-probe.png |
| 5 | Salary (correction) | Set retirement exemptions back to `0` | Error clears; Continue works | Invalid flag cleared | pass | — |
| 6 | Salary (card values) | Pressed Continue with the card's exact values incl. employer NPS `50,000` | Move to Your other income | **Blocked.** Alert: "This version cannot mix government and private employer NPS in one return; use the papers path or one employer." Reproduced on every Continue press with NPS 50,000; also fires with NPS 5,00,000 | **fail (blocker)** | shots/02-salary-nps-block.png |
| 7 | Salary (diagnostic) | Set employer NPS to `0` (click + select-all + type), pressed Continue | — | Continue advanced to Your other income. Root cause pinned: any non-zero employer NPS in the typing path is refused with the same sentence | note | — |
| 8 | Salary (deviation) | Continued with employer NPS `0` (card says 50,000). Everything else per card | — | Documented deviation to finish the run; recorded as P1.1-01 | note | — |
| 9 | Your other income | Kind "Savings-account interest", amount `8,000`; Continue | Saved; advance | Income 1 shows ₹8,000; advanced to What you can save | pass | — |
| 10 | Your savings | Gates: 80C No, interest **Yes**, 80D/80DDB/80E/disability/80G No; 80TTA panel appeared; typed `8,000`; Continue | App reaction to 80TTA in the new regime (card note) | Accepted without any new-regime warning here; the amount was later dropped from the computation (deductions ₹0) and a Fix-these warning says prof tax 16(iii) ignored — but nothing tells you at entry time that 80TTA will not count | note (issue P1.1-04) | — |
| 11 | Tax already paid | All rows left empty (card has none); Continue | Advance to Summary | Advanced to Your tax | pass | — |
| 12 | Your tax (Summary) 1440 | Read Overview | ITR-1; totals | "You are filing ITR-1."; Gross ₹12,08,000; Deductions ₹0; Taxable ₹11,33,000; Est. tax ₹5,000; Taxes paid ₹0; salary TDS row absent (no TDS section on salary — correct); std deduction ₹75,000 shown | pass | — |
| 13 | Your tax 390 | Resized to 390×844; checked content | Same content, no overflow | Cards stack cleanly; tab row and figures readable. The fixed bottom toolbar (dev tools pill in the capture; app Continue bar in live view) can overlap content edges — cosmetic only | note | shots/03-summary-390.png, shots/03b-summary-390-full.png |
| 14 | Tax Computation tab 390 | Opened tab; read to end | Consistent figures | Tax before rebate ₹53,300; rebate ₹53,300; interest ₹5,000; total ₹5,000; refund −₹5,000 with 3-line explanation and 234-I caution. Note: Overview's "Estimated Total Tax ₹5,000" is really tax+234F fee; ₹5,000 is the late fee, not tax | note | shots/05-summary-390-computation-end.png |
| 15 | Steps drawer 390 | Opened "Step 5 of 8" drawer; tapped page behind it | Drawer closes or page ignores tap | Drawer stayed open and intercepted taps ("spine__steps-list ... intercepts pointer events" until re-toggled) | note (minor, P1.1-05) | — |
| 16 | Your other income 390 | Reached via Overview → Change | Section usable at 390 | Chip nav, income card, Add/Back/Continue all visible and usable | pass | shots/06-otherincome-390.png |
| 17 | Old or new 1440 | Read analyser; selected New; pressed Use this regime | New chosen per card | "New regime saves ₹1,94,070"; Old disabled with "s.115BAC(6) … return filed after the due date cannot choose the old regime" | pass | — |
| 18 | Fix these 1440 | Ticked all 4 acknowledgements | Continue unlocks | Continue enabled after all four ticked | pass | — |
| 19 | Your file 1440 | Read; clicked Download | JSON downloads | `ITR-1-AY2026-27.json` 4,409 bytes saved; SHA-256 shown matches file; Layers 1–3 passed; 4 warnings listed | pass | shots/07-your-file-1440.png |
| 20 | Your file 390 | Resized; read | Readable | All content readable; fixed bottom bar slightly overlaps first warning line | pass (minor note) | shots/08-your-file-390.png |
| 21 | Downloaded JSON | Opened the file | Valid ITR-1 with typed values | Form_ITR1, PersonalInfo (PAN, name, address, bank with refund flag), GrossSalary 1200000, IncomeFromSal 1125000, OtherSrc SAV 8000, TotalIncome 1133000, 87A rebate 53300, LateFilingFee234F 5000, TotTaxPlusIntrstPay 5000, employer NPS 0 (consequence of the block) | pass | ITR-1-AY2026-27.json |

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.1-01 | F | blocker | 6–8 (Salary) | Card value employer NPS 50,000 (80CCD(2)) must file in the typing path | Continue refused with "This version cannot mix government and private employer NPS in one return; use the papers path or one employer." Fires for any non-zero employer NPS (tested 50,000 and 5,00,000); passes with 0. The sentence does not match the situation (one private employer, no government employer) and names no field | shots/02-salary-nps-block.png | Salary section validation (employer NPS handling in the manual path) |
| P1.1-02 | X | major | 6–8 (Salary) | A refusal says what to change on this screen | The refusal's only advice is "use the papers path" — which this audit path forbids by design — or "one employer", though exactly one employer is filled. A person following the card has no on-screen way to keep their real ₹50,000 employer NPS | shots/02-salary-nps-block.png | Same as P1.1-01 |
| P1.1-03 | U | minor | 3 (Personal details) | Heading and toggle agree | Heading says "Bank account (required)" while its expand toggle says "Hide Bank account (optional)" | — | Personal details section heading/toggle copy |
| P1.1-04 | X | minor | 10 (Your savings) | New-regime rule stated where the amount is typed | 80TTA amount accepted silently at entry; only the Summary shows deductions ₹0 and Fix-these mentions 16(iii) (prof tax), never 80TTA. The card's note "80TTA is not allowed in the new regime" is never surfaced | — | Savings section new-regime messaging |
| P1.1-05 | U | minor | 13–15 (390 width) | Open drawer does not trap or block the page | With the steps drawer open, taps on the page behind it are intercepted (Continue/tab clicks fail until the drawer is re-toggled); drawer also lacks a close (×) control | — | Spine drawer behaviour on mobile |
| P1.1-06 | X | minor | 14 (Tax Computation) | "Estimated Total Tax" on Overview equals tax | Overview shows ₹5,000 as "Estimated Total Tax", but the computation shows tax before rebate ₹53,300 fully rebated; the ₹5,000 is entirely the 234F late-filing fee. Label overstates tax | shots/05-summary-390-computation-end.png | Summary tax label copy |

## Mistake probe

- Where: Salary screen, employer 1, field "Of that, retirement exemptions (gratuity, leave encashment)" (section-10 total `0`)
- Wrong value typed: `50,000`
- Message shown: "Acme Systems Pvt Ltd: retirement exemptions (₹50,000) are more than the section-10 total (₹0). Raise the section-10 total to at least ₹50,000." (plus an unrelated second line about mixing government and private employer NPS)
- Appeared at: alert at the bottom of the salary section (not a toast); field marked invalid
- Field focused: the retirement-exemptions textbox (marked `[invalid]` and `[active]`)
- Blocked Continue: `yes`
- Corrected value: `0`
- Corrected result: `passed`

## Console and network

```
No console errors or warnings during the whole run (playwright console: 0 errors, 0 warnings).
Network: all requests succeeded. Only notable call: GET https://ifsc.razorpay.com/HDFC0000001 => 200 (bank IFSC lookup).
No failed requests.
```

## Width check (390×844)

- Summary: cards stack in one column; all figures readable; tab row reachable; the fixed bottom bar can slightly overlap content edges when scrolled to the very end (cosmetic)
- Section: Your other income renders cleanly (chip nav, card, buttons). Steps drawer: entries for unfinished chapters are plain text (not tappable) and the open drawer intercepts taps on the page behind it until re-toggled
- Evidence: shots/03-summary-390.png, shots/03b-summary-390-full.png, shots/04-summary-390-tabs-covered.png, shots/05-summary-390-computation-end.png, shots/06-otherincome-390.png, shots/08-your-file-390.png

## Totals shown by the app

| Figure | Value |
|---|---|
| Gross total income | ₹12,08,000 (Overview "Gross income"; computation table shows ₹11,33,000 as "Gross Income" for new regime) |
| Total deductions | ₹0 |
| Taxable income | ₹11,33,000 |
| Tax before cess | ₹53,300 before rebate; ₹0 after 87A rebate (computation tab) |
| Cess | ₹0 (EducationCess in JSON; "Cess & Interest ₹5,000" row in the comparison table) |
| Total tax | ₹5,000 (total tax and interest; = 234F late fee ₹5,000, tax itself ₹0) |
| TDS/TCS | ₹0 (no TDS row for salary — TDS was 0) |
| Advance/self-assessment tax | ₹0 |
| Refund or payable | ₹5,000 payable (shown as "Refund due −₹5,000"; BalTaxPayable 5000 in JSON) |

## Not checked

- The papers/upload path and the answers download (not part of the manual card; the app showed no answers-export control on Your file)
- Import into the government offline utility (D29 elsewhere; the app itself says its checks do not replace the utility's)
- The tax figures were not re-derived by hand; the engine is the truth per the plan
- Employer NPS 50,000 filing behaviour beyond the typing path (the refusal names the papers path; uploading papers is out of scope for this run)

## Time

- Started: 20:24 IST
- Finished: 20:39 IST
- Longest wait: regime screen render, about 2 s; no other notable waits

## Sign-off

- Report written by: `ses_dc8c2abf3ffe9ESkUEIeDjOglt`
- No product code changed: `yes`
- No commit made: `yes`
