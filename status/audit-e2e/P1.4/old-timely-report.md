# E2E report — P1.4 (old regime, timely date)

- Worker session: `ses_dc009484cffezVjUnaCtOgPVpA`
- Terminal: `t3p` (reported with `hc send t3p`)
- Model: `deploy/glm-5.3-flash`
- Date: 2026-12-04
- Browser context: `e2e-p1.4-old-timely` (isolated Playwright MCP context; no other context used, `browse` not used)
- Viewports: 1440×900 (whole run), 390×844 (Your tax + Your file)
- App: `http://localhost:4322/app` (production preview, commit `849dd0a`; `localhost` used as instructed — `127.0.0.1` refuses)
- Test-only clock: pinned to **2026-07-15 10:00 IST** before app load with
  `page.clock.install` + `page.clock.setFixedTime` on a blank tab. Proof:
  - blank tab: `Wed Jul 15 2026 10:00:00 GMT+0530 (India Standard Time)`
  - after app load: `Wed Jul 15 2026 10:00:00 GMT+0530 (India Standard Time)`
  - re-checked after the download and the 390×844 pass: unchanged.

## Verdict

- Result: `filed`
- Form the app chose: `ITR-1` (JSON `FormName: "ITR-1"`; rail said "You are filing ITR-1")
- Form the card expected: `ITR-1`
- Regime: `old` (JSON `FilingStatus.OptOutNewTaxRegime: "Y"`, due date `ItrFilingDueDate: "2026-07-31"`)
- Reached Your tax: `yes`
- Reached Your file: `yes`
- Downloaded answers: `none` (app offers the return JSON only on this screen)
- Downloaded return: `status/audit-e2e/P1.4/ITR-1-AY2026-27-old.json`

## Downloaded return artifact

- Exact path: `status/audit-e2e/P1.4/ITR-1-AY2026-27-old.json`
- SHA-256: `ee6e5974e54756f5894c8508445ba69041624e434d3b848e4f8a6c44dacb19f7`
- Size: 6242 bytes
- Source: the actual ITR JSON downloaded through the UI download link on the
  Your file screen (Playwright `download.saveAs`; suggested name
  `ITR-1-AY2026-27.json`). Never hand-built or edited. The hash shown on the
  Your file screen is identical to the hash of the saved file.

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Start | Clock pinned 2026-07-15 10:00 IST, then "Fill step by step" | Facts screen | Opened About you | pass | — |
| 2 | Questions | Salary / 0 homes / no shares / no carried loss / none-of-the-above | 4 of 4 answered, form predicted | "Based on your answers, we will prepare ITR-1." | pass | — |
| 3 | Personal details | PAN `DEFPN3456J`, return type No, Priya Nair, DOB 05/11/1992, father Krishnan Nair, mobile, email, Delhi address, HDFC bank + confirm box, capacity Self, place New Delhi | 6 of 6 filled | "6 of 6 required details filled"; IFSC lookup showed HDFC Bank branch | pass | — |
| 4 | Salary | Employer Green Valley School, gross 18,00,000, TDS 0, before benefits 18,00,000, basic 9,00,000, all zeros, prof tax 2,500, type Others, HRA Yes, HRA received 3,60,000, basic+DA 9,00,000 | Saved, live check lines | Gross check and HRA least-of-three lines shown live | pass | — |
| 5 | Salary — mistake probe | Rent paid `4,00,000` with HRA received `3,60,000`, pressed Continue | Refusal or cap | **No refusal, no message.** The live line showed the capped exempt (`rent limit ₹3,10,000, exempt ₹3,10,000`) and Continue went to the next screen. See Mistake probe. | note | shots/mistake-probe-rent-400000-after-continue.png |
| 6 | Salary — correction | Rent `3,00,000`, Metro, commission 0 | Continue passes | Passed to other income | pass | — |
| 7 | Other income | Savings-account interest 7,000 | Row saved | Row showed ₹7,000 | pass | — |
| 8 | Savings gates | 80C Yes, interest Yes, 80D Yes, 80DDB/80E/disability No, 80G Yes | Sections opened | All sections opened | pass | — |
| 9 | Savings values | 80C 1,50,000; 80TTA 7,000; 80D 25,000 senior No; parents 80D 0 senior No; donation row Help Trust / `ABCDE1234F` / 1 Charity Road, New Delhi, Delhi, 110001 / 100% allowed / cash 10,000 / other 0 | Rows saved, limits shown | Limit bars 80C full, 80D full; donation note "80G cash donations: ₹10,000. Only ₹2,000 per donee can qualify." | pass | shots/savings-filled-donation-row.png |
| 10 | Tax already paid | Nothing entered (TDS 0, no advance/self-assessment) | Continue passes | Passed | pass | — |
| 11 | Your tax (first pass) | Read estimate | Estimate shown | New-regime estimate ₹1,66,026 unticked; salary/deduction rows present | pass | — |
| 12 | Old or new — gate | Read both cards with pinned timely date | Old selectable, no 234F/late fee | Old card selectable; no 234F or late-filing fee anywhere; footnote only says the estimate "includes interest and any late-filing or revised-return fee" | pass | shots/regime-step-old-selectable.png |
| 13 | Old or new — choose | Choose Old → Use this regime | Old applied | Sidebar switched to "Old regime", Fix these opened | pass | — |
| 14 | Fix these | Read 6 warnings, ticked all 6 acknowledgements | Continue allowed after acks | Continue enabled after all ticks | pass | shots/fix-these-warnings.png |
| 15 | Your file | Downloaded the JSON via the UI link; verified SHA-256 | Download works | Saved 6242 bytes; hash on screen = hash on disk | pass | shots/your-file-old-regime-1440.png |
| 16 | Your tax (old regime) | Read totals and rows | Old-regime figures | See Totals; HRA exempt 2,10,000 once; 80G 2,000 | pass | shots/your-tax-summary-390.png |
| 17 | Width check 390×844 | Your tax + Your file at 390 | No overflow | No horizontal overflow on either screen (scrollWidth 375/390 = clientWidth); tab row needs a scroll/nudge — one tap was covered by the page chrome before scrolling | note | shots/your-tax-390.png, shots/your-file-390.png |

