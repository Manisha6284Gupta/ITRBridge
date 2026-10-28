# ITRBridge UI Implementation Plan (The Ledger) — v2 (independent review applied)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **v2 note:** v1 of this plan was reviewed by an independent reviewer that found 11 blockers, 19 major and 16
> minor defects (wrong-money risk, silently-skipped tests, a folder-law violation, missing carriers, and a
> false money expectation). Every finding is applied here; **Appendix A maps each one to its fix.** Do not
> execute v1.

**Goal:** Build the approved UI phase — the cinematic landing trailer plus the four-form story-spine app — on the approved Ledger architecture, without changing pipeline behaviour.

**Architecture:** Astro 5 static site with thin `src/pages/` routes and React island roots (`_runner` for the app, `_landing` for the trailer). All pipeline access goes through one bridge in `src/ui/session/` (worker-based `compilePipeline` call + view-model mappers + IndexedDB session). All copy, story order, guides and why-prose are pure data in `data/ui/`; the story manifest composes scenes per selected form. Scene folders under `src/ui/scenes/` are removable by folder-delete + one manifest line, mirroring the core's plugin-removal law.

**Tech Stack:** Astro 5 · React 18 · Tailwind CSS 4 (`@tailwindcss/vite`) · Framer Motion · Radix (dialog, switch) · Vitest + jsdom + Testing Library · fake-indexeddb · Playwright (smoke). Fonts: self-hosted woff2 (Fraunces, Space Grotesk, JetBrains Mono) in `public/fonts/`.

**Spec:** `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` (founder-approved; linked from `Docs/ITRBridge-architecture.md` §3). This checkout uses `Docs/` (capital D). v2 also amends the spec in three places (folder list gains `theme/`; §8's explanation contract becomes key-based; §11's "Playwright tooling already in repo" is false and is corrected) — see Task 0.

## Precondition (Task 0): the UI law must be committed before any UI code

The UI amendment (AGENTS.md + architecture §3 + the spec) exists only as **uncommitted working-tree edits**, and
the spec's folder list does not yet include `src/ui/theme/`. Task 0 commits the law set. No Astro file may be
created before Task 0 lands.

## Global Constraints

- Money crosses the component boundary as **integer paise only**; `MoneyFig`/`formatRupees` are the only formatters. Display is whole rupees with Indian grouping; rounding is **halves away from zero** (same as core `toRupees`). `formatRupees(99_999_999_900)` → `₹99,99,99,999`; `formatRupees(99_999_999_999)` → `₹1,00,00,00,000`.
- **The float gate is scoped to money code only** — `src/ui/components/MoneyFig/**` and `src/ui/session/vm.ts`. Motion durations/easings (`0.18`, `[0.22, 1, 0.36, 1]`) are not money and are exempt; generated files are exempt.
- **Copy never lives in code.** Components consume copy keys; a missing key is a compile error (generated type). The literal gate applies to `src/ui/{scenes,components}/**` source files and excludes the generated `src/ui/session/copy.types.ts` and key identifiers.
- **`core` is imported only inside `src/ui/session/`.** Scenes/components receive typed view-models (VMs) only — never fragments, engine types, or schemas. The plugin composition comes from the canonical `src/forms/plugins.ts` export, never from a copy of the e2e array.
- Story order is data (`data/ui/story.en.json`); scene removal = delete folder + one manifest line; a build test enforces manifest ↔ folder integrity both ways.
- Theme tokens are exactly spec §3.1 (bone `#F7F5F0` / warm ink `#16140F` / secondary `#57534A` / hairline `#DDD8CC` / card `#FFFEFA` / seal `#0F5132` / gold `#B08D57`; dark: canvas `#12100C`, card `#1A1712`, secondary `#A8A396`, hairline `#2A2721`). Default follows `prefers-color-scheme`; toggle persisted in IndexedDB.
- Motion law: transform/opacity only · `prefers-reduced-motion` kills all ambient and makes swaps instant · landing page **brotli-compressed transferred bytes for `/` (HTML+CSS+JS+fonts) < 400 KB** · no video files.
- Anti-slop law (spec §3.3): no purple-blue gradients, no neon-glow spam, no 3D blobs, no glassmorphism stacking, no stock illustration, no chatbot bubbles.
- Fonts are self-hosted woff2; **zero network calls at runtime** (no CDN, no analytics, no beacons) — enforced by a Playwright test asserting no cross-origin request, not by a badge.
- Folder law: UI code only in `src/pages/`, `src/ui/{scenes,components,motion,session,theme}`; data only in `data/ui/`; tests mirror `test/ui/<area>/<name>.test.ts(x)` 1:1. `src/modules|sections|forms|core` change only where a task names the exact file and change.
- **Named new dependencies (nothing else):** runtime `astro@^5`, `@astrojs/react`, `react`/`react-dom` **18.x**, `@types/react`/`@types/react-dom` **18.x**, `tailwindcss@^4`, `@tailwindcss/vite`, `framer-motion`, `@radix-ui/react-dialog`, `@radix-ui/react-switch`; dev `@testing-library/react`, `jsdom`, `fake-indexeddb`, `@playwright/test`.
- **`astro check` is not usable in this repo** — this project pins TypeScript 7, whose native compiler dropped the programmatic API `@astrojs/check` needs (it refuses to start: "found 7.0.2 … does not expose the programmatic API"). Do not add it back. `.astro` files are checked by `astro build`; all TS/TSX is typechecked by `tsc --noEmit`. **Consequence for tooling:** the `typescript` package has no runtime API either — `import { ScriptTarget } from 'typescript'` yields `undefined`, so no test or script may parse source with the compiler API. The copy gate therefore uses a brace-stripping text scanner (Task 4).
- **Every commit lands green:** `npm run copy:types && npx vitest run && npx tsc --noEmit && npx astro build` (from Task 4; Tasks 1–3 omit `copy:types` until that script exists).
- **This shell exports `NODE_ENV=production`**, so `npm install` omits devDependencies and prunes existing ones. Always install with `--include=dev` (or clear `NODE_ENV` for the command) and re-check that `vitest`/`typescript` are still in `node_modules`. `vitest.config.ts` pins `NODE_ENV=test` for the same reason: a production React build has no `act()`, which breaks every component test.
- **No existing test case is changed or weakened.** New cases may be added to mirrored files, and new mirrored files are created for new modules. The 795 existing cases keep passing untouched.
- **The UI never claims utility conformance.** L3 runs against the AY-2024 fallback maps (D46), so L3 is **not** rendered as a pass/fail validation row; the download chapter shows L1/L2 verdicts plus one fixed copy line naming the pending AY-2026 template check.
- **No final payable/refund figure is shown as final.** D1 is PARTIAL (the 234-I rule has no Act/CBDT citation), so the island figure is an **estimate** carrying the `fee234i_unaudited` flag and an explicit "verify before filing" line. A test pins that state.
- **No silent degradation.** Every fallback is loud: in-memory session (IndexedDB missing/open failed/quota exceeded), inline worker (no `Worker`), reload without persisted fragments, unknown file types, and a file set with no usable input.

## Review Focus

1. **Double-drop / stale run:** a second file set drops while a run is in flight → the stale result must never overwrite the newer session. Pinned in Task 8 (envelope `status: 'stale'`).
2. **IndexedDB unavailable or full:** the session degrades to memory **with a visible warning row** and never loses data silently. Pinned in Task 7 (open failure + quota-exceeded write failure).
3. **Pipeline hard-fail (`manual_review_needed`)** mid-journey: the `manualReview` scene renders the reasons + partial-data export, never a half-JSON or a dead end. Pinned in Task 20.
4. **A taxpayer with no Form 16** (the *empty-handed* door): the manual path must produce a compilable return — a manual certificate carrier, a declaration step (father name/capacity/place), and no L2 failure. Pinned in Tasks 10 and 17.
5. **A `prefers-reduced-motion` user:** all ambient loops off, transitions instant, and the state is observable in the DOM. Pinned in Task 3 (`data-motion="reduced"`) and Task 23.

---

### Task 0: Commit the UI law set (no code)

**Files:**
- Modify: `Docs/ITRBridge-architecture.md` (§3 UI folder line gains `theme/`)
- Modify: `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` (§6 folder list gains `theme/`; §8 explanation contract becomes key-based; §11 Playwright dependency corrected; §5 "data-driven gaps" wording corrected)
- Modify: `AGENTS.md` (status line: implementation plan is under revision after the independent review)

- [ ] **Step 1: Amend the spec** — three precise edits, recorded in spec §12 "recorded amendments":
  - §6: `src/ui/{scenes,components,motion,session,theme}`.
  - §8: `ExplanationRef` carries **semantic keys**, not display strings — `{ ruleId, inputs: { key, valuePaise, source }[], flags?: string[] }` — so core owns no prose and the UI maps keys to copy.
  - §11/§12: Playwright is **not** already in the repo — `@playwright/test` is a new dev dependency and needs `npx playwright install`.
  - §5: heads and forms are data-driven; the **question set is fixed data in `data/ui/`** (the pipeline exposes warnings, not a structured gap list) — drop the "never requires code changes" claim.
