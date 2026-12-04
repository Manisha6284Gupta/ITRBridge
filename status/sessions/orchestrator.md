# Orchestrator session

Date: 2026-12-03

## Role and restart rule

- I am the team lead/orchestrator. I delegate approved work, wait for the
  worker's report, and review once at the end. I do not watch screens or poll
  workers while they run.
- This file is my own restart state. The PM maintains
  `status/pm-checkpoint.md`; I do not maintain the PM's state.
- Read `AGENTS.md` and this file after compaction. No worker is running.

## Current state

- FACTS commits: `dbdc465` (FACTS-1), `190bdb1` (FACTS-3) and `7b950fc`
  (FACTS-4). No push.
- NPS-1 is accepted. Product commit:
  `bc1bc83b5df800f681457cf32e571b590dcaf577`
  (`fix(salary): allow employer NPS when ITR-1 hides employer type`). It has
  only the two approved product files and three test files. No push.
- NPS-1 root cause: ITR-1 hides `natureOfEmployment`; a missing nature was
  treated as neither government nor private and caused the false mixed-employer
  refusal. The answers mapping also turned unknown into `false`, hiding the
  engine warning.
- NPS-1 fix: the mixed message needs a known CGOV/SGOV row and a known
  non-CGOV/SGOV row. Any missing nature leaves
  `manual.employerNpsGovernment` undefined, so the old-regime engine keeps its
  10% fallback and loud unknown-category warning.
- NPS-1 checks: worker failing-first run had 3 expected failures; targeted
  tests 78/78; `npx tsc --noEmit` passed; full suite 2020 passed and 1 skipped
  (166 files passed, 1 skipped). The orchestrator independently reran the type
  check and full suite with the same result. No mismatch.
- Read-only reviewer: `ses_dc594e44bffeQonuykcAvhOH2H`; no defects found.
  Worker session `ses_dc59dccc6ffe6XoglFLcyiCqzB` and terminal `t31` are closed.
- No manual browser check was run. The new UI regression covers the exact
  ITR-1 salary NPS Continue path. No P1.1/P1.2 rerun.
- P1.1 is filed and accepted: ITR-1, New regime, employer NPS `50,000`. Its
  UI-downloaded JSON is `status/audit-e2e/P1.1/ITR-1-AY2026-27.json` with
  SHA-256 `d8842ff59950ffab233fb93eab2c78ac9506570e317781b5791f1b2b023df246`.
- P1.2's pre-fix run filed ITR-1 in the New regime. Its original JSON is
  `status/audit-e2e/P1.2/ITR-1-AY2026-27.json`; the preserved copy is
  `ITR-1-AY2026-27-pre-fix.json`. Both have SHA-256
  `adba6a3e9a5ff73194e0f828b821b51501b294db4af4ec2df404438c163842b4`.
- P1.2-FIX-1 is accepted. Commit
  `da2f633c974cce18fc5a578776779b5c33c358fd` has only 15 product/test files.
  It covers the zero-row check, single rupee symbol, ITR-1 pensioner employer
  category, regime-lock placement/accessibility and Facts pension copy. Full
  suite: 2041 passed + 1 pre-existing skip; tsc clean. Reviewer
  `ses_dc45e4662ffe36LSPR7gXB4ATR` found 3 in-scope issues, all fixed. Worker
  `ses_dc498259affebcLiUPn9Uxy538` and terminal `t37` are closed. No push.
- P1.2-03 is Astro's development toolbar, not a product defect. The post-fix
  rerun used `npm run build` + `npm run preview`; no toolbar or 390px overflow
  appeared. D55 screenshots still show the old Salary label and need refreshing
  later.
- P1.2 post-fix is filed and accepted: ITR-1, New regime, zero issues.
  Report `status/audit-e2e/P1.2/post-fix-report.md`; actual UI download
  `status/audit-e2e/P1.2/ITR-1-AY2026-27-post-fix.json` with SHA-256
  `dea33064fe05d644fef3e8b758f88add62a5220e05c238d2778af7a033323826` and
  `EmployerCategory: "PE"`. Sixteen shots are in `shots/post-fix/`. Wave 1 is
  complete and accepted.
