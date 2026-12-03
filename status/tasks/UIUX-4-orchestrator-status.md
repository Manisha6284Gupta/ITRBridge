# UIUX-4 orchestrator status

## Commit

- `2f50fe3` — `fix(ui): fix dark link and mark contrast`
- 2 files, 16 insertions, 9 deletions: `src/ui/theme/app.css`,
  `test/ui/theme/contrast.test.ts`.
- `AGENTS.md` and `opencode.json` were already modified before the task and
  are not in the commit. Nothing was pushed.

## Items

- **Item 1, M3:** no code change was needed. The phone wrap rule
  `.pill-select { flex-wrap: wrap; max-width: 100% }` already exists at HEAD,
  added by `9bca6d5`. I verified it in the browser rather than editing it:
  at 390 the group is 278 px wide and wraps to three rows, all four options
  are inside 390, and clicking the centre of "50% with approval" selects it.
  At 320 it wraps to four rows with `scrollWidth` 320. At 1440 it stays one
  row, 378 px wide, as before.
- **Item 2, dark link and mark contrast:** nine rules moved from raw
  `--ledger-seal` (or `--app-accent`) to `--ledger-seal-text`: `.facts__change`
  hover/focus, `.section__link` hover/focus, `.resume__new-here`,
  `.spine__toast`, `.about-details .details-card__toggle` hover/focus, the
  5 px rail open dot, and three small icons that were raw seal on a seal tint
  in dark (the details card icon, the About you yes-card icon, the complete
  personal-details icon). Borders and fills were not changed.
- **Item 2 test:** one new test in the existing "app seal tint" block:
  no line in `app.css` paints with `color: var(--ledger-seal)`. It failed
  with seven matches before the change.
- **Item 3:** the manual pass gaps were closed in the browser (below).

## Tests run by me on the committed tree

- `npx tsc --noEmit` — clean.
- `npx vitest run` — 164 files passed, 1 skipped; 1,952 tests passed,
  1 skipped (1,951 before; the new contrast test is the extra one).
- `grep "^\s*color: var(--ledger-seal)" src/ui/theme/app.css` — 0 matches.

## Reviewer

- `ses_dcf28010bffefHdXZb6QD0JnVs`, one read-only `general` round only.
- Verdict PASS: no blockers, no high or medium findings, no code change
  requested. Four low notes, all recorded in `status/tasks/UIUX-4-status.md`:
  the `.resume__new-here` cascade, the test's line-start limit, non-text
  state outlines still raw seal (out of scope), and the toast never staying
  on screen (product question).

## Manual pass (run by me)

Headless Chromium against the running dev server at
`http://localhost:4321/app`. Scripts and raw numbers:
`status/audit-ui/scratch/uiux4-orch-part1.mjs`, `uiux4-orch-part2.mjs`,
`uiux4-orch-part3.mjs`, and the JSON files next to them. Screenshots:
`status/audit-ui/shots/uiux4-orch-*`.

### M3 at 390, 320 and 1440

| Width | Result |
|---|---|
| 390x844 | Group 278 px wide, three rows, all four options end by x=310; the fourth option's centre hit returns that option and the click sets it checked; `scrollWidth` 390. |
| 320x640 | Four rows, all options end by x=223; the fourth click works; `scrollWidth` 320. |
| 1440x900 | One row, 378 px wide as before the fix; `scrollWidth` 1440. |

### 1440x900, light theme

| Screen | Result |
|---|---|
| Start | `view=start`, `scrollWidth` 1440 |
| About you overview | `view=section`, both groups complete, `scrollWidth` 1440 |
| Questions | `view=facts`, four cards, `scrollWidth` 1440 |
| Review | five figures whole, `scrollWidth` 1440 |
| Fix these | six items, `scrollWidth` 1440 |
| Your file | three import cards, `scrollWidth` 1440 |
| Manual review | reached by aborting `runFiling.ts`: plain sentence, Reload + Back + Start again, no localhost or module text on screen, raw text in the console, `scrollWidth` 1440 |

### 390x844, light theme

| Screen | Result |
|---|---|
| Review | `scrollWidth` 390, no sideways scroll |
| Your file | three import cards stacked, `scrollWidth` 390 |

### Dark hover and focus states

| Spot | Measured |
|---|---|
| Questions, "Change" keyboard focus | 8.92:1, `:focus-visible` true |
| Questions, "Change" hover | 8.92:1 |
| House section, "Edit in About you" hover | 9.77:1 |
| Resume, "Start over" hover | 16.40:1 (inherited ink; `.resume__quiet` wins the cascade) |
| Toast, real class in the live footer | 9.77:1 |
| Rail open dot (`::before`) | `rgb(127, 201, 164)` on the panel card, about 9.2:1 |
| Review, "Change" focus and hover | 16.40:1 |

Every measured spot is above 4.5:1, so nothing was sent back.

## Follow-ups for the founder (not fixed)

- Non-text state marks still use raw seal in dark, about 2:1:
  `.date-field__pick:focus-visible` outline, the selected regime card outline,
  and the journey rail current underline. The brief said not to touch
  non-text.
- The toast does not stay on screen: the runner sets the notice and changes
  screen in the same click. Its colour is right; whether it should remain is
  a product decision.
- At 390 on Review, the sticky Continue covers the first row of the tab strip
  at the initial scroll. This predates UIUX-4.
- `.resume__new-here` keeps the token change the brief named, but
  `.resume__quiet { color: inherit }` wins the cascade, so the inherited ink
  is what paints. The text is readable.

## Not checked

- 320 in the dark theme.
- Screen reader, iOS Safari, browser zoom.
- The toast in the real flow (it never stays); it was measured with its real
  class in the live footer.
- 1440 dark screens other than the named hover/focus states.