- [ ] **Step 2: Amend architecture §3** — the `ui/` line reads `scenes/ components/ motion/ session/ theme/`.
- [ ] **Step 3: Record the scene-root exception** — `_runner.tsx`, `_landing.tsx`, `_manifest.ts`, `_contract.ts` live at the `src/ui/scenes/` root and are not scenes; the manifest integrity test ignores `_`-prefixed entries.
- [ ] **Step 4: Commit** — `docs(ui): commit the UI law set (architecture §3 + spec amendments)`.

### Task 1: Scaffold + toolchain roots

**Files:**
- Modify: `package.json` (named deps; scripts `dev`, `build`, `check`)
- Modify: `vitest.config.ts` (**include `.tsx`; exclude `test/e2e-ui/**`**)
- Modify: `tsconfig.json` (explicit override block — see below)
- Create: `astro.config.mjs`, `src/pages/index.astro` (**static copy only — no island import**), `src/ui/{scenes,components,motion,session,theme}/.gitkeep`, `data/ui/.gitkeep`
- Test: `test/ui/scaffold.test.ts`

**Interfaces:**
- Produces: the folder roots every later task lands in; `npx astro build` green; the test collector actually collects `.tsx`.

- [ ] **Step 1: Write the failing test** — `test/ui/scaffold.test.ts`: the six folder roots exist; **and a config assertion** that `vitest.config.ts`'s `include` matches `.tsx` and that `exclude` contains `test/e2e-ui/**` (this is the pin for the v1 blocker where every `.tsx` test was silently skipped and the Playwright `.spec.ts` was collected by Vitest).
- [ ] **Step 2: Run to verify it fails** — `npx vitest run test/ui/scaffold.test.ts` → FAIL.
- [ ] **Step 3: Install + configure**
  - `vitest.config.ts`: `include: ['test/**/*.{test,spec}.{ts,tsx}']`, `exclude: ['test/e2e-ui/**', 'node_modules/**', 'dist/**']`.
  - `tsconfig.json` — do **not** blindly extend `astro/tsconfigs/strict`; keep this block explicit so the 795 core tests still typecheck:
    ```jsonc
    { "extends": "astro/tsconfigs/strict",
      "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "react",
        "lib": ["ES2022","DOM","DOM.Iterable"], "resolveJsonModule": true, "strict": true,
        "moduleResolution": "bundler", "module": "ESNext", "target": "ES2022", "noEmit": true },
      "include": ["src", "test", "vitest.config.ts"] }
    ```
    `scripts/` stays out of `include` (Astro's base sets `allowJs: true`, which would drag `scripts/*.mjs` into the program). The four schema JSON imports in `src/core/orchestrator.ts` need `resolveJsonModule` — keep it.
  - `astro.config.mjs` with `react()` and `@tailwindcss/vite`; `index.astro` renders **static copy only** (the `<LandingRoot client:load />` island arrives in Task 22; Astro resolves island imports at build time, so referencing it in Task 1 breaks the gate).
- [ ] **Step 4: Verify** — `npx vitest run && npx tsc --noEmit && npx astro build` green, and the existing 795 cases are untouched and passing.
- [ ] **Step 5: Commit** — `chore(ui): Astro 5 scaffold, test collector covers tsx, explicit tsconfig`.

### Task 2: Ledger theme tokens + self-hosted fonts

**Files:**
- Create: `src/ui/theme/ledger.css`, `src/ui/theme/theme.ts` (`resolveTheme(stored: string|null, prefersDark: boolean): 'light'|'dark'` + `applyTheme`/`readStoredTheme`/`storeTheme`), `src/ui/theme/bootstrap.ts` (the pre-paint `data-theme` setter), `public/fonts/*` + `public/fonts/README.md`
- **Theme persistence is `localStorage` (`itrbridge.theme`), not IndexedDB** — a pre-paint read cannot be async, and the spec's "remembered in IndexedDB" (§3.1) would flash the wrong theme on every load. Amended in spec §3.1; it is a display preference, never financial data, and never leaves the browser.
- Test: `test/ui/theme/theme.test.ts` (`// @vitest-environment jsdom`)

- [ ] **Step 1: Failing test** — `resolveTheme(null)` follows a mocked `matchMedia`; `resolveTheme('dark')` returns `'dark'` regardless; every `url(/fonts/...)` in `ledger.css` exists under `public/fonts/`; **and a size assertion**: each woff2 ≤ its recorded cap in `public/fonts/README.md` (subset the fonts to the used weights/axes — the raw variable faces plus React/Framer cannot fit 400 KB).
- [ ] **Step 2: Run → FAIL** (css/fonts absent).
- [ ] **Step 3: Implement** — tokens with the exact hex values from Global Constraints, subsetted fonts, `theme.ts`, `bootstrap.ts`.
- [ ] **Step 4: Budget check at this task too** — `scripts/check-budget.mjs` (Task 23 creates it; Task 2 needs it earlier) measures **brotli-compressed** transferred bytes for `/`; record the number in `public/fonts/README.md`.
- [ ] **Step 5: Gate + Commit** — `feat(ui): Ledger theme tokens + subsetted self-hosted fonts`.

### Task 3: Motion library (Living Ledger charter)

**Files:**
- Create: `src/ui/motion/tokens.ts`, `src/ui/motion/variants.ts` (`instantTransition` + `instantize`), `src/ui/motion/reduced.ts` (`useMotionPrefs()`)
- The motion-law test walks **every** variant and rejects any animated property outside `opacity`/`x`/`y`/`scale`/`rotate`/`transformOrigin`. That is why the spec §4 "cross-fade with **blur**" is rendered as opacity + lateral drift: `filter: blur()` is the one thing that reliably drops a ₹8,000 phone below 60fps, and the same charter says transform/opacity only. The law wins; noted here so nobody "restores" the blur.
- Test: `test/ui/motion/motion.test.ts` (`// @vitest-environment jsdom`)

- [ ] **Step 1: Failing test** — pin token values exactly; `instantVariants` zeroes durations and drops `repeat: Infinity`; with `matchMedia('(prefers-reduced-motion: reduce)')` true, `useMotionPrefs` returns `ambient: false` **and sets `document.documentElement.dataset.motion = 'reduced'`** (the DOM signal the Playwright test asserts — Framer drives ambient loops with JS/WAAPI, so a CSS `animation-play-state` assertion would be vacuous).
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): motion tokens, variants, reduced-motion prefs`.

### Task 4: Copy data layer (keys are compile-checked)

**Files:**
- Create: `data/ui/copy.en.json`, `scripts/gen-copy-types.mjs`, `src/ui/session/copy.types.ts` (generated), `src/ui/session/copy.ts` (`resolveCopy`, `useCopy`)
- Modify: `package.json` (`"copy:types"`, plus `"pretest"`/`"prebuild"` hooks so the generated types are always fresh — v1 left the generator out of the gate, so a clean checkout failed `tsc`)
- Test: `test/ui/copy/gate.test.ts`

- [ ] **Step 1: Failing test** — (a) every `copy('…')`/`useCopy('…')` literal key found in `src/ui/` exists in `copy.en.json`; (b) no bare user-facing text nodes in `src/ui/{scenes,components}/**` JSX (allowlist: punctuation, `{` expressions); (c) `resolveCopy` throws on an unknown key and interpolates `{name}`; (d) **the generated `copy.types.ts` matches `copy.en.json`** (staleness pin). Gates (a)/(b) are vacuous until JSX exists — the test asserts they are **inactive** while no scene/component source exists, and Task 12 turns them on.
- [ ] **Step 2: Run → FAIL** (copy layer absent) · **Step 3: Implement + `npm run copy:types`** · **Step 4: Gate + Commit** — `feat(ui): copy data layer with compile-checked keys`.
- Gate mechanics: the scanners are pure functions over `{path, text}`, unit-tested on synthetic sources, and then applied to the real files — so they are exercised from day one and cannot pass on "nothing scanned" by accident (the real-source case asserts `jsxSources.length > 0` first). Gate B strips `{…}` expressions (quote- and comment-aware) and flags `>`…`<` text containing a letter or digit unless it looks like code (`=!&|;()'"` backtick). It scans `src/ui/{scenes,components}/**/*.tsx`; it went live with `MoneyFig` in Task 6, not Task 12.

### Task 5: Story manifest + scene contract

**Files:**
- Create: `data/ui/story.en.json`, `src/ui/scenes/_contract.ts` (`SceneId`, `SceneProps<VM>`, `StoryScene`), `src/ui/scenes/_manifest.ts` (`loadStory()`)
- Test: `test/ui/scenes/manifest.test.ts`

- [ ] **Step 1: Failing test** — integrity both ways: every manifest `id` has `src/ui/scenes/<id>/index.tsx` **or** is on the explicit `pending` allowlist (a named, shrinking set — not a blanket escape hatch), and every non-underscore scene folder appears in the manifest; doors ⊆ `papers|empty`; `forms` ⊆ the four `FormKey`s; ids ⊆ `SceneId`.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): story manifest + scene contract`.
- Two deliberate narrowings: (1) **no `when`/condition field yet** — all seven spine scenes are unconditional, and shipping a condition mini-language with no interpreter would be the exact speculation the addendum bans; add the typed field with the first scene that actually branches (Task 20/21). (2) `SceneId` is hand-written in `_contract.ts` (a JSON import widens to `string`), so the test pins the union by declaring its expected order as `SceneId[]` — a typo or a dropped scene fails `tsc` *and* the runtime order assertion.
- `loadStory()` casts the JSON to `Story`; the data is validated by the test, not at runtime — the manifest is build data, not user input.

