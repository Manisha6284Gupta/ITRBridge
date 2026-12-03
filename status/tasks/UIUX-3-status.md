# UIUX-3 status — remaining audit fixes and first-screen text

## Result

All 11 approved audit items and the five approved text fixes are implemented,
reviewed and checked in the running app: M2, M4, M5, M6, M7, M8, UX1-4,
UX1-5, UX1-6, UX1-7, UX1-8, and text fixes 1-5.

Nothing outside the brief was changed. No commit and no push. HEAD is still
`69676b6`. `AGENTS.md` and `opencode.json` were already modified before this
task and were not touched.

## Reviewer

- One read-only `general` reviewer: `ses_dcfa7ad83ffeoX8JwjHeVEdTRE`.
- One round only; no second reviewer was started.
- No blockers, no high and no medium findings. Five low findings, all fixed in
  this task (listed below).

### In-scope findings fixed

1. A line break was lost in `test/ui/session/runFiling.test.ts` during the test
   insertion; `const compile` is back on its own line.
2. `test/ui/scenes/section/other.test.tsx` left the `window.confirm` spy active
   for later tests. Its `afterEach` now calls `vi.restoreAllMocks()`.
3. `test/ui/scenes/runner.test.tsx` relied on each new test restoring
   `console.error` by hand. The file's `afterEach` now restores mocks once.
4. The facts test for the new business sentence matched only half of it. It now
   matches the whole sentence.
5. The returned `runner_failed` path did not clear the old result and tax-change
   figure the way the thrown-import path did. Both paths now clear both.

### Out-of-scope follow-ups for the founder (not fixed)

- `.facts__change:hover` and `:focus-visible` still paint text with raw
  `--ledger-seal` in `src/ui/theme/app.css` (about 1.86:1 in dark). M7 now moves
  keyboard focus onto that button, so a dark-theme keyboard user can land on
  nearly invisible "Change" text.
- The same raw-seal or non-flipping pattern remains in `.section__link:hover`,
  `.resume__new-here`, `.spine__toast` and the decorative yes-card icon.
- The rail's 5 px "section open" dot still uses raw `--ledger-seal`; it is
  decorative only and invisible in dark.
- The reviewer says M3 (the fourth donation choice at 390 px) still looks open.
  The brief deliberately leaves M3 out of this batch, so it was not touched.

## Changes

- `src/ui/theme/app.css` — phone block for M2 (Fix this now on its own row), M4
  (import cards stack) and M5 (44 px hit areas); M6 dark-theme ink changes for
  the start Choose files control, the start What you need summary, the review
  Continue, the resume saved rows and the desktop rail. A follow-up added 44 px
  hit areas to Start's What you need document buttons and the mobile journey
  buttons.
- `src/ui/theme/ledger.css` — the light blue tag ink is now #174ea6 (M8); the
  dark tag ink is unchanged.
- `src/ui/scenes/facts/index.tsx` — after an answer, focus moves to that card's
  Change button (M7).
- `src/ui/scenes/_runner.tsx` — a load or worker failure shows a plain sentence
  and Reload, keeps the raw text in `console.error`, and clears the old result
  (UX1-4). Reload is passed only for that failure kind.
- `src/ui/scenes/manualReview/contract.ts` — optional `onReload`.
- `src/ui/scenes/manualReview/index.tsx` — Reload button rendered only when
  `onReload` is given; Back and Start again stay.
- `src/ui/scenes/section/index.tsx` — removes a filled row only after
  `window.confirm` (UX1-6); adds the missing key to the bank rows wrapper
  (UX1-8).
- `src/ui/session/journey.ts` — manual review maps to the tax point, not Fix
  these (UX1-7).
- `src/ui/components/LedgerPanel/index.tsx` — desktop line uses
  `shell.chapters`; the phone 8-step counter is unchanged.
- `data/ui/sections/savings.en.json` — `requiredWhen` on 80C, interest, 80D,
  80DD, 80U and 80E; `savings80DdbAmount` untouched (UX1-5).
- `data/ui/copy.en.json` — the five text fixes plus `shell.chapters`,
  `section.removeRowConfirm`, `stuck.loadFailed` and `stuck.reload`.
- `src/ui/session/copy.types.ts` — regenerated with `npm run copy:types`
  (1379 keys).
- Tests updated or added: `test/ui/components/AboutYou.test.tsx`,
  `test/ui/components/LedgerPanel.test.tsx`,
  `test/ui/scenes/facts/index.test.tsx`,
  `test/ui/scenes/manualReview/index.test.tsx`,
  `test/ui/scenes/runner.test.tsx`,
  `test/ui/scenes/section/details.test.tsx`,
  `test/ui/scenes/section/menu.test.tsx`,
  `test/ui/scenes/section/other.test.tsx`,
  `test/ui/scenes/section/savings-details.test.tsx`,
  `test/ui/session/journey.test.ts`, `test/ui/session/runFiling.test.ts`,
  `test/ui/theme/app-css.test.ts`.

