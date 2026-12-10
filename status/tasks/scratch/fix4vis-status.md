# fix4vis status — hide ITR-3-only no-books fields from an ITR-4-bound filer

Status: done

Commit: the single fix4vis commit that contains this file (the hash is
assigned when the commit is made, so it cannot be written inside the file).

## What changed

- `src/ui/session/form.ts`: `likelyForm` now takes the typed answers as an
  optional third argument. For a business or professional filer it returns
  `ITR-4` only when the presumptive figures fit ITR-4 — same floor, caps and
  cash-share test as the engine's `selectForm`, using the same shared
  numbers — and no checked blocker is present (carried loss, shares, more
  than two houses, ticked stop boxes, broker/Form 16/prefill papers that
  rule out the short forms, typed loss rows, typed share sales). In every
  other case it keeps the old `ITR-3` answer, and a "not sure" fact still
  returns `null`, so every field stays visible. The non-business path is
  unchanged in behaviour.
- `src/ui/scenes/_runner.tsx`: the four callers now pass the stored answers.
  The facts screen passes none, because no answers are available there; a
  business filer keeps the cautious ITR-3 prediction there, which hides
  nothing.
- Tests first, then the fix:
  - `test/ui/session/form.test.ts`: ITR-4 prediction inside the bounds
    (44AD with profit equal to turnover, and a 44ADA case); ITR-3 below the
    floor, over the cap, profit over turnover, account books, and with no
    figures; ITR-3 for carried loss, shares, three houses, typed losses,
    typed share sales and broker papers.
  - `test/ui/scenes/section/business.test.tsx`: the browser case on the
    business screen — 44AD, profit equal to turnover: the four no-books
    fields are not on the screen and Continue goes through. Carried-loss
    case: the four fields are on the screen, required, and Continue is
    blocked.

## Checks

- Failing first: the two new prediction/screen tests failed before the fix
  (2 failed, 16 passed in the two files).
- After the fix: the two files pass 18/18.
- Full suite: `npx vitest run --maxWorkers=2 --testTimeout=60000` — 2248
  passed, 1 skipped (run before the reviewer's comment-only wording fix;
  the two changed test files were re-run after it and pass 18/18).
- `npx tsc --noEmit` exits 0.
- `opencode.json` was not staged and is not in this commit. Nothing was
  pushed.

## Review round

- Reviewer session: `ses_da0f1191fffe1Z9LdPJgM7c2mU` (one read-only
  subagent, given this brief and the diff).
- Verdict: accept for the brief scope, no blocking defects.
- Finding inside the brief, fixed: D1 — a new comment said only the
  business screen passes the answers; reworded to say the runner passes the
  stored answers and the facts screen passes none, and softened "no known
  blocker" to the checks actually made. Comment only, no behaviour change.
- Findings outside the brief — recorded below as follow-ups, not fixed here.

## Follow-ups for the founder (outside this task)

- F1a. The screen prediction does not check total income over ₹50 lakh.
  Today this changes nothing for the person, because compilation refuses
  over-₹50-lakh returns earlier with its own message. Revisit only if that
  refusal is lifted.
- F1b. The prediction does not check this year's house-property loss that
  could not be fully set off. A filer with 1–2 let-out homes in that case
  is truly ITR-3, but the screen prediction can still say ITR-4 and hide
  the four fields; compilation then refuses loudly and tells the person to
  fill the figures in the business section. A proper fix needs the
  house-loss/set-off working on screen; a crude "any house loss blocks
  ITR-4" rule would wrongly show the fields to the common
  salary-plus-home-loan ITR-4 filer. Suggest logging this as a deferred
  item rather than expanding fix4vis.
- F2. The prefill-paper key pattern in `form.ts` is a pre-existing
  heuristic (capital-gains/business keys only). Widening it is separate
  work; it was reused unchanged here.
- F3. Extra tests worth adding when this code is next touched: stop-box,
  Form 16 and prefill blockers in the ITR-4 branch, house answers over two,
  the cash-over-5% cap boundary, 44ADA below-floor and over-cap, unsure
  fact with figures still returning `null`, zero turnover and negative
  profit.