- Wave 2 started with P1.3 Old on the production preview. The test-only clock
  was proved at 2026-07-15 before app load and survived reload. The run then
  blocked at Your tax -> Continue with a blank page and
  `FormTotalsError: Ledger: Rentdetails.IncomeOfHP is not a rupee amount
  (-200000)`. Resume reproduced it. ITR-1 was announced but never finalised.
  Old-selectable and no-234F checks were not reached; no JSON was downloaded.
  Report `status/audit-e2e/P1.3/old-timely-report.md`; four screenshots are in
  `status/audit-e2e/P1.3/shots/old-timely/`. Worker session
  `ses_dc3d9631effeJfDKr0OW9b7aFr`, terminal `t3c`, and preview `t3b` are
  closed. P1.3 New, P1.4 Old and P1.4 New were not started. PM validation is
  complete in `status/audit-e2e/P1.3/validation.md`: P1.3-01 is a valid blocker
  because `src/ui/session/chapters/read.ts` rejects the schema-valid negative
  `Rentdetails.IncomeOfHP` written for Old. P1.3-02 is not a separate defect on
  the pre-choice New screen; self-occupied interest is not deductible in New.
  A narrow signed-ledger-reader repair is proposed, not approved. No product
  change, fix, commit or push.
- P1.2-03 is Astro's development toolbar, not a product defect; Wave 2 used
  `npm run build` + `npm run preview`, and no Astro toolbar appeared.
- Every profile must keep the actual UI-downloaded ITR JSON with its report and
  screenshots, with the exact path and SHA-256 in the report. Never replace it
  with a hand-built or edited JSON. A post-fix P1.2 run uses
  `ITR-1-AY2026-27-post-fix.json`. See `status/audit-e2e/artifacts.md`.
- Status checkpoint commits: `656f64c` and `c24b94e`. The PM received the
  final NPS-1 acceptance report.

## Follow-up for the founder

- Pre-existing and outside NPS-1: an imported/seeded Form 16 carrying both a
  government and a private nature on ITR-1 can point the mixed message at the
  hidden `natureOfEmployment` field. Not fixed.

## Next step

- 2026-12-04 (Wave 2 restart, fresh orchestrator): P1.3-FIX-1 final review is
  **ACCEPTED**. Evidence checked once against the brief and the actual diff:
  commit `849dd0a` touches only `src/ui/session/chapters/read.ts` +
  `house.ts` and three test files; only `IncomeOfHP` and
  `TotalIncomeChargeableUnHP` (behind the `> 1` property gate) read signed;
  default readers untouched; no clamping; `assertMoney(..., allowNegative)`
  keeps the safe-integer check. Orchestrator independently reran
  `npx tsc --noEmit` (clean) and the full suite (2054 passed, 1 skipped) —
  matches the worker's report. Reviewer `ses_dc39d3368ffeT3cbFy5ut7024m`
  PASS, records corrected and re-reviewed. The earlier "in progress" note
  above was stale; worker session and terminal are closed.
- Next: production build + preview at `849dd0a`, then delegate the P1.3 Old
  timely post-fix rerun to one fresh interactive audit worker on
  `deploy/glm-5.3-flash` (Herdr terminal, isolated Playwright context,
  test-only clock pinned 2026-07-15, UI-only, no papers, no product edits).
  Worker must first prove Old is selectable and no 234F fee at the pinned
  date; stop and report if that needs a product change. Expected artifacts:
  `status/audit-e2e/P1.3/ITR-1-AY2026-27-old-post-fix.json` (actual UI
  download, never hand-built) and
  `status/audit-e2e/P1.3/old-timely-post-fix-report.md` with path + SHA-256.
  Old blocked evidence stays untouched. Worker must not fix, commit or push.
  Wait for the worker's report; do not poll.
