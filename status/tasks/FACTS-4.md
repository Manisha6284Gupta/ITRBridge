# FACTS-4 — empty Business wording

## Status

Narrow follow-up approved by the founder. This revised brief still needs the
founder's approval before a worker starts. No commit, no push.

FACTS-1 and FACTS-3 are on disk and uncommitted. They are not part of this task
and must not be redone or reverted.

The founder has narrowed this task to one item. There is no build guard, no
resume change and no special handling for a restored menu.

## Scope — one item only

When Business or Professional opened the Business section and it is empty,
Continue must show the approved business sentence, not the generic
required-fields prompt:

> You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.

The final build must keep the same sentence. Do not change validation for a
Business section the person has started filling.

## Verified code

- `src/ui/scenes/section/index.tsx`, `next()`: `started` is already computed
  before the required-field check. The shared `found` issues are currently
  shown after `formatProblem` and `missingRequired`. For an untouched empty
  Business section, `missingRequired` wins with the generic prompt. The shared
  `checkBusiness` issue is already correct and is shown later only if the
  required-field check does not return first.
- `src/ui/session/checks/business.ts`: `checkBusiness` already returns the
  approved business issue when `businessKind` is undefined and
  `business === true || professional === true`. No change is needed there.
- The final build already uses the shared section issues, so it already shows
  the approved business sentence. Keep it that way.

## Smallest change

In `src/ui/scenes/section/index.tsx`, `next()`, keep `started` and `found` as
they are. Change only the required-field line:

```ts
const absent = spec.id === 'business' && !started && found.length > 0
  ? []
  : missingRequired(spec, values, form);
```

Then the existing `found` block below shows the approved business sentence and
focuses `businessKind`. A started Business section (`started === true`) keeps
the current validation order and the generic prompt when fields are missing.
Do not move the shared-issue block, do not change other sections, and do not
change `checkBusiness`.

## Tests first

Write the failing tests before the code. Keep the FACTS-1 and FACTS-3 tests
green unless a test explicitly encodes the old wrong wording.

### `test/ui/scenes/section/checks.test.tsx`

1. Empty Business with `business: true`: Continue shows the exact approved
   business sentence, does not show "Please fill in these before you continue",
   and does not call `onNext`.
2. Empty Business with `professional: true`: same exact sentence and no
   `onNext`. Replace the current professional assertion that expects the
   generic prompt.
3. Started Business: use a non-empty business value such as
   `businessKind: '44AD'`. Continue still shows the existing required/format
   validation, not the empty-section sentence. This proves the started path is
   unchanged.
4. Existing salary and house tests stay green.

### `test/ui/scenes/runner.test.tsx`

1. Business and Professional builds still show the exact approved business
   sentence (the existing FACTS-3 build tests must stay green).
2. The existing completed-session build test (Retired builds to Your tax) stays
   green.

### Final checks

- `npx tsc --noEmit`
- `npx vitest run --maxWorkers=2`

## Manual check

Dev server `http://localhost:4321`. Save shots as
`status/audit-e2e/shots/facts4-*`. Do not download a return.

1. **Business, empty:** choose Business, complete About you, open Business,
   leave every field empty, press Continue. The exact business sentence shows,
   the generic required-fields prompt does not, and the screen stays.
2. **Professional, empty:** repeat with Professional. Same exact sentence.
3. **Build:** for both, open Tax already paid and press Continue. The build
   refuses with the same business sentence. Nothing is built.
4. **Started Business:** choose Business, open Business, fill one field but
   leave required fields empty. Continue keeps the existing validation prompt
   for the started section; it does not switch to the empty-section sentence.

## Out of scope

- No build guard, resume change or stale-menu test.
- No change to the four income choices, their locks or their copy (FACTS-1).
- No change to the FACTS-3 empty-section rules, early section locks, Not sure
  removal, or the paused-section strip.
- No change to a started Business section's validation.
- No change to `SectionMenu`, result/review locks, tax rules, audit profiles or
  the old-regime decision.
- No new screen, dependency, copy key, migration or fallback.
- No commit and no push. FACTS-1 and FACTS-3 stay uncommitted. `AGENTS.md` and
  `opencode.json` are pre-existing user edits and stay out of any commit.

## Hand-off (after the founder approves this brief)

- One fresh worker, using only `deploy/glm-5.3-flash`, set on the session. If
  that model gives an error or is unavailable, do not start the worker. Tell
  the founder the exact error and wait. Never switch to another model.
- Failing tests first, then the code, then the full suite.
- One read-only reviewer over the whole diff. Tell the reviewer that FACTS-1
  and FACTS-3 are already on disk and are not part of this task; review only
  the empty Business wording.
- The worker fixes in-scope findings only. Anything else goes in
  `status/tasks/FACTS-4-status.md` as a follow-up for the founder.
- The status file records the findings, files, tests, manual results, reviewer
  session id and follow-ups.
- Report to the orchestrator through the API. Do not commit or push.
- The orchestrator runs `npx tsc --noEmit`, the full suite with
  `--maxWorkers=2`, the manual checks with `facts4-*` shots, and closes the
  worker after the report.