### Task 6: MoneyFig + formatRupees (paise-only boundary)

**Files:**
- Create: `src/ui/components/MoneyFig/format.ts`, `src/ui/components/MoneyFig/index.tsx`
- Test: `test/ui/components/MoneyFig/format.test.ts`

- [ ] **Step 1: Failing test** — `formatRupees(123456700)` → `₹12,34,567`; `formatRupees(-5000)` → `−₹50`; `formatRupees(0)` → `₹0`; `formatRupees(1.5)` throws; `formatRupees(99_999_999_900)` → `₹99,99,99,999`; `formatRupees(99_999_999_999)` → `₹1,00,00,00,000` (v1 pinned the wrong figure — 99,999,999,999 paise is ₹99,99,99,999.**99**, which rounds away to ₹1,00,00,00,000). Plus a MoneyFig test: a mid-roll spring value (a float) renders without throwing.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** — `MoneyFig` renders through `useTransform(v => formatRupees(Math.round(v)))`; the spring never hands a float to the formatter.
- [ ] **Step 4: Gate + Commit** — `feat(ui): MoneyFig paise-only formatter + rolling figure`.

### Task 7: Session store + IndexedDB (degrades loudly)

**Files:**
- Create: `src/ui/session/store.ts`, `src/ui/session/db.ts`
- Test: `test/ui/session/db.test.ts`

**Interfaces:**
- Produces: `SessionState`, `useSession()`, `loadSession`, `saveSession`, `clearSession`, `exportSession`, `deleteAllMyData`.

- [ ] **Step 1: Failing test** — `SessionState = { door: 'papers'|'empty'|null; chosenRegime: 'old'|'new'|null; sealedRows: string[]; answers: Record<string, unknown>; fragments: Fragments | null; result: PipelineResult | null; idb: 'ok'|'memory'; warnings: string[] }` — **`chosenRegime` and `fragments` are new in v2**: v1 had no way to render the user's chosen side, and nothing to recompile from after a reload. `theme` is **not** in `SessionState` (it lives in `localStorage` for the pre-paint read, Task 2). Tests: save→load roundtrip; `clearSession` empties; `exportSession` returns parseable JSON; with `indexedDB` undefined → memory + warning; **with `put` throwing `QuotaExceededError`** → memory + warning (the compiled result is multi-MB, so this is a real path, not a theoretical one); `deleteAllMyData()` clears the in-memory store, the memory map and IndexedDB together.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): session store + IndexedDB with loud memory fallback`.

### Task 8: Filing runner (worker + inline fallback, latest-wins)

**Files:**
- Create: `src/ui/session/pipeline.worker.ts`, `src/ui/session/runFiling.ts`
- Modify: `src/modules/parsers/form16.ts` (worker-context pdf.js guard — see below)
- Modify: `src/core/orchestrator.ts` (no change expected; confirm `PipelineInputs` is the only input surface)
- Test: `test/ui/session/runFiling.test.ts`, `test/modules/parsers/form16.test.ts` (new case)

