# Worker brief D — review, export and support pages (U001 area D)

You are worker-D in a read-only audit of the ITRBridge repo at
`C:\Users\Manisha\OneDrive\Desktop\ITRBridge\ITRBridge`.

## Read first

1. `AGENTS.md` (repo rules — they still apply).
2. `status/tasks/U001.md` (the full audit contract and evidence format).
3. `Docs/ITRBridge-architecture.md` sections 5 and 6.
4. This brief.

## Your area

Pages: review, fixThese, manualReview, downloadGuide, documents, extraction,
dropHero, docGuides, export and seal. The questions/declaration screen is
covered by worker A; report only if its facts fail to reach review or export.

Check:

- The review screen shows every unresolved issue, warning and
  `manual_review_needed` reason. Trace each producer (`warnings[]`, `reasons`,
  L2 rules) to the screen.
- The declaration/verification facts are collected, not hardcoded, and reach
  the exported JSON.
- The exported JSON is schema-valid for at least one representative case per
  form (ITR-1/2/3/4), using the existing golden or e2e fixtures or a generated
  case. Name the test or command and its result. Do not invent a case that
  bypasses the real writer.
- No placeholder, empty required node, unused schedule or stale value is
  written. Check the skeleton/prune logic and the real output for each form.
- The download/export screen names the right form and year.
- The document pages feed the same fields the section pages ask for: list every
  reader field with no UI destination and every UI field no reader can fill.
  Use `data/ui/guides/*`, `src/modules/parsers/*`, `src/ui/session/documents.ts`,
  `docWorkspace.ts`, `classifyBatch.ts` and the scene contracts.
- Spot-check rendered pages at `http://localhost:4321/app` only if a server is
  already running; do not start a second server. Otherwise use the existing
  Playwright/vitest tests and say what was not rendered.

Likely files: `src/ui/scenes/review/`, `fixThese/`, `manualReview/`,
`downloadGuide/`, `documents/`, `extraction/`, `dropHero/`, `docGuides/`,
`src/ui/scenes/_runner.tsx`; `src/ui/session/compile.ts`, `runFiling.ts`,
`record.ts`, `store.ts`, `vm.ts`, `messages.ts`; `src/core/orchestrator.ts`,
`skeleton.ts`, `validateSchemaL1.ts`, `L2.ts`, `validateTemplateL3.ts`,
`summaries.ts`, `checks.ts`; `src/forms/*.manifest.ts`;
`test/core/e2e.test.ts`, `test/core/L1.test.ts`,
`test/core/manifest-coverage.test.ts`, `test/golden/`, `test/e2e-ui/`.
Follow the real imports; this list is a hint, not the truth.

## Rules

- Read-only audit. You may write only `status/audit-ui/D-review-export.md`.
- Do not edit source, tests, data, config or workflow files. Do not commit,
  push, reset, restore, clean or stash. Do not start a dev server.
- Every claim cites `file:line` in the repo. Never write a schema path from
  memory: prove it with a node command against the real schema and include the
  command and its output in the findings file.
- Run at least one representative validation for your area. An existing test
  that compiles and schema-validates all four forms is ideal; report the exact
  command and result.
- Do not report style, taste or vague worries. Every finding needs a concrete
  case where the return or the person's trust goes wrong and the smallest fix
  that works.
- A documented cut in `Docs/ITRBridge-deferred.md` is not a new bug. List it in
  a separate "Known cuts" section with its D number.
- Page-by-page table first: every field the page shows or collects, then the
  findings.

## Findings file format

`status/audit-ui/D-review-export.md`:

1. `# D — Review, export and support pages`
2. One-line scope and files read.
3. `## Field table` — columns: page, UI key/label, source `file:line`,
   destination/consumer `file:line`, exported JSON path(s) and form(s),
   requirement, current behaviour, status, severity.
4. `## Findings` — each finding with the exact evidence list from U001
   ("Required evidence for every finding"), including the concrete failing case
   and smallest fix.
5. `## Known cuts` — D numbers only, no duplicates of findings.
6. `## Reader-to-field matrix` — reader field, UI destination, or "no
   destination"; UI field, reader that fills it, or "no reader".
7. `## Tests and schema checks run` — command and result.
8. `## Reviewer pass` — what the read-only reviewer found and what you fixed.
9. `## Not checked` — anything skipped, with the reason.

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

`hc send t11 "D done: N findings (X blocking, Y high). File status/audit-ui/D-review-export.md. Reviewer pass done. Top: one short line."`

Keep it under 12 lines. Then stop and wait. Do not start another area.
