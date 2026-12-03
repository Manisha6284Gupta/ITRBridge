# UIUX-3 — finish the remaining audit fixes and first-screen text

## Approval

The user approved, on 2026-12-01, **all 11 remaining UI/UX audit findings** and
**five additional text fixes** found on the first screens. This is one batch.

Do not touch F7, F21, F22, the blank documents screen, or anything else not
listed below.

Read `status/audit-ui/UIUX-AUDIT.md`, `status/audit-ui/UX-2.md` and
`status/audit-ui/UX-1.md` for the measured evidence behind M2, M4, M5, M6, M7,
M8 and UX1-4 to UX1-8.

## Items

### M2 — “Fix this now” covers its warning on a phone

File: `src/ui/theme/app.css`, in the phone media block.

At phone width the `.fix-list__item` is three columns and the button squeezes
the message. Change the row to `grid-template-columns: auto minmax(0, 1fr)` and
put `.fix-list__fix` on its own row in the message column
(`grid-column: 2; justify-self: start`). The full warning must be readable and
the button must not sit on top of it. CSS only; no new test.

### M4 — the three import cards are cut off on a phone

File: `src/ui/theme/app.css`, phone media block.

Set `.guide__import { grid-template-columns: 1fr; }` at phone width. The third
card and its text must fit with no sideways scroll. CSS only.

### M5 — many phone tap targets are smaller than 44 px

File: `src/ui/theme/app.css`, phone media block only. Do not enlarge desktop
controls.

Use the measured list in `status/audit-ui/UX-2.md` (M5). At minimum:

- theme switch (63×22)
- brand link (86×26)
- mobile step summary / step buttons (42×44 or 23–25 high)
- question choices on the older screens (36 high)
- section step pills (23 high)
- Back / Continue where they are 41–43 high
- employer row remove (36×36)
- “Add another employer” (41 high)
- Yes/No pills (36 high)
- date picker button (32×32)
- “Why this form?” (26 high)
- “Change” / “Confirm this head” (36 / 34 high)
- “Fix this now” (34 high)
- “Delete my data” (24 high)
- “Download my answers” (22 high)

Give each a 44px hit area with `min-height`, `min-width`, padding or a
pseudo-element. Keep the visual size where the design needs it; the hit area
must be 44 px. Check that no new sideways scroll appears at 390 px.

### M6 — dark theme makes important text hard to read

File: `src/ui/theme/app.css` (and, only if needed, `src/ui/theme/ledger.css`).

Measured spots:

- **Start, “Choose files”:** dark ink on the green control, 2.76:1.
  `.start__answer[data-door='papers'] .start__answer-action` currently uses
  `color: var(--ledger-card)`. Use a light ink that works in both themes
  (`--ledger-seal-ink`).
- **Start, “What you need” summary:** 2.76:1 in dark. Make the collapsed
  summary use the normal ink. Check the computed colour; the existing
  `.start__strip-title` rule says `--ledger-ink`, so find the override that
  wins and fix it at the cause.
- **Review, main Continue:** `.spine__continue` dark text on green, 2.76:1.
  Use `--ledger-seal-ink`.
- **Resume, saved rows:** `.resume__row[data-state='done']` seal green on dark,
  1.98:1. Use `--ledger-seal-text` (dark green in light, light green in dark).
- **Desktop rail:** inactive/open/done point and about-group labels are dark
  green on near-black, 2.17–2.76:1. Replace the non-flipping seal colours on
  these labels with `--ledger-seal-text` (or normal ink where appropriate), so
  the whole rail is readable in dark. Keep the current row distinct.
- Recheck every listed spot at 4.5:1. CSS only.

### M7 — focus drops to the page after answering a question

File: `src/ui/scenes/facts/index.tsx`.

After a question is answered its card collapses and `document.activeElement`
becomes `BODY`. When a question is answered, move focus to that card’s
`.facts__change` button on the next render. The next Tab must continue from
there, not from the top of the page.

Add a jsdom test: render the facts, focus the “No” choice for shares, click it,
and assert focus lands on the “Change” button of the shares card. Keep the
existing answer behaviour.

### M8 — “Refunding Account” badge is too faint

File: `src/ui/theme/app.css`.

