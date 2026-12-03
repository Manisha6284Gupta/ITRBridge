# Worker brief C — business, deductions, taxes paid and regime (U001 area C)

You are worker-C in a read-only audit of the ITRBridge repo at
`C:\Users\Manisha\OneDrive\Desktop\ITRBridge\ITRBridge`.

## Read first

1. `AGENTS.md` (repo rules — they still apply).
2. `status/tasks/U001.md` (the full audit contract and evidence format).
3. `Docs/ITRBridge-architecture.md` sections 5 and 6.
4. This brief.

## Your area

Pages: business, savings (deductions), paid (TDS/TCS/advance/self-assessment),
regimeCompare, taxes.

Schemas: `ScheduleBP`, `PARTA_PL`, `PARTA_BS`, `PARTA_OI`,
`PersumptiveInc44AD`, `ScheduleVIA`, `Schedule80GGA`, `TDSonSalaries`,
`TDSonOthThanSals`, `ScheduleTDS1/2`, `ScheduleTCS`, `ScheduleIT`,
`TaxPayments`, `PartB_TTI`, `PartB_TI`, `TaxComputation`, `ScheduleTR`, 10-IEA,
234 interest, 87A in the four `data/cbdt/ITR-*_2026_Main_*.json` files.

Check: every Chapter VI-A item (80C, 80D, 80G, 80E, 80DD, 80U, 80GGC, 80GGA,
80EE/EEA/EEB, 80TTA/TTB, 80CCD), TDS/TCS rows (TAN, section, year), advance and
self-assessment challans, regime choice, business name/nature code. Check
form-specific caps, detail schedules, units (paise vs rupees) and conditional
requirements. Verify that the regime chosen on `regimeCompare` is the regime
actually written; check the 10-IEA answer per form (ITR-1/2
`OptOutNewTaxRegime`, ITR-4 `Form10IEAEarlierAYOldRegime`, ITR-3 optional IEA
fields).

Likely files: `data/ui/sections/business.en.json`, `savings.en.json`,
`paid.en.json`, `data/ui/business-natures.en.json`;
`src/ui/session/answers.ts`; `src/ui/scenes/regimeCompare/`;
`src/sections/businessBooks/`, `businessPresumptive/`, `deductions/`,
`tdsTcs/`, `taxes/`; `src/core/deductions.ts`, `today.ts`;
`src/modules/engine/interest.ts`, `constants.ts`; `test/sections/*`. Follow the
real imports; this list is a hint, not the truth.

## Rules

- Read-only audit. You may write only `status/audit-ui/C-deductions-taxes.md`.
- Do not edit source, tests, data, config or workflow files. Do not commit,
  push, reset, restore, clean or stash. Do not start a dev server.
- Every claim cites `file:line` in the repo. Never write a schema path from
  memory: prove it with a node command against the real schema and include the
  command and its output in the findings file.
- Run at least one representative validation for your area (an existing vitest
  or node check that exercises a deduction/tax writer against a real form) and
  report the command and result.
- Do not report style, taste or vague worries. Every finding needs a concrete
  case where the return goes wrong and the smallest fix that works.
- A documented cut in `Docs/ITRBridge-deferred.md` is not a new bug. List it in
  a separate "Known cuts" section with its D number.
- Page-by-page table first: every field the page asks, then the findings.

## Findings file format

`status/audit-ui/C-deductions-taxes.md`:

1. `# C — Business, deductions, taxes paid and regime`
2. One-line scope and files read.
3. `## Field table` — columns: page, UI key/label, UI spec file:line, saved
   answer key and `answers.ts:line`, mapping `file:line`, writer `file:line`,
   ITR JSON path(s) and form(s), requirement (required / conditional + the
   condition / optional / not applicable), current behaviour, status, severity.
4. `## Findings` — each finding with the exact evidence list from U001
   ("Required evidence for every finding"), including the concrete failing case
   and smallest fix.
5. `## Known cuts` — D numbers only, no duplicates of findings.
6. `## Tests and schema checks run` — command and result.
7. `## Reviewer pass` — what the read-only reviewer found and what you fixed.
8. `## Not checked` — anything skipped, with the reason.

Status values: compliant / missing / wrong path / wrong unit / wrong format /
asked-not-written / written-not-asked / not applicable / known cut.
Severity: blocking / high / medium / low. Rank findings, worst first, at most 20.

## Second review

Before reporting, spawn your own read-only reviewer subagent with the opencode
task/agent tool. Give it this brief, your findings file, and the cited source
files. Tell it: read-only, verify every finding against the cited lines and the
real schemas, flag false positives, missing evidence, wrong schema paths,
duplicates and inflated severity. Fix every finding it raises, re-run the
checks, then record the pass in the file. Do not let the subagent edit source.

## Report back

When the file is finished and the reviewer pass is recorded, run:

`hc send t11 "C done: N findings (X blocking, Y high). File status/audit-ui/C-deductions-taxes.md. Reviewer pass done. Top: one short line."`

Keep it under 12 lines. Then stop and wait. Do not start another area.
