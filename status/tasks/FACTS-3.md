# FACTS-3 — About you first, then no opened section may be skipped

## Status

This brief is for the founder to approve. No worker starts until then.

FACTS-1 (the four income choices) is already on disk and uncommitted. Do not
redo it; it is not part of this task. The wording marked "proposed" below is
part of this approval, not yet approved copy.

## Approved rules

1. Start and About you are the only places available at first.
2. Every section after About you stays locked until About you is complete:
   the questions are answered **and** the personal/bank details are finished.
3. After About you is complete:
   - Your other income, Your savings and Tax already paid are open for everyone
     and may be empty.
   - Salary, Business, Your house, Your shares and Losses open or stay locked
     from the person's answers.
   - A section opened by an answer cannot be empty. The person fills it or goes
     back and changes the answer. Continue and the final build use the same rule
     and the same words.
4. Remove the Not sure option from the questions. No migration for old saved
   Not sure answers and no new fallback for them.
5. Professional opens Business, so that Business section cannot be empty.

## What the code check found

- `journeyPlan` in `src/ui/session/journey.ts` already locks `tax`, `regime`,
  `fix` and `file` through the result/review flow. **Leave those branches
  unchanged.**
- The `income` and `deductions` points are not locked early. `sectionStates`
  locks only salary, business, house, shares and losses from the facts. Your
  other income, Your savings and Tax already paid are open even when About you
  is not finished. This is the new part to fix.
- The About point is done when `factsAnswered` is true and the details section
  is done. `sectionComplete(session, 'details')` checks that the details were
  saved, required fields are present, and the bank row is confirmed with a valid
  IFSC that is ready. Use this same meaning of "About you complete" for the
  early lock. Also require `facts !== null`: a record with no questions cannot
  be complete.
- `journeyPlan` makes the active point win over a lock. The early About lock
  must be exempt from that override, otherwise a restored current Salary screen
  would make Income active again.
- A locked point calls `onLocked`; a locked section in `LedgerPanel` has no
  button. So the shared journey state is the right place for the early lock.
- A skipped section that `canBeEmpty` counts as `done` (`sectionComplete`).
  Therefore the final build guard must check `done` sections too, not only
  `open` and `needsLook`.
- The house Continue check already works. `next()` in
  `src/ui/scenes/section/index.tsx` compares `houseRowsOf(values).length` with
  `houseProperties` before the can-be-empty skip. The existing test "blocks
  Continue until every About property has a card" in
  `test/ui/scenes/section/house.test.tsx` passed when that file was run
  (`npx vitest run test/ui/scenes/section/house.test.tsx --maxWorkers=2`,
  18 passed). **Do not change that check or its message.**
- The section screen already calls `sectionIssues` through `checkIssues` with
  the session facts. `sectionIssues` in `src/ui/session/checks.ts` is the one
  shared rule list for Continue and the final build.
- `compileAnswers` in `_runner.tsx` still has only the two ad-hoc business and
  losses checks. It must use `sectionIssues` for all five answer-driven
  sections.
- The Your tax point is locked until a result exists. To reach the final build
  guard in a test or manual check, open a later open section such as **Tax
  already paid** from the side rail and press Continue. That calls
  `compileAnswers`. Pressing Continue on the empty section under test only
  proves the section rule, not the build guard.
- Not sure is the third entry in `TRUTH` in
  `src/ui/scenes/facts/index.tsx`, so it is offered for Shares and Carried
  loss. The income question already has no Not sure choice. The `unsure` type,
  old-record rendering and `factsProgress` still exist; leave them for old
  records. No migration and no new fallback.
- No product code was changed while writing this brief.

## Part A — lock everything after About you until it is complete

Smallest shared place: `src/ui/session/journey.ts`.

1. Add one helper, `aboutComplete(session)`, next to the section-state code:

   ```ts
   session.facts !== null
     && session.confirmed.factsAnswered
     && sectionComplete(session, 'details')
   ```

   Use it for both the About point's done state and the early lock, so the rail
   and the sections agree.