## Tests

- `npx tsc --noEmit` — clean.
- `npx vitest run` — 164 files passed, 1 skipped; 1,951 tests passed, 1 skipped.
- Targeted rerun after the reviewer fixes — 136 tests passed.
- After the two M5 follow-up fixes, `npx tsc --noEmit` is clean and the full
  suite is again 164 files passed, 1 skipped; 1,951 tests passed, 1 skipped.
  No second reviewer was started, as instructed.
- The reviewer ran `npx tsc --noEmit` and the full `npx vitest run` on the same
  tree and got the same results. It also confirmed `copy.types.ts` matches the
  generator byte for byte.
- Every new behaviour had a failing test first: M7, UX1-4, UX1-5, UX1-6, UX1-7
  and UX1-8 all failed before the code and pass after it.

## Manual check

Headless Chromium 156 against the running dev server at
`http://localhost:4321/app`, at 390x844 and 1440x900, light and dark where the
screen allowed it.

| Check | Result |
|---|---|
| Start at 390 | `scrollWidth` 390, no sideways scroll. Brand hit area extends above its 86x26 text; theme switch hit area extends above and below its 63x22 switch. |
| Start in dark | What you need summary is 16.40:1; Choose files is 5.95:1 (token math; the computed background uses `color(srgb ...)`). |
| Questions at 390 | Choice height 44 px; `scrollWidth` 390; answering No for shares moves focus to the shares Change button (`BUTTON.facts__change`). |
| Details at 390 | Date picker 44x44; `scrollWidth` 390; no "unique key" console error. |
| Savings at 390 | Continue names the missing 80C amount in "Please fill in these"; `scrollWidth` 390. |
| Row removal | Dialog says "Remove this row? The values typed here will be lost."; Cancel keeps the row; Accept leaves the stored `donations` list empty. |
| Resume in dark | Saved row 9.77:1. |
| Desktop rail in dark | Current point 9.18:1; open section label 5.2:1; done section 7.1:1. |
| Desktop sizes | Brand 86x26 and theme switch 63x22 are unchanged, so desktop controls were not enlarged. |
| M5 follow-up at 390 | What you need document buttons are 76x44 (were 25 px high); the Start journey button is 44x44 (was 42x44); `scrollWidth` 390. |
| M5 follow-up at 320 | The same buttons are 76x44 and 44x44; `scrollWidth` 320, no sideways scroll. |
| M5 follow-up at 1440 | What you need document buttons stay 109x42 and the mobile journey list stays hidden, so desktop is unchanged. |
| Refunding Account badge | 6.84:1 in the browser's dark run; the light token #174ea6 on #e8f0fe is 6.85:1 by the same formula. |

Screenshots (all in `status/audit-ui/shots/`):

- `uiux3-start-390-light.png`
- `uiux3-start-390-dark.png`
- `uiux3-questions-focus-390-light.png`
- `uiux3-details-390-light.png`
- `uiux3-details-badge-390-dark.png`
- `uiux3-savings-390-dark.png`
- `uiux3-resume-390-dark.png`
- `uiux3-start-1440-light.png`
- `uiux3-start-1440-dark.png`
- `uiux3-rail-1440-dark.png`

The seeded browser runs inherited the device dark preference, so the savings
and badge shots were renamed from `-light` to `-dark` after inspection.

## Risks and not checked

- Review, Fix these, Your file and the manual-review Reload screen were not
  eyeballed in the browser: they need a compiled return, and I did not seed a
  valid compiled result. Their behaviour is covered by the runner and scene
  tests; the M2, M4 and review-screen M5 layout rules are therefore checked by
  CSS inspection and the reviewer, not by a phone screenshot. The orchestrator's
  final manual pass should look at those screens.
- The Reload screen was tested with an injected failing runner, not with a real
  stale dev-server module. That failure is not currently reproducible on the
  running server.
- UX1-5 requires both 80DD and 80U when the disability gate is Yes, as the
  brief asked. A person who claims only one must type 0 for the other. The
  engine drops a 0 claim and makes no false claim, but this is a wording/flow
  detail for the founder to confirm.
- The M6 rail changes also slightly change the light theme: the current point
  label is now #0f5132 instead of the lighter mix. This is intended so one token
  works in both themes; the current row stays distinct by its tint and bar.
- No real screen reader, iOS Safari or browser zoom pass was run in this task.
- Out-of-scope contrast follow-ups are listed under Reviewer above.
