# FORM-1 status — each section checks its own rules on Continue

Worker only. No commit, no push. Ready for the orchestrator's review.

## Items done

- New `src/ui/session/checks.ts` (`SectionIssue`, `sectionIssues`) and eight section check files in
  `src/ui/session/checks/`: details, salary, houseProperty, otherSources, savings, business, losses,
  tdsTcs. UI section ids `other` and `shares` use otherSources; `paid` uses tdsTcs.
- Every rule the brief lists under "Rules to move" lives in one check function. `buildManualInputs`
  and `mapHouseProperty` now call `sectionIssues` and throw its first message; their inline copies
  of those throws are gone. The successful mapping is unchanged.
- `Section` takes one new optional prop `checkIssues`. After the existing bank/IFSC single-error
  paths and `missingRequired`, Continue shows all issues, marks the fields, focuses the first wrong
  box and does not call `onNext`. IFSC and bank confirmation keep their earlier single-error paths.
- `_runner.tsx` passes a closure over the whole saved answer set to both the details panel and the
  section screen.
- No new dependency, no copy/schema keyword, no new screen. `AGENTS.md` and `opencode.json` were
  not touched by this worker (they were already modified in the tree).

## Files

New: `src/ui/session/checks.ts`; `src/ui/session/checks/{details,salary,houseProperty,otherSources,savings,business,losses,tdsTcs}.ts`;
`test/ui/session/checks.test.ts`; `test/ui/scenes/section/checks.test.tsx`;
`status/tasks/FORM-1-values.md`.

Changed: `src/ui/session/answers.ts`; `src/ui/scenes/section/{contract.ts,index.tsx}`;
`src/ui/scenes/_runner.tsx`; `src/ui/components/MoneyField/index.tsx` (one optional `invalid` prop so
a flagged money box gets `aria-invalid` without a second inline message).

## Tests

- `npx tsc --noEmit` — clean.
- Targeted: 33 passed (checks, section checks, MoneyField).
- Full: `npx vitest run --maxWorkers=2` — 1980 passed, 1 skipped (167 files). The plain
  `npx vitest run` run hit four 5-second timeouts on unrelated render/compile tests under CPU load;
  those four files pass in isolation and the whole suite passes with two workers. No config changed.
- Drift guard: `buildManualInputs` throws the same first message as `sectionIssues` for the salary
  retirement case and for the business books case.
- Coverage: one bad/good case per listed rule, including both amounts in the salary retirement and
  business cash messages; salary at 390 with two issues, Continue blocked, all messages shown and
  focus on the first field.

## Browser check

Dev server at `http://localhost:4321`, headless Chromium, mocked IFSC directory. Dummy values in
`status/tasks/FORM-1-values.md`. With retirement `₹50,000` and section-10 total `₹0`, Continue stayed
on Salary, showed “Employer 1: retirement exemptions (₹50,000) are more than the section-10 total
(₹0). Raise the section-10 total to at least ₹50,000.”, and put the cursor in the retirement box.
Raising the total to `₹50,000` let Continue move to Your other income. Shots:
`status/audit-ui/shots/form1-salary-{bad,good}.png`. The paired interactive browser was not
connected, so this was a scripted browser run, not a person watching the screen. The other sections
were checked by unit and component tests, not by hand in the browser.

## Reviewer pass

Read-only `general` reviewer session: `ses_dcea39b7affeYUauBhDcp2YNFX` (one round, no edits by it).
Findings and fixes:

1. Important — PAN rule fired on an empty Salary section with no employer row. Fixed: the rule now
   only runs when salary rows exist, matching the mapper. Test added.
2. Important — focus and marking missed choice fields (`PillSelect` buttons have no id). Fixed:
   focus falls back to the first control in `[data-field=…]`, and choice wrappers get `aria-invalid`.
3. Important — house co-owner/loan issues could not focus their row. Fixed: the owning house row
   card is opened from the row's `property` answer; property-number issues focus that card.
4. Minor — `flagged` never reached `MoneyField`. Fixed with the optional `invalid` prop.
5. Minor — the brief lists "cash receipts are not more than the money received" under savings,
   but no such rule exists in the mapper there (it is a business rule). No savings rule was invented;
   this is a brief duplicate, left as a follow-up for the founder/orchestrator.
6. Minor — test gaps. Added the missing cases: personal NPS under `other`, missing business
   turnover, bank IFSC/type, co-owner share 0 and property 0, and an explicit 390-pixel window.

My own pass also found and fixed: an async save made the parent re-render with a fresh copy of the
same answers, which cleared the new messages immediately; clearing now keys on the answer contents.

## Not moved / follow-ups

- The mapper still owns two loud refusals the brief does not list: mixing government and private
  employer NPS, and incomplete advance/self-assessment challans. They remain compile-time guards.
- The savings "cash receipts" line in the brief has no mapper rule to move (see reviewer item 5).
- Other sections were not exercised in the browser; the reviewer's focus fixes were verified by the
  component test and the salary browser run only.
- The plain default-worker full run is flaky on this machine under load; no config was changed.