- [ ] **Step 1: Failing tests**
  - runner: two concurrent calls, the first resolving after the second → the first envelope is `status: 'stale'` and never reaches the store; a file set with **no usable input** (only a `.txt`) refuses loudly instead of compiling a zero return; a missing `Worker` pushes a visible warning row; a PDF + JSON + unknown `.txt` produces one Form 16 slot, a prefill object, and a warning naming `.txt`; two workbooks → the first wins with a warning naming the second.
  - pdf.js guard: with `WorkerGlobalScope` defined (mocked) and `workerSrc` unset, `parseForm16` sets `GlobalWorkerOptions.workerSrc`; in Node (no `window`, no `WorkerGlobalScope`) it does not.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement**
  - **Message contract** (v1 could not carry the inputs): `{ seq: number; files: { name: string; bytes: ArrayBuffer }[]; inputs: Partial<PipelineInputs> }` → reply `{ seq, status: 'committed' | 'stale', result?: PipelineResult }` or `{ seq, status: 'error', error: { code: string; reasons: string[] } }`. `manual` in v1 was ambiguous (core's `manual` is `Partial<NormalizedIncome>`, not `manualIdentity`).
  - **pdf.js in the worker** (v1 blocker): `src/modules/parsers/form16.ts` currently sets `workerSrc` only under `typeof window !== 'undefined'`, which is false inside a dedicated worker — the filing worker could not start pdf.js. Change the guard to `typeof window !== 'undefined' || typeof WorkerGlobalScope !== 'undefined'`; Node behaviour is unchanged. Update the D8 row in `Docs/ITRBridge-deferred.md` in the same commit (the browser check still has to be run by a human).
  - **Plugin composition**: import the canonical `ALL_PLUGINS` from `src/forms/plugins.ts` (Task 10), never a copy of the e2e array. **Landed here, ahead of Task 10** — the runner cannot compile without it; Task 10 adds the id↔manifest test.
- **Reply carries `warnings` on both variants** (`committed` and `error`). The v1 sketch only had `result`/`error`, so a skipped `.txt` would have lost its row exactly when compilation refused. `stale` stays bare.
- **REVISED in Task 13 — classification moved out of the worker into `runFiling`.** Task 8 had the compile host classify, which meant a stubbed compile skipped classification entirely: a scene test could not prove the `.txt` warning or the refusal without a real PDF. Now `classifyFiles` runs once in the runner for **every** transport, so the seam is honest and testable. Consequences: `FilingRequest` is `{ seq, inputs }` (the bytes live inside `inputs`, the worker needs no file names), the reply is the plan's original sketch `{seq, status:'committed', result}` / `{seq, status:'stale'}` / `{seq, status:'error', error}` with no extra `warnings` field (they never left the runner), and the main-thread warning comes from an exported, unit-tested `transportFor(deps)`. A refused set never spins up a worker at all.
- **Codes vs prose**: refusals carry `code` (`no_usable_input`, `unreadable_file`, `manual_review_needed`, `compile_failed`, `runner_failed`) with English `reasons`, the same shape core already throws. File-level warnings are English sentences naming the file, because the user has to be able to recognise which paper was skipped. **This is a recorded exception to spec §6 law 2** (no literal UI strings in `src/ui/`) — see the spec's own note.
- **One file per slot**: a second PDF, a second workbook *and* a second prefill JSON are all skipped with a warning naming the file; only one of each is read.
- **`latest` is module-global on purpose**: the product runs one filing at a time, and a re-run scheduled by a later answer must supersede an in-flight one. Any reply from a superseded call is `stale` and never reaches the store.
- The production transport (`new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' })`) is exercised by a fake `Worker` that asserts a module worker, the posted envelope and termination on reply.
- [ ] **Step 4: Gate + Commit** — `feat(ui): worker filing runner, latest-wins, loud classification`.

### Task 9: View-model mappers (PipelineResult → VMs)

**Files:**
- Create: `src/ui/session/vm.ts`
- Test: `test/ui/session/vm.test.ts`

- [ ] **Step 1: Failing test** — **fixtures come from a real compile**, not a hand-built object: `compilePipeline({ …e2e inputs…, today: '2026-07-01' }, ALL_PLUGINS)` (pinned date per AGENTS) → mappers. Assert: `toIslandVM(r, regime)` returns the paise of the **chosen** side; `toRegimeVM(r)` carries both cards + `recommended`; review rows default `unsealed` and flip to `sealed` when the id is in `sealedRows`; `toGuideVM(r, regime)` copies `runs.L1/L2` verbatim and exposes `l3` as the raw `LayerResult` **plus** a `l3Pending: true` marker (never a pass/fail verdict — D46).
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** — every VM type is defined here (v1 named `RegimeCard`, `StoryScene`, `QuestionVM`, `ManualReviewVM`, `GuideVM` without shapes):

```ts
export interface RegimeCard { regime: 'old'|'new'; taxPaise: number; totalIncomePaise: number; reasonCode: string; }
export interface QuestionVM { id: string; key: CopyKey; kind: 'text'|'number'|'choice'; prompt: string; required: boolean; }
export interface GuideVM { fileName: string; l1: LayerResult; l2: LayerResult; l3: LayerResult; l3Pending: true; warnings: string[]; }
export interface ManualReviewVM { reasons: string[]; steps: string[]; }
export interface ReviewLedgerVM { head: string; chapter: string; rows: { id: string; labelKey: CopyKey; paise?: number; text?: string; source?: string; state: 'sealed'|'unsealed'|'ask' }[]; }
```

  `ay` is **display copy**, not a field invented on `PipelineResult` — it is **not** in the 11-key seed deck yet; the island scene adds its key (and `copy:types` regenerates) when it lands in Task 21. `leftovers` is not a `PipelineResult` field (v1 invented it) — the guide VM uses `warnings`; if per-plugin leftovers must be separated, that is a core change in Task 10.
- [ ] **Step 4: Gate + Commit** — `feat(ui): PipelineResult → view-model mappers`.
- Shipped instead: `IslandVM` (`regime`, `form`, `taxPaise`, `totalIncomePaise`), `RegimeCard`/`RegimeVM`, `GuideVM`, `ReviewRow`/`ReviewLedgerVM`, `applySeals`, `toIslandVM`, `toRegimeVM`, `toGuideVM`. **`QuestionVM` and `ManualReviewVM` are not defined yet** — nothing maps them until the questions scene and the refusal view arrive (Tasks 19–20); writing their shapes now would be guesswork. `ReviewLedgerVM` has no mapper yet either: the rows come from the review chapters' own fragments, so `applySeals` is the piece Task 9 can honestly land (defaults `unsealed`, flips on `sealedRows`, and never seals an `ask` row).
- The island VM carries **tax and total income, not refund/payable**: that figure is owned by `readTotals` on the written form (Task 10) and must stay an estimate until D1 is resolved.
- **`GuideVM` also carries `alerts` (D12 cross-source mismatches, both values with sources) and `prefillErrors`/`prefillUnknownKeys`.** The v1 shape dropped them, which would have made core's loudest channels invisible in the product — the guide screen is their only route to the user.

### Task 10: Additive core contract (the one core change)

**Files:**
- Modify: `src/modules/types/index.ts`, `src/core/orchestrator.ts`, `src/core/summaries.ts` (read-only use), `src/sections/salary/index.ts`
- Create: `src/core/readTotals.ts`, `src/forms/plugins.ts`, `src/core/manualCertificate.ts`
- Test: `test/core/readTotals.test.ts`, `test/core/manualCertificate.test.ts`, `test/forms/plugins.test.ts`, `test/core/explain.test.ts`

**Interfaces:**
- Produces: `ExplanationRef` (key-based), `RegimeSide.explain?`, `RegimeSide.paid?`, `ALL_PLUGINS`, `PipelineInputs.manualCertificate?`.

- [ ] **Step 1: Failing tests**
  - `readTotals(form, root)` → `{ totalPaid, taxAndInterest, refundOrPayable, tds, tcs, advance, selfAssessment }` in **paise**, read from the **written** form (the single owner of totals — never recomputed in the UI, and never re-derived from `TaxResult`, which has no paid/refund field).
  - `explain`: the six keys `totalIncome, totalTax, rebate87A, cess, tdsCredit, refundOrPayable`; `inputs[].key` is a semantic key (no prose in core), `inputs[].source` is a typed union (`'engine'|'form16'|'prefill'|'manual'|'broker'|'summary'`), and `flags` carries `'fee234i_unaudited'` while D1 is PARTIAL.
  - `ALL_PLUGINS` ids match the union of `src/forms/*.manifest.ts` id lists (so the UI never composes plugins itself).
  - `manualCertificate`: a `PipelineInputs.manualCertificate` (a `Form16Summary` the user transcribed) makes the salary plugin write the salary block and the ScheduleS row **without** a Form 16 PDF, and the reconciliation labels its source `manual` (not `form16`) so D12 does not misreport user-entered pay as certificate data.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** (additive only; no existing type narrows) · **Step 4: Gate + Commit** — `feat(core): additive explanation/paid/canonical-plugin/manual-certificate contracts`.
- **`src/core/explain.ts` is new** (the file list above omitted it): `explainSide()` + the `UNAUDITED_234I = 'fee234i_unaudited'` constant live there, and `ExplanationRef`/`ExplainSource`/`ExplainInput` live in `src/modules/types`. `RegimeSide.explain`/`.paid` stay optional in the type but are always set.
- **`src/sections/salary/index.ts` was NOT modified.** It already reads `fragments.form16`, so appending the transcribed certificate to that fragment array makes it write the salary block and the ScheduleS row unaided. Task 24's source label comes from the orchestrator: one `certificateSource` (`'form16'` when a PDF was parsed, `'manual'` when the user transcribed) replaces the four hard-coded `'form16'` pushes. A PDF **and** a manual certificate together is a typed refusal — merging them would double-count the salary.
- **`readTotals` reads the completed tree (`summarized`), not `root`.** `root` is the skeleton in progress and still holds zero totals at that point; reading it silently produced a ₹0 paid figure — caught by a test that compares the side's `paid` against `readTotals` on the emitted JSON. The ITR-2/3/4 block paths (`PartB_TTI.ComputationOfTaxLiability`, `PartB_TTI.TaxPaid`, `PartB_TTI.Refund`) are exercised by the existing e2e compiles, which now run `readTotals` on every side.
- **`readTotals` is strict**: sub-paise rupees, a negative amount, a **missing/renamed total**, or a `TotalTaxesPaid` that does not equal the sum of its parts throws `FormTotalsError` (added to the orchestrator's `TYPED_ERRORS`, so it reaches the caller as `manual_review_needed`) instead of returning a plausible ₹0.
- **`src/core/manualCertificate.ts` was not created** — the plan's file list predicted one. The behaviour is five lines in the orchestrator (append the certificate to `summaries`, refuse it alongside a PDF), so a separate module would have been a wrapper around an `if`.
- **Same-source duplicate rule**: a transcribed certificate *is* `manual` data, so an explicit manual value for the same path is an edit of it, not a second opinion. The orchestrator dedupes `(path, source)` last-wins **only** when `manualCertificate` is set; with a parsed PDF the two sources differ and `reconcileSources` still compares them (and still throws on an accidental duplicate).
- `explainSide`'s `totalTax` ref carries `rebate87a` and `relief89` as **subtracted** inputs so its lines add up to `totals.total` (`round10r(preRelief − relief89)`, band ±₹10 for s.288B rounding). Without them the why-lines disagreed with the figure they explain.

### Task 11: Why data + WhyReceipt/WhyDrawer

**Files:**
- Create: `data/ui/why/core.en.json`, `src/ui/components/WhyReceipt/index.tsx`, `src/ui/components/WhyDrawer/index.tsx`
- Test: `test/ui/components/why.test.tsx` (`// @vitest-environment jsdom`)

- [ ] **Step 1: Failing test** — a 3-input ref renders inline without the escalation link; a 6-input ref renders the link and opens the drawer; an unknown `ruleId` renders the curious-only fallback (never throws); `{value}` slots interpolate; **a ref with `flags: ['fee234i_unaudited']` renders the unaudited-fee line** (the D1 caveat must be visible wherever a figure is shown).
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** — why-data is keyed by `ruleId` + semantic `key` (no label strings in core).
- [ ] **Step 4: Gate + Commit** — `feat(ui): why data + hybrid receipt/drawer`.
- Threshold is **`inputs.length > 4`** (spec §8 "chains ≤ 4 lines"): at 5+ the receipt shows the title, the caveat and the "Read the full story" button; the drawer carries the steps, every input with its value **and its source label**, the flag line and a `details` "For the curious" layer. Escape and scrim-click close it.
- **`{key}` slots are filled from the ref's own inputs**, and a placeholder with no matching input is left visible (`{key}` on screen) rather than blanked — a renamed core key fails loudly instead of silently printing a sentence with a hole in it.
- **A flag with no write-up renders as its raw identifier** (`fee234i_unaudited`) instead of being dropped: an unknown caveat must never disappear.
- `test/core/explain.test.ts` gates the data↔core contract: every `ruleId`, every `inputs[].key` and every `flags[]` value core emits must exist in `data/ui/why/core.en.json`, so a core rename cannot silently orphan a write-up.
- Two new copy keys (`why.showWork`, `why.close`, `why.curious`) live in `copy.en.json`; `copy.types.ts` is regenerated. **No CSS in this task** — the `.why-*` class names are hooks for the review/island screens that mount them (Tasks 12/21).

### Task 12: Chrome components

**Files:**
- Create: `src/ui/components/{JourneyLine,DynamicIsland,SealButton,LedgerRow,ThemeToggle}/index.tsx`
- Test: `test/ui/components/chrome.test.tsx` (`// @vitest-environment jsdom`)

- [ ] **Step 1: Failing test** — JourneyLine marks the current stop from a manifest fixture; the island shows the **chosen** regime's estimate with the estimate label (never "final"); SealButton fires once per press; LedgerRow renders all three states; the toggle flips `document.documentElement.dataset.theme`. **This task turns the copy gates (a)/(b) on** — the gate test asserts they are active from here on.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): chrome components`.
- **JourneyLine takes `stops` as props** (`{id, labelKey}[]` + `current`), not `loadStory()`: scene *names* are copy keys that do not exist yet, and inventing seven now would be speculative. It marks `aria-current="step"` on the current stop and `data-state` `done`/`current`/`todo`. Task 13 supplies real stops.
- **`DynamicIsland` takes `{regime, taxPaise}`**, not the whole `IslandVM`: total income has no home in the island yet, and an unused prop is dead weight. It renders the regime, the label, the figure, the ESTIMATE badge and the caveat — never the word "final", never payable/refund (D1).
- **`SealButton` binds `onClick` only** (a native button turns Enter/Space into a click), calls `onSeal` once, and is `disabled` when `sealed` — so a row cannot be sealed twice, and there is no pointer handler to double-count a press.
- **`LedgerRow` is presentational** (no seal handler): the ledger scene owns the event (Task 16). `data-state` carries `sealed|unsealed|ask` for the styling law; a known source renders its copy tag from the `source.*` keys, and an unknown source name renders raw rather than vanishing.
- **`ThemeToggle` reads the theme from the document root** (set pre-paint by the bootstrap), falling back to the stored key then `prefers-color-scheme`; a press calls `applyTheme` + `storeTheme` so a reload keeps it.
- New copy keys: `island.regime.old`, `island.regime.new`, `island.tax.label`, `source.{ais,bank,broker,engine,form16,manual,prefill,summary}` (25 keys total). Gate A's live-on-real-sources assertion is what "the gates are on" means from here.
- Still no CSS: `.journey-line`, `.dynamic-island`, `.seal-button`, `.ledger-row`, `.theme-toggle` classes are hooks for the screens that mount them.

### Task 13: Scene — dropHero (two doors + dropzone)

**Files:**
- Create: `src/ui/scenes/dropHero/index.tsx` + `contract.ts`
- Modify: `data/ui/story.en.json` (dropHero `pending` off)
- Test: `test/ui/scenes/dropHero/index.test.tsx` (mirror 1:1)

- [ ] **Step 1: Failing test** — choosing *empty-handed* sets `door: 'empty'` and advances; dropping a PDF + JSON pair calls `runFilingPipeline` with both files; an unknown extension surfaces the classification warning as a visible row; **a file set with no usable input refuses with a visible row** (no zero return).
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): dropHero scene with two doors`.
- **Props are `{onNext, run?}`, not `SceneProps<VM>`** — the scene reads the session store itself (door, warnings) and the VM shape has nothing to add. Task 21's runner will reconcile the two; recorded rather than invented now.
- **The dropzone is a labelled `<input type="file" multiple>`**, not a DataTransfer drop handler: native keyboard access, no jsdom polyfill, and `accept` steers the browser to the three formats classification understands.
- **Classification runs in the runner, not the scene** (see the Task 8 note): the scene renders `reasons` then `warnings` as rows, so a skipped `.txt` and a refusal both reach the user, and no result is stored on a refusal.
- Advancing: the empty-handed door stores `door: 'empty'` then `onNext()`; the papers door advances only after a **committed** result, so a refusal keeps the user on the scene with the row explaining why.
- `dropHero` is off `pending`; the manifest gate (a built scene may not stay pending) enforces the flip.

### Task 14: Scene — docGuides

**Files:**
- Create: `data/ui/guides/{prefill,form16,broker}.en.json`, `src/ui/scenes/docGuides/index.tsx` + `contract.ts`
- Test: `test/ui/scenes/docGuides/index.test.tsx`

- [ ] **Step 1: Failing test** — each guide parses to the declared shape; steps render in order; the return action routes to `dropHero`.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): docGuides pull-guide scenes`.
- **The three guides are validated at module load** by `parseGuide(input, expectedId)`: non-empty `title`/`intro`, a non-empty `steps` array of non-empty strings, and a file `id` that matches the key it was loaded under. Bad data throws `GuideError` at import — a build error, never a blank guide. `data/ui/guides/*.en.json` stay pure data.
- **The guide text deliberately avoids naming portal menus.** Exact menu paths change every assessment year and an unverified path is worse than a generic instruction; every step describes the action without asserting a specific label.
- The form16 guide states the product's real constraint (one certificate at a time, main employer first) instead of implying multi-employer parsing that Task 8's classifier explicitly refuses.
- `DocGuides` takes `{guide, onBack}`; the runner maps `onBack` to `dropHero`. `docGuides` is off `pending`.

### Task 15: Scene — extraction (live receipt)

**Files:**
- Create: `src/ui/scenes/extraction/index.tsx` + `contract.ts`
- Test: `test/ui/scenes/extraction/index.test.tsx`

- [ ] **Step 1: Failing test** — with a `PipelineResult` in the store, rows render with source tags and counts; without it, the empty state shows and offers `docGuides`.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): extraction live-receipt scene`.
- **The receipt only claims what `PipelineResult` actually records.** It has no per-document contribution count and no provenance list (reconciliation returns `use[]`, but the pipeline keeps only `alerts[]`), so the scene builds its rows from the evidence that exists: cross-source disagreements (`alerts`, both sources and both values), the prefill rows the mapper refused or did not recognise (`prefill.errors`, `prefill.unknownKeys`), and the warnings (deduped across both sides, which usually carry the same text). Adding a per-source tally would have meant a core change outside this task — and printing "Form 16 · 0 rows" for a source the pipeline does not count would be a lie.
- Warnings are deduped by value across `result.warnings`, `forms.old.warnings` and `forms.new.warnings`; the group count is the deduped length.
- `clean` means **no disagreements and nothing refused**, not "no groups at all": a result carrying only warnings still says "Nothing disagreed between your papers", which is true.
- Empty state (no result in the store) shows the title/body copy and offers the pull guides via `onGuides`; the runner maps it to `docGuides`.
- New copy keys: `receipt.clean`, `receipt.conflicts`, `receipt.prefill`, `receipt.warnings`, `receipt.empty.title`, `receipt.empty.body`, `receipt.guides` (37 keys). `sourceTagLabel()` moved to `src/ui/components/sourceTag.ts` so the receipt and `LedgerRow` resolve source tags identically; `LedgerRow` keeps the unknown-source-shows-raw behaviour its test pins.
- `extraction` is off `pending`.

### Task 16: Scene — review (ledger chapters, four forms)

**Files:**
- Create: `src/ui/scenes/review/index.tsx` + `contract.ts`
- Test: `test/ui/scenes/review/index.test.tsx`

- [ ] **Step 1: Failing test** — chapters render only for heads present in the VM fixture (heads come from the manifest, never hardcoded per form); sealing a row persists to the store; an `ask` row's fix path emits an edit event carrying the row id; a 112A row shows both dates.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): review ledger chapters, four-form composed`.
- **Head order comes from the form manifest, read through `src/ui/session/heads.ts`** (`registerPlugins(ALL_PLUGINS).manifestFor(form)`). No per-form head list exists in the UI, so adding a form cannot silently change which chapters render. `orderChapters(form, chapters)` also drops chapters with no rows (an empty chapter is not a chapter) and drops a head the form does not compose — a stray chapter cannot invent a schedule.
- **Row 112A carries a date pair.** `ReviewRow` gained `dates?: { acquired, transferred }` in `src/ui/session/vm.ts` and `LedgerRow` renders both as `<time datetime>` elements with `ledger.acquired` / `ledger.transferred` labels; one date alone would be unreviewable because the holding period decides the rate.
- **Sealing writes to the store** (`sealedRows`, deduped) and the row reads back through `applySeals`, so a seal survives leaving and returning to the scene. The sealed row's `SealButton` disables itself (Task 12), and an `ask` row renders **`Answer this` instead of a seal button** — `applySeals` keeps it `ask` even when the store already lists its id, which the test pins.
- **An `ask` row's fix path is `onEdit(rowId)`**, a callback the runner owns; the scene never decides where a fix is entered.
- Row labels resolve through the copy deck (`ledger.grossSalary`, `ledger.equityProceeds`); a test asserts the raw key never reaches the DOM. Deck at 42 keys.
- `review` is off `pending`. The chapters themselves are a **VM prop** here — the mapper from a compiled return to chapters is Task 21's job, and a scene test proves the rendering contract without pretending that mapping exists yet.

