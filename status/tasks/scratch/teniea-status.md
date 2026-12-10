# Task teniea — status

## Status

Done. One single-purpose commit in this worktree contains the fix, the
tests and this status file. The exact commit hash is the HEAD commit
that contains this file (a commit cannot hold its own hash); it is also
in the `hc send t1` report for this task.

## What was wrong

- The stored answer "NA" (Not applicable) to "Did you file Form 10-IEA
  within the due date for an earlier year to stay in the old regime?"
  was copied word for word into `Form10IEAEarlierAYOldRegime`.
- On ITR-3 that value is not allowed, so the compiled file failed the
  app's own first check (L1) and the person could not download it.

## Schema check (node command against `data/cbdt/`, hashes in `data/cbdt/MANIFEST`)

- ITR-3 (`ITR-3_2026_Main_V1.1.json`): `Form10IEAEarlierAYOldRegime`
  allows only `"Y"` and `"N"`. The field is not required there.
- ITR-4 (`ITR-4_2026_Main_V1.1.json`): the same field allows `"Y"`,
  `"N"` and `"NA"`. The field is required there.

## What the fix does

- File: `src/sections/identity/index.ts`
- On ITR-3 only, a stored `"NA"` is now written as `"N"` (No: the person
  did not file Form 10-IEA for an earlier year). Answers `"Y"` and `"N"`
  are written unchanged on every form.
- On ITR-4 the stored answer is written unchanged, including `"NA"`,
  because the ITR-4 schema allows `"NA"` there.
- Why ITR-4 is not changed: the current-year follow-up question (B) is
  asked only when the earlier answer is `"N"`, and the writer writes B
  only in that case. Writing `"N"` for an `"NA"` answer on ITR-4 would
  claim an answer of No with no B behind it. Keeping `"NA"` on ITR-4 is
  both schema-valid and consistent with the existing TAX-11 rules and
  tests. The stored answer itself is never changed; only the written
  JSON value on ITR-3 changes.
- If the founder wants `"NA"` changed on ITR-4 as well, that is a
  separate decision, because it would also need a decision about B. It
  is recorded below as a follow-up note, not done here.

## Tests (written first, failed, then passed)

- New test in `test/sections/identity/index.test.ts`: on ITR-3,
  `"NA"` becomes `"N"`, and `"Y"` / `"N"` stay `"Y"` / `"N"`.
  Before the fix this test failed with: expected `"N"`, received `"NA"`.
- New test in the same file: on ITR-4, `"NA"` / `"Y"` / `"N"` are all
  written unchanged.
- Golden values: `test/golden/cases.json` has no case covering this
  field (checked by searching for the field and answer names), so no
  golden entry was changed.

## Checks run

- Identity tests: 19 passed.
- Full suite: `npx vitest run --maxWorkers=2 --testTimeout=60000`
  — 2246 passed, 1 skipped.
- Type check: `npx tsc --noEmit` — exit 0.

## Review

- Reviewer session id: `ses_da0f1d940ffexL3s3WORq33qah`
- One read-only review round over this diff, against this brief.
- Findings:
  1. No defects found.
  2. The reviewer agreed, with schema proof, that mapping `"NA"` to
     `"N"` only on ITR-3 is correct, and that doing it on ITR-4 as well
     would be wrong (it would break the current-year B rules).
  3. The reviewer confirmed the stored answer, the TAX-11 B logic and
     the orchestrator keep-B logic are correctly untouched, and that no
     out-of-scope file is in the diff.
  4. Out-of-scope note from the reviewer: `opencode.json` is modified
     in this worktree but must stay unstaged. It was not staged and is
     not in the commit.
- No finding inside this brief needed a fix. No follow-up code change
  was made from the review.

## Files in the commit

- `src/sections/identity/index.ts`
- `test/sections/identity/index.test.ts`
- `status/tasks/scratch/teniea-status.md` (this file)

Not committed: `opencode.json` (left modified and unstaged, as the
brief requires).

## Follow-ups

- None required for this task.
- Note for the founder/orchestrator: if `"NA"` should also become `"N"`
  on ITR-4 in future, that needs its own decision about the
  current-year B answer. Today `"NA"` is a valid ITR-4 value, so no
  change is needed for the file to be valid.
