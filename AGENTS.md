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
Plan/amendments only after a reviewer has opined AND the points were verified against sources. **Dispatching a
reviewer (or any subagent) needs the founder's approval in that session first** — see Execution discipline.

## Conversation with the founder (plain English, always)

Every chat reply, report, summary, question and next-step box is for a human reader: write simple, plain English
that a non-native reader understands at first read. Never use AI-agent or engineering slang. Examples of banned
words, with what to say instead: "load-bearing" (important, needed), "crossover" (switch, move), "surface" as a
verb (show, raise), "land"/"ship" (merge, release), "gate"/"gated" (check, needs approval first), "park" (pause,
stop), "plumbing" (connecting code), "wire up" (connect), "blast radius" (what it affects), "footgun" (easy
mistake), "nit" (small point), "punt" (postpone), "de-risk" (make safer), "sanity check" (quick check), "spin up"
(start), "fan out" (send to several), "happy path" (normal case), "thread through" (pass along), "first-class"
(fully supported), "orthogonal" (unrelated), "bespoke" (custom), "net-new" (new), "TL;DR" (summary). If a
technical term is truly needed, explain it in plain words the first time. Before sending, reread the reply and
replace any such word. Messages between agents (prompts, briefs, agent-to-agent notes) are exempt.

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
- **Never run a destructive command.** Nothing that deletes or rewrites history or work, including all git
  destructive commands: `reset --hard`, `checkout -- .`, `restore`, `clean -fd`, `branch -D`, `push --force`,
  `rebase`, `stash drop`, `filter-branch`, `update-ref -d`, amending or rewording a commit. Also no
  `Remove-Item`/`rm`/`del`/`rmdir` outside throwaway scratch files the session itself created, no `git rm`, no
  overwriting a file you have not read. A destructive command is never the fix: ask the founder, name the exact
  command, and wait for a yes in that message. Reading commands (`git status`, `git log`, `git diff`) are fine.

## Execution discipline

- **No work without approval, every single time.** Editing files, running a build, changing a test, deleting a
  file, reverting something, or touching a config all count as work. The founder's approval covers exactly the
  item named in their last message and nothing more. A general instruction ("write the pending items down",
  "check the page") is not approval to change code. When unsure, stop and ask.
- **One item, one approval.** Finish the approved item, report, then wait. Do not continue into the next item on
  a list because it is written down or "obviously next".
- **A question is not a task.** If the founder asks what something is, answer it. Do not begin fixing it.
- Task order = the plan's task numbers; each task: write failing tests first → implement → green → single
  purpose commit → run full suite before claiming done.
- Before editing shared logic, grep every caller. Bug fixes land at the root cause in shared code.
- New non-trivial logic ships with its test in the same task. Trivial changes need none.
- Grep/glob before creating; reuse house helpers before adding imports; no new dependency without the plan
  naming it (current allowed: ajv@6, pdfjs-dist, xlsx, js-yaml).
- Verify claimed facts against the actual sources before writing them into the plan/docs.
- **No reviewer or subagent delegation without the founder's approval in-session, every time.** Ask first, state
  what it would cost, and wait for a yes. This covers review passes, plan reviewers, research helpers and any
  other dispatched agent.
- **Talk to the founder in plain English** — see "Conversation with the founder" above for the words to avoid.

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

## Current status (2026-11-06)

**Descriptive only — not law.** Item status is owned by `Docs/ITRBridge-deferred.md`; when this section and the
register (or code/tests) disagree, the register + code/tests win and this section gets fixed. Commits are local
and unpushed; the D46 code commit is `73ee650`, `npx vitest run` is 1361/1361, `tsc --noEmit` is clean.
The Playwright journey smoke passes; the two D55 picture checks still fail. There is no page weight limit: the
400 KB landing budget was withdrawn by the founder on 2026-10-30, along with the check that enforced it.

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
- **D46 closed 2026-11-06 (`73ee650`):** the official Mac 1.2.5 package carries the AY-2026 field maps as
  `staticMapITR1..4`; `scripts/build-utility-templates.mjs` wrote
  `data/cbdt/templates/uploaditr{1..4}_2026.json` (source hashes in the templates MANIFEST). All four forms have
  zero unmapped required leaves against their 2026 schemas; L3 is a real check and the file screen shows its
  verdict. See `Docs/D46-extraction-notes.md`. A live import into the utility is still the pilot check, not a
  template gap.
- **D58 and D60 closed 2026-11-06 (`e743a24`, `7b43af3`):** the paid screen asks one row per deductor and one
  row per collector — name, TAN, a plain-word payment type for TDS (the section code is stored behind it), gross,
  tax deducted or collected, and year. Both rows reach their schedules and the paid chapter reads the real
  totals.
- **D50 closed 2026-11-06 (`bd7d456`):** the papers door opens the per-document loop — one file at a time, a
  receipt for what was read, then the next paper. The stored slots reach the engine and the last paper hands
  over to the detail screens; the manual door starts there directly. The old bulk-drop screen is no longer in
  the flow.
