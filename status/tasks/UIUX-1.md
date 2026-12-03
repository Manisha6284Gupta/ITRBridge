# UIUX-1 — four approved UI/UX fixes

## Approval

The user approved only these four findings:

- **UX1-1** — confirm before “Delete my data”; return to Start after it.
- **UX1-2** — hide the Donations row until “Any donations?” is Yes.
- **M3** — the four donation-kind choices fit on a phone.
- **M1** — the Review figures are readable on a phone, with no sideways scroll.

Nothing else is approved. Do not fix any other finding, functional or UI/UX.

## Out of scope

- No route guards, no auto-save, no identity tracking, no refactors.
- No changes to TDS/TCS, 80DD/80U tiers, share dates, batch classifier,
  belated return, representative flag, missing 80EE/EEA/EEB/80GGC/80GGA screens,
  business cash, or any other U001 finding.
- Do not touch `AGENTS.md` or `opencode.json`.
- **No commit, no push.**

## Workers (two, parallel, disjoint files)

Use two interactive worker sessions that can be steered. Do not use one-shot
`opencode run`. Use `opencode-go/hungerg-free` for the workers. If the model keeps
answering “overloaded”, stop waiting and take over; do not retry a loop.

### W1 — UX1-1 delete confirmation

Files:
- `src/ui/scenes/downloadGuide/index.tsx`
- `src/ui/scenes/downloadGuide/contract.ts`
- `src/ui/scenes/_runner.tsx` (only the DownloadGuide prop)
- `data/ui/copy.en.json`
- `src/ui/session/copy.types.ts` (regenerate with `npm run copy:types`)
- `test/ui/scenes/downloadGuide/index.test.tsx`

Behaviour:
- “Delete my data” opens a Radix confirm dialog, same pattern as `resume`.
- Cancel closes it; nothing is deleted.
- Confirm calls `deleteAllMyData()`, then returns to Start without writing a
  session back. Use a new `onDeleted` prop; the runner sets the scene to `start`
  the way `restart` does, without `saveSession`.
- Remove the old one-click delete and the `guide.deleted` dead end if it becomes
  unreachable. Keep the rest of the page unchanged.
- Add only the four dialog strings; regenerate `copy.types.ts`.

Test:
- Cancel keeps the session and does not call `onDeleted`.
- Confirm clears the session and calls `onDeleted`.

### W2 — UX1-2, M3, M1

Files:
- `src/ui/session/sections.ts`
- `src/ui/theme/app.css`
- `test/ui/scenes/section/savings-details.test.tsx` (or the existing savings test)
- `test/ui/theme/app-css.test.ts`

Behaviour:
- **UX1-2:** parse `visibleWhen` before the rows return and include it in the rows
  field, so `donations` is hidden until `savingsHasDonations === 'yes'`. Keep the
  existing “must point to an earlier field” validation. Do not change any other
  row field.
- **M3:** in the existing `@media (max-width: 48rem)` block, let `.pill-select`
  wrap and cap it at 100% width.
- **M1:** in the same block, set `.review__hero { grid-template-columns: 1fr; }`.

Tests:
- Savings with no answer: no Donations row. With Yes: the row appears.
- CSS: the phone block contains the two rules (simple string check).

## Reviewer

Each worker gets **one** read-only reviewer subagent over its own diff. Give it
this brief and the diff. Fix every finding; record the session id and findings in
the status file. Do not start a second reviewer round. Findings outside these
four IDs go in the status file as follow-ups, not into the diff.

## Manual check — required

Use the real app, not only unit tests:

- 1440×900 and 390×844; M3 and M1 also at 320×640.
- **UX1-1:** open Your file, click Delete: dialog appears. Cancel keeps the data.
  Confirm returns to Start. Reload does not restore the filing.
- **UX1-2:** a fresh Savings screen has no Donation row. Answer Yes: row appears.
  Answer No: row stays hidden.
- **M3:** all four donation choices are visible and tappable.
- **M1:** all five Review figures are readable; no sideways scroll.
- Save before/after screenshots in `status/audit-ui/shots/uiux-*`.

Write `status/tasks/UIUX-1-status.md` with worker names, reviewer ids, tests,
screenshots and any risk. Report to `t1`. **No commit.**
