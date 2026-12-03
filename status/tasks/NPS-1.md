# NPS-1 — ITR-1 employer NPS false mixed-employer block

## Status

Approved by the founder on 2026-12-03. One fresh implementation worker and
one read-only reviewer. No push. The audit stays paused.

The founder asked for ClearTax (https://cleartax.in/) to be checked. Its
homepage, sitemap, search and likely NPS/80CCD URLs were checked; no reachable
NPS guidance was found. Do not cite ClearTax as authority. The existing
CBDT-sourced note in `Docs/ITRBridge-deduction-rules-sources.md` lines 47-49
remains the rule source: old regime 14% for CGOV/SGOV, 10% otherwise, and an
unknown category falls back to 10% with a loud warning.

## Problem

P1.1 entered one private employer with employer NPS 50,000 on ITR-1. Continue
was refused with:

> This version cannot mix government and private employer NPS in one return; use the papers path or one employer.

There was one employer and no government employer. Setting NPS to 0 allowed the
run to continue. Evidence: `status/audit-e2e/P1.1/report.md` and
`status/audit-e2e/P1.1/shots/02-salary-nps-block.png`.

## Verified cause

`src/ui/session/checks/salary.ts` builds `npsRows` from rows with employer NPS
above zero. It then treats every row as government or every row as private.
`natureOfEmployment` is hidden for ITR-1 by `data/ui/sections/salary.en.json`
(`appliesTo` is ITR-2/3/4), so an ITR-1 row has `natureOfEmployment: undefined`.
That is neither government nor private in the current code, so the mixed-row
message fires even for one employer.

There is a second, related silent case in `src/ui/session/answers.ts`: when any
NPS row has no employer nature, `employerNpsGovernment` is set to `false` by
`every(...)`. The old-regime engine then applies the 10% cap without the
"category unknown" warning. Unknown must stay `undefined` so the existing engine
warning fires. New-regime NPS uses 14% for all employers and is unaffected.

## Scope

1. `src/ui/session/checks/salary.ts`
   - Emit the mixed government/private message only when at least one NPS row is
     CGOV/SGOV and at least one NPS row has a known non-CGOV/SGOV nature.
   - A missing nature is not a private employer and must not create the mixed
     message. Required-field validation still handles a missing nature on forms
     that ask for it.
   - Keep the existing message and field id for a real mixed case.

2. `src/ui/session/answers.ts`
   - For NPS rows, set `manual.employerNpsGovernment` to `true` only when every
     NPS row is CGOV/SGOV.
   - Set it to `false` only when every NPS row has a known nature and they are
     not all CGOV/SGOV.
   - If any NPS row has no nature, leave `employerNpsGovernment` undefined so
     the old-regime engine applies its existing 10% fallback with the loud
     warning. Do not change the engine or the tax rates.

3. Tests, failing first:
   - `test/ui/session/checks.test.ts`: an ITR-1-style salary row with employer
     NPS above zero, basic plus DA present and no `natureOfEmployment` has no
     mixed-employer issue. Keep the existing real mixed CGOV + PE test and the
     all-government test.
   - `test/ui/session/answers.test.ts`: known CGOV stays `true`; known private
     nature becomes `false`; missing nature leaves
     `manual.employerNpsGovernment` undefined.
   - Add one UI regression in `test/ui/scenes/section/checks.test.tsx` or
     `test/ui/scenes/section/salary.test.tsx`: with form ITR-1, a salary row
     with employer NPS and basic plus DA but no employer type can press
     Continue and call `onNext`. Keep it focused; no full filing run.

## Out of scope

- No change to tax rates, engine caps, schemas, salary form fields, copy, or the
  decision to hide employer type for ITR-1.
- No P1.1/P1.2 rerun, no other audit findings, no new dependency, no push.
- Do not "fix" the old-regime government NPS cap by guessing a category. The
  unknown category must remain loud through the existing engine warning.

## Worker lifecycle

- Model: `deploy/glm-5.3-flash` only, set on the session. If it errors or is
  unavailable, stop and report the exact error; do not switch models.
- Write the failing tests first and run them to confirm the failure. Then make
  the smallest code change. Run the targeted tests, `npx tsc --noEmit`, and the
  full `npx vitest run --maxWorkers=2`.
- One read-only reviewer over the task brief and the complete diff. Fix in-scope
  findings only. Record the reviewer session id and findings in
  `status/tasks/NPS-1-status.md`.
- One single-purpose commit after green, staging only the product and test files
  for this task. Suggested message:
  `fix(salary): allow employer NPS when ITR-1 hides employer type`
- Do not stage AGENTS.md, opencode.json, status/, Docs/, screenshots or scratch
  files. Do not push.
- Report the diff, test counts, commit hash, reviewer result and any follow-up.