- **2026-11-07 investigation (no code):** D48 is closed — the manual path asks a required mobile and the test
  pins it; the register row was stale. D1's 234-I rule is now source-verified by the CBDT AY 2026-27 validation
  rules (₹1,000/₹5,000 after 31/12/2026 under s.139(5)) and the ITD FAQ (1 Jan 2027), but no screen asks for the
  revised-return facts, so the fee cannot fire in the app. D28 is a confirmed bug: the ITR-2/3 writer puts
  ordinary other income into the line 2d special-rate field and writes line 7 gross; the L2 rule repeats the
  wrong formula. D32's tax math still uses the gross 80G claim and the raw 80D sum, not the derived eligible
  amounts. Plan: `Docs/superpowers/plans/2026-11-07-itrbridge-issue-closure.md`, one task per approval.
- **2026-11-08 fixes (8 items):** D28 (`65005a3`), D32 (`544b928`), D1 (`8de8a35`), D48 (`57b1b9a`),
  D56 (`fc53d73`), D59 (`f45a046`), D47 (`2fc1e33`), D24 (`720abdd`). D1's unaudited flag stays until a
  reviewer pass. Still needing a machine run or founder input: D29, D7, D8, D26, D55. D4/D5/D17 stay outside.
- **Hard blockers:** D29 needs the AY-2026 utility import. D7 needs one non-zero golden and your review. D8 needs a
  real AY 2025-26 Form 16. D26 needs real masked samples. D55 needs your look at the new screens. Never hand-build
  the key-trees; regenerate them with `scripts/build-utility-templates.mjs` from the official package.
- **Product decisions:** D17 keeps the v1 refusal. Sections 28–44 and ITR-3 Schedule BP do define actual business
  profit; the engine, contract and oracle do not model it, so supporting it needs a new plan. D4/D5 remain
  roadmap until a second assessment year exists.
- **Next phase — the UI is built, not piloted.** The UI architecture amendment is **APPROVED (2026-10-28)**
  (`Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md`: "The Ledger" art direction, "Living Ledger" motion
  charter, scene-runner + data manifest; linked from architecture §3) and its implementation plan
  `Docs/superpowers/plans/2026-10-28-itrbridge-ui.md` (v2) is **executed end to end, Tasks 0–24**. What exists:
  the landing at `/` (six trailer scenes, four-form price card from `data/ui/pricing.en.json`, five honest walls,
  0-bytes badge) and the app at `/app` (two-option door → facts → the per-document loop, or the section screens in
  order → ledger → regime compare → download guide), a lazy `_runner` with a manifest-filtered journey line and a
  saved section step, and a `toReviewLedger` mapper that reads figures back from the written form. Gates that
  exist: `npx vitest run`
  (including the class-coverage gate in `test/ui/theme/app-css.test.ts`), `npx playwright test` (journey,
  reduced motion, zero cross-origin requests, visual baselines for `/app`), `tsc --noEmit`. UI imports `core`
  only (via `src/ui/session/`); no auth, no server, no portal credentials, no compiled JSON on a server.
- **UI visual layer (2026-10-29) — landed, static only.** `src/ui/theme/app.css` styles every class the scenes
  and components render (gated by `test/ui/theme/app-css.test.ts`); the dynamic island, theme toggle and
  why-receipts are mounted; Playwright baselines cover the drop, the answers screen and a 390 px dark view —
  the three `app-*` pictures still show the old one-page form until the founder looks at the section screens (D55).
- **Phase B motion (2026-10-29) — landed.** `Docs/superpowers/plans/2026-10-29-itrbridge-motion-and-trailer.md`
  executed Tasks 0–6 against spec amendments 14–20: `/` pins six scenes with `position: sticky` driven by
  `useScroll`, each scene owns one `aria-hidden` beat, the theme toggle is on `/`, and `/app` gains an island
  breath, a journey gleam, a CSS-free stage entry (`chapterTransition`), the seal press ring, keyed figure
  rewrites and a gold shiver on a failed layer. Reduced motion renders the static page and is gated by four
  baselines; `test/ui/motion/motion.test.ts` now scans CSS `@keyframes` too. That task changed no
  `src/{modules,sections,forms,core}` file. Still absent: the final §3.3 validation stamp.
- **What keeps the pilot gate closed:** D1's unaudited flag (the citation and the revised-return question are
  recorded, but a reviewer has not read the citation). Also open: D8's manual browser check (a real PDF must parse
  through the worker), D29's utility import, D55's pictures, the PDF-drop leg of the smoke (needs a real AY 2025-26
  Form 16), and the price card's `unlocked: false` (wedge §5 gates checkout on payments that do not exist). D24,
  D28, D32, D47, D56 and D59 are fixed. The ledger reads seven chapters back
  from the written form — salary, house, other income, shares, savings, tax already paid and tax this year — with
  the share chapter per-share only where the form stores shares, and a capped claim flagged in plain words.
- **Contract facts introduced:** `PipelineInputs.age` is gone (derived from `identity.dob`); a new
  `PipelineInputs.revisedReturn` drives 234-I and `ReturnFileSec=17`; `RATE_80G_BP` is the single 80G rate table;
  `HraFrag.commission` is included in the worksheet base with the Rule 2A warning.