## Checkpoints (from the brief)

- **Form is ITR-1**: yes — JSON `FormName: "ITR-1"`; the Your tax screen says "You are filing ITR-1."
- **HRA computed once, not per employer**: one employer on the card; exactly
  one HRA figure appears everywhere — Schedule EA-10_13A
  `EligbleExmpAllwncUs13A: 210000`, one `AllwncExemptUs10` row
  (`10(13A)`, 210000), and "Exemptions ₹2,10,000" once in Your tax. Not doubled.
- **80G donation row saved**: yes — `Schedule80G.Don100Percent.DoneeWithPan`
  holds Help Trust / `ABCDE1234F` / 1 Charity Road, New Delhi, Delhi (state
  code 09) / 110001, cash 10000, `EligibleDonationAmt: 2000`. Visible on Fix
  these (cash-cap warning) and in Your tax as "Section 80G ₹2,000".
- **No double counting**: HRA once (2,10,000 exempt, subtracted once);
  donation once (10,000 entered, 2,000 allowed in Section80G, once);
  savings interest once (7,000 as income in IncomeOthSrc and 7,000 as
  Section80TTA, not added twice in GrossTotIncome 1,544,500).
  Screen figures match the JSON (Gross income 18,07,000 = 18,00,000 + 7,000;
  Deductions 1,84,000; Taxable 13,60,500; total 2,50,246).

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.4-01 | V | minor | Salary, HRA | Rent paid above HRA received should be refused or capped with a message naming the two amounts | No message and no block; the live "least-of-three" line silently shows the capped exempt and Continue proceeds. The cap itself is applied correctly (3,10,000), only the loud refusal/warning is missing. | shots/mistake-probe-rent-400000-after-continue.png | salary HRA validation |
| P1.4-02 | X | minor | Salary, HRA correction | Retyping rent 3,00,000 shows the corrected rent limit | Live line kept showing the pre-edit figure (`rent limit ₹2,10,000, exempt ₹2,10,000` — a value from an earlier render) while the field itself showed 3,00,000; after Continue + re-open it showed the correct 3,00,000 / exempt 3,60,000. A stale-looking live line can mislead the person while typing. | — | salary HRA live check recompute |
| P1.4-03 | U | minor | Your tax at 390×844 | Tab row tappable | One tap on "Tax Computation" was covered by the page chrome (rail/header/footer) until the page was scrolled; it then worked. No content lost, no overflow. | — | review tab bar layout at 390 |

