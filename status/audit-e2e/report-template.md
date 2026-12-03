# E2E report — <PROFILE ID>

- Worker session: `<session id>`
- Terminal: `<hc address>`
- Model: `opencode-go/beam-free`
- Date: `<yyyy-mm-dd>`
- Browser context: `<isolated context name>`
- Viewports: 1440×900 (whole run), 390×844 (Summary + one section)
- App: `http://localhost:4321/app`

## Verdict

- Result: `filed` / `refused` / `blocked`
- Form the app chose: `ITR-1` / `ITR-2` / `ITR-3` / `ITR-4` / `none`
- Form the card expected: `<form>`
- Regime: `old` / `new` / `not reached`
- Reached Your tax: `yes` / `no`
- Reached Your file: `yes` / `no`
- Downloaded answers: `<path>` / `none`
- Downloaded return: `<path>` / `none`

## Step log

| # | Screen | What I did | Expected | What happened | Result | Evidence |
|---|---|---|---|---|---|---|
| 1 | Start | Chose fill step by step | Facts screen | | pass/fail | |
| 2 | Facts | | | | | |
| … | | | | | | |

Record every screen, not only the failures. Mark `pass` when the expected
thing happened, `fail` when it did not, `note` for a wording or layout remark.

## Issues

| ID | Category | Severity | Step | Expected | Actual | Evidence | Suspected file |
|---|---|---|---|---|---|---|---|
| P1.1-01 | F/V/U/X/E | blocker/major/minor | | | | shot/console | |

Category and severity meanings are in the plan, section 4. One row per issue,
even when two issues share a screen.

## Mistake probe

- Where: `<screen and field>`
- Wrong value typed: `<value>`
- Message shown: `<exact text>` / `none`
- Appeared at: `<section / Summary / Fix these>`
- Field focused: `<field id or visible label>` / `none`
- Blocked Continue: `yes` / `no`
- Corrected value: `<value>`
- Corrected result: `passed` / `failed`

## Console and network

```
<paste console errors, warnings that matter, failed requests>
```

An empty block is a result; say "none seen" if nothing appeared.

## Width check (390×844)

- Summary: `<what changed, what overflowed, what was covered>`
- Section: `<which section, what changed>`
- Evidence: `<shot paths>`

## Totals shown by the app

| Figure | Value |
|---|---|
| Gross total income | |
| Total deductions | |
| Taxable income | |
| Tax before cess | |
| Cess | |
| Total tax | |
| TDS/TCS | |
| Advance/self-assessment tax | |
| Refund or payable | |

Copy the figures the app shows. Do not recompute tax by hand.

## Not checked

- `<anything skipped, with the reason>`

## Time

- Started: `<hh:mm>`
- Finished: `<hh:mm>`
- Longest wait: `<screen and seconds>`

## Sign-off

- Report written by: `<worker session>`
- No product code changed: `yes`
- No commit made: `yes`