2. In `sectionStates`, check the early lock before `lockedByFacts`:

   ```ts
   if (!aboutComplete(session) && section.id !== 'details') state = 'locked';
   else if (lockedByFacts(session, section.id)) ...
   ```

   Do this for every section after About you: salary, house, other, shares,
   business, savings, paid and losses. Use `locked`, not `paused`, even if the
   record already has answers. After About you is complete, the existing
   answer-driven locks and pause behaviour return unchanged. Details is not
   locked by this rule.

3. In `journeyPlan`, for `income` and `deductions`:

   ```ts
   const aboutBlocked = !aboutComplete(session);
   if (aboutBlocked) {
     state = 'locked';
     reasonKey = 'journey.locked.about';
   } else {
     // existing income/deductions state logic
   }
   ```

   The active-point override must not run for this early lock:

   ```ts
   if (data.id === active && state !== 'done' && !aboutBlocked) state = 'active';
   ```

   Do not change the `tax`, `regime`, `fix` or `file` branches. Do not change
   the existing facts lock reason on the other paths.

4. Add one copy key, proposed as:

   - `journey.locked.about`: **"Finish About you first."**

   Regenerate `src/ui/session/copy.types.ts` with `npm run copy:types`. No new
   dependency.

## Part B — one empty-section rule for the opened sections

`sectionIssues` in `src/ui/session/checks.ts` is the shared rule list. The
section screen already calls it through `checkIssues`. Do not create a second
copy.

### Covered sections

| Section | Fires when | Missing | Message |
|---|---|---|---|
| Salary | `facts.salary === true` | `salaryRowsFromFlat(answers).length === 0` | You said you have a salary or a pension, but the salary screen has no employer. Add one, or go back and change that fact. |
| Business | `facts.business === true \|\| facts.professional === true` | `answers.businessKind === undefined` | You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact. (existing) |
| House | `facts.house > 0` | `(answers.house ?? []).length !== facts.house` | Fill all {count} property cards, or change the number in About you. (existing count message) |
| Shares | `facts.shares === true` | `(answers.shareSales ?? []).length === 0` | You said you sold shares or mutual funds, but the shares screen has no sale. Add it, or go back and change that fact. |
| Losses | `facts.carriedLoss === true` | `(answers.losses ?? []).length === 0` | Existing message; keep it. |

- **Your other income**, **Your savings** and **Tax already paid** are always
  open after About you and may be empty. They must not block Continue or the
  build.
- **Locked sections** are not required. The build guard skips `locked`,
  `paused` and `stopped`.
- **Your details** is not opened by a question and has no new empty rule.
- After About you, the facts that open a section are the definite yes answers:
  `salary === true`, `business === true`, `professional === true`,
  `house > 0`, `shares === true`, `carriedLoss === true`.

### The one shared place

1. Widen the `facts` pick in `sectionIssues` to
   `'business' | 'professional' | 'salary' | 'house' | 'shares' | 'carriedLoss'`.
2. Add one small helper at the top of `sectionIssues`, keyed by section id, for
   the salary, house and shares rules. Prepend its issue to the section's
   existing issues; do not drop the existing ones.
3. House uses the existing key, so the words match the screen exactly:

   ```ts
   copy('section.house.countMismatch', { count: facts.house })
   ```

4. Widen `checkBusiness` to
   `facts.business === true || facts.professional === true`. Keep its existing
   message and `businessKind` field. This is the professional gap.
5. Keep `checkLosses` as it is. Its facts type only needs the widened pick.
6. Do not add a rule for `details`, `other`, `savings` or `paid`. The shares
   rule must not fire on the `other` section.
7. Leave the house Continue count check in `section/index.tsx` unchanged. The
   new house rule belongs in `sectionIssues` so the final build uses the same
   words; the section screen's own count check still runs first.

No new dependency. The salary and shares messages follow the existing
hard-coded check style.

## Part C — remove the Not sure option

In `src/ui/scenes/facts/index.tsx`, remove the third `TRUTH` entry
`['unsure', 'facts.unsure']`, leaving Yes and No for Shares and Carried loss.

Do not:

