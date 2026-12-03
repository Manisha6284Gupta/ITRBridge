# Worker brief B — income pages (U001 area B)

You are worker-B in a read-only audit of the ITRBridge repo at
`C:\Users\Manisha\OneDrive\Desktop\ITRBridge\ITRBridge`.

## Read first

1. `AGENTS.md` (repo rules — they still apply).
2. `status/tasks/U001.md` (the full audit contract and evidence format).
3. `Docs/ITRBridge-architecture.md` sections 5 and 6.
4. This brief.

## Your area

Pages: salary, house property, other sources, shares / capital gains, losses.

Schemas: `ScheduleS`, `ScheduleHP`, `ScheduleOS`, `ScheduleCG`,
`LTCG112A` / `Schedule112A`, `ScheduleCGFor23`, `ScheduleCYLA`,
`ScheduleBFLA`, `ScheduleCFL`, `ScheduleSI` (known cut), `ScheduleVDA` (known
cut) in the four `data/cbdt/ITR-*_2026_Main_*.json` files.

Check: employer name/address/TAN/nature, salary components, HRA, house
rent/municipal tax/interest/co-owners/loans, other-income categories, capital
gains rows and dates/ISIN, loss rows and carry-forward. Check per-form
applicability (ITR-1/4 vs ITR-2/3 def families), units (paise vs rupees),
formats (PAN, TAN, ISIN, ISO dates, enums) and conditional requirements.

Likely files: `data/ui/sections/salary.en.json`, `house.en.json`,
`other.en.json`, `shares.en.json`, `losses.en.json`;
`src/ui/session/answers.ts`; `src/sections/salary/`, `houseProperty/`,
`otherSources/`, `capGains/`, `lossoffset/`; `src/core/income.ts`,
`houseProperty.ts`, `otherSources.ts`, `hra.ts`, `form16Income.ts`;
`test/sections/*` and `test/ui/scenes/section/*`. Follow the real imports; this
list is a hint, not the truth.

## Rules

- Read-only audit. You may write only `status/audit-ui/B-income.md`.
- Do not edit source, tests, data, config or workflow files. Do not commit,
  push, reset, restore, clean or stash. Do not start a dev server.
- Every claim cites `file:line` in the repo. Never write a schema path from
  memory: prove it with a node command against the real schema and include the
  command and its output in the findings file.
- Run at least one representative validation for your area (an existing vitest
  or node check that exercises an income writer against a real form) and report
  the command and result.
- Do not report style, taste or vague worries. Every finding needs a concrete
  case where the return goes wrong and the smallest fix that works.
- A documented cut in `Docs/ITRBridge-deferred.md` is not a new bug. List it in
  a separate "Known cuts" section with its D number.
- Page-by-page table first: every field the page asks, then the findings.

## Findings file format

`status/audit-ui/B-income.md`:

1. `# B — Income pages`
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

`hc send t11 "B done: N findings (X blocking, Y high). File status/audit-ui/B-income.md. Reviewer pass done. Top: one short line."`

Keep it under 12 lines. Then stop and wait. Do not start another area.