## Defect round (follow-up)

One read-only pass was not re-run for this round; the six fixes below were applied directly and
verified by tsc and the targeted tests plus the salary browser run.

1. Salary retirement message now names the employer (`row.employerName?.trim() || 'Employer N'`).
   Browser check now shows "Acme Systems Pvt Ltd: retirement exemptions (₹50,000) are more than
   the section-10 total (₹0)…".
2. Removed the old `houseProblem(values)` block in `Section.next()`; the count check stays and
   `checkIssues` is the only house rule path.
3. Removed the duplicate-account branch from `bankRowsProblem` in `Section.next()` (bank-required
   check stays); `checkDetails` owns the duplicate rule and its row number.
4. `checkHouseProperty` now lets `houseProblem`'s message win for its field and drops the custom
   issue for the same field, so a three-decimal share or a missing loan amount yields one message.
   Tests added for both.
5. Personal NPS rule now lives once in `checks/shared.ts` (`personalNpsIssue`), used by both
   salary and otherSources.
6. `Section.next()` computes `checkIssues` before the `canBeEmpty && !started` skip and skips only
   when there are no issues; a seeded `otherTds` counts. Component test added for Paid with
   `otherTds` only. `Section` also falls back to `sectionIssues(spec.id, values)` when no
   `checkIssues` prop is passed, so the rules always run.

Files changed this round: `src/ui/session/checks/{salary,houseProperty,otherSources,shared}.ts`,
`src/ui/scenes/section/index.tsx`, `test/ui/session/checks.test.ts`,
`test/ui/scenes/section/checks.test.tsx`, `test/ui/scenes/section/index.test.tsx`,
`test/ui/scenes/section/details.test.tsx`.

Tests: `npx tsc --noEmit` clean. Targeted tests pass. `npx vitest run` timed out once on an
unrelated test (`start/index.test.tsx`, 5 s) under load; that file passes in isolation and the
suite passes with `--maxWorkers=2`. No config changed.

Browser check: `status/audit-ui/shots/form1-salary-{bad,good}.png` now show the real employer name.

## Final testing round

Commands and results:
- `npx tsc --noEmit` — clean.
- `npx vitest run --maxWorkers=2` — 1983 passed, 1 skipped (167 files), 142.63 s.
- Manual browser pass: headless Chromium against `http://localhost:4321`, IFSC directory mocked,
  seed session from `status/audit-ui/scratch/ux2-session.json`. One rule per section, bad then good.

Results (bad message, then pass):
- Salary: "Acme Systems Pvt Ltd: retirement exemptions (₹50,000) are more than the section-10
  total (₹0). Raise the section-10 total to at least ₹50,000." — focus `section-salaryRows-0-retirementExemptions`.
  Good: no alert. Shots `form1-salary-bad.png`, `form1-salary-good.png`. Rechecked; still passes.
- Salary (multiple): also shows "Acme Systems Pvt Ltd: basic plus DA is needed when employer NPS
  is claimed." Shot `form1-salary-multiple.png`.
- Details: "A revised return needs the 15-digit acknowledgement number of the original return." —
  focus `section-originalAckNumber`. Good: no alert. Shots `form1-details-bad.png`,
  `form1-details-good.png`.
- House: "Property 1: your share plus the co-owners' shares must add to 100%." — focus
  `section-house-0-share`. Good: no alert. Shots `form1-house-bad.png`, `form1-house-good.png`.
- Business: "Cash receipts (₹2,00,000) cannot be more than the money received in total
  (₹1,00,000)." — focus `section-businessCash`. Good: no alert. Shots
  `form1-business-bad.png`, `form1-business-good.png`.
- Losses: "Loss 1: the amount must be more than zero." — focus `section-losses-0-amount`. Good:
  moves to review. Shots `form1-losses-bad.png`, `form1-losses-good.png`.
- TDS/TCS: "TDS from other sources needs the deductor’s name, TAN, section, gross amount and year.
  The amount alone cannot be recorded." — alert shown, no visible row to focus (focus stays on
  Continue). Good: moves to review. Shots `form1-tds-bad.png`, `form1-tds-good.png`.

All six bad steps showed their message and blocked Continue; all good steps cleared the alert.
No overflow in any shot.

Duplicate-bank finding: `bankRowsProblem` is no longer called on the Continue path in
`src/ui/scenes/section/index.tsx`; only the bank-required check remains there. `bankRowsProblem`
(and `bankRowsHaveDuplicates`) still feed `detailsAreComplete`, so the About-you overview keeps
the duplicate check. `checkDetails` owns the Continue rule and names the row. The existing details
test was updated to pass complete details values and now asserts the `checkDetails` wording
("Bank account 2 repeats the number of bank account 1. Bank account numbers must be different.").

## Reporting

Reporting to the orchestrator through `opencode api session.prompt` could not be completed from
this shell: every attempt returned HTTP 400 "Expected a valid JSON body", including `--data` from
a file and `@-`. The status file above is the hand-off; the orchestrator can read it directly.
