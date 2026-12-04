# PM checkpoint

Date: 2026-12-04

## How checkpoints work

- A checkpoint is this status note for the next PM/session. The PM maintains it
  directly. It is not a git commit. Do not commit it unless the founder
  explicitly asks.
- The PM sends approved requests to the team lead and waits for the team lead's
  report. The PM does not watch terminals, poll sessions, read worker screens or
  do extra checks.
- The orchestrator delegates the whole task and waits for the worker's report.
  It reviews once after the worker finishes and steps in earlier only for a
  blocker or a founder request.

## Current state

- FACTS commits are `dbdc465` (FACTS-1), `190bdb1` (FACTS-3) and `7b950fc`
  (FACTS-4). Nothing was pushed.
- NPS-1 is accepted. Commit
  `bc1bc83b5df800f681457cf32e571b590dcaf577`
  (`fix(salary): allow employer NPS when ITR-1 hides employer type`) contains
  only the two approved product files and three test files. Worker targeted
  tests: 78/78. The worker and team lead each ran `tsc` and the full suite:
  2,020 passed and 1 skipped. Read-only reviewer
  `ses_dc594e44bffeQonuykcAvhOH2H` found no defects. The worker terminal and
  session are closed. Worker status: `status/tasks/NPS-1-status.md`.
- The fix keeps the real mixed-employer refusal: it needs a known CGOV/SGOV
  row and a known non-CGOV/SGOV row. A missing employer nature stays unknown,
  so the old-regime engine keeps its 10% fallback and loud warning. No tax-rate
  or engine change was made.
- NPS-1 follow-up, outside the fix: on ITR-1 the mixed-employer message can
  point at the hidden `natureOfEmployment` field if a seeded Form 16 carries
  both a government and a private nature. It was not fixed in NPS-1.
- P1.1 clean rerun passed: FILED, ITR-1 as expected, New regime. Employer NPS
  `50,000` was accepted and the downloaded JSON carries
  `Section80CCDEmployer: 50000`. The mistake probe also passed. Totals: gross
  `12,08,000`; deductions `50,000`; taxable `10,83,000`; tax/fee `5,000`;
  taxes paid `0`; payable `5,000`. Report, JSON and four rerun screenshots are
  in `status/audit-e2e/P1.1/`. No product code changed and no commit was made.
- P1.1-FIX-1 is accepted on the team lead's completion report. Commit
  `1486bdc` (`fix(tax): explain 80TTA and late-fee totals on P1.1`) has 14
  product/test files and was not pushed. Status:
  `status/tasks/P1.1-FIX-1-status.md`.
- The repair explains 80TTA/80TTB as old-regime-only at the field and in the
  New-regime review, while the compiled New-regime JSON keeps
  `Section80TTA: 0`. The sidebar now uses the written form's
  `paid.taxAndInterest`, matching the header, with a guarded typed error for a
  missing read-back. The tax chapter reads 234A/B/C interest separately from
  non-zero 234F and 234I fee rows on all four forms. No tax-rate, engine or
  golden change was made.
- Team lead checks: failing tests first, `npx tsc --noEmit` clean, full suite
  `2,032 passed`, `1 skipped`, `0 failed`. Read-only reviewer
  `ses_dc51ba42affe0iupJscooP7U0j` reviewed both briefs and the full diff. Two
  in-scope findings and one minor fixture gap were fixed. No audit rerun,
  P1.2 work or push was done.
- P1.1-FIX-1 follow-ups, outside this repair: unrelated working-tree changes
  exist, including `status/audit-e2e/P1.1/ITR-1-AY2026-27.json` differing from
  `HEAD`; they were not staged. The "Your savings" recap still sums raw
  claims.
- P1.2 ran under the New regime with one isolated audit worker. Worker `t36`
  reports FILED as ITR-1 with the full pension run. Report:
  `status/audit-e2e/P1.2/report.md`. The PM validated all five findings and
  wrote the technical issues and solutions in
  `status/audit-e2e/P1.2/validation.md`. The founder approved the repair scope
  and the PM sent the validated brief to the team lead: one implementation
  worker and one read-only reviewer, tests first, one product/test commit, no
  push. A founder-approved copy addendum makes the Facts option "Salary or
  pension" and makes the retired/no-source detail explicitly say no salary,
  pension, business or professional income. P1.2-FIX-1 is accepted on the
  completion report: commit `da2f633c974cce18fc5a578776779b5c33c358fd`, 15
  product/test files, not pushed. `tsc` clean; full suite `2,041 passed`,
  `1 skipped`, `0 failed`. Read-only reviewer
  `ses_dc45e4662ffe36LSPR7gXB4ATR` found three in-scope issues, all fixed and
  re-verified. The worker terminal and session are closed.
  - P1.2-01 is valid but minor, not major: zero other-income rows pass the
    section check with no tax effect. Add a positive-amount section check.
  - P1.2-02 is valid: two review copy strings add `₹` to `formatRupees`, which
    already includes it. Remove the extra symbols.
  - P1.2-03 is not a product defect: Menu/Inspect/Audit/Settings is Astro's
    development-only toolbar. Use a production preview or disable it for
    audits; no product UI change.
  - P1.2-04 is split: the card wrongly says Facts income "none" while requiring
    pension salary, so the Salary lock is correct; the product defect is that
    ITR-1 hides the existing employer-category field even though the CBDT
    schema requires it and supports pensioner codes. Show the existing field
    for ITR-1 and correct the card to Salary before rerun.
  - P1.2-05 is a valid presentation issue: the belated-return Old-regime lock
    is correct, but its reason must sit with the disabled choice and the
    equal-cost heading must not mislead in that state.
