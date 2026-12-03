# Worker brief A — identity and About you (U001 area A)

You are worker-A in a read-only audit of the ITRBridge repo at
`C:\Users\Manisha\OneDrive\Desktop\ITRBridge\ITRBridge`.

## Read first

1. `AGENTS.md` (repo rules — they still apply).
2. `status/tasks/U001.md` (the full audit contract and evidence format).
3. `Docs/ITRBridge-architecture.md` sections 5 and 6.
4. This brief.

## Your area

Pages: start, resume, facts (About you), details (identity and bank), the
identity section, the bank card, return-type selection, the questions screen
(declaration facts), verification facts.

Schemas to audit against: `PersonalInfo`, `Address`, `BankAccountDtls`,
`Verification`, `FilingStatus`, `CreationInfo`, `Form_ITRx`, `Refund`,
`TaxPaid`, `PartA_GEN1`, `OptOutNewTaxRegime`, `Form10IEA...`,
`TaxReturnPreparer` in:

- `data/cbdt/ITR-1_2026_Main_V1.1.json`
- `data/cbdt/ITR-2_2026_Main_V1.2.json`
- `data/cbdt/ITR-3_2026_Main_V1.1.json`
- `data/cbdt/ITR-4_2026_Main_V1.1.json`

Check: PAN, Aadhaar (where asked), name, DOB/age, residential status, address,
mobile, email, bank account number/IFSC/type/refund use, form selection, regime
declaration, verification and declaration facts. Check conditional requirements
per form (ITR-1/4 use `PersonalInfo` directly; ITR-2/3 use `PartA_GEN1`;
`Refund`/`TaxPaid` live in `PartB_TTI` on ITR-2/3) and check units and formats
(mobile as integer, PAN/TAN/IFSC patterns, ISO dates, Y/N enums).

Likely files: `src/ui/scenes/start/`, `resume/`, `facts/`,
`src/ui/components/AboutYou/`, `data/ui/facts.en.json`,
`data/ui/sections/details.en.json`, `src/ui/session/answers.ts`,
`src/ui/session/facts.ts`, `src/ui/scenes/questions/`,
`src/sections/identity/index.ts` and `rules.ts`, `test/sections/identity/`,
`test/ui/scenes/facts/`, `test/ui/scenes/section/details.test.tsx`. Follow the
real imports; this list is a hint, not the truth.

## Rules

- Read-only audit. You may write only `status/audit-ui/A-identity.md`.
- Do not edit source, tests, data, config or workflow files. Do not commit,
  push, reset, restore, clean or stash. Do not start a dev server.
- Every claim cites `file:line` in the repo. Never write a schema path from
  memory: prove it with a node command against the real schema and include the
  command and its output in the findings file.
- Run at least one representative validation for your area (an existing vitest
  or node check that exercises the identity writer against a real form) and
  report the command and result.
- Do not report style, taste or vague worries. Every finding needs a concrete
  case where the return goes wrong and the smallest fix that works.
- A documented cut in `Docs/ITRBridge-deferred.md` is not a new bug. List it in
  a separate "Known cuts" section with its D number.
- Page-by-page table first: every field the page asks, then the findings.

## Findings file format

`status/audit-ui/A-identity.md`:

1. `# A — Identity and About you`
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

`hc send t11 "A done: N findings (X blocking, Y high). File status/audit-ui/A-identity.md. Reviewer pass done. Top: one short line."`

Keep it under 12 lines. Then stop and wait. Do not start another area.
