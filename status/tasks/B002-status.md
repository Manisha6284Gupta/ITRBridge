# B002 status — prefilled IFSC fix and IFSC commit

## Result

Committed `b6b2198` — `feat(ui): add IFSC lookup to bank details`.
14 files, 1,398 insertions, 48 deletions. No push.

`AGENTS.md` and `opencode.json` stay out of the commit. The working tree has only
those two files modified.

## Kept

- `src/ui/session/ifsc.ts` — lookup, 5-second timeout, session cache, one shared
  request per code, found / not-found cached, unavailable not cached.
- `src/ui/components/IfscStatus/index.tsx` — checking, found, not-found and
  unavailable line with `role="status"` / `role="alert"`.
- `src/ui/scenes/section/index.tsx` — blur lookup kept; on Continue, every valid
  IFSC with no cached result is looked up; Continue is blocked while a check is
  pending; a 404 blocks; network, timeout and 5xx do not; the bank name is filled
  only when the box is empty, so a typed name is never replaced; privacy line;
  `bankRowReady` and `detailsAreComplete` wait for `ifscReady`.
- `src/ui/session/journey.ts` — `sectionComplete` also needs `ifscReady` for a
  bank IFSC, so the rail shows Details as check needed.
- `src/ui/scenes/_runner.tsx` — `advanceAboutYou` uses the same completeness rule;
  `useSyncExternalStore` re-renders the rail when a lookup resolves.
- Copy, copy types, styles, unit tests and the two browser tests.

## Dropped (scope creep from the stopped worker)

- `_runner.tsx`: the review/regime/fix/download redirect, the income/deductions
  `openSection` and `openMenu` guards, the compile guard, the `saveDetails` early
  return, the auto-save-details effect and the un-save-on-load branch.
- `journey.ts`: the `journeyPlan` lock on Income and Deductions, plus its copy key
  `journey.locked.details`.
- Bank-row identity tracking (`bankRowIds`, `automaticBankNames`, `bankRowKey`,
  `keepBankRowId`) and the four tests that served it.
- Route-lock tests in `runner.test.tsx` and the forced state in
  `LedgerPanel.test.tsx`. One end-to-end test was kept: a prefilled IFSC is
  checked on Continue and the details progress goes from 5 of 6 to 6 of 6.

## Interrupted worker session

The worker terminal `t1b` was killed, but its server-side session
`ses_dd485c854ffef7s1JM10NSwo9H` kept running and rewrote files after the kill.
It was stopped with `opencode api session.interrupt`
(`{"interrupted":true}`). Two files were left with mixed line endings or restored
pieces; both were re-trimmed and `section/index.tsx` was normalized to LF to
match HEAD.

## Checks

- `npx tsc --noEmit` — clean.
- Full unit suite — 1,927 passed, 1 skipped, 1 timeout in
  `test/ui/session/documents.test.ts` under parallel load. That file passed alone
  (16/16, 2.4 s); it was not touched by this task.
- Targeted IFSC / section / runner / journey / copy gate — 248 passed before the
  final runner-test trim; `runner.test.tsx` passed alone after the trim (71/71).
- Playwright, `npx playwright test test/e2e-ui/journey.spec.ts -g "prefilled IFSC|bank accounts validate" --reporter=line`
  — 2 passed: `a prefilled IFSC is checked on Continue` and
  `bank accounts validate, collapse into a row and remove with confirmation`.

## Reviewer note

The stopped worker ran two reviewer rounds but never wrote the session ids to a
status file, so no reviewer session id can be recorded. The final trimmed diff
was reviewed by the orchestrator. Open risk: an interrupted-IFSC test covers the
screen, but there is no independent reviewer pass for the trimmed route.

## Open risks

- A prefilled IFSC is checked on Continue, not on mount. Until the person opens
  Details and presses Continue, the rail shows Details as check needed.
- The bank name is filled only when the box is empty. Editing the IFSC after an
  automatic name is present does not update that name.
- The directory is a third-party service; when it is unavailable the check is
  non-blocking and the line says so.
