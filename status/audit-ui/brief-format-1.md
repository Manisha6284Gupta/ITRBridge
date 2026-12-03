# Brief — Format-1 (U002, identity, IDs, dates, bank, contact, address)

You are a read-only audit worker. Read first: `AGENTS.md`, `status/tasks/U002.md`, `status/audit-ui/REPORT.md` (the U001 findings, for dedupe), and this brief.

## Task

Audit every filing field in your scope for its expected format and its current validation. Report where the app accepts a value the schema rejects, rejects a value the schema allows, or gives no useful error.

## Your scope

- **start**: the door choices and the form picker. Record any field with a format; if there is none, say so in one line.
- **resume**: resume rows and any editable field.
- **facts**: the seven stops (`facts.en.json`), their yes/no/unsure values, and the business/professional/house/shares/carried-loss facts. These are choices, so check the enum and visibility, not a regex.
- **details**: PAN, first/middle/last name, DOB (not after 2026-03-31), email, mobile, residence number, locality/area, city/town/district, state, PIN, father's name, capacity, place, revised yes/no, original acknowledgement number (15 digits), original filing date, declaration date, bank rows (`bankName`, `accountNumber`, `accountType`, `ifsc`, `confirmAccountNumber`), refund use.
- **questions**: the automatic identity facts and any field the scene asks.
- **10-IEA**: the `tenIea` answer (Y/N/NA) and the per-form enum. (Format-2 covers the business amounts; do not duplicate `tenIea` there.)
- **return-file section**: `ReturnFileSec` is not a visible field; check which writer writes it and which schema enum applies. This is a U001 A1 duplicate if it is the same defect; list it under duplicates and only add the format detail.

Also cover: Aadhaar (if the UI asks for it; if not, say "not asked" and whether the schema requires it), state/country codes, capacity per form, bank account type per form (including CGAS), and the refund-use value.

## For every field record

- Page and UI key/label.
- Saved answer path in `answers.ts` (file:line).
- Expected format: regex, length, enum, date bounds, numeric range, unit.
- Where the expected format comes from: schema path (form), UI spec (file:line) or code (file:line).
- Current guard: file:line, or "none".
- Test: file:line, or "none".
- Status: `ok` / `missing` / `too loose` / `too strict` / `wrong message` / `wrong unit`.
- Severity: `blocking` / `high` / `medium` / `low`.
- A concrete input that passes today but should fail, or fails today but should pass.
- The smallest fix.
- If skipped, why.

Check both UI-level validation and the schema/L1/L2 validation. A field can be schema-valid but unusable (for example, a 100-digit account number), or UI-valid but schema-invalid (for example, an enum value the form rejects).

## Proof rules

- Never write a schema path from memory. Run a `node` command against the real `data/cbdt/ITR-*_2026_Main_*.json` schema and include the command and its output.
- Check every regex/enum/length/date bound with a node command. Include the command and output in your file.
- Cite the test that proves each guard, or write `none`.
- If a U001 finding already covers the same defect, label it `DUPLICATE of U001 <ID>` and only add the new format evidence. Do not count it as a new finding.
- Do not report style, taste or vague worries. Every finding needs a concrete bad input.

## Output

Write **only** `status/audit-ui/FORMAT-1.md` (plus scratch files under `status/audit-ui/scratch/` if you need them). Do not edit source, tests, data or config. Do not commit.

The file must contain:
1. A page-by-page table of every field in your scope with the columns above.
2. A summary table per page: fields checked, guarded, unguarded, wrong.
3. Findings grouped **Must fix**, **Should fix**, **Nice to have**.
4. `Verdict:` one line.
5. `Not checked:` what you skipped and why.

Keep the file plain English. The orchestrator will consolidate it into `FORMAT-MATRIX.md` and re-check every retained finding.
