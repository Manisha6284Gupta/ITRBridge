# UIUX-3 — orchestrator brief

You are the orchestrator for UIUX-3. The planner (t1) wrote the task in
`status/tasks/UIUX-3.md`. A worker is already running: **`uiux3`**, terminal
**`t1t`**, session `ses_dcfc264a3ffeMy8J6u2zG6zv67`. It has the task brief and
is implementing. Adopt it; do not start a second worker.

You are **not** the implementer. Guide the worker, review its work, run the
checks, commit, and report. Do not edit product code yourself.

## Steps

1. Read `AGENTS.md`, `status/tasks/UIUX-3.md` and this file.
2. Send `t1t` a short adoption message: continue the UIUX-3 brief, only the
   listed items, one read-only reviewer round, no commit, write
   `status/tasks/UIUX-3-status.md`, report to `t11` when done or stuck.
3. Wait for it with `hc wait t1t` and `hc read t1t`; do not poll in a loop.
4. When it reports, read its status file and review the **whole diff** against
   the brief:
   - every item is present and nothing outside the brief
   - no change to `AGENTS.md` or `opencode.json`
   - the reviewer session id is recorded and every in-scope finding was fixed
   - tests were added for the behaviour changes
5. Run `npx tsc --noEmit` and the full `npx vitest run` yourself. A failure
   goes back to `t1t` as one follow-up, not a code edit by you.
6. Do the manual pass yourself at **1440×900** and **390×844**, in **light and
   dark**:
   - Start: “Choose files” and “What you need” readable in dark; 44px targets
     on phone.
   - About you / Questions: rail readable in dark; keyboard answer moves focus
     to “Change”; corrected copy; one step counter (desktop chapter, phone
     step).
   - Details: badge contrast; no “unique key” console warning.
   - Savings: a “Yes” gate with no amount is named and blocks Continue.
   - Fix these: the warning is readable and the button does not cover it.
   - Your file: import cards stack on phone.
   - Manual review: a load failure shows a plain sentence and a Reload button,
     not a raw localhost/module message; the top bar does not say “Fix these”.
   - A filled row asks before removal.
   Save shots as `status/audit-ui/shots/uiux3-*` and keep the measured results
   in `status/audit-ui/scratch/`.
7. If the diff is out of scope or a check fails, send `t1t` one follow-up with
   the exact defect. One round only; do not add new features.
8. When everything passes, make **one single-purpose commit** with only the
   UIUX-3 files. Exclude `AGENTS.md` and `opencode.json`. **Do not push.**
9. Write `status/tasks/UIUX-3-orchestrator-status.md` with: commit hash,
   files, items, tests, manual results, screenshots, reviewer id, risks, and
   anything not checked.
10. Report to the planner with `hc send t1 "<short result with the hash>"`.
11. After acceptance, close the worker: `hc kill t1t`, then `hc rm t1t`.

## Rules

- No new worker, no second reviewer, no new finding, no plan/spec change.
- No destructive git command, no push.
- If the worker stops moving or answers “overloaded”, interrupt it and take
  over only the remaining work, or start one narrow fresh task; tell `t1`.
- Do not send a TUI slash command such as `/model` through `hc send`.
- The worker’s reviewer is the only review round. You check that it happened;
  you do not start another reviewer.