- 2026-12-04 (same session): P1.3 Old timely post-fix rerun is **ACCEPTED**.
  - Preview ran at `849dd0a` via `npm run build` + `npm run preview`
    (terminal `t3q`). Note: the preview server listens on IPv6 only, so the
    brief's `127.0.0.1:4322` refused; the worker used the same preview server
    via `localhost:4322`. Recorded in the report.
  - Worker: fresh session `ses_dc03116b8ffeK6oC4kY4CBUwUe`, terminal `t3s`,
    model `deploy/glm-5.3-flash` set at creation via the API script
    (`status/tasks/scratch/create-p1.3-old-rerun-worker.cjs`); brief
    `status/tasks/P1.3-OLD-RERUN.md`. One review of report + evidence:
    SHA-256 of the saved JSON re-hashed on disk — matches the reported
    `ca3a7f0cad4d6b898ab58dfc076787b86724236ecb0d3e75481c3a2725212ccb`
    (5982 bytes); the JSON itself re-read: `FormName ITR-1`, AY 2026,
    `OptOutNewTaxRegime "Y"`, `IncomeOfHP -200000`,
    `TotalIncomeChargeableUnHP -200000`, `IntOnBorwCap 200000`,
    `TotalIncome 1097500`, `LateFilingFee234F 0`, `ReturnFileSec 11`,
    `ItrFilingDueDate 2026-07-31`, `BalTaxPayable 160760` — all match the
    report. Gate passed (Old selectable, no 234F) with no product change;
    the pre-fix `FormTotalsError` did not recur; old blocked evidence
    untouched; `git status` shows no `src/` or `test/` changes. 13
    screenshots in `shots/old-timely-post-fix/`.
  - Verdict: **filed**, ITR-1, Old regime, 0 blockers/majors; 3 notes for the
    PM: P1.3-06 (regime copy could acknowledge cheaper-is-not-always-chosen),
    P1.3-07 ("New regime:" prefixed warnings on an Old filing read as
    comparison notes but can confuse), P1.3-08 (empty TDS blocks Continue
    until 0 is typed — unchanged, re-recorded).
  - Worker terminal `t3s` and preview `t3q` are closed. No commit, no push.
  - Wave 2 P1.3 Old is complete. P1.3 New, P1.4 and Wave 3 were not started,
    per scope. Final report sent to the PM (t1).
- 2026-12-04 (same session): P1.3 New timely post-fix run is **ACCEPTED**
  (founder-approved via PM). Same pattern as the Old run:
  - Preview `npm run preview` at `849dd0a` (HEAD verified) on `localhost:4322`
    (terminal `t3t`, IPv6-only note passed to the worker).
  - Worker: fresh session `ses_dc01ac149ffe0b4DnqFG0FcNjx`, terminal `t3v`,
    model `deploy/glm-5.3-flash` set at creation; brief
    `status/tasks/P1.3-NEW-RERUN.md`. One review of report + evidence:
    SHA-256 re-hashed on disk matches
    `cceef258569779eb32db33355d584e90577ca0879e658d1e5b44fcdaaba7a25b`
    (5849 bytes); the JSON re-read: `FormName ITR-1`, AY 2026,
    `OptOutNewTaxRegime "N"`, `IncomeOfHP 0`, `IntOnBorwCap 0`,
    `TotalInterestUs24B 200000` (interest recorded as paid, not deducted),
    `TotalIncome 1431000`, `LateFilingFee234F 0`, `ReturnFileSec 11`,
    `BalTaxPayable 107346` — all match the report. New confirmed selected,
    no 234F, clock held; 11 screenshots in `shots/new-timely-post-fix/`;
    Old P1.3 evidence untouched; no `src/` or `test/` changes.
  - Verdict: **filed**, ITR-1, New regime, 0 blockers/majors; 1 minor for the
    PM: P1.3-09 — the regime compare table displays 94,654/12,692 where the
    JSON has 94,650/12,696 (offsetting ₹4 display rounding; totals identical
    ₹1,07,346).
  - Worker terminal `t3v` and preview `t3t` are closed. No commit, no push.
  - Final report sent to the PM (t1). P1.4 and any further run not started,
    per scope.
