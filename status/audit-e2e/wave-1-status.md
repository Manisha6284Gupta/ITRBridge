# E2E wave 1 status — P1.1 and P1.2

Date: 2026-12-02. The clean P1.1 rerun is complete. P1.2 is paused until the
founder chooses New or Old. Wave 2 has not started.

## Result

- **P1.1 — filed ITR-1 in the New regime, with one blocker.** The Salary choice
  now works. The manual path refused the card's employer NPS of `50,000`, so the
  worker set NPS to `0` to finish and recorded the deviation. Six issues are in
  `P1.1/report.md`.
- **P1.2 — paused.** Its earlier run remains contaminated and no verdict from it
  is accepted. The founder must choose the regime before the clean rerun.

## Workers

| Profile | Session | Terminal | Model | Started | Report | Closed | Verdict | Issues |
|---|---|---|---|---|---|---|---|---|
| P1.1 | `ses_dc8c2abf3ffe9ESkUEIeDjOglt` | `t30` / `e2e-p1.1` | `deploy/glm-5.3-flash` | 20:24 | 20:39 | yes | filed with blocker | 6 |
| P1.2 | not started | — | — | — | — | — | paused | — |

The P1.1 worker used the isolated `e2e-p1.1-salary` browser context and was the
only audit worker. Its terminal and session are closed. P1.2 was not started.

## P1.1 issues

| ID | Category | Severity | Summary | Evidence |
|---|---|---|---|---|
| P1.1-01 | F | blocker | The typing path refuses any non-zero employer NPS. The card's `50,000` could not be filed; the worker used `0` to finish. | `P1.1/shots/02-salary-nps-block.png` |
| P1.1-02 | X | major | The NPS refusal says “use the papers path” or “one employer”, although there is one private employer and no on-screen fix. | `P1.1/shots/02-salary-nps-block.png` |
| P1.1-03 | U | minor | Bank heading says required while its toggle says optional. | report step 3 |
| P1.1-04 | X | minor | 80TTA is accepted at entry in the New regime without saying it will not count. | report step 10 |
| P1.1-05 | U | minor | The open mobile steps drawer intercepts taps behind it and has no close control. | report steps 13–15 |
| P1.1-06 | X | minor | Overview calls the `₹5,000` late fee “Estimated Total Tax”; tax after rebate is `₹0`. | `P1.1/shots/05-summary-390-computation-end.png` |

The old P1.1 blocker — Salary locked by the facts answer — is fixed by FACTS-1
and did not appear in this run.

## P1.2 status

- The old-regime refusal is correct for a late AY 2026-27 return under
  s.115BAC(6). The app must not be changed for that.
- The earlier P1.2 report, totals and screenshots are contaminated and are not
  accepted. Its suspected post-download reset still needs a clean run.
- The founder must choose **New or Old** for P1.2 before it is run.

## Evidence

- P1.1: `P1.1/report.md`, `P1.1/ITR-1-AY2026-27.json` and nine shots in
  `P1.1/shots/`.
- P1.2: old evidence is kept for reference but is not accepted.

## Not checked

- P1.1: papers path, answers export, government-utility import, and employer NPS
  beyond the typing path.
- P1.2: everything needs a clean run after the regime choice.
- Wave 2 and later profiles.
