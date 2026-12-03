# C001 status — delete-icon follow-up staged

## Result

Ready for orchestrator `t11` review. Only the delete-icon follow-up is staged. No commit or push was made.

## Staged files

Full files:

- `src/ui/components/CollapsibleCard/index.tsx`
- `test/ui/components/CollapsibleCard.test.tsx`
- `test/ui/scenes/runner.test.tsx`
- `test/ui/scenes/section/house.test.tsx`
- `test/ui/scenes/section/index.test.tsx`
- `test/ui/scenes/section/other.test.tsx`
- `test/ui/scenes/section/paid.test.tsx`
- `test/ui/scenes/section/salary.test.tsx`

Delete-icon hunks only:

- `src/ui/scenes/section/index.tsx`
- `src/ui/theme/app.css`
- `test/e2e-ui/journey.spec.ts`

## Staged stat

```text
 src/ui/components/CollapsibleCard/index.tsx | 35 +++++++++++++++-----
 src/ui/scenes/section/index.tsx             | 14 +++-----
 src/ui/theme/app.css                        | 51 +++++++++++++++++++++---------
 test/e2e-ui/journey.spec.ts                 |  4 +--
 test/ui/components/CollapsibleCard.test.tsx | 21 ++++++++++-
 test/ui/scenes/runner.test.tsx              |  2 +-
 test/ui/scenes/section/house.test.tsx       |  2 +-
 test/ui/scenes/section/index.test.tsx       |  2 +-
 test/ui/scenes/section/other.test.tsx       |  2 +-
 test/ui/scenes/section/paid.test.tsx        |  2 +-
 test/ui/scenes/section/salary.test.tsx      | 18 +++++++++-
 11 files changed, 111 insertions(+), 42 deletions(-)
```

## Checks

- `git status --short` — the 11 intended files are staged. The three mixed files also show unstaged B001 changes (`MM`). All other B001 and unrelated files remain unstaged or untracked.
- `git diff --cached --stat` — matches the stat above.
- `git diff --cached --check` — clean.
- Read the full `git diff --cached` — it contains only the T000 delete-icon work.
- T000 match — the trash is a separate header button; the footer “Remove this one” button and `.section__remove` source/CSS rule are removed; tests use `.collapsible-card__toggle`; the salary test checks two header delete icons and no footer delete button.
- IFSC check — no `IfscStatus`, `ifsc.ts`, `lookupIfsc`, `cachedIfsc`, `section.details.ifsc*`, `.section__ifsc*`, `mockIfsc`, or IFSC found-text assertion appears in the staged diff.
- `npx tsc --noEmit` — passed.
- Targeted T000 tests — 7 files passed, 144 tests passed:

```text
npx vitest run test/ui/components/CollapsibleCard.test.tsx test/ui/scenes/section/salary.test.tsx test/ui/scenes/section/house.test.tsx test/ui/scenes/section/other.test.tsx test/ui/scenes/section/paid.test.tsx test/ui/scenes/section/index.test.tsx test/ui/scenes/runner.test.tsx
```

## Concern

The working tree still contains B001, so TypeScript and the targeted tests were run against the combined working tree, not an isolated commit. The staged diff itself contains no B001 changes. Playwright was not run; C001 required only TypeScript and the T000 targeted tests.
