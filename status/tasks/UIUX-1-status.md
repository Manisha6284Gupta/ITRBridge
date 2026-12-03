# UIUX-1 status — four approved UI/UX fixes

## Result

UX1-1, UX1-2, M3 and M1 are implemented, reviewed and checked in the real app.
Nothing else was changed. No commit, no push.

`AGENTS.md` and `opencode.json` were not touched and stay out of the work.

## Workers

Two interactive OpenCode TUI sessions, both on `opencode-go/hungerg-free`, with
the model set on the session before launch. They ran in parallel on disjoint
files.

| Worker | Herdr terminal | Session | Reviewer |
|---|---|---|---|
| W1 — UX1-1 | `t1n` | `ses_dd4014170ffekXThSHwjiRBvSg` | `ses_dd3fb65a8ffeX8WYoDdOzv00z2` |
| W2 — UX1-2, M3, M1 | `t1k` | `ses_dd40140f5ffew0KuBEZUPhOWV4` | `ses_dd3fba864ffe5mIqwg7N15odZy` |

Both reviewer sessions were checked through the API: they are `general`
subagents whose parent is the matching worker session, titled
`Review W1 delete dialog` and `Review W2 scoped diff`. Each worker had exactly
one reviewer round. Both reviewers found no defects, so no fixes were needed.

## Changes

W1 — UX1-1:

- `src/ui/scenes/downloadGuide/index.tsx` — Radix confirm dialog; Cancel closes;
  Confirm calls `deleteAllMyData()` then `onDeleted`; the old one-click delete
  and the `guide.deleted` dead end are gone.
- `src/ui/scenes/downloadGuide/contract.ts` — new `onDeleted` prop.
- `src/ui/scenes/_runner.tsx` — only the `DownloadGuide` prop; `setScene('start')`
  with no `saveSession`.
- `data/ui/copy.en.json` — four dialog strings; `guide.deleted` removed.
- `src/ui/session/copy.types.ts` — regenerated.
- `test/ui/scenes/downloadGuide/index.test.tsx` — Cancel keeps the session and
  does not call `onDeleted`; Confirm clears the session and calls it.

W2 — UX1-2, M3, M1:

- `src/ui/session/sections.ts` — `visibleWhen` parsed before the rows return and
  included in the rows field; the earlier-field validation is unchanged.
- `src/ui/theme/app.css` — in the existing `@media (max-width: 48rem)` block:
  `.pill-select` wraps and is capped at 100% width; `.review__hero` is one column.
- `test/ui/scenes/section/savings-details.test.tsx` — no Donations row without an
  answer, the row appears on Yes.
- `test/ui/theme/app-css.test.ts` — both phone rules checked in that block.

## Tests

- W1 targeted download-guide test — 21 passed.
- W2 targeted savings/CSS tests — 31 passed; existing section validation — 13 passed.
- `npx tsc --noEmit` on the combined tree — clean.
- `npx vitest run` on the combined tree — 163 files passed, 1 skipped;
  1,931 tests passed, 1 skipped.

## Manual check

Real app on the repo's Astro dev server (`http://localhost:4321`), driven with
Playwright at the requested sizes. Results saved in
`status/audit-ui/scratch/uiux-check.json`.

| Fix | Size | Result |
|---|---|---|
| UX1-1 | 1440×900, 390×844 | Dialog appears on Delete; Cancel closes it, keeps the session and leaves the guide in place; Confirm returns to Start, clears IndexedDB; reload opens Start with no session. |
| UX1-2 | 1440×900 | Donations field count: 0 with no answer; 1 after Yes; 0 after No. |
| M3 | 390×844, 320×640 | All 4 choices inside the viewport (`right` ≤ width), hit-test at each centre returns the choice, clicking “50% with approval” selects it. |
| M1 | 390×844, 320×640 | `scrollWidth` equals `innerWidth` (390/320, no sideways scroll); all five figures inside the viewport with full text. |

## Screenshots

Before, copied from the audit walk:

- `uiux-before-ux1-1-1440.png`
- `uiux-before-ux1-2-1440.png`
- `uiux-before-m3-390.png`
- `uiux-before-m1-390.png`
- `uiux-before-m1-320.png`

After:

- `uiux-after-ux1-1-guide-1440.png`, `-dialog-1440.png`, `-confirmed-1440.png`, `-reload-1440.png`
- `uiux-after-ux1-1-guide-390.png`, `-dialog-390.png`, `-confirmed-390.png`, `-reload-390.png`
- `uiux-after-ux1-2-no-answer-1440.png`, `-yes-1440.png`, `-no-1440.png`
- `uiux-after-m3-390.png`, `uiux-after-m3-320.png`
- `uiux-after-m1-390.png`, `m1-320.png`

All are in `status/audit-ui/shots/`.

## Risks and not checked

- The manual run used the long-running Astro dev server already on port 4321,
  not a fresh preview build. It watches this repo and served the current code;
  the same server was used for the audit.
- The dialog focus trap and focus return after Start were not measured; the
  dialog uses the existing Radix pattern and the unit tests only cover the
  buttons. Not part of the four approved findings.
- M1 was checked in the light theme only, and M3 at the two requested widths.
- No dark theme, 720×450 or other audit findings were checked, per the brief.
- No commit and no push.