- remove `'unsure'` from `FilingFacts`;
- migrate or rewrite old saved answers;
- remove the old-record display or `factsProgress` handling;
- add a default or fallback answer for an old Not sure record;
- change the four income choices or their locks.

An old Not sure record keeps its existing behaviour. The person can use the
existing Change control and choose Yes or No. That is not a new migration.

## Part D — the final build guard

In `compileAnswers` (`src/ui/scenes/_runner.tsx`, currently around line 770),
keep the facts `stop` refusal and the paused-section strip. Replace the two
ad-hoc business/losses checks with one loop over `sectionStates(live)`:

- only `salary`, `house`, `business`, `shares` and `losses`;
- only sections in the plan (`planIndex >= 0`);
- skip `locked`, `paused` and `stopped`;
- **include `done`** — a skipped empty section can be `done`;
- call `sectionIssues(id, answers, live.facts ?? undefined)` and throw the first
  issue's message.

This makes the build show the same words as Continue. Do not add a guard for
`details`, `other`, `savings` or `paid`; those may legitimately be empty.

The build must be reached through an open later section such as Tax already
paid, then Continue. The Your tax point is locked before a result exists.

## Tests first

Write failing tests before the code. Keep the existing suite green.

### `test/ui/session/journey.test.ts`

Add a helper that makes About you complete:

- facts set;
- `confirmed.factsAnswered: true`;
- `confirmed.savedSections` contains `details`;
- `answers` includes the existing `DETAILS` fixture;
- `await rememberFoundIfsc()` so the bank IFSC is ready.

Tests:

1. **Before About you is complete:** every section except `details` is locked,
   including other, savings and paid. Test with no facts, with questions
   answered but details missing, and with details done but questions not
   answered.
2. **Points:** with a fresh session, `start` and `about` are not locked;
   `income`, `deductions`, `tax`, `regime`, `fix` and `file` are locked. The
   reason for income/deductions is `journey.locked.about`.
3. **Active does not beat the early lock:** with questions answered but details
   missing, `journeyPlan(session, 'section', 'salary')` still has `income`
   locked.
4. **After About you is complete:**
   - other, savings and paid are `open`;
   - Salary choice: salary `open`, business/house/shares/losses locked;
   - Business choice: business `open`, salary locked;
   - Professional: business `open`, salary locked;
   - house count 1, shares yes, carried loss yes: those sections `open`.
5. Update existing tests that expected a section to open without About you
   complete (for example the Salary/Business lock tests and the stop test) to
   use the complete helper. Keep the result/review lock tests unchanged.

### `test/ui/scenes/facts/index.test.tsx`

1. Shares and Carried loss offer Yes and No only; there is no `Not sure`
   button. Update the existing count assertion from two to zero.
2. The four income choices are unchanged.
3. The existing restored Not sure record test stays as it is: no migration and
   no new fallback.

### `test/ui/session/checks.test.ts`

Use a six-key facts object.

1. Salary with `salary: true` and an answer set with no salary fields: one
   issue, field `salaryRows`, exact message. `salary: false` and no facts: no
   issue. Do not use `base()` for empty: it contains `employerName` and
   `grossSalary`, which make a salary row.
2. House with `house: 2` and no rows: one issue, field `houseProperties`, exact
   count message. `house: 0`: no issue.
3. Shares with `shares: true` and no sales: one issue, field `shareSales`, exact
   message. `shares: false` and no facts: no issue.
   `sectionIssues('other', ...)` with `shares: true` and no sale: no issue.
4. Business with `professional: true` and no `businessKind`: one issue, field
   `businessKind`, existing business message. `professional: false`,
   `business: 'unsure'` and no facts: no issue.
5. Existing business and losses tests stay green.

### `test/ui/scenes/section/checks.test.tsx`

1. Salary Continue with `salary: true` and empty values: the salary message
   shows and `onNext` is not called.
2. Professional Continue with `professional: true` and empty values: the
   business message shows and `onNext` is not called.
3. The existing house count test stays green; do not add a second house
   Continue check.

### `test/ui/scenes/runner.test.tsx`

1. Before About you is complete, the side rail has no button for any later
   data-entry section. After questions and details are complete, other,
   savings and paid have buttons.