### Task 17: Scene — questions (gaps + the full manual path)

**Files:**
- Create: `src/ui/scenes/questions/index.tsx` + `contract.ts`, `src/ui/session/answers.ts`
- Test: `test/ui/scenes/questions/index.test.tsx`, `test/ui/session/answers.test.ts`

- [ ] **Step 1: Failing test** — `buildManualInputs(answers)` maps: DOB → `manualIdentity.dob`; **father name / capacity / place → `verification`** (v1 never collected these, so every UI return failed L2's `core.verification-complete` rule); 10-IEA → `regimeAnswer`; salary/employer → `manualCertificate`; NPS → `manual.deductionsOld` **with `manual.basicPlusDa`** (else the engine throws `NPS_BASIC_DA_REQUIRED`); credits → `taxPayments`/`tdsTcs`; property count → `hpCount`; **`today` is an injectable seam** (tests pin `2026-07-01`); and a full manual answer set compiles to a return with **`runs.L2.pass === true`**.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** — the declaration is typed by the user, never auto-filled (D45).
- [ ] **Step 4: Gate + Commit** — `feat(ui): questions scene + answers→inputs mapper`.
- **The L2 gate is real now**: a full manual answer set (PAN/name/DOB, employer + gross salary, the declaration) compiles through `compilePipeline` and both sides report `runs.L2.pass === true` with empty `errors`. That closes B3/B4 for the empty-handed door.
- **The manual certificate needs the section-10 split, not just a total.** The summary reader refuses an unreadable retirement/allowance split (`Form 16: the section-10 retirement exemption split is unreadable`), so `ManualAnswers` carries `exemptions` (total) and `retirementExemptions` (the part), and the mapper sets `exemptAllowances = total − retirement`. All-one-bucket would silently change old-regime deductibility; retirement over total throws.
- **`basicPlusDa` is mandatory with NPS** and the mapper throws rather than sending NPS without the base the engine caps against (`NPS_BASIC_DA_REQUIRED`).
- **Store race fixed at the root** (`src/ui/session/store.ts`): `saveSession` now publishes synchronously and queues the IndexedDB write behind the previous one. Before, it awaited the write before publishing, so two edits arriving inside one tick both merged against the stale `current` and the later save dropped the earlier field — the questions test caught it with three fast changes. `clearSession`/`deleteAllMyData` join the same queue so a pending write cannot resurrect cleared data. Regression test added to `db.test.ts`.
- **The scene merges answers against `getSession()`**, never against the render snapshot, for the same reason.
- **Money in, integer paise out**: `parseRupeesToPaise('12,00,000') → 120000000`, tolerating `₹`/commas, refusing >2 decimals/negatives/junk with a visible row instead of storing zero.
- **D45**: the declaration fields (`q.fatherName`, `q.capacity`, `q.place`) start empty even when the identity is known, and `Build the return` stays disabled while any is missing, with the missing facts named in a `data-missing` list.
- Deck at 74 keys; `questions` is off `pending`.

### Task 18: Scene — regimeCompare (advisory pick, user confirms)

**Files:**
- Create: `src/ui/scenes/regimeCompare/index.tsx` + `contract.ts`
- Test: `test/ui/scenes/regimeCompare/index.test.tsx`

- [ ] **Step 1: Failing test** — bars scale to the VM paise with a **zero guard** (both sides ₹0 → height 0, never `NaN`); the recommended side shows the reason copy; **no confirm is pre-selected**; confirming writes `chosenRegime` to the store.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): regimeCompare scene`.
- **Bars are scaled against the larger tax, not the income**, and `barHeight` returns 0 when both sides are 0 — the NaN case a naive `paise / max` would produce on a nil return.
- **Nothing is pre-selected, including the recommendation**: both radios start unchecked and `Use this regime` starts disabled, so confirming is always a deliberate act. The recommendation only carries a `Recommended:` badge and a reason line.
- **Reason copy is keyed by the engine's codes** (`lower_total`, `belated_locked`, `tie_default_new` → `regime.reason.lowerTotal|belatedLocked|tieDefaultNew`); an unknown code renders raw rather than disappearing. The deck's key pattern forbids snake_case segments, which is why the deck keys are camelCase while the codes stay as the engine emits them.
- `RegimeCompare` derives its VM from the stored `PipelineResult` (`toRegimeVM`) and has an empty state when there is no return yet; confirming writes `chosenRegime` and advances. Deck at 84 keys; `regimeCompare` is off `pending`.

### Task 19: Scene — downloadGuide (file + 2-minute guide)

**Files:**
- Create: `src/ui/scenes/downloadGuide/index.tsx` + `contract.ts`, `data/ui/guides/utility-import.en.json`
- Test: `test/ui/scenes/downloadGuide/index.test.tsx`

- [ ] **Step 1: Failing test** — the download payload equals the **chosen** regime's `json` (deep-equal) with the filename `${form}-AY2026-27.json` (v1's `ITR-<form>-…` produced `ITR-ITR-1-…`); **L1/L2 rows render verbatim, L3 renders as the fixed "utility template check pending (AY-2026)" line and never as a pass/fail verdict**; the estimate label and the D1 caveat are present; warnings are listed; "Delete my data" calls `deleteAllMyData()` and shows the confirmation copy.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): downloadGuide scene`.
- **The file is a `data:` URL on an `<a download>`.** No Blob/`URL.createObjectURL` plumbing, nothing leaves the page, and the test can decode the href and deep-compare it with the chosen side's `json` — the download is verifiable in jsdom instead of being another untested browser path.
- **Filename is `${form}-AY2026-27.json`** built from `side.form`, so `ITR-1-AY2026-27.json` — the v1 `ITR-<form>` prefix would have produced `ITR-ITR-1-…`. Pinned for ITR-1 and ITR-4.
- **L3 has no verdict shape at all**: the L3 block renders the fixed `Utility template check pending (AY-2026)` line, carries no `data-verdict`, and the test asserts the block contains neither "pass" nor "fail" — the D46 gap cannot be read as a result even by accident.
- **L1/L2 render verbatim**, status plus every error string, and the estimate badge + D1 caveat sit above the file.
- **Delete my data** calls `deleteAllMyData()` and replaces the scene with the confirmation copy; the test asserts the store is emptied (result null, answers `{}`) rather than trusting the button.
- The utility import guide lives in `data/ui/guides/utility-import.en.json` and is validated by the same `parseGuide` as the document guides (its `GuideId` is `utility`; `listGuides()` still returns only the three dropzone documents).
- With no `chosenRegime` the scene offers no file and says a regime must be chosen first. Deck at 102 keys; `downloadGuide` is off `pending`, so `pending` is now empty.