- Wave 1 is accepted and complete: P1.1, P1.2 and P1.2-FIX-1. The team lead
  reviewed and accepted the P1.2 post-fix run, and the PM gave final
  acceptance. It FILED ITR-1 under the New regime on production preview at
  commit `da2f633`, with zero issues and all eight checks passed. Report:
  `status/audit-e2e/P1.2/post-fix-report.md`; UI-downloaded JSON:
  `status/audit-e2e/P1.2/ITR-1-AY2026-27-post-fix.json`, 4,528 bytes,
  SHA-256
  `dea33064fe05d644fef3e8b758f88add62a5220e05c238d2778af7a033323826`, with
  `EmployerCategory: "PE"`. Pre-fix evidence is preserved with hash
  `adba6a3e9a5ff73194e0f828b821b51501b294db4af4ec2df404438c163842b4`.
- Two non-blocking P1.2 notes: the tax-change note did not render in the
  single-pass run, so its display was not directly observed although its unit
  test covers the template and no double rupee appeared; the report says no
  failed requests but there was one favicon 404, with no app errors or
  warnings.
- Founder artifact rule: every profile test must preserve the actual ITR JSON
  downloaded through the UI in its profile folder, with path and hash in the
  report. Never substitute a hand-built or edited JSON. The later P1.2 rerun
  must preserve the pre-fix JSON and save the post-fix download under a clear
  post-fix filename rather than silently overwriting the only pre-fix copy.
- Founder product baseline: ITRBridge targets next year's filing product.
  AY 2026-27 CBDT schemas and rules are the working baseline until next May's
  approved rules are available. The current-date Old-regime lock is correct
  for a late baseline return, but it is not the normal timely target-year
  path. Do not treat that refusal as the intended Old-regime filing test.
- `AGENTS.md` contains the PM validation duty plus the PM and orchestrator
  waiting rules.
- Checkpoint commits `656f64c` and `c24b94e` were created by mistake after the
  PM misunderstood the founder's checkpoint instruction. They are local only.
  Do not repeat them or rewrite them without the founder's approval.

## Next

- P1.1 and its three approved display/explanation fixes are complete. The
  repair report is accepted; no audit rerun was part of that acceptance.
- Wave 2 is complete. P1.3-FIX-1 is finally accepted on the team lead's
  report: commit `849dd0a`, `tsc` clean, full suite `2,054 passed`,
  `1 skipped`, reviewer `ses_dc39d3368ffeT3cbFy5ut7024m` PASS. All four
  filings ran on production preview at `849dd0a` with the test-only clock
  pinned to `2026-07-15`, isolated browser contexts, UI-only entry and no
  papers. All are FILED and accepted:
  - P1.3 Old: `status/audit-e2e/P1.3/ITR-1-AY2026-27-old-post-fix.json`,
    SHA-256
    `ca3a7f0cad4d6b898ab58dfc076787b86724236ecb0d3e75481c3a2725212ccb`;
    report `old-timely-post-fix-report.md`.
  - P1.3 New: `status/audit-e2e/P1.3/ITR-1-AY2026-27-new-post-fix.json`,
    SHA-256
    `cceef258569779eb32db33355d584e90577ca0879e658d1e5b44fcdaaba7a25b`;
    report `new-timely-post-fix-report.md`.
  - P1.4 Old: `status/audit-e2e/P1.4/ITR-1-AY2026-27-old.json`, SHA-256
    `ee6e5974e54756f5894c8508445ba69041624e434d3b848e4f8a6c44dacb19f7`;
    report `old-timely-report.md`.
  - P1.4 New: `status/audit-e2e/P1.4/ITR-1-AY2026-27-new.json`, SHA-256
    `eb1a912a9fbff2a1a02d7b2c6b3bf5fe4319046dc5940803c2554dcad7e17d81`;
    report `new-timely-report.md`.
- Wave 2 findings awaiting PM validation before any repair: P1.3-06/07/08
  notes; P1.3-09 minor display rounding; P1.4-01/02/03 minors; P1.4N-01
  major (rent above HRA received silently accepted under New, same root
  behaviour as Old-run P1.4-01) and P1.4N-02 minor (regime step does not
  show its filing/due date). No product fix is approved by these reports.
- Wave 3 has not started. No product code changed in Wave 2 and no push.
- Preserve the P1.2 post-fix JSON for later use. The worker and preview are
  closed.
- D55 screenshots still show the old Salary label and need refreshing later.
- No push.
