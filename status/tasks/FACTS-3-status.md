# FACTS-3 status

Worker: one session, this task only. Brief: `status/tasks/FACTS-3.md`.
FACTS-1 (the four income choices) was already uncommitted on disk. It was not
redone, reverted, committed or pushed. No commit and no push were made.

## What was built

- **Part A — everything after About you is locked until About you is complete.**
  `src/ui/session/journey.ts` has one new private helper `aboutComplete(session)`
  (`facts !== null`, `factsAnswered`, `sectionComplete('details')`). The About
  point's done state and the new early lock both use it, so the rail and the
  sections agree. `sectionStates` locks every section except `details` before
  the facts locks run. `journeyPlan` locks `income` and `deductions` with
  `journey.locked.about` while About you is incomplete, and the active-point
  override is skipped for that lock. The `tax`, `regime`, `fix` and `file`
  branches are unchanged.
- **Copy.** `journey.locked.about`: "Finish About you first." in
  `data/ui/copy.en.json`; `src/ui/session/copy.types.ts` regenerated with
  `npm run copy:types`.
- **Part B — one empty-section rule.** `src/ui/session/checks.ts` gains
  `openedEmpty(...)`, keyed by section id, for Salary, House (the existing
  `section.house.countMismatch` words) and Shares, and a wider `facts` pick
  (`business`, `professional`, `salary`, `house`, `shares`, `carriedLoss`).
  The helper's issue is put first, before the section's existing issues. The
  Shares rule is not called for `other`, so it cannot fire there. `details`,
  `other`, `savings` and `paid` have no new rule.
  `checkBusiness` now fires on `business === true || professional === true`
  (the professional gap), with its existing message and field.
- **Part C — Not sure removed.** The third `TRUTH` entry is gone from
  `src/ui/scenes/facts/index.tsx`. `'unsure'` stays in `FilingFacts`, old
  records and `factsProgress` behave as before; no migration and no new
  fallback.
- **Part D — the build guard.** `compileAnswers` in `src/ui/scenes/_runner.tsx`
  keeps the facts `stop` refusal and the paused-section strip, and replaces the
  two ad-hoc business/losses checks with one loop over `sectionStates(live)`
  for `salary`, `house`, `business`, `shares` and `losses`: only sections in the
  plan, skipping `locked`, `paused` and `stopped`, including `done`, and
  throwing the first `sectionIssues` message. The house Continue count check in
  `src/ui/scenes/section/index.tsx` and its message are untouched.

## Files changed by this task

- `src/ui/session/journey.ts`
- `src/ui/session/checks.ts`
- `src/ui/session/checks/business.ts`
- `src/ui/scenes/_runner.tsx`
- `src/ui/scenes/facts/index.tsx`
- `data/ui/copy.en.json`
- `src/ui/session/copy.types.ts` (generated)
- `test/ui/session/journey.test.ts`
- `test/ui/session/checks.test.ts`
- `test/ui/scenes/facts/index.test.tsx`
- `test/ui/scenes/section/checks.test.tsx`
- `test/ui/scenes/runner.test.tsx`
- `test/ui/components/LedgerPanel.test.tsx` (three assertions that assumed a
  section opens before About you is complete; scoped to the income card, and
  one extra marker set to `open`)

## Tests added (written first, then the code)

`test/ui/session/journey.test.ts`
- complete-About helper (`aboutDone`) that saves the facts, `factsAnswered`,
  `savedSections: ['details']`, the `DETAILS` answers and the found IFSC
- every section but Details is locked before About you is complete (no facts;
  questions answered but details missing; details done but questions not
  answered)
- only Start and About are open on a fresh session; income/deductions carry
  `journey.locked.about`
- a restored Salary screen does not make Income active
- after About you: other/savings/paid open; Salary/Business/Professional, house
  count, shares and carried loss open or lock exactly as the rules say
- existing Salary/Business lock, pause, needsLook, stop and active-point tests
  now use the complete helper

