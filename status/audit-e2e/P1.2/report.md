# E2E report — P1.2

- Worker session: `ses_dcac267aeffeVsbLZHNGYXiYiP`
- Terminal: `playwright MCP`
- Model: `opencode/deepseek-v4.1-flash-free`
- Date: `2026-12-02`
- Browser context: `e2e-p1.2`
- Viewports: 1440×900 (whole run), 390×844 (Summary + one section)
- App: `http://localhost:4321/app`

## Verdict

- Result: `refused`
- Form the app chose: `ITR-1`
- Form the card expected: `ITR-1`
- Regime: `new` (the app locked the old regime; see step 8)
- Reached Your tax: `yes`
- Reached Your file: `yes`
- Downloaded answers: `none` (the app only downloads the return JSON)
- Downloaded return: `status/audit-e2e/P1.2/ITR-1-AY2026-27.json`

The form matches the card. The card's old regime could not be chosen because
the app treats this as a belated return. The app said so in its own words and
showed the old-regime figures as information only. I continued on the new
regime to check Your tax and Your file.

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Start | Chose **Fill step by step** | Facts / About you | Opened About you at 25% | pass | |
| 2 | Questions | Income: **No source of income**; Homes: **None**; Shares: **No**; Carried loss: **No**; Situations: **None of the above** | 4 of 4 answered | 4 of 4 answered, saved | pass | |
| 3 | Personal details | Sunita Verma, PAN `BCDPV5678G`, DOB `10/05/1960`, father `Ramesh Verma`, mobile `9876543211`, email `sunita.verma@example.com`, `44 Beach Road`, `Besant Nagar`, `Chennai`, `Tamil Nadu`, PIN `600090` | Details accepted | Sections open, address accepted | pass | |
| 4 | Personal details — bank and declaration | HDFC Bank, `12345678901`, IFSC `HDFC0000001`, Savings, confirm `12345678901`; capacity Self; place Chennai; return type No | Bank accepted | Bank saved; Save details showed 6 of 6 after the second save | pass | |
| 5 | Income — salary | Central Government Pension; gross `8,40,000`; TDS `0`; salary before benefits `8,40,000`; basic `8,40,000`; benefits/profit/80CCD(2) `0`; section-10 `0`; retirement `0`; professional tax `0`; entertainment `0`; HRA No; employer type **Pensioner — central government**; address Pension Office, Chennai, Tamil Nadu | Pensioner type accepted; salary saved | Saved; salary showed ₹8,40,000 | pass | |
| 6 | Income — other income (mistake probe) | Added savings-account interest with amount `0`; pressed Continue | Zero refused or dropped with a message | No message. Continue moved to Deductions and the ₹0 row was kept | fail | step 6 note |
| 7 | Income — other income | Set savings interest `40,000`; added fixed-deposit interest `45,000` | Both rows saved | Both rows saved; total other income ₹85,000 | pass | |
| 8 | Deductions — savings | 80C No; savings interest Yes `40,000`; 80D Yes `50,000`, senior Yes; 80DDB No; 80E No; disability No; donations No | 80TTB and senior 80D accepted | 80D limit changed from ₹25,000 to ₹50,000 after senior Yes; 80TTB showed ₹40,000 of ₹50,000 | pass | `shots/savings-390.png` |
| 9 | Deductions — tax already paid | Left TDS, collector, advance and self-assessment rows at ₹0; Continue | No tax paid | Moved to Summary | pass | |
| 10 | Summary — Your tax | Read form and totals | ITR-1 | ITR-1; gross ₹9,25,000; deductions ₹0; taxable ₹8,50,000; estimated tax ₹5,000 | pass | `shots/summary-1440.png`, `shots/summary-390.png` |
| 11 | Old or new | Tried to choose **Old** | Old regime | App refused: “The old regime is locked out because this return is being filed late.” and “Section 115BAC(6): a return filed after the due date cannot choose the old regime.” Old-regime figures shown as information only | refused | `shots/old-new-1440.png` |
| 12 | Old or new | Chose **New** and pressed **Use this regime** | Continue | New regime selected; old/new comparison showed old taxable ₹7,85,000 with ₹90,000 Chapter VI-A, new taxable ₹8,50,000 | pass | |
| 13 | Fix these | Read five Please-check items and ticked all five boxes | Continue enabled | Continue enabled after all five boxes | pass | `shots/fix-these-1440.png` |
| 14 | Your file | Downloaded `ITR-1-AY2026-27.json` | File downloads | Downloaded 4,528 bytes; SHA-256 `649a06ba57a557caec2bb537b8abd2043dfa24f5fffed522d028483203cd79d5` | pass | `ITR-1-AY2026-27.json`, `shots/your-file-1440.png` |
| 15 | After download | Opened **Your other income** from the sidebar | Return stays available | App showed “Build the return first.” at 25%; saved session in IndexedDB had empty facts, answers and result | fail | `shots/after-download-reset-1440.png` |

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.2-01 | E / V | minor | 6 | A savings-interest row with amount `0` is refused or dropped with a message naming the row | No message. Continue moved to Deductions and the ₹0 row stayed in the return | Step 6; row showed `Income 1 ₹0` before correction | `src/sections` validation for other income |
| P1.2-02 | F | major | 15 | After downloading, the return stays available for review or correction | Opening Your other income replaced the return with an empty session: “Build the return first.”, 25%, empty IndexedDB `session` | `shots/after-download-reset-1440.png`; IndexedDB read | `src/ui/scenes/_runner.tsx`, `src/ui/session/store.ts` |