No functional, validation-blocker or data issues. Money and rates in the
downloaded file are whole paise/whole rupees as entered.

## Mistake probe

- Where: Salary → House rent allowance → Rent paid (HRA received already 3,60,000)
- Wrong value typed: `4,00,000`
- Message shown: `none`
- Appeared at: `n/a` (no refusal at section level; the only related text is the
  always-on live line "HRA least-of-three: actual ₹3,60,000, rent limit
  ₹3,10,000, salary limit ₹4,50,000. Exempt ₹3,10,000." and, later, the Your
  file warning "80G donee ABCDE1234F: cash donations of ₹10000 exceed the
  ₹2,000 cap" — that one is about 80G, not HRA)
- Field focused: `none`
- Blocked Continue: `no` (Continue moved to Your other income)
- Corrected value: `3,00,000`
- Corrected result: `passed` (exempt ₹3,60,000 actual; ₹2,10,000 rent-limit
  figure in the return — the least-of-three rule, applied once)

## Console and network

```
Console: 0 errors, 0 warnings across the whole run (checked at the end, all levels).
Network: 17 requests total; only non-static call is
  GET https://ifsc.razorpay.com/HDFC0000001 => 200 OK (public IFSC directory the
  bank field itself advertises: "Only the IFSC is sent to the public bank directory").
No failed requests.
```

## Width check (390×844)

- Summary (Your tax): no horizontal overflow (scrollWidth 375 = clientWidth);
  numbers wrap onto two lines but stay readable; the step rail collapses to a
  "Step 5 of 8" dropdown that opens and navigates fine.
- Section (Tax Computation tab): renders fully, no overflow; one tap on the tab
  was covered by page chrome until scrolled (P1.4-03).
- Your file: no horizontal overflow; download link, hash and warnings all
  reachable.
- Evidence: shots/your-tax-390.png, shots/your-tax-summary-390.png,
  shots/tax-computation-390.png, shots/your-file-390.png

## Totals shown by the app (Your tax, old regime)

| Figure | Value |
|---|---|
| Gross total income | ₹15,44,500 (JSON GrossTotIncome; header "Gross income ₹18,07,000" is salary + other income before exemptions) |
| Total deductions | ₹1,84,000 |
| Taxable income | ₹13,60,500 |
| Tax before cess | ₹2,20,650 (JSON TotalTaxPayable; screen "Tax before rebate") |
| Cess | ₹8,826 |
| Total tax | ₹2,50,246 (includes 234B 9,180 + 234C 11,590 interest; LateFilingFee234F = 0) |
| TDS/TCS | ₹0 |
| Advance/self-assessment tax | ₹0 |
| Refund or payable | −₹2,50,246 (payable) |

Copied from the app screens and cross-checked against the downloaded JSON
(screen "From the return" rows match the JSON fields one to one). Tax not
recomputed by hand.

## Regime analyser / compare table (recorded at the regime step)

| Row | Old regime | New regime |
|---|---|---|
| Gross Income | ₹15,44,500 | ₹17,32,000 |
| Salary Std Ded + HRA | ₹2,60,000 | ₹75,000 |
| Chapter VI-A Deductions | ₹1,84,000 | ₹0 |
| Taxable Income | ₹13,60,500 | ₹17,32,000 |
| Slab Tax & 87A | ₹2,20,654 | ₹1,46,404 |
| Cess, interest & fees | ₹29,592 | ₹19,622 |
| Total Tax | ₹2,50,246 | ₹1,66,026 |

## Not checked

- Import into the real 2026 government offline utility (outside this run; the
  app itself labels its file checks as not replacing the utility's validation).
- Whether the 234B/234C interest figures are exactly right — the app marks the
  234-I/234 reading "ESTIMATE / unaudited"; I recorded, did not verify.
- Paper-upload path (this run was UI-only by brief).
- Second employer HRA (card has one employer; per-employer doubling can only be
  proven with two employers — the single-HRA-figure checkpoint is confirmed).

## Time

- Started: 13:00 IST
- Finished: 13:16 IST
- Longest wait: Your file screen build and download, a few seconds

## Sign-off

- Report written by: `ses_dc009484cffezVjUnaCtOgPVpA`
- No product code changed: `yes`
- No commit made: `yes`
