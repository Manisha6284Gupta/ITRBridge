# UIUX-2 status — batch drop: keep both papers, then UX1-3 actions

## Result

Committed `69676b6` — `fix(ui): keep both batch papers and act on unknown cards`.
7 files, 470 insertions, 6 deletions. No push.

`AGENTS.md` and `opencode.json` were left out of the commit.

## Worker

- One interactive OpenCode TUI worker on `opencode-go/hungerg-free`.
- Herdr terminal: `t1s`.
- Session: `ses_dd376fbf2ffeYvP5wNBoNpLiH7`.
- Worker status: `status/tasks/UIUX-2-W1.md`.

## Reviewer

- One read-only `general` reviewer: `ses_dd36d2836ffe5idZgNQoMDhZyG`.
- Checked through the API: its parent is the worker session and its title is
  `Review UIUX-2 worker diff`.
- One review round only; no second reviewer was started.

### In-scope findings fixed

1. A duplicate card could be stored again under its original kind. Its original
   kind is now disabled in the select; the other seven remain. A regression test
   proves the first copy is read once and the duplicate cannot pick that kind.
2. PDF.js could empty the bytes needed for another attempt. Both the automatic
   read and a manual kind choice now get a fresh copy of the card's bytes. A
   regression test empties each reader input and proves later attempts still get
   the original bytes.

### Orchestrator finding fixed after the worker

A card that became Ready still showed the classifier line “this file could not be
placed. Say what it is, or remove it.” A resolved card now shows only the reader's
own warnings. The card-action test was updated to prove the old line is gone.

### Out-of-scope follow-up (not fixed)

- Saving the last missing paper can leave a blank documents screen. The document
  stage is removed when `nextDocument()` becomes null before the batch calls
  `onDone` (`src/ui/scenes/_runner.tsx:1092-1097`). Fixing it needs runner work
  beyond the approved F6 line, so it is left as a follow-up for the founder.

## Changes

- `src/ui/scenes/_runner.tsx` — F6 only: `read` uses `getSession()` at call time.
- `src/ui/scenes/documents/BatchDrop.tsx` — card bytes in memory; “What is this?”
  select with the eight `DOCUMENTS` kinds; Remove on unstored cards; replacement
  question for prefill, AIS and 26AS; refusal reasons; no actions on Ready cards;
  duplicate's original kind disabled; byte copies per read.
- `data/ui/copy.en.json` — four labels: `batch.what`, `batch.kind`,
  `batch.remove`, `batch.replace`.
- `src/ui/session/copy.types.ts` — regenerated.
- `src/ui/theme/app.css` — card-action layout on desktop and phone.
- `test/ui/scenes/documents/BatchDrop.actions.test.tsx` — the card-action tests.
- `test/ui/scenes/runner.test.tsx` — real two-workbook F6 runner/session test.

## Tests

- `npx tsc --noEmit` — clean.
- Targeted BatchDrop/classifier tests after the final warning fix — 25 passed.
- Worker's targeted run, including the F6 runner test — 27 passed.
- Full suite — 164 test files passed, 1 skipped; **1,942 tests passed, 1 skipped**.
- `git diff --check` and `git diff --cached --check` — clean.

## Manual check

Real app on the repo's Astro dev server (`http://localhost:4321`), driven with
Playwright at 1440×900 and 390×844. Results saved in
`status/audit-ui/scratch/uiux2-check.json`.

| Check | Result |
|---|---|
| F6: two broker workbooks in one drop | 2 cards Ready; 2 broker slots (`angel_pnl.xlsx`, `groww_pnl.xlsx`); 21 share-sale rows from both; no Remove or select on either Ready card. |
| Unknown card | `package.json` shows “Could not be placed”, a select with the 8 kinds plus the placeholder, and Remove. |
| Wrong kind | Form 16 on `package.json` gives a refused card with both the placement line and the reader's reason; session documents and answers unchanged. |
| Remove | The refused card disappears; session documents and answers unchanged. |
| Correct kind | A hand-made 80C PDF is unknown to the classifier; choosing “80C and 80D proofs” makes it Ready, stores one deduction slot, and reads section 80C with ₹25,000; no Remove or select; Continue appears. |
| Ready cards | No Remove and no select on the resolved 80C card. |

## Screenshots

Before, copied from the audit:

- `uiux2-before-f6-two-brokers.png`
- `uiux2-before-ux1-3-unknown.png`
- `uiux2-before-ux1-3-unknown-390.png`

After:

- `uiux2-after-f6-two-brokers-1440.png`, `-390.png`
- `uiux2-after-ux1-3-unknown-1440.png`, `-390.png`
- `uiux2-after-ux1-3-refusal-1440.png`, `-390.png`
- `uiux2-after-ux1-3-removed-1440.png`, `-390.png`
- `uiux2-after-ux1-3-ready-1440.png`, `-390.png`

All are in `status/audit-ui/shots/`.

## Risks

- The original file bytes stay in browser memory until the cards are replaced or
  the screen closes. They are never written to the session.
- The select is offered on duplicate and mismatch cards too. A duplicate's
  original kind is disabled, but another accumulating kind can still be chosen;
  that is a deliberate person override, not a silent action.
- The blank-screen follow-up above is real and still open.
- The manual check used the long-running dev server on port 4321 rather than a
  fresh preview build; it watches this repo and served the final code.
- No push.