## Mistake probe

- Where: `Income → Your other income → Income 1 (savings-account interest)`
- Wrong value typed: `0`
- Message shown: `none`
- Appeared at: `none` (Continue moved straight to Deductions)
- Field focused: `none`
- Blocked Continue: `no`
- Corrected value: `40,000`
- Corrected result: `passed` (row saved as savings interest ₹40,000)

## Console and network

```
Console: none seen (0 errors, 0 warnings).
Network: no failed requests. The only non-static request was the IFSC lookup
GET https://ifsc.razorpay.com/HDFC0000001 -> 200 OK.
```

Full note: `status/audit-e2e/P1.2/console.txt`

## Width check (390×844)

- Summary: no horizontal overflow (`scrollWidth` = `clientWidth` = 390). The same form, totals, tabs and warnings are readable; no control was covered. Evidence: `shots/summary-390.png`.
- Section: `Deductions → Your savings` at 390×844. No horizontal overflow; the seven gate questions, 80TTB and 80D fields stacked normally. Evidence: `shots/savings-390.png`.

## Totals shown by the app

| Figure | Value |
|---|---|
| Gross total income | ₹9,25,000 |
| Total deductions | ₹0 (Chapter VI-A; the ₹75,000 salary standard deduction is shown inside the salary head) |
| Taxable income | ₹8,50,000 |
| Tax before cess | ₹0 after the ₹25,000 rebate (tax before rebate ₹25,000) |
| Cess | ₹0 |
| Total tax | ₹5,000 (includes ₹5,000 interest) |
| TDS/TCS | ₹0 |
| Advance/self-assessment tax | ₹0 |
| Refund or payable | −₹5,000 (₹5,000 payable) |

## Warnings shown

- New regime: medical insurance not deductible - ignored (compare with old regime!).
- TDS treated as reducing advance-tax liability (s.209).
- Instalment interest (s.234C) does not model income-timing exceptions for capital gains, dividends or winnings; verify that interest separately.
- Senior citizen with no business income: no advance-tax liability (s.207(2)); s.234B/s.234C waived.
- Belated return (s.139(4)): the old regime CANNOT be opted - s.115BAC(6) requires the choice in a return filed by the s.139(1) due date. Old-regime figures are informational only.

## Not checked

- The old-regime 80TTB and senior 80D path could not be filed. The app locked the old regime for a belated return; the old-regime numbers were shown only in the comparison (Chapter VI-A ₹90,000, taxable ₹7,85,000).
- The app's download is the return JSON only. There is no separate answers file.
- The post-download reset was not re-run from a clean session; it was observed once after the download.

## Time

- Started: `05:45`
- Finished: `06:20`
- Longest wait: `Personal details`, about 30 seconds, because the sections were collapsed and the first programmatic fill hit hidden fields.

## Sign-off

- Report written by: `ses_dcac267aeffeVsbLZHNGYXiYiP`
- No product code changed: `yes`
- No commit made: `yes`
