# UIUX-3 orchestrator status

## Commit

- `f09e8af` — `fix(ui): finish the audit fixes and first-screen text`
- 24 files, 402 insertions, 45 deletions.
- `AGENTS.md` and `opencode.json` were already modified before the task and
  are not in the commit. Nothing was pushed.

## Items accepted

M2, M4, M5, M6, M7, M8, UX1-4, UX1-5, UX1-6, UX1-7, UX1-8, and text fixes
1-5. Nothing outside the brief is in the diff, and no finding outside the
brief was changed.

## Worker and review

- Worker: `uiux3`, terminal `t1t`, session `ses_dcfc264a3ffeMy8J6u2zG6zv67`.
  Adopted, not restarted. The worker wrote the code and the status file
  `status/tasks/UIUX-3-status.md`.
- One read-only `general` reviewer: `ses_dcfa7ad83ffeoX8JwjHeVEdTRE`.
  One round only. No blockers, no high or medium findings. Five low findings,
  all fixed in scope (lost line break in a test, two leaked spies, a half
  sentence match, and the returned `runner_failed` path not clearing the old
  result and tax change).
- I found two M5 gaps the worker had missed and sent them back once:
  Start's "What you need" document buttons were 25 px high at 390, and the
  mobile journey buttons were 42 px wide. Both were fixed in the phone block
  only. No second reviewer was started and no feature was added.

## Tests (run by me on the committed tree)

- `npx tsc --noEmit` — clean.
- `npx vitest run` — 164 files passed, 1 skipped; 1,951 tests passed,
  1 skipped. Green before the follow-up and again after it.

## Manual pass (run by me)

Headless Chromium 156 against the running dev server at
`http://localhost:4321/app`, through Playwright. Review, Fix these, Your file
and the manual-review screen were reached with the audit's own captured
session compiled by the app's own `buildManualInputs` + `compilePipeline`
(`status/audit-ui/scratch/ux2-session.json`, `ux2-result.json`). The load
failure was reproduced by aborting the `runFiling.ts` module request; no
source was changed for it.

### Eyeballed at 390x844

- Start, light and dark: no sideways scroll; "Choose files" 5.94:1 in both
  themes; "What you need" 16.40:1 dark; brand and theme switch 44 px hit
  areas.
- Questions, light: one "Answer all four questions" instruction; estimate
  reads "Your ITR form will appear here after the four questions"; phone
  counter "Step 2 of 8"; both rewritten unlock sentences; answering "No" for
  shares with the keyboard moves focus to that card's "Change".
- Details, light: "Refunding Account" badge 6.85:1; date picker 44x44; no
  "unique key" console warning.
- Savings, light: a "Yes" gate with a blank amount is named ("Tax-saving
  investments (80C)") and Continue is blocked; step pills 44 high.
- Fix these, light: text and button overlap 0; the full warning reads
  ("Salary 17(1) …"); button 44 high; no sideways scroll.
- Resume, dark: saved row 9.54:1.
- Manual review, light: plain sentence only, Reload + Back + Start again all
  present, no localhost or module text on screen, raw text in the console,
  top bar says "Your tax" not "Fix these".
- Row removal, light: dialog "Remove this row? The values typed here will be
  lost."; Cancel keeps the row.
- M5 follow-up, light: document buttons 76x44 (were 25 high); journey button
  44x44 (was 42 wide); scrollWidth 390.

### Eyeballed at 1440x900

- Start, dark: control sizes unchanged (86x26, 63x22), "Choose files" 5.94:1,
  "What you need" 16.40:1.
- Questions, dark: desktop rail renders.
- Review, dark: chapter line "CHAPTER 4 OF 4"; current point 9.18:1; done
  labels 16.40:1; open group 9.18:1; phone step counter hidden.

### Eyeballed at 390x844, dark only

- Review: five figures whole, ring chart below, Continue 5.94:1, Change and
  Confirm this head 44 high, "Why this form?" 44 px hit area, crumbs "Your
  tax".
- Your file: import cards stack one per row (3 cards, 350 px each), no
  sideways scroll, "Delete my data" hit area 44 px.
- M5 follow-up: document buttons 44 high, journey button 44x44, scrollWidth
  390.

### Not eyeballed

- 1440x900 in the light theme was not opened.
- Review, Fix these, Your file and the manual-review screen were not eyeballed
  at 390 in the light theme, except Fix these (light) and manual review
  (light). Review and Your file at 390 are dark only; their light-theme
  contrast was not re-measured.
- About you at 1440 light and dark was not screenshotted; the rail was checked
  on Questions (dark).
- The load-failure screen was reproduced by aborting the module request, not
  by a real stale dev-server chunk.
- No real screen reader, iOS Safari, or browser zoom pass was run.

### 320 px check

- 320x640 light: document buttons 44 high, journey buttons 44x44,
  `scrollWidth` 320, no sideways scroll.

## Screenshots

`status/audit-ui/shots/uiux3-orch-*` (18 files): start 390 light/dark and 1440
dark, questions 390, details 390, savings 390, review 390 dark and 1440 dark,
fix 390, file 390, resume 390 dark, manual review 390, row confirm 390,
M5 re-check 390 light, 390 dark and 320 light, facts rail 1440 dark.

Measurements: `status/audit-ui/scratch/uiux3-orchestrator-check.json`. Scripts:
`status/audit-ui/scratch/uiux3-orch-check.mjs`, `uiux3-recheck-m5.mjs`,
`uiux3-probe-rail2.mjs`, `uiux3-probe-details.mjs`. All are scratch only.

## Risks and follow-ups for the founder

- M3 (the fourth donation choice at 390) is still open by design; the brief
  leaves it out of this batch.
- The reviewer's out-of-scope contrast items stay unfixed and are listed in
  `status/tasks/UIUX-3-status.md`: raw `--ledger-seal` on `.facts__change`
  hover/focus, `.section__link:hover`, `.resume__new-here`, `.spine__toast`,
  and decorative dots.
- UX1-5 makes both 80DD and 80U required when the disability gate is Yes, as
  the brief asked; a person claiming only one must type 0 for the other.
- The M6 rail change also makes the current point label darker in the light
  theme (#0f5132 instead of a mix). Intended so one token works in both
  themes.
- The worker was steered through the local server API after `hc send` proved
  unreliable with two windows on one session; nothing in the product changed
  for that.
