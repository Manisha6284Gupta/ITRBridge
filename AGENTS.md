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

## Current status (2026-10-27)

**Descriptive only — not law.** Item status is owned by `Docs/ITRBridge-deferred.md`; when this section and the
register (or code/tests) disagree, the register + code/tests win and this section gets fixed. Commits are local
and unpushed; at the time of writing `HEAD` is `1c3e380` and `npx vitest run` is 795/795 with `tsc --noEmit` clean.

- **Execution plans:** the 2026-10-22 core-pipeline plan (24 tasks) is complete. The reviewer-verified
  `Docs/superpowers/plans/2026-10-27-itrbridge-pending-fixes.md` is the follow-up; it is subordinate to this file
  and the 2026-10-22 plan on conflicts.
- **Landed 2026-10-27:** D27 (`7d1ba7d`, age band from DOB at `PREVIOUS_YEAR_END = 2026-03-31`; missing/invalid
  DOB refuses), D1 code (`f684318`, 234-I + revised-return markers; 234F and the s.115BAC(6) lock use the
  original filing date), D32 (`e2e4d3b`, 80G 100/50 after the per-PAN ₹2,000 cash cap via `RATE_80G_BP`), D25
  (`c71d079`, HRA commission + Rule 2A warning), D6 (`d724bd1`, per-bucket vs single-rounding split pinned), D8
  code (`32221ed`, browser `workerSrc` guard), D24/D7/D17 refusal pins (`902ef94`/`be648cb`/`2292d51`).
- **Do not read "landed" as "audited":** D1 is **PARTIAL** — the 234-I window (1 Jan–31 Mar 2027) and the
  ₹1,000/₹5,000 amounts have **no Act/CBDT citation**; do not rely on them until the founder supplies one. D32
  and D25 are PARTIAL (aggregate-claim ownership/80D tier; utility field verification). D8 is PARTIAL until the
  browser manual check passes.
- **Standing founder directive (2026-10-27):** statutory/tax rules require an official government source (Act
  text or a CBDT document) before an item is marked DONE; an unaudited reading stays PARTIAL.
- **Hard blockers:** D46 — the AY-2026 `uploaditr{1..4}_2026.json` key-trees are not on disk (the 1.2.5
  zip/MSI/install expose only setup/app exes). `src/core/orchestrator.ts` `TEMPLATES` therefore still imports the
  AY-2024 maps; L3 is a mechanism smoke test, never a conformance claim. D28/D29 are blocked on D46. D26 needs
  real masked samples. Never hand-build the key-trees.
- **Product decisions:** D17 keeps the v1 refusal (no government source supports actual business profit);
  supporting it needs a new plan. D4/D5 remain roadmap until a second assessment year exists.
- **Next phase:** UI is next in the blueprint build order (Engine → Parsers → Compiler → UI → payments). The
  UI architecture amendment is **APPROVED (2026-10-28)**: `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md`
  ("The Ledger" art direction, "Living Ledger" motion charter, scene-runner + data manifest; linked from
  architecture §3). The implementation plan `Docs/superpowers/plans/2026-10-28-itrbridge-ui.md` was rewritten
  (v2) after an independent review found 11 blockers — **it is not approved yet; do not scaffold Astro until
  the founder approves it.** UI imports `core` only (via `src/ui/session/`); no auth, no server, no portal
  credentials, no compiled JSON on a server. The pilot gate stays closed until D46 and the D1 citation are
  resolved, and no screen may present a final payable/refund figure while D1 is PARTIAL.
- **Contract facts introduced:** `PipelineInputs.age` is gone (derived from `identity.dob`); a new
  `PipelineInputs.revisedReturn` drives 234-I and `ReturnFileSec=17`; `RATE_80G_BP` is the single 80G rate table;
  `HraFrag.commission` is included in the worksheet base with the Rule 2A warning.