2. Reach the final build guard by opening **Tax already paid** from the side
   rail and pressing Continue. Do not press Continue on the empty section
   under test.
3. Build with `salary: true` and no salary row: the same salary message, `run`
   not called.
4. Build with `professional: true` and no `businessKind`: the same business
   message, `run` not called.
5. Build with `house: 1` and no house row: the same count message, `run` not
   called.
6. Build with `shares: true` and no sale: the same shares message, `run` not
   called.
7. Build with Retired: no salary/business message; the result flow is
   unchanged.
8. Existing losses build test stays green.
9. Update helpers/tests that assumed a later section opens after questions
   alone; they must finish the details too. Strengthen the existing "locks
   Salary in the sidebar" test so it asserts the facts lock after About you is
   complete.

Then `npm run copy:types`, `npx tsc --noEmit`, and
`npx vitest run --maxWorkers=2`. Both must be green.

## Manual check

Dev server `http://localhost:4321`, start over. Do not download a return. Save
shots to `status/audit-e2e/shots/facts3-*`.

### Before About you is complete

1. Fresh session: try Income and Deductions in the side rail. They stay locked.
   Salary, Business, Your house, Your shares, Losses, Your other income, Your
   savings and Tax already paid have no section buttons. The lock reason says
   "Finish About you first."
2. Answer all four questions but leave personal/bank details unfinished: all
   later data-entry sections stay locked.
3. Fill personal/bank details but leave the questions unanswered: all later
   data-entry sections stay locked.
4. Finish both: About you is done and the later sections follow the rules
   below. Your tax, regime, Fix these and Your file keep their existing result
   locks; do not change them.

### Not sure

5. Open Questions. Shares and Carried loss show Yes and No only. There is no
   Not sure button. The four income choices are unchanged.

### After About you is complete

6. Choose Retired: Your other income, Your savings and Tax already paid are
   open and can be left empty. Salary and Business stay locked, with no new
   salary/business message.
7. **Salary:** choose Salary. Your salary opens. Press Continue with no
   employer: the salary message shows and the screen stays. Then open Tax
   already paid from the side rail and press Continue: the build refuses with
   the same salary message and nothing is downloadable.
8. **Professional:** choose Professional. Business opens. Press Continue with
   no answer: the business message shows and the screen stays. Open Tax already
   paid and press Continue: the build refuses with the same business message.
9. **House:** choose One. Your house opens. Press Continue with no card: the
   existing count message shows and the screen stays. Open Tax already paid and
   press Continue: the build refuses with the same count message.
10. **Shares:** choose Yes. Your shares opens. Press Continue with no sale: the
    shares message shows and the screen stays. Open Tax already paid and press
    Continue: the build refuses with the same shares message.

## Out of scope

- No change to the four income choices, their locks or their copy (FACTS-1).
- No migration or new fallback for old Not sure answers.
- No change to the result/review locks for Your tax, regime, Fix these or Your
  file.
- No change to the audit profiles, the plan cards or the old-regime decision.
- No tax rule change, no new screen, no new dependency.
- Do not change the house Continue count check; only mirror it in the build
  guard.
- No new empty rule for `details`, `other`, `savings` or `paid`.
- No commit and no push. FACTS-1 stays uncommitted. `AGENTS.md` and
  `opencode.json` are pre-existing user edits and stay out of any commit.

## Hand-off (only after the founder approves this brief)

- One fresh worker. Failing tests first, then the code, then the full suite.
- One read-only reviewer over the whole diff. Tell the reviewer that FACTS-1 is
  already on disk and is not part of this task; review only the FACTS-3
  behaviour named here.
- The worker fixes in-scope findings. A finding outside this brief goes in
  `status/tasks/FACTS-3-status.md` as a follow-up for the founder, never into
  the diff.
- The status file records the findings, the files, the tests, the manual
  results, the reviewer session id and the follow-ups.
- Report to the orchestrator through the API. Do not commit or push.
- The orchestrator runs `npx tsc --noEmit`, the full suite with
  `--maxWorkers=2`, the manual check, and closes the worker after the report.
