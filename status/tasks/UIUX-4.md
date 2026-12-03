# UIUX-4 — close M3 and the dark-link contrast follow-ups

## Approval

The founder approved, on 2026-12-01, fixing every remaining item from the
UIUX-3 report: **M3** and the **dark-theme contrast follow-ups** the reviewer
left out of UIUX-3.

This is one small batch. Do not touch anything else. In particular, do not
change the UX1-5 requirement (both 80DD and 80U required when the disability
gate is Yes) — that is a founder decision, not a defect.

Read `status/audit-ui/UIUX-AUDIT.md` (M3) and the "Out-of-scope follow-ups"
section in `status/tasks/UIUX-3-status.md`.

## Item 1 — M3: the fourth donation choice cannot be tapped on a phone

File: `src/ui/theme/app.css`, phone media block only.

At 390 the "Kind of donation" pill group starts at x=56, is 378 px wide, and
the fourth option runs past the 390 edge, so its centre hit test lands on the
card behind it.

Fix: allow the pill group to wrap on a phone:
`.pill-select { flex-wrap: wrap; max-width: 100%; }` (or the smallest rule
that makes all four options visible and tappable). Keep the desktop look
unchanged. Check `scrollWidth` 390 at 390x844 and no new sideways scroll at
320.

## Item 2 — dark theme: link and action text uses raw `--ledger-seal`

`--ledger-seal` is #0f5132 in both themes, so text painted with it is about
1.86:1 on the dark card. `--ledger-seal-text` is #0f5132 in light and #7fc9a4
in dark. Use `--ledger-seal-text` for text and small marks in these rules in
`src/ui/theme/app.css`:

- `.facts__change:hover` and `.facts__change:focus-visible` (around line 1059)
- `.section__link:hover` and `.section__link:focus-visible` (around line 2219)
- `.resume__new-here` (around line 3638)
- `.spine__toast` (around line 3929; it currently uses `--app-accent`, which is
  a mix of the raw seal and gold)
- `.about-details .details-card__toggle:hover` and `:focus-visible` (around
  line 3404)
- `.ledger-panel__section-open::before` (around line 531, the 5 px "section
  open" dot) — decorative, but it is invisible in dark today

Then grep `color: var(--ledger-seal)` in `src/ui/theme/app.css` and fix any
other **text** rule that has the same problem. Do not change solid green
backgrounds (`background: var(--ledger-seal)` with `--ledger-seal-ink` text)
or borders; those are not text.

Recheck each spot at 4.5:1 or better in light and dark. The existing
`test/ui/theme/contrast.test.ts` and `test/ui/theme/app-css.test.ts` show how
this project checks colour; add one small assertion if it fits that pattern,
otherwise record the measured ratios.

## Item 3 — the manual pass gaps from UIUX-3

The UIUX-3 orchestrator recorded these as not eyeballed. Close them:

- 1440x900, light theme: Start, About you / Questions, Review, Fix these,
  Your file, manual review.
- 390x844, light theme: Review and Your file (dark only was checked).
- Dark theme, the new hover and focus states: tab to "Change", hover
  "Change", hover a section link, hover "new here" on Resume, the toast, the
  rail's open dot. Each must be readable at 4.5:1.

Save shots as `status/audit-ui/shots/uiux4-*` and keep measurements in
`status/audit-ui/scratch/`.

## Out of scope

- No change to UX1-5, M3's copy, the 8-step count, or any rule not named here.
- No new component, dependency, option or refactor.
- `AGENTS.md` and `opencode.json` stay out of every commit.
- No push.

## Tests

- CSS changes: add or update only the colour/layout assertion that already
  exists. New behaviour needs a failing test first where a test can see it.
- Run `npx tsc --noEmit` and the full `npx vitest run` before reporting.
- If `copy.types.ts` is not touched, do not regenerate it.

## Reviewer

After the code and tests are green, send the whole scoped diff and this brief
to **one** read-only `general` reviewer. One round only. Record the reviewer
session id and every finding in the status file. Fix in-scope findings; record
out-of-scope ones as follow-ups, not in the diff.

## Hand-off

Write `status/tasks/UIUX-4-status.md` with items, files, tests, reviewer id
and findings, manual checks and shots, and anything not checked. Report to the
orchestrator through the API. Do not commit and do not push; the orchestrator
commits after its own review and manual pass.