`.section__badge[data-tone='refund']` is #1a73e8 on #e8f0fe at 3.93:1. Darken
the light-theme text (for example #174ea6) or change the token it uses. Keep
the dark theme readable. CSS only.

### UX1-4 — a load failure is shown raw, with no retry

Files: `src/ui/scenes/_runner.tsx`, `src/ui/scenes/manualReview/index.tsx`,
`src/ui/scenes/manualReview/contract.ts`, `src/ui/session/runFiling.ts` (only
if the error code needs distinguishing), `data/ui/copy.en.json`.

A transport/load failure must not show a localhost URL or module wording. Keep
the raw error in `console.error`. Show a plain sentence and a **Reload** button;
keep “Back to my answers” and “Start again”.

- Add copy keys, for example `stuck.loadFailed` and `stuck.reload`.
- `ManualReview` gets an optional `onReload`; render the button only when it is
  given. `_runner` passes it for a load/worker failure (`runner_failed` or a
  thrown import/compile error), not for a tax refusal or a readable-file
  refusal.
- Reload calls `window.location.reload()`.

Add tests: a rejecting transport returns `runner_failed`; `ManualReview`
renders Reload when given and not otherwise; the raw message is not shown.
Existing manual-review tests must still pass.

### UX1-5 — a “Yes” with no amount silently claims nothing

File: `data/ui/sections/savings.en.json`.

Add `requiredWhen: { "field": "<gate>", "equals": "yes" }` to the main amount
field for each gate:

- `savings80C` → `savingsHasInvestments`
- `savingsInterest` → `savingsHasInterest`
- `savings80D` → `savingsHas80D`
- `savings80DD` and `savings80U` → `savingsHasDisability`
- `savings80E` → `savingsHas80E`

`savings80DdbAmount` already has its requiredWhen; leave it.

The existing “Please fill in these” path must name the empty amount and block
Continue. Add a test that loads savings with the gate set to yes and a blank
amount, and asserts the field is in `missingRequired`; filling it with 0 or a
value clears it. Do not invent a new validation mechanism.

### UX1-6 — removing a filled row loses values with no confirmation

File: `src/ui/scenes/section/index.tsx` (the generic row `onRemove` around the
`shownRows.map` block), `data/ui/copy.en.json`.

When the row has any non-blank value, ask `window.confirm` before removing it.
A blank row removes directly. Add `section.removeRowConfirm` (for example
“Remove this row? The values typed here will be lost.”). Use the existing
`window.confirm` pattern from the bank/co-owner rows.

Add a jsdom test: a filled row with confirm false stays; with confirm true it
is removed; a blank row removes without asking.

### UX1-7 — manual review says the current point is “Fix these”

File: `src/ui/session/journey.ts` (`activePoint`).

`manualReview` is mapped to the `fix` point, so the top bar and rail claim
“Fix these”. Map it to the last real point (`tax`) or to no point — whichever
is smallest — but **do not add a new journey point** and do not change the
8-step count. Add or update a journey test showing `manualReview` is not
`fix`.

### UX1-8 — console warning about a missing list key on Personal details

File: `src/ui/scenes/section/index.tsx` (the list React names in the warning).

Reproduce the warning while opening the details screen. Find the list whose
child has no stable `key` and add one. Do not change the visible layout.

Add a jsdom test if it reproduces reliably: render the details section and spy
on `console.error` for “unique key”; the test must fail before the fix and pass
after. If the warning cannot be reproduced in jsdom, fix the list found in the
browser and record the browser console check in the status file.

### Text fixes (the five approved items)

File: `data/ui/copy.en.json` (regenerate `src/ui/session/copy.types.ts` with
`npm run copy:types`).

1. `facts.unlock.lossNo`: “Losses stays locked.” → “Losses stay locked.”
2. `facts.unlock.sharesNo`: “Capital gains stays locked.” → “Capital gains
   stay locked.”
3. Rewrite the machine wording in `facts.unlock.professionalYes` and
   `facts.unlock.businessYes` so they say what will be asked, not
   “opens/locks”. For example: “Professional — Yes. We will ask about salary;
   business questions stay closed.” Keep the same meaning.
4. Remove the duplicate helper lines on the Questions screen. The estimate box
   and the line above the actions both say “Answer all four questions…”.
   Change `facts.estimate.waiting` to a state description such as “Your ITR
   form will appear here after the four questions.” Keep
   `facts.needAnswers` (“Answer all four questions to continue.”) as the one
   instruction. Be clear that the estimate is the ITR form, not the special
   situations list.
5. Progress wording:
   - Desktop rail: the visible “STEP 1 OF 4” counts chapters, while the phone
     says “Step 2 of 8”. Add `shell.chapters` (“Chapter {chapter} of
     {total}”) and use it in `src/ui/components/LedgerPanel/index.tsx` for the
     desktop line. Keep the phone’s `shell.steps` 8-step counter.
   - `about.details.progress`: “{done} of {total} required cards complete” →
     “{done} of {total} required details filled”.
   - `shell.ready`: “{done} of {open} ready” → “{done} of {open} done”.

No other copy changes.

## Out of scope

- F7 (classifier), F21/F22 (review warnings and stale seal), the blank
  documents screen, the reader coverage items, and every finding not listed.
- No new dependencies, no route guards, no auto-save, no refactor, no new
  component or option, no commit.
- `AGENTS.md` and `opencode.json` must not be changed.

## Tests

- New behaviour needs a failing test first, then the code: M7, UX1-4, UX1-5,
  UX1-6, UX1-7, and UX1-8 if it reproduces.
- CSS/copy changes: update any existing test that asserts the old string or
  layout; add a small copy-key assertion only where a test already checks
  copy.
- Run `npx tsc --noEmit` and the full `npx vitest run` before reporting.
- Run `npm run copy:types` after editing `copy.en.json`; include the
  regenerated `src/ui/session/copy.types.ts` in the diff.

## Reviewer

After the implementation and tests are green, send the whole scoped diff and
this brief to **one** read-only `general` reviewer subagent. One round only.
Record the reviewer session id and every finding in the status file. Fix
in-scope findings in this task; record out-of-scope findings as follow-ups for
the founder, not in the diff.

## Manual check

The orchestrator will do the final eyeball pass. The worker should do a quick
browser check if the dev server is reachable:

- 1440×900 and 390×844, light and dark.
- Start, About you / Questions, Details, Savings, Review, Resume, Fix these,
  Manual review, Your file.
- Check the dark spots, tap sizes, the keyboard focus move, the row
  confirmation, the “Yes” with no amount path, the reload screen, and the
  browser console on Details.
- Save shots as `status/audit-ui/shots/uiux3-*` and report any check that
  could not be run. Do not change code during the manual check.

## Hand-off

Write `status/tasks/UIUX-3-status.md` with:

- items completed
- files changed
- tests and results
- reviewer session id and findings (fixed and deferred)
- manual checks and screenshot names
- risks and anything not checked

Report to `t11` with `hc send t11 "<short result>"` when done or stuck. Do not
commit and do not push; the orchestrator commits after its review and manual
pass.
