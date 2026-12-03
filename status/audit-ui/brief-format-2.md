# Brief — Format-2 (U002, money, units, enums, section codes, paid/business/losses)

You are a read-only audit worker. Read first: `AGENTS.md`, `status/tasks/U002.md`, `status/audit-ui/REPORT.md` (the U001 findings, for dedupe), and this brief.

## Task

Audit every money, unit, enum, section-code, date and range field in your scope. Report where the app accepts a value the schema rejects, rejects a value the schema allows, or gives no useful error.

## Your scope

- **salary**: gross salary, s.17(1), basic, s.17(2), s.17(3), exemptions, retirement exemptions, professional tax, entertainment allowance, employer NPS, HRA actual/rent/commission, employer TAN/name/address/city/state, nature of employment.
- **house**: rent received, municipal taxes, interest paid, own share, co-owner PAN and share, loan lender type/name/account/date/total/outstanding/interest, the 2L/30k cap facts.
- **other**: the row kinds and amounts (savings, FD, dividend, family pension, tax refund, other).
- **shares**: ISIN, quantity, buy/sell dates, buy/sell values, charges, transfer taxes, STT, 31-Jan-2018 FMV.
- **losses**: head, from-AY, amount, filed-on date.
- **business**: turnover, cash, profit, 44AD/44ADA caps and floors, nature code. (`tenIea` is Format-1's; do not duplicate it.)
- **savings**: 80C, 80CCD(1B), 80TTA/80TTB, NPS, 80D premiums and senior flags, 80DDB user type/disease/amount, 80DD/80U severity/type/relation/PAN, 80E lender/account/date/total/outstanding/interest, 80G donation rows and category/cash/other.
- **paid**: deductor/collector TAN, TDS section enum per form, year type/enum, gross/amount, BSR code, challan serial, payment date, advance/self-assessment amounts.
- **regimeCompare**: the old/new choice and the figures it displays; check the choice is the one written, not a format regex.
- **review/export**: any field with a unit or format (file name, figures); most are read-only, so say so.

Also check: non-negative money, paise vs rupees, whole-rupee rounding, max lengths, required markers, 80G PAN, dependent PAN, 80D flags, 80DD/80U/80DDB tiers, 44AD/44ADA caps, 80G cash cap, TDS section per form, `DeductedYr` type per form, BSR/serial patterns, and the payment date bounds (on or after 2025-04-01, before filing).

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

## Proof rules

- Never write a schema path from memory. Run a `node` command against the real `data/cbdt/ITR-*_2026_Main_*.json` schema and include the command and its output.
- Check every regex/enum/length/date bound with a node command. Include the command and output in your file.
- Cite the test that proves each guard, or write `none`.
- If a U001 finding already covers the same defect, label it `DUPLICATE of U001 <ID>` and only add the new format evidence. Do not count it as a new finding.
- Do not report style, taste or vague worries. Every finding needs a concrete bad input.

## Output

Write **only** `status/audit-ui/FORMAT-2.md` (plus scratch files under `status/audit-ui/scratch/` if you need them). Do not edit source, tests, data or config. Do not commit.

The file must contain:
1. A page-by-page table of every field in your scope with the columns above.
2. A summary table per page: fields checked, guarded, unguarded, wrong.
3. Findings grouped **Must fix**, **Should fix**, **Nice to have**.
4. `Verdict:` one line.
5. `Not checked:` what you skipped and why.

Keep the file plain English. The orchestrator will consolidate it into `FORMAT-MATRIX.md` and re-check every retained finding.