- 2026-12-04 (same session): P1.4 Old timely run is **ACCEPTED**
  (founder-approved via PM). Same pattern:
  - Preview at `849dd0a` on `localhost:4322` (terminal `t3w`).
  - Worker: fresh session `ses_dc009484cffezVjUnaCtOgPVpA`, terminal `t3x`,
    model `deploy/glm-5.3-flash` set at creation; brief
    `status/tasks/P1.4-OLD-RUN.md`. One review of report + evidence:
    SHA-256 re-hashed on disk matches
    `ee6e5974e54756f5894c8508445ba69041624e434d3b848e4f8a6c44dacb19f7`
    (6242 bytes); JSON re-read: `FormName ITR-1`, AY 2026,
    `OptOutNewTaxRegime "Y"`, `LateFilingFee234F 0`, `ReturnFileSec 11`,
    `ItrFilingDueDate 2026-07-31`, `GrossTotIncome 1544500`,
    `TotalIncome 1360500`, `BalTaxPayable 250246`,
    `EligbleExmpAllwncUs13A 210000` (HRA once),
    `Section80G 2000` with `DoneeWithPanName "Help Trust"` /
    `DoneePAN "ABCDE1234F"` (80G row saved). Clock held; Old selectable, no
    234F; console 0 errors; 10 screenshots in
    `status/audit-e2e/P1.4/shots/old-timely/`; no `src/`/`test/` changes.
  - Mistake probe: rent 4,00,000 with HRA 3,60,000 is NOT refused — the app
    caps silently (exempt 3,10,000 rent limit) and Continue proceeds; the cap
    itself is correct, the loud message is missing. Corrected to 3,00,000.
  - Verdict: **filed**, ITR-1, Old regime, 0 blockers/majors; 3 minors for
    the PM: P1.4-01 (no loud refusal/warning when rent paid > HRA received —
    silent cap, cap value correct), P1.4-02 (stale live HRA line while
    retyping until Continue + reopen), P1.4-03 (one tab tap covered by page
    chrome at 390×844 until scrolled).
  - Worker terminal `t3x` and preview `t3w` are closed. No commit, no push.
  - Final report sent to the PM (t1). P1.4 New and any further run not
    started, per scope.
- 2026-12-04 (same session): P1.4 New timely run is **ACCEPTED** (final Wave
  2 run, founder-approved via PM). Same pattern:
  - Preview at `849dd0a` on `localhost:4322` (terminal `t3y`).
  - Worker: fresh session `ses_dbff61c94ffebImCpi1M7ul0h0`, terminal `t3z`,
    model `deploy/glm-5.3-flash` set at creation; brief
    `status/tasks/P1.4-NEW-RUN.md`. One review of report + evidence:
    SHA-256 re-hashed on disk matches
    `eb1a912a9fbff2a1a02d7b2c6b3bf5fe4319046dc5940803c2554dcad7e17d81`
    (4443 bytes); JSON re-read: `FormName ITR-1`, AY 2026,
    `OptOutNewTaxRegime "N"`, `LateFilingFee234F 0`, `ReturnFileSec 11`,
    `GrossSalary`/`NetSalary` flat 1800000 with **no 10(13A) allowance object
    anywhere** (HRA not counted; std. deduction only, `DeductionUs16 75000`),
    80C/80D/80G/80TTA all 0 in both Chapter VI-A objects,
    `TotalChapVIADeductions 0`, interest counted once (`IncomeOthSrc 7000`,
    one "SAV" row, `GrossTotIncome 1732000`), `TotalIncome 1732000`,
    `BalTaxPayable 166026` — all match the report. New selected and saved,
    no 234F, clock held; console 0 errors; 15 screenshots in
    `status/audit-e2e/P1.4/shots/new-timely/`; Old P1.4 evidence untouched;
    no `src/`/`test/` changes.
  - Mistake probe (New side): rent 4,00,000 with HRA received 3,60,000 is
    silently accepted — no message anywhere (inline/Summary/Fix these) and
    Continue not blocked. Same root behaviour as the Old run's P1.4-01, now
    recorded for New as P1.4N-01 (major). Corrected to 3,00,000; passed.
  - Verdict: **filed**, ITR-1, New regime, 0 blockers; 2 issues for the PM:
    P1.4N-01 (major — rent above HRA received silently accepted under New,
    no message and no Continue block) and P1.4N-02 (minor — the regime step
    never shows the filing/due date it is using; the date appears only in
    the JSON).
  - Worker terminal `t3z` and preview `t3y` are closed. No commit, no push.
  - Final report sent to the PM (t1). Wave 2 is complete: P1.3-FIX-1
    accepted; P1.3 Old, P1.3 New, P1.4 Old and P1.4 New all filed and
    accepted. Wave 3 and any further run not started, per scope.