`test/ui/session/checks.test.ts`
- a six-key facts object
- Salary `salary: true` and no salary row: one issue, `salaryRows`, exact words
- House `house: 2` and no cards: one issue, `houseProperties`, exact count words
- Shares `shares: true` and no sale: one issue, `shareSales`, exact words;
  `other` with `shares: true` gives no issue
- Business `professional: true` and no `businessKind`: the existing business
  issue; `business: 'unsure'` gives no issue
- existing business/losses tests updated to the six-key facts

`test/ui/scenes/section/checks.test.tsx`
- Salary Continue with `salary: true` and empty values shows the salary
  sentence and does not continue
- Professional Continue with `professional: true` and empty values is blocked
  with the business screen's own required-fields prompt (see follow-up 2)
- the existing house count test is unchanged

`test/ui/scenes/runner.test.tsx`
- the side rail has no button for any later data-entry section before About you
  is complete, and other/savings/paid get buttons after it
- the build is reached by opening **Tax already paid** in the side rail and
  pressing Continue, then refused with the same words as it would show for
  Salary, Professional, House and Shares, with `run` not called
- Retired builds with no salary/business message
- the existing losses build test stays green
- the "locks Salary in the sidebar" test now asserts the facts lock after About
  you is complete, with no salary rows

`test/ui/scenes/facts/index.test.tsx`
- Shares and Carried loss offer Yes and No only, no Not sure button
- the existing count assertion is zero
- the four income choices and the restored Not sure record tests are unchanged

## Commands and results

- `npm run copy:types` — 1382 keys written.
- `npx tsc --noEmit` — clean.
- `npx vitest run --maxWorkers=2` — 166 files passed, 1 skipped
  (167 files); 2016 tests passed, 1 skipped (2017).
- Target files were also run alone: journey, checks, facts, section checks 127
  passed; runner 80 passed; LedgerPanel 8 passed.

## Manual check (dev server http://localhost:4321, real Chrome, start over)

Shots are in `status/audit-e2e/shots/facts3-*`. No return was downloaded. The
record was cleared through the app's own IndexedDB store first.

1. Fresh session: Income and Deductions in the side rail stay locked and the
   note says "Finish About you first." Salary, Business, Your house, Your
   shares, Losses, Your other income, Your savings and Tax already paid have no
   section buttons (`facts3-02-locked-points.png`).
2. All four questions answered, details unfinished: every data-entry section
   still locked (`facts3-04-questions-answered-details-missing.png`).
3. Details 6 of 6 filled with the questions left unanswered: every data-entry
   section locked (`facts3-07-details-done-questions-open.png`). To avoid typing
   the same details twice, this state was reached by completing both groups and
   then opening Questions and using Change on the income card; the state itself
   is the one step 3 asks for.
4. Both groups finished: About you is done; Salary, Your other income, Your
   savings and Tax already paid are open and may be empty; house, shares,
   business and losses follow the answers; Your tax, Old or new, Fix these and
   Your file keep their result locks (`facts3-06-about-done-rail.png`).
5. Questions: Shares and Carried loss show Yes and No only; there is no Not
   sure button; the four income choices are unchanged
   (`facts3-03-questions-no-not-sure.png`, `facts3-03b-shares-yes-no.png`).
6. Retired: other income, savings and Tax already paid open and left empty; no
   salary/business message; the return built and reached the review screen
   (`facts3-08-retired-build.png`).
7. Salary, no employer: Continue shows the salary sentence and stays
   (`facts3-09-salary-continue.png`); Tax already paid then Continue refuses
   the build with the same sentence (`facts3-10-salary-build-refusal.png`).
8. Professional, empty business: Continue is blocked on the business screen
   (`facts3-11-business-continue.png`); Tax already paid then Continue refuses
   the build with the business sentence
   (`facts3-12-business-build-refusal.png`).
9. One home, no card: Continue shows the count sentence and stays
   (`facts3-13-house-continue.png`); Tax already paid then Continue refuses the
   build with the count sentence (`facts3-14-house-build-refusal.png`).
