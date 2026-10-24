# Oracle patches (local-only, outside git)

The itr-wala oracle lives at `C:\AI\learning\itr-wala\skills\itr-wala\scripts\tax_engine.py` and is **not** part
of this repo. Every local patch must be recorded here with its hash and the golden cases it generated; the
founder reviews the generated values before the golden snapshot is frozen.

## 2026-10-23 — Task 15B1 (80DD/U/DDB/EE/EEA/EEB/GGC/GGA)

- Oracle version: 1.3.0 (unchanged; no engine_version bump needed for additive keys).
- SHA-256 after patch: `0C223685B1595A38CF83E1C39477FC7DA8052775A50438C07D8F23BE1CA11F34`
- Patch:
  - `allowed_deductions`: add old-regime keys
    `80dd`/`80u` (cap 125000), `80ddb` (cap 100000), `80ee` (50000), `80eea`/`80eeb` (150000),
    `80ggc`/`80gga` (uncapped), with over-cap warnings `Rs <value>` / `Rs <cap>`.
  - New-regime skipped list and names: add the eight keys in the engine's order.
- Generated golden cases: `old_80dd_cap`, `old_80u_cap`, `old_80ddb_cap`, `old_80ee_cap`,
  `old_80eea_cap`, `old_80eeb_cap`, `old_80ggc_uncapped`, `old_80gga_uncapped`,
  `all_new_va_deductions` (65 total cases). Existing cases changed only if the oracle changes their output;
  the regeneration diff must be reviewed for anything beyond `engine_version`/new cases.
- **Founder golden review pending before freeze.** The tier derivation (80DD/U severity; 80DDB patient
  seniority) is user-confirmed in the form/rules; the oracle caps at the statutory maximum.

## 2026-10-23 — golden freeze (founder delegation)

The founder delegated the golden sign-off ("you told me you have validated the real values... you still need my action?"). Mechanical validation: oracle replay 9/9 new cases, schema/validation-rule cross-check, reviewer replay; the official source register is `Docs/ITRBridge-deduction-rules-sources.md`. The 65 cases in `test/golden/cases.json` are frozen; any future movement requires a new review.

## 2026-10-24 — Task 19B audit reopen note

The statutory audit (`Docs/ITRBridge-rules-audit.md`) found that the frozen case `new_rebate_special_note` is
legally wrong: new-regime 87A excludes special-rate income under the Finance Bill 2025 memorandum/Circular
13/2025. The 65-case freeze is a **regression baseline only**; it is not legal validation. `new_rebate_special_note`
must be regenerated after the engine fix, founder-reviewed, and re-frozen (D38). No other frozen case was
identified as legally wrong in this audit.
