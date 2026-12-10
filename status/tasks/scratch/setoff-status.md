# Task setoff — status

## Status: done

- Fix: `src/sections/lossoffset/index.ts:216` now writes only the
  schema-correct key `TotAllUs35cl4Setoff` (small c) in
  `TotalBFLossSetOff`, with the same value `0` as before. The wrong-case
  key `TotAllUs35Cl4Setoff` (big C) is no longer written.
- Spelling checked with a node command against the real schema files
  (never from memory):
  - `data/cbdt/ITR-3_2026_Main_V1.1.json`: `TotAllUs35cl4Setoff` is the
    schema property (and a required field); the big-C spelling appears
    0 times. That object has `additionalProperties: false`, which is
    why the wrong-case key failed the app's own first schema check.
  - `data/cbdt/ITR-4_2026_Main_V1.1.json`: neither spelling, and no
    `TotalBFLossSetOff` at all, so nothing to change there.
  - The per-row key `BFAllUs35Cl4Setoff` (big C) at
    `src/sections/lossoffset/index.ts:206` is correct as-is in the
    ITR-3 schema and was left untouched.
- Golden values: `test/golden/cases.json` has no entry covering this
  field (checked by search), so no golden entry was changed.

## Commit id

This file is inside the one single-purpose commit for this task, so it
cannot print that commit's own id without amending the commit (which
the brief forbids). The commit id is reported in the `hc send t1`
message and is the commit that adds this file — see `git log`.

## Tests

- Failing first, confirmed before the fix: the new ITR-3 test failed
  with `expected true to be false` on the check that the big-C key is
  absent (1 failed, 14 passed in the loss-offset file).
- After the fix: `test/sections/lossoffset/index.test.ts` 15/15 passed.
  The two new tests are:
  - ITR-3 with a business loss: correct key present with value `0`,
    `TotBFLossSetoff` equals the amount set off (Rs 20,000), and no
    big-C key on the object.
  - No loss fragment: writer still returns early, no big-C key, and
    the set-off amounts stay `0`.
- Full suite: `npx vitest run --maxWorkers=2 --testTimeout=60000`
  — 2246 passed, 1 skipped (176 test files: 175 passed, 1 skipped).
- `npx tsc --noEmit` — exit 0.

## Reviewer

- Reviewer session id: `ses_da0f910a8ffeP5pumLoFWORGQY`
- One read-only review round over this diff, as the brief requires.
- Findings: no blocking findings. The reviewer confirmed the spelling
  against the CBDT schemas, the value staying `0`, the no-loss early
  return being untouched, the new test failing before the fix (by
  reading the code path; it did not revert the fix), no golden entry
  to change, no out-of-scope files touched, and the money rule kept.
  It also re-ran the targeted tests, the full suite, and
  `npx tsc --noEmit` with the same green results.
- Nothing inside this brief needed fixing after the review.

## Follow-ups (outside this task, not in the diff)

- The test skeleton already contains the correct keys at `0`
  (`src/core/skeleton.ts`), so the new tests mainly prove the
  wrong-case key is absent rather than proving the writer itself
  wrote the correct key, and the no-loss test would not catch a
  fall-through that only wrote `0`s. This matches the existing test
  pattern in the same file, and the compiled output is correct
  either way because the skeleton supplies the required field.
  Recorded here so nobody over-reads the no-loss test's title.
- `opencode.json` still has its pre-existing model-pin change in this
  worktree. It was not staged or committed, per the brief.
