# ITRBridge — agent law (auto-read by every agent session)

Structural software, not vibe coding. Every rule below binds until explicitly amended by the founder
in-session; conflicts resolve in the precedence order listed. If a doc contradicts one of the red-lines,
the red-line wins and the doc gets fixed — never the other way around.

## Precedence chain (what beats what)

1. `Docs/ITRBridge-master-blueprint-v2.md` — spec + locked product decisions (§0 deltas are amendments)
2. `Docs/ITRBridge-architecture.md` — module law: folder tree, plugin contract, per-form schema matrix
3. `Docs/ITRBridge-wedge-and-pricing.md` — product/brand decisions
4. `docs/superpowers/plans/2026-10-22-itrbridge-core-pipeline.md` — execution order (24 tasks, TDD steps)
5. `Research/*` — evidence, never law
Plan/amendments only after a dispatched reviewer has opined AND the points were verified against sources.

## Red-lines (never violated, no exceptions)

- **Dumb pipe:** never collect portal credentials, never submit, never scrape the portal; the compiled JSON never
  lands on a server. Plane of truth = browser (IndexedDB only).
- **Money = integer paise, rates = integer basis-points** — no floats touch money anywhere in `src/`.
- **Oracle wins:** itr-wala `compute(inp, today)` via the dev-only wrapper is the source of expected values;
  pinned dates + pinned `today`; a hand-computed expectation never overrides a golden value.
- **Ground truth = `data/cbdt/` schemas** (sha256 recorded in `data/cbdt/MANIFEST`); def-name claims are checked
  with node one-liners against these files, not asserted from memory.
- **Folder law:** every file lands in `src/{modules,sections,forms,core}` (+ mirrored `test/`, `data/`,
  `scripts/`) per architecture §3; manifests are pure data; plugins write only inside their per-form
  `schemaRef` paths (registry-permitted); cross-schedule reconciliation lives in core only.
- **No silent anything:** unmapped/unfillable input → loud `leftovers[]` / warnings / `manual_review_needed`,
  never silence or guessing. Input paths that can't parse throw typed errors.
- **Tests mirror src 1:1 (`test/<area>/<name>.test.ts`); every commit lands green (`npx vitest run`).

## Execution discipline

- Task order = the plan's task numbers; each task: write failing tests first → implement → green → single
  purpose commit → run full suite before claiming done.
- Before editing shared logic, grep every caller. Bug fixes land at the root cause in shared code.
- New non-trivial logic ships with its test in the same task. Trivial changes need none.
- Grep/glob before creating; reuse house helpers before adding imports; no new dependency without the plan
  naming it (current allowed: ajv@6, pdfjs-dist, xlsx, js-yaml).
- Verify claimed facts against the actual sources before writing them into the plan/docs.

## Ponytail addendum (anti-bloat — active, full level)

- No code beyond the current task: no speculative abstractions, config options, wrappers, "for later" hooks,
  or convenience exports. A feature is absent unless a task names it.
- The shortest working diff wins; deletion beats addition; keep the structure the codebase already has.
- A needlessly clever solution is rejected even when it works — consistency over cleverness.

## Where things live

- Schemas: `data/cbdt/` · Oracle: `test/golden/cases.json` + scripts · Utility context: `Research/cbdt-utility/` (local-only, git-ignored)
  · Competition: `Research/competition-2026-10.md` · Plans: `docs/superpowers/plans/`
- Founder-gated human inputs Form 16 fixtures (Task 10), golden reviews (Tasks 4/12/20) — never substitute with
  generated fixtures.