10. Shares yes, no sale: Continue shows the shares sentence and stays
    (`facts3-15-shares-continue.png`); Tax already paid then Continue refuses
    the build with the shares sentence (`facts3-16-shares-build-refusal.png`).

## Reviewer

One read-only reviewer round, session `ses_dc9c3c052ffefntUwnU8o29ss5`. It was
told that FACTS-1 is already on disk and must not be reviewed or changed, and to
review only the FACTS-3 behaviour. It read the brief, the diff, the touched
sources and the copy/types match, ran `npx tsc --noEmit` and the session and
scene tests (31 files, 470 tests, all pass), and reported **no defect in the
FACTS-3 behaviour the brief names**.

Findings and what was done:

1. **Build reachable from a stale section menu while About you is unfinished**
   (`journey.ts` early lock, `_runner.tsx` guard, `SectionMenu` Continue always
   shown). Because the early lock is `locked` and never `paused`, the
   paused-section strip removes nothing, so a record restored on an Income or
   Deductions menu can Continue twice and build with old answers after a
   question was un-answered. The reviewer judged this to come from the brief's
   own "use `locked`, not `paused`" wording, not from the worker's code.
   **Outside the brief: not changed.** Follow-up 3 for the founder.
2. **About itself is no longer the active point while About you is unfinished.**
   The brief's printed line applied `!aboutBlocked` to every point, so the
   current-point highlight for About was lost (the dot and `aria-current` still
   showed). **Inside the brief: fixed.** The exemption now only covers `income`
   and `deductions`, which is what the brief's reason asks for ("a restored
   current Salary screen must not make Income active"). One journey test
   asserts the About point stays active.
3. **FACTS-1 `store.test.ts` lock assertions pass through the early lock**
   (`test/ui/session/store.test.ts:81-95`). **Outside the brief (FACTS-1): not
   changed.** Follow-up 4.
4. Nit: a newline lost after one `it(` in `test/ui/scenes/facts/index.test.tsx`.
   **Fixed** (whitespace only).

After the fix: `npx tsc --noEmit` clean and `npx vitest run --maxWorkers=2`
green again (166 files passed, 1 skipped; 2016 tests passed, 1 skipped). The
manual run was done before this one-line change; it only changes the highlight
of the current point in the side rail, not any lock, so the recorded manual
results stand.

## Follow-ups for the founder (outside this brief, not in the diff)

1. The income card's Change control cannot re-confirm the option already
   chosen. Open Change on the income card and press the same option again: the
   card stays open, the count stays at 3 of 4 and Save questions stays disabled,
   because a checked radio does not fire a change. The person must pick a
   different option and then the one they want. This is in the FACTS-1 area (the
   four income choices and their Change control), so it was not changed here.
2. On an empty Business screen, Continue (for Business or Professional) shows
   the screen's own required prompt first — "Please fill in these before you
   continue: How do you declare your business income? ..." — and the facts
   sentence appears at the build refusal. This is the same order as before this
   task (the screen validates required fields before the shared issues) and was
   not changed, because the brief only says the screen must be blocked and the
   build must use the same words as `sectionIssues`.
3. (From the reviewer) While About you is unfinished, the build can still be
   reached through a stale Income or Deductions menu, because the early lock is
   `locked` and never `paused`, so the paused-section strip removes nothing. A
   record restored with `screen: 'section'` and `sectionPoint: 'income'` (about
   the only way to see that menu while About is incomplete) can press Continue
   twice and build with answers the person has just un-answered. The normal
   About screen cannot reach the build: its Continue is disabled until both
   groups are done. A one-line guard in `compileAnswers` (`if (!aboutComplete
   (live)) throw ...`) would close it, but that behaviour is not in this brief.
4. (From the reviewer) `test/ui/session/store.test.ts:81-95` (FACTS-1) checks
   that Salary and Business are locked, but its record has no saved details, so
   the early lock is what locks them; only the `salary === false` assertion
   really tests the new load default. FACTS-1, left as it is.
