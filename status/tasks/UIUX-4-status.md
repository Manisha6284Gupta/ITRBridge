# UIUX-4 status — M3 and the dark-link contrast follow-ups

## Result

Item 2 (the dark-theme contrast follow-ups) is in the working tree. Item 1 (M3)
was already fixed before this task: the phone wrap rule and its test are at HEAD
(commit `9bca6d5`, "hide unanswered donations and fit phone layouts"), so this
task only verified it in the browser. Item 3 (the manual pass gaps) was done in
playwright against the running dev server.

Nothing outside the brief was changed. No commit and no push. `AGENTS.md` and
`opencode.json` were already modified before this task and were not touched.

## Files changed

- `src/ui/theme/app.css` — nine `color`/`background` values moved from raw
  `--ledger-seal` (or `--app-accent`) to `--ledger-seal-text`:
  - the three named hover/focus rules: `.facts__change`, `.section__link`,
    `.about-details .details-card__toggle`
  - `.resume__new-here`
  - `.spine__toast` (was `--app-accent`, 2.93:1 dark)
  - `.ledger-panel__section-open::before`, the 5 px "section open" dot
  - three small marks that paint `currentColor` on a seal-tint or mint circle:
    `.details-card__icon`, the About you "yes" card icon, and the complete
    personal-details icon. In dark the raw seal on `--ledger-seal-tint`
    (#0f5132 on #143126) is about 1.22:1, so the icons were invisible. They are
    the same defect the brief asks to find by grep and are marks, not
    backgrounds or borders. Borders were not changed.
- `test/ui/theme/contrast.test.ts` — one test in the existing "app seal tint"
  block: no line in `app.css` paints with `color: var(--ledger-seal)`. It
  mirrors the existing landing test and failed with 7 matches before the CSS
  change. `accent-color` and `border-color` are not affected.
- No other file. `copy.types.ts` was not touched.

## Tests

- `npx tsc --noEmit` — clean.
- `npx vitest run` — 164 files passed, 1 skipped; 1,952 tests passed, 1 skipped
  (1,951 before; the new contrast test is the extra one).
- The new test failed first with 7 raw-seal text rules, then passed after the
  CSS change.
- Existing M3 test `wraps donation choices and stacks review figures on phones`
  still passes unchanged.

## Contrast measurements

Computed from the ledger tokens (`status/audit-ui/scratch/uiux4-contrast.mjs`),
plus the browser measurement where a state could be driven:

| Rule | Light | Dark |
|---|---|---|
| `.facts__change:hover/:focus-visible` | 8.27:1 | 8.92:1 |
| `.section__link:hover/:focus-visible` | 9.28:1 | 9.18:1 |
| `.resume__new-here` | 9.28:1 | 9.18:1 |
| `.spine__toast` (old `--app-accent` in brackets) | 8.59:1 (5.94:1) | 9.77:1 (2.93:1) |
| `.about-details .details-card__toggle:hover` | 8.00:1 | 7.21:1 |
| `.ledger-panel__section-open::before` | 9.28:1 | 9.18:1 |
| `.details-card__icon` on `--app-mint` | 8.13:1 | 8.88:1 |
| About you "yes" card icon | 8.00:1 | 7.21:1 |
| Personal details complete icon | 8.00:1 | 7.21:1 |

Browser measurements in Chromium 156:
- dark "Change", keyboard focus and hover: `rgb(127, 201, 164)`, 8.92:1,
  `:focus-visible` true after the keyboard answer.
- dark section link "Edit in About you" hover: 9.77:1.
- dark "Start over" on Resume: 16.40:1. Note: `.resume__quiet` later in the
  cascade sets `color: inherit`, so the inherited ink is what paints, not the
  seal token. The token change is in the named rule as the brief asked; the
  actual text was already readable and stays readable.
- dark rail open dot `::before`: `rgb(127, 201, 164)` on the panel card, 9.18:1.
- dark toast "Saved": 9.77:1. The toast never paints in the real flow: the
  section screen moves in the same commit, so a MutationObserver saw no frame
  with it. The measurement and shot use the real `.spine__toast` class injected
  into the live footer.
- light and dark About you "yes" card icon: `rgb(15, 81, 50)` on
  `rgb(228, 240, 233)` 8.00:1, and `rgb(127, 201, 164)` on
  `rgb(20, 49, 38)` 7.21:1.

## Manual pass

Headless Chromium 156 against the running dev server at
`http://localhost:4321/app`. Script:
`status/audit-ui/scratch/uiux4-check.mjs`; raw numbers:
`status/audit-ui/scratch/uiux4-check.json`. Screenshots:
`status/audit-ui/shots/uiux4-*`.

### Item 1 — M3 at 390

- The "Kind of donation" group starts at x=56, is 278 px wide and wraps to
  three rows. All four options end inside 390: right edges 188, 310, 223, 215.
- Hit test at the centre of the fourth option ("50% with approval") returns
  that option (a `SPAN` inside it), and clicking it sets `aria-checked="true"`.
- `scrollWidth` 390 at 390x844; no sideways scroll.
- 320x640: all options inside, `scrollWidth` 320, no offenders.
- 1440x900: one row, group 378 px wide, same as before, `scrollWidth` 1440.
- Screenshots: `uiux4-m3-savings-390-light.png`,
  `uiux4-m3-savings-320-light.png`, `uiux4-m3-savings-1440-light.png`.

### Item 3 — the gaps UIUX-3 left

1440x900, light, all opened and screenshotted:

| Screen | Result |
|---|---|
| Start | `view=start`, `scrollWidth` 1440, `uiux4-start-1440-light.png` |
| About you overview | `uiux4-about-1440-light.png` |
| About you / Questions | 4 cards, `scrollWidth` 1440, `uiux4-questions-1440-light.png` |
| Review | 5 figures, `scrollWidth` 1440, `uiux4-review-1440-light.png` |
| Fix these | 6 items, `scrollWidth` 1440, `uiux4-fix-1440-light.png` |
| Your file | 3 import cards, `scrollWidth` 1440, `uiux4-file-1440-light.png` |
| Manual review | reached by aborting `runFiling.ts`; title "This return needs your attention", Reload + Back + Start again present, no raw text on screen, raw text in console, `scrollWidth` 1440, `uiux4-manual-review-1440-light.png` |

390x844, light:

| Screen | Result |
|---|---|
| Review | `scrollWidth` 390, no sideways scroll, Continue 5.94:1, `uiux4-review-390-light.png` |
| Your file | `scrollWidth` 390, no sideways scroll, 3 import cards, `uiux4-file-390-light.png` |

Dark states (1440x900): `uiux4-dark-change-focus.png`,
`uiux4-dark-change-hover.png`, `uiux4-dark-section-link-hover.png`,
`uiux4-dark-resume-new-here.png`, `uiux4-dark-toast.png`,
`uiux4-dark-rail-dot.png`.

### Noticed, not changed

- At 390 on Review the sticky Continue covers the first wrapped row of the tab
  strip at the initial scroll ("Overview" and "Tax Computation" are behind it;
  "Tax Credits" and "Regime Analyser" show below it). It is the same in
  UIUX-3's `uiux3-orch-review-390-dark.png`, so it predates this task and the
  tab row becomes visible when the page scrolls. Out of scope.
- The toast is effectively invisible in the current flow (see above). The
  contrast fix is in place, but whether the toast should stay longer is a
  product question for the founder.

## Reviewer

- One read-only `general` reviewer, one round only:
  `ses_dcf28010bffefHdXZb6QD0JnVs`.
- Verdict: PASS. No blockers, no high or medium findings, no code changes
  requested.
- The reviewer ran `npx tsc --noEmit` (clean), `npx vitest run` (164 files
  passed, 1 skipped, 1,952 tests passed) and the focused theme tests (34
  passed) on this tree.
- Findings, all low and all recorded here rather than fixed:
  1. `.resume__new-here` keeps the token change from the brief, but
     `.resume__quiet { color: inherit }` later in the file wins the cascade.
     The control is readable from the inherited ink (16.4:1 dark); the token
     is not what makes it readable. The status above says this already.
  2. The new test only matches a `color:` declaration that starts a line, the
     same limit as the existing landing test. A same-line declaration or a
     fallback form such as `var(--ledger-seal, #0f5132)` would slip through.
     Accepted because it copies the project's existing pattern.
  3. Founder follow-up, outside this brief: some non-text state marks still
     use raw seal in dark at about 2:1, below the 3:1 those indicators need:
     `.date-field__pick:focus-visible` outline (app.css:1592),
     `.regime__card[data-selected='true']` outline (app.css:4547), and the
     inset underline on `.journey-rail__point[aria-current='step']`
     (app.css:6114). The brief said not to touch non-text, so they were left
     alone.
  4. The toast could not be seen in place because the runner sets the notice
     and changes screen in the same click. Its colour was measured on the real
     class at 9.77:1. Whether the toast should stay visible is a product
     question for the founder.
- The reviewer confirmed the three icon rules are covered by the brief's "text
  and small marks" and are not extra work, and that M3 was only checked because
  the rule already existed.

## Not checked

- No real screen reader, iOS Safari, browser zoom or 320 dark pass.
- The toast was measured with its real class injected, not captured in the real
  flow, because it does not stay on screen.
