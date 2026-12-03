# FORM-1 orchestrator status — each section checks its own rules on Continue

Commit `718f4f9 fix(forms): check each section before Continue`, 19 files, +1,181 −372.
Not pushed. `AGENTS.md` and `opencode.json` were already modified and are not in the commit.
`status/` is excluded by `.git/info/exclude`.

## What moved

Eight sections now run their cross-field rules from `src/ui/session/checks.ts` when Continue
is pressed:

- **details** — duplicate bank numbers, the four bank fields, confirmation, account-number
  validity, bank name ≤ 125 and number ≤ 20; revised return needs a 15-digit acknowledgement
  and a filed date.
- **salary** — PAN when a row exists, TAN when TDS > 0, employer name and gross salary,
  retirement exemptions over the section-10 total (names the employer and both amounts),
  employer NPS without basic plus DA, personal NPS without basic plus DA.
- **house** — property numbers, co-owner name/share/PAN, own share, the 100% total, loan
  fields and amounts, the interest total. `houseProblem` stays the stricter source and its
  message wins its field.
- **other sources** (section ids `other` and `shares`) — a kind before an amount, share-sale
  name and ISIN, personal NPS without basic plus DA.
- **savings** — 80DDB needs who was treated and the disease; a donation needs its donee fields
  and a six-digit PIN.
- **business** — the books refusal, turnover and profit, cash not above receipts, name,
  nature and the 44AD/44ADA fit, profit floor and turnover cap.
- **losses** — row fields, amount above zero, a business kind for a carried-forward business
  loss.
- **TDS/TCS** — row fields; a bare `otherTds` or `tcs` above zero is refused.

`buildManualInputs` calls the same list through `firstIssue`, so the compile-time refusal and
the Continue message are the same text. Two drift tests pin the salary retirement and the
business books case.

The section screen shows every issue in one alert, marks the boxes, focuses the first wrong
one (opening its row card or details card), does not call `onNext`, and runs the check before
the empty-section skip. The details panel receives the same closure from `_runner.tsx`.

## Tests

- Worker: `npx tsc --noEmit` clean; `npx vitest run --maxWorkers=2` — 1,983 passed, 1 skipped
  (167 files).
- Founder, on the committed tree: tsc clean; the same suite and counts.
- The plain `npx vitest run` hits four 5-second timeouts on unrelated render tests under load;
  those files pass alone and the suite is green with two workers. No config changed.
- Reviewer: one read-only `general` round, session `ses_dcea39b7affeYUauBhDcp2YNFX`. Six
  findings were fixed in the follow-up round: employer name in the salary message, the old
  house block, the old duplicate-bank block, house message precedence, one personal NPS rule,
  and the check running for seeded answers.

## Manual pass (worker, 18:40–18:44)

Salary retirement ₹50,000 over a ₹0 total showed “Acme Systems Pvt Ltd: retirement exemptions
(₹50,000) are more than the section-10 total (₹0). Raise the section-10 total to at least
₹50,000.” and put the cursor in the retirement box; raising the total to ₹50,000 passed.

One bad then good case per section: details (5-digit acknowledgement), house (shares 30 + 60),
business (cash ₹2,00,000 over receipts ₹1,00,000), losses (amount zero), TDS (bare `otherTds`).
Every bad step blocked Continue and every good step cleared and moved on. No overflow.

Shots: `status/audit-ui/shots/form1-{salary,details,house,business,losses,tds}-{bad,good}.png`
plus `form1-salary-multiple.png` (13 files).

## Rules still in the mapper

- Mixing government and private employer NPS in one return.
- An advance or self-assessment challan missing its amount, BSR code, serial or date.
- `normalizeHra`'s money assertions.
- The existing single-field paths (`formatProblem`, `missingRequired`, bank/IFSC) still run
  before the all-issues area, as the brief allows.

## Follow-ups from the final review (not fixed, no amend)

1. The duplicate-bank rule has two implementations: `checkDetails` has its own loop and names
   the row; `bankRowsProblem` keeps the helper for `detailsAreComplete` (overview badge and
   resume gate). They agree today. Merge when one helper can return the first index.
2. A co-owner share of `0` can add a misleading property-level “shares add to 100%” message
   on top of the co-owner message. Continue is still blocked correctly.
3. `other` and `shares` share one check, so a share-sale problem can block the Other income
   screen with a message about the Shares screen (and the reverse).
4. The brief lists “cash receipts are not more than the money received” under savings; it is a
   business rule. No savings rule was invented. The brief line should be removed.

## Not checked

- Co-owner and loan-row focus in a real browser; unit-tested only.
- I opened 3 of the 13 shots; the rest are named above.
- The details IFSC first-save/second-save behaviour was exercised only by the scripts.
- The worker's API report failed with HTTP 400 every time; its status file was the hand-off.
