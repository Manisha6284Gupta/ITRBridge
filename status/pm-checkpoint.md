# PM checkpoint

Date: 2026-12-03

- FACTS commits are `dbdc465` (FACTS-1), `190bdb1` (FACTS-3) and `7b950fc`
  (FACTS-4). Nothing was pushed.
- NPS-1 is delegated to one fresh implementation worker on
  `deploy/glm-5.3-flash` and one read-only reviewer. The team lead is waiting
  for the worker report. No fix, test result, reviewer result or NPS-1 commit is
  claimed yet.
- P1.1 filed ITR-1 under the New regime only after the employer-NPS blocker
  forced NPS to `0`. It is not a clean pass.
- P1.2 is paused until the founder chooses the New or Old regime.
- `AGENTS.md` now contains the PM rule and the orchestrator waiting rule. The
  orchestrator delegates and waits instead of watching or polling workers.
- The PM is waiting for the team lead's report. The PM is not polling sessions,
  reading worker screens, or doing extra checks.
- The approved status checkpoint is commit `656f64c`
  (`chore: save audit status checkpoint`). This PM checkpoint is committed
  separately.