### Task 20: Scene — manualReview (never a dead end)

**Files:**
- Create: `src/ui/scenes/manualReview/index.tsx` + `contract.ts`
- Test: `test/ui/scenes/manualReview/index.test.tsx`

- [ ] **Step 1: Failing test** — reasons render from the VM; export contains the current answers + warnings; the back paths route correctly; a runner error envelope sets the scene to `manualReview`.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): manualReview scene`.
- **The scene entered the story manifest.** `SceneId` gained `manualReview` and `data/ui/story.en.json` lists it last (all four forms, both doors) — without that, the manifest gate's folder↔built comparison has an unaccounted folder, which is exactly how it failed. `test/ui/scenes/manifest.test.ts` EXPECTED now names it as the error branch.
- **`toManualReviewVM(outcome)`** maps a runner error envelope (`code`, `reasons`, `warnings`) straight onto the scene's props, so the same screen serves a refusal, a typed pipeline error and a thrown runner.
- Every reason renders in order with a `data-reason` attribute and the original text (file names included), so nothing is paraphrased away.
- **Two ways out, always**: `Back to my answers` (the runner returns to `questions`, answers intact) and `Start again`. A data-URL export of `exportSession()` gives the user their answers and warnings as a file — the test decodes it and checks the answers, the door and that the stored warning survived (the export legitimately also carries the storage warning jsdom produces).
- All text comes from `stuck.*` deck keys (102 total).

### Task 21: Runner + app page (story spine, chrome, theme)

**Files:**
- Create: `src/ui/scenes/_runner.tsx`, `src/pages/app.astro`, `src/pages/_layout.astro` (**thin shell only** — the theme bootstrap call lives in `src/ui/theme/bootstrap.ts`; architecture says pages are "routes only, thin shells, zero logic")
- Test: `test/ui/scenes/runner.test.tsx`

- [ ] **Step 1: Failing test** — with a `papers` door and a manifest fixture, the runner renders chapters in manifest order and hides empty-door-only scenes; an answer change schedules one re-run; a `manual_review_needed` envelope switches to the error scene; the manifest has zero `pending` flags; **a reload with no persisted fragments routes to `dropHero` with a visible row** (never a stale result served silently).
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Gate + Commit** — `feat(ui): story runner + /app page + theme bootstrap`.
- **The ledger mapper now exists** (`src/ui/session/ledger.ts`, `test/ui/session/ledger.test.ts`): `toReviewLedger(result, regime)` reads the figures back from the **written form** through `readTotals` — the same reader core uses — never from the engine. It unwraps the utility envelope (`json.ITR.ITR1`) and throws a `FormTotalsError` for a side with no form root or no totals, so the runner can show the error scene instead of an empty ledger. Today it populates the **taxes** chapter (tax and interest, TDS, TCS, advance, self-assessment, refund/payable); salary and deductions chapters need per-form path readers the sections own, and are not invented here.
- **The runner reads the live store inside handlers**, not the render closure: the empty door saves `door` and then calls `onNext` in the same tick, so a closure read picked the papers branch. That was a real bug the first test caught (`expected 'extraction' to be 'questions'`).
- **A reload is not a resume.** With `fragments === null` the runner forces `dropHero` and shows `runner.lost` whenever a stored result was dropped — a stale return is never served silently. Resume-by-fragments belongs to whoever writes fragments; nothing does yet, so there is no resume branch to leave unreachable.
- **One compile per answer burst**: the answers effect is keyed on `JSON.stringify(session.answers)`, runs only in `questions` on the empty door, and debounces 300 ms, so a keystroke burst yields exactly one run (asserted with fake timers: 1 call, `[]` files, `manualIdentity.pan` mapped).
- **The spine supplies the forward action only where a scene has none** (`extraction → review`, `review → regimeCompare`); `questions`, `regimeCompare` and `downloadGuide` advance through their own controls.
- **`JourneyLine` gained `data-stop={id}`** so the spine's order is assertable; the chapter list is the manifest filtered by the chosen door (empty hides `docGuides` and `extraction`).
- **Both entry points into the real runner are lazy** (`_runner.tsx`, `dropHero/index.tsx`): `runFiling` carries xlsx and pdf.js, so it loads on first use instead of with the page. `/app` first load is now `_runner` 287.8 kB / 94 kB gzip (+ React client 44 kB gzip) and the runner chunk is 1.97 MB / 411 kB gzip, fetched when a door is used. **Still open (filed as D47):** the main-thread fallback (`compileFiling`) is what makes that chunk heavy; splitting xlsx/pdf.js out of it is a follow-up, and the budget script only measures `/`.
- **`vite.worker.format: 'es'`** in `astro.config.mjs`: the worker bundle code-splits once xlsx is in it, and the default IIFE format cannot express that — the first real `astro build` that included the runner failed on it.
- **`bootstrap.ts` already existed** (Task 3) with `bootstrapTheme(root, prefersDark)` reading the stored theme itself; it was extended, not replaced, to also set `data-motion`, and `bootOnThisPage()` is the call `app.astro` makes so the page stays a thin shell. Deck at 122 keys; pages are `src/pages/_layout.astro` (non-routed shell) and `src/pages/app.astro` (`Runner client:only="react"`).

### Task 22: Landing page (the art piece)

**Files:**
- Create: `src/ui/scenes/_landing.tsx`
- Modify: `src/pages/index.astro` (hydrate `<LandingRoot client:load />`)
- Test: `test/ui/scenes/landing.test.tsx`

- [ ] **Step 1: Failing test** — hero renders the one-liner + 0-bytes badge; the price card shows all four prices and all six rules; the honest walls list every wedge §4 item; the door CTA points to `/app`. **The price card is build-only**: `Docs/ITRBridge-wedge-and-pricing.md` is still "pending founder approval" and its §5 gate requires payments before the card goes live, so the card renders behind a "not yet for sale" copy key until the founder unlocks it.
- [ ] **Step 2: Run → FAIL** · **Step 3: Implement** · **Step 4: Budget check** — `npm run budget` under 400 KB brotli for `/` · **Step 5: Gate + Commit** — `feat(ui): landing scroll-trailer + static trust sections`.
- **The price card's data lives in `data/ui/pricing.en.json`, not in the component**: four rows (`{form, pricePaise, whyKey}` with paise integers), the six rule keys, the five wall keys, and `unlocked: false`. The founder unlocks the card by flipping that one flag — `data-for-sale` flips with it and the "not yet for sale" line disappears; no copy or code changes. This is the wedge §5 gate (payments) expressed as data.
- **No rupee figure exists outside the price card**, and the test proves it: every `formatRupees` string on the page is counted inside the card and the trailer + walls are asserted free of `₹`. The spec's illustrative "New saves ₹18,300" is *not* shipped — the trailer says the cheaper side glows and the choice stays with the user, because a landing page has no computed return behind it.
- **The budget script was under-measuring `/` and that was fixed first** (`scripts/check-budget.mjs`): it followed only `src`/`href`, so a `client:load` island — which Astro references through `component-url`/`renderer-url` attributes, not `<script src>` — was invisible. It now follows those attributes plus every transitive static import, and skips non-file links like the `/app` CTA (which is what surfaced the `EISDIR` on the first run). `/` measures **295.7 KB / 400 KB** with the island counted: fonts 206 KB, the shared copy+framer chunk 42.9 KB, the React client 37.7 KB, the landing island 1.1 KB. The 206.9 KB figure reported for Tasks 17–21 was fonts + HTML + CSS only.
- **Deck at 156 keys**; new groups are `landing.*`, `price.*`, `wall.*`. Gate A rejects template keys (`landing.scene.${id}.kicker`), so the five trailer chapters are an explicit `{id, kicker, line}` table of `CopyKey`s.
- **Ambient motion is a DOM fact, not a CSS claim**: two `[data-ambient]` nodes render only when `useMotionPrefs().reduced` is false, so Task 23's reduced-motion assertion has something real to assert (`prefers-reduced-motion` also disables the CSS animations, but the nodes are gone, which is the stronger statement).
- **Pages now share `_layout.astro`**, which carries `ledger.css` and the `bootOnThisPage()` call; `index.astro` adds `landing.css` and hydrates `<LandingRoot client:load />`, `app.astro` stays `client:only="react"`. The theme bootstrap no longer lives in `app.astro` alone.

### Task 23: Playwright smoke + reduced-motion + budget + zero-network gate

**Files:**
- Create: `playwright.config.ts`, `test/e2e-ui/journey.spec.ts`, `scripts/check-budget.mjs`
- Modify: `package.json` (`"test:e2e"`, `"budget"`)
- Test: the specs are the tests (excluded from Vitest by Task 1's `exclude`)

- [ ] **Step 1: Write the failing specs** — (a) journey: `/` → door → drop → extraction → review (seal one row) → questions → regime → download (the download event fires); (b) reduced motion: `reducedMotion: 'reduce'` → `document.documentElement.dataset.motion === 'reduced'` and no ambient nodes present (the DOM signal from Task 3, not a CSS `animation-play-state` assertion, which would be vacuous for JS-driven loops); (c) **zero network**: no request leaves the origin on `/` or `/app`; (d) budget: brotli-compressed transferred bytes for `/` < 400 KB.
- [ ] **Step 2: Tooling** — `@playwright/test` is a **new** dev dependency (the spec's "already in repo" was wrong): `npx playwright install chromium` in the setup step, and `playwright.config.ts` sets `webServer: { command: 'npm run build && npx astro preview', url: 'http://localhost:4321', reuseExistingServer: true }` (v1 said "run against astro preview" without specifying the server).
- [ ] **Step 3: Fixtures — founder-gated** — the repo's only Form 16 fixtures are `test/fixtures/form16/cleartax_sample.pdf` (FY 2021-22) and `traces_partb_sample.pdf` (FY 2018-19); the pipeline refuses any certificate whose FY is not `2025-26`, so both land on `manualReview`. Use a **founder-supplied AY 2025-26 certificate**, or a founder-approved `Form16Summary` **JSON fixture (data, not a fabricated document)**. Until one exists, the PDF-drop leg of the journey spec is marked `test.skip` with the reason — never fabricate a certificate (AGENTS: founder-gated inputs).
- [ ] **Step 4: Full gate** — `npm run copy:types && npx vitest run && npx tsc --noEmit && npx astro build && npm run budget && npx playwright test` green · **Step 5: Commit** — `test(ui): journey smoke, reduced-motion, zero-network, landing budget`.
  This is a **journey smoke**, not pilot readiness: the pilot gate stays closed until D46 and the D1 citation are resolved.
- **Landed:** `playwright.config.ts` (port **4328**, `webServer: npm run build && astro preview`, `reuseExistingServer` off in CI), `test/e2e-ui/journey.spec.ts` (5 tests + 1 founder-gated skip), `"test:e2e": "playwright test"`, and `test-results/` + `playwright-report/` in `.gitignore`. `@playwright/test@1.64.1` was already in `devDependencies` from the scaffolding task, but the installed browser was build 1208 while 1.64.1 wants **1248** — `npx playwright install chromium` was still required (Step 2's "new dependency" was wrong twice over: the dep existed, the browser did not).
- **The browser found three real defects the unit tests could not**, all fixed at the root:
  1. **The empty-handed door could never compile.** `runFiling([], manualInputs)` refused with `no_usable_input` ("No files were given.") because `classifyFiles` decides on files alone. `runFiling` now lets a refusal stand only when the caller brought no facts of their own (`Object.keys(inputs)` beyond `today`); an `unreadable_file` refusal always stands. Pinned in `test/ui/session/runFiling.test.ts` both ways.
  2. **Money fields echoed paise back into the input**, so typing rupees was impossible past the first keystroke. `rupeesText(paise)` is the exact inverse of `parseRupeesToPaise` (integer arithmetic, round-trip pinned) and the questions scene keeps the typed text locally instead of re-deriving it from the store.
  3. **The manual path produced a return that fails L1**: `PersonalInfo.Address` needs `ResidenceNo`, `LocalityOrArea`, `CityOrTownOrDistrict`, `StateCode` (the 2-digit enum from `data/cbdt/ITR-1_2026_Main_V1.1.json`), `CountryCode` (free text; `'91'`, filled by the mapper because v1 is resident-only) and `EmailAddress`. Those six facts are now questions (`q.email`, `q.residenceNo`, `q.localityOrArea`, `q.cityOrTownOrDistrict`, `q.stateCode`) and part of `readyToCompile`, so the empty-handed journey reaches **L1 pass and L2 pass**. Task 17's "L2 pass" criterion had been met while L1 was failing.
- **The auto re-run is gated on `readyToCompile`** (`src/ui/session/answers.ts`): a keystroke burst only compiles once the required facts are in, so a half-typed form never lands on the error scene. Two runner tests pin it (a complete burst compiles once; a PAN alone compiles nothing and stays on `questions`).
- **The journey spec asserts the honest L3 state**: `[data-layer="L3"] [data-verdict]` has count 0 and the fixed pending line is visible — D46 still forbids an L3 verdict.
- **Zero-network** is asserted on both `/` and `/app` by collecting every request and rejecting anything outside `127.0.0.1:4328` (`data:`/`blob:` exempt); the landing budget assertion runs `scripts/check-budget.mjs` from inside the spec, so `test:e2e` cannot pass with a blown budget.

### Task 24: Close-out

**Files:**
- Modify: `Docs/ITRBridge-deferred.md` (D8 row: the worker-context pdf.js fix; the browser check still OPEN), `Docs/ITRBridge-rules-audit.md` (if the core change in Task 10 adds a statutory surface — it does not, so no new audit row), `AGENTS.md` (status: UI phase state, pilot gate, what is still open)

- [ ] **Step 1: Update statuses** — D8 stays **PARTIAL** until a human runs the browser check (the code fix is not the check); D46/D28/D29 unchanged; note the UI phase as built-but-not-piloted.
- [ ] **Step 2: Run the full gate** — `npm run copy:types && npx vitest run && npx tsc --noEmit && npx astro build` green.
- [ ] **Step 3: Commit** — `docs(deferred): record the UI phase state and the still-open gates` (name the files explicitly; `git add Docs/` would sweep the untracked plan and spec).
- **Landed:** `Docs/ITRBridge-deferred.md` gained a **UI phase (built, not piloted)** block — D8/D46/D47/D48 named, plus the three things that are open without a D-number (taxes-only ledger, the founder-gated PDF-drop leg, `unlocked: false`) — and `AGENTS.md`'s status section now states what exists, what the gates are, and exactly what keeps the pilot closed. D1 stays **PARTIAL**, D8 stays **PARTIAL** (the code fix was never the browser check), D46/D28/D29 unchanged. No audit row: the UI phase touched no statutory rule, the engine, the golden set or `data/cbdt/`.
- **Gate as run:** `copy:types` → `vitest` 1030/1030 → `tsc --noEmit` clean → `astro build` clean → `budget` 295.9 KB / 400 KB → `playwright` 5 passed + 1 skipped. That is the honest gate for this plan; `playwright` and `budget` are extra to Step 2's list because Task 23 created them.

---

## Appendix A — Independent review findings, and where each is applied

**Blockers (11):**
| # | Finding | Applied in |
|---|---|---|
| B1 | Vitest never collected `.tsx`; the Playwright `.spec.ts` was collected by Vitest | Task 1 (config + a config pin) |
| B2 | `src/ui/theme/` unapproved; the UI amendment was uncommitted | Task 0 (law committed first; `theme/` added) |
| B3 | Empty-handed door has no salary/employer carrier; `manual.salary` is refused | Task 10 (`manualCertificate`) + Task 17 |
| B4 | `verification` never collected → L2 fails on every UI return | Task 17 (declaration step + L2-pass assertion) |
| B5 | Worker message could not carry the inputs; a promise cannot express a stale drop | Task 8 (`inputs` + `status:'stale'`) |
| B6 | L3 rendered as a validation result while D46 fails it always | Task 9/19 (`l3Pending` + fixed copy line) |
| B7 | A final payable/refund figure shown while D1 is PARTIAL | Global Constraints + Task 11/12/19 (estimate label + `fee234i_unaudited` flag) |
| B8 | pdf.js could not start inside the filing worker (window-gated guard) | Task 8 (worker-context guard + test) |
| B9 | Task 1's `index.astro` referenced `LandingRoot` before Task 22 | Task 1 (static copy only) |
| B10 | `@types/react` / `@types/react-dom` missing | Global Constraints (named deps) |
| B11 | Task 23 not executable: no dep/install/webServer; fixtures are the wrong FY | Task 23 (dep + install + webServer + founder-gated fixture) |

**Major (19):** M1 chosen-regime state → Task 7/9/18 · M2 `leftovers` invented → Task 9 · M3 refund/payable not in `totals` → Task 10 `readTotals` · M4 label prose in core → Task 0/10 (key-based) · M5 spring float → Task 6 · M6 gates reject own files → Global Constraints (scoped gates) · M7 wrong money figure → Task 6 · M8 reload cannot re-run → Task 7 (persisted fragments) + Task 21 · M9 silent inline fallback → Task 8 · M10 plugin array duplication → Task 10 (`src/forms/plugins.ts`) · M11 `copy:types` not in the gate → Task 4 (hooks) · M12 vacuous reduced-motion assertion → Task 3 (`data-motion`) + Task 23 · M13 400 KB budget undefined → Task 2/22/23 (brotli metric + caps) · M14 zero-bar NaN → Task 18 · M15 delete/quota scope → Task 7 · M16 "data-driven gaps" impossible → Task 0 (spec §5) + Task 17 · M17 tsconfig extend risk → Task 1 (explicit block) · M18 badge not enforced → Task 23 (request assertion) · M19 hand-built fixtures / unpinned `today` → Task 9/17 (real compile, pinned date).

**Minor (16):** wrong e2e line ref → Task 8/10 (canonical export, no line ref) · test mirror 1:1 → Task 13–21 (`test/ui/scenes/<id>/index.test.tsx`) · `test/e2e-ui` outside the mirror → Task 1 (`exclude`) + Task 23 · layout logic → Task 21 (`src/ui/theme/bootstrap.ts`) · scene-root `_` files → Task 0/5 (recorded exception) · undefined VM types → Task 9 · layer typing → Task 9 · theme test env → Task 2 · `pending` allowlist → Task 5 · copy gates vacuous → Task 4/12 · double `ITR-` filename → Task 19 · `ay` source → Task 9 (copy data) · wedge not approved → Task 22 (build-only price card) · "pilot-readiness" wording → Task 23 (journey smoke) · no `astro check` → **not adoptable here**: TS 7 has no compiler API, so `.astro` is build-checked and TS/TSX is `tsc`-checked (Global Constraints) · `hpCount`/`disqualifiers` → Task 17.

## Self-Review

1. **Spec coverage:** unchanged from v1, with the §5/§8/§11 corrections recorded in Task 0 and Appendix A.
2. **Step scan:** every step is one action with a checkable result.
3. **Type consistency:** `runFilingPipeline` (T8) → T13/T17/T20/T21; the VM mappers (T9) → T15–T21; `ExplanationRef`/`readTotals`/`ALL_PLUGINS`/`manualCertificate` (T10) → T8/T9/T11/T17; `CopyKey`/`resolveCopy` (T4) → all scenes; `loadStory`/`SceneId` (T5) → T12/T21; `SessionState` (T7) → T8+; `MoneyFig`/`formatRupees` (T6) → T12/T18/T22; `buildManualInputs` (T17) → T21.
4. **Review Focus:** all five lines pinned (T8 stale envelope, T7 IDB open+quota, T20 manualReview, T10/T17 manual path + L2 pass, T3/T23 reduced motion).
5. **Proportion:** the plan grew by design — each blocker added a task step, a core contract, or a gate.
