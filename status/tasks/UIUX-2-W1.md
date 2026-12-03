# UIUX-2-W1 — F6 and UX1-3

## Scope completed

- **F6:** `Documents` now reads the live session when each file is read. A full runner test drops two real broker workbooks and checks that both document slots and both sets of share answers remain.
- **UX1:** Every card that was not stored (unknown, duplicate, mismatch or refused) now offers **What is this?** with the eight `DOCUMENTS` choices, plus **Remove**. The original file bytes stay in card memory only.
- **UX2:** Choosing a kind calls the existing `onRead`. Success moves the card to Ready and keeps the reader warnings. Refusal shows **Could not be read** and every reason. Prefill, AIS and 26AS ask before replacing a paper already in the session.
- **UX3:** Remove drops only the card. Ready cards have neither action.

No new reader or classifier was added. F7, F21, F22 and all other findings were left untouched. `AGENTS.md` and `opencode.json` were not changed by this worker.

## Files changed

- `src/ui/scenes/_runner.tsx` — F6 live-session line only.
- `src/ui/scenes/documents/BatchDrop.tsx` — card bytes, kind selection, refusal handling, replacement question and Remove.
- `data/ui/copy.en.json` — four new batch labels.
- `src/ui/session/copy.types.ts` — regenerated with `npm run copy:types`.
- `src/ui/theme/app.css` — desktop and phone card-action layout.
- `test/ui/scenes/runner.test.tsx` — real two-workbook runner/session test.
- `test/ui/scenes/documents/BatchDrop.actions.test.tsx` — ten card-action tests, including the two reviewer regressions.
- `status/tasks/UIUX-2-W1.md` — this hand-off.

## Checks

- `npm run copy:types` — passed; 1,375 copy keys.
- `npx tsc --noEmit` — passed.
- Targeted `BatchDrop` tests — **27 passed**, including the existing duplicate, mismatch and refusal tests.
- Targeted F6 runner test — passed.
- `npx vitest run` — **164 test files passed, 1 skipped; 1,942 tests passed, 1 skipped**.
- `git diff --check` — passed.

## Reviewer

One read-only general reviewer: `ses_dd36d2836ffe5idZgNQoMDhZyG`. One review round only; no second reviewer was started.

### In-scope findings fixed

1. **Duplicate could be stored again under its original kind.** The duplicate's original kind is now disabled in the select, while the other seven choices remain available. A regression test proves the first copy is read once and the duplicate cannot choose that kind again.
2. **PDF.js could empty the bytes needed for another attempt.** Both the automatic read and a manual kind choice now receive a fresh copy of the card's bytes. A regression test empties each reader input and proves three attempts still receive the original bytes.

Both fixes are covered by the targeted tests and the final full suite.

### Out-of-scope follow-up

- **Medium:** Saving the last missing paper can leave a blank documents screen. `src/ui/scenes/_runner.tsx:1092-1097` removes the document stage when `nextDocument()` becomes null before the batch reaches `onDone`. Fixing this needs runner work beyond the approved F6 line, so it was not changed here. The reviewer suggested keeping the current document screen until the batch calls `onDone`, or moving to facts when the live list becomes empty.

## Manual check and screenshots

Not completed. The paired Chrome browser was offline, and local Playwright could not reach the temporary dev server. No `status/audit-ui/shots/uiux2-*` screenshots were saved. The 1440×900 and 390×844 browser check remains for the orchestrator.

## Risks and hand-off

- File bytes remain in browser memory until the batch cards are replaced or the screen closes; they are never written to the session.
- No commit, push, reset, restore or clean was run.
- Report sent to `t11`.
