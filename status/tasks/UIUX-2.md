# UIUX-2 — batch drop: keep both papers, then UX1-3 actions

## Approval

The user approved all 16 UI/UX findings. This task starts with the batch area:

- **F6** (one-line prerequisite, functional): two Ready papers in one drop must both
  stay in the session.
- **UX1-3**: an unknown card must offer “What is this?” and “Remove”.

Nothing else is approved in this task. Do not touch F7, F21, F22 or any other
finding.

## F6 — keep both papers

In `src/ui/scenes/_runner.tsx`, the `Documents` read prop passes the session
captured at render. Each file in a batch then commits against that stale copy, so
the second file replaces the first.

Fix: read the live session at call time, for example
`read={(k, file) => readAndSeed(k, file, getSession())}`.

Required test: drop two files that both read as Ready (for example two broker
workbooks) and prove the session holds **both** slots and both sets of answers.
The existing `BatchDrop` tests mock `onRead`; this test must prove the real
wiring, so use the runner/session path or a small integration test.

## UX1-3 — act on an unknown card

An unknown card currently says “Say what it is, or remove it” but offers neither.
Add both actions, only for cards that were **not stored**:

1. **“What is this?”** — a small select with the eight paper kinds from
   `DOCUMENTS` (`data/ui/documents.en.json`): Form 16, portal download, broker
   file, AIS, 26AS, 80C/80D proofs, bank interest certificate, Form 12BB.
   - Keep the original file bytes in the card (memory only; never store them).
   - On choosing a kind, run `onRead(kind, file)`:
     - success → card Ready, merge warnings;
     - refusal → card “Could not be read”, show the reasons;
     - nothing is saved on a refusal.
   - A single-file kind (prefill, AIS, 26AS) that already holds a paper must ask
     before replacing it. Do not silently drop the earlier paper.
2. **“Remove”** — remove the card from the list. Unknown, duplicate, mismatch and
   refused cards were never stored, so this is safe.
   - **Do not** offer Remove on a Ready card in this task. A Ready paper is
     already in the session; removing it needs a slot undo and reseed, which is
     not part of this task.

Use the existing `onRead` prop and `DOCUMENTS` titles. No new reader, no new
classifier. The F7 classification fix is out of scope.

Files likely touched:
- `src/ui/scenes/documents/BatchDrop.tsx`
- `src/ui/scenes/documents/index.tsx` only if the prop needs it
- `src/ui/scenes/_runner.tsx` (the F6 line only)
- `data/ui/copy.en.json` and `src/ui/session/copy.types.ts` (new labels)
- `src/ui/theme/app.css` (card actions on phone and desktop)
- `test/ui/scenes/documents/BatchDrop*.test.tsx`
- one runner/session test for F6

## Tests

- F6: two Ready files → both slots and both answer sets remain.
- Unknown card shows the type select and Remove.
- Choosing the right kind reads the file and moves the card to Ready.
- Choosing a wrong kind shows the refusal and saves nothing.
- Remove on an unknown card removes it and leaves the session unchanged.
- Ready cards have no Remove button in this task.
- Existing BatchDrop duplicate/mismatch/refused tests still pass.

## Reviewer

One read-only reviewer subagent over the whole diff, one round only. Record the
session id and findings in the status file. Fix in-scope findings; out-of-scope
findings become follow-ups, not code.

## Manual check

Use the real app at 1440×900 and 390×844:

- Drop two broker workbooks. Both cards say Ready; both papers are in the return.
- Drop an unknown file. The card offers “What is this?” and “Remove”.
- Choose the correct kind: the card becomes Ready and the paper is in the return.
- Choose a wrong kind: the card shows the reader’s reason and nothing is stored.
- Remove an unknown card: it disappears; the session is unchanged.
- A Ready card has no Remove button.
- Save before/after screenshots in `status/audit-ui/shots/uiux2-*`.

## Hand-off

Write `status/tasks/UIUX-2-status.md` with the worker, reviewer id, tests,
screenshots and risks. Report to `t1`. You may commit this batch after the
orchestrator review and manual check pass; exclude `AGENTS.md` and
`opencode.json`; no push.
