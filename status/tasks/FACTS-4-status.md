# FACTS-4 — status

## Result

Done on disk. One-line wording change shipped with failing-first tests; full
suite green. No commit, no push. FACTS-1 and FACTS-3 untouched.

## Change

- `src/ui/scenes/section/index.tsx`, `next()`: the required-field line now reads
  `const absent = spec.id === 'business' && !started && found.length > 0 ? [] : missingRequired(spec, values, form);`
  For an untouched empty Business section with a shared `checkBusiness` issue
  (facts say business or professional), `missingRequired` no longer returns
  first with the generic prompt; the existing `found` block below shows the
  approved business sentence and focuses `businessKind`. A started Business
  section keeps the current validation order. No other section touched;
  `checkBusiness` untouched.

## Tests (failing first, then green)

- `test/ui/scenes/section/checks.test.tsx`:
  1. Empty Business with `business: true`: exact approved business sentence
     shown, "Please fill in these before you continue" absent, no `onNext`.
  2. Empty Business with `professional: true`: same exact sentence, no `onNext`
     (replaced the old assertion that expected the generic prompt).
  3. Started Business (`businessKind: '44AD'`): generic required prompt still
     shows; the empty-section sentence does not. Proves the started path is
     unchanged.
  4. Existing salary and house tests stayed green.
- `test/ui/scenes/runner.test.tsx`: the one test that asserted the old generic
  wording for an empty Business screen now asserts the exact approved sentence
  (the brief allows replacing a test that encodes the old wrong wording).
  FACTS-3 build tests and the Retired build test stayed green.

## Final checks

- Focused run before the code change: 2 failed (the two new empty-Business
  tests), 5 passed — failing first confirmed.
- Focused run after: `checks.test.tsx` + `runner.test.tsx` — 87 passed.
- `npx tsc --noEmit`: clean.
- `npx vitest run --maxWorkers=2`: 2017 passed, 1 skipped (2018).

## Manual checks

Left to the orchestrator per the brief (dev server `http://localhost:4321`,
shots `status/audit-e2e/shots/facts4-*`): Business empty, Professional empty,
build refusal for both, started Business keeps the generic prompt.

## Reviewer

- Session: `ses_dc9301360ffe35CVO8o4fBQqNa` (read-only, model
  `deploy/glm-5.3-flash`, set on the session).
- Told the reviewer FACTS-1 and FACTS-3 are already on disk and out of scope;
  only the empty Business wording is under review.
- Findings: no in-scope defects. The one-line logic is correct for every edge
  case (empty business/professional, facts silent, started business), cannot
  reach other sections, the approved sentence is byte-identical in all five
  places (source, pre-existing checks.test, the three test files), and
  `git diff -U0` confirms `src/ui/scenes/section/index.tsx` contains only this
  one change. Full reviewer text is in the orchestrator's transcript for this
  session.

## Follow-ups for the founder

- The reviewer noted the rewritten started-business test no longer pins that
  the generic prompt lists the businessKind label ("How do you declare your
  business income?"); the generic prompt and sentence-absence are asserted and
  the field list stays covered by other required-field tests. Nit, no action
  needed now.
- The reviewer noted the runner-level business test asserts the approved
  sentence but not the absence of the generic prompt; the section-level tests
  cover that absence. Nit, acceptable as is.
- The reviewer observed non-FACTS-4 changes in the two test files (FACTS
  helper, salary test, `FilingFacts` import, `pastFacts` salary choice,
  rewritten Salary-lock test, new helpers and five new tests). Those belong to
  FACTS-1/FACTS-3 and were left unreviewed per scope.
