# ITRBridge — UI Architecture & Design Spec (2026-10-27)

> Status: founder-approved design (brainstormed and section-approved in-session, 2026-10-27).
> This document is the **UI architecture amendment** required by AGENTS.md before any UI scaffolding.
> On approval it amends `Docs/ITRBridge-architecture.md` (§3 folder law gains `src/pages/`, `src/ui/`,
> `data/ui/`) and supersedes the v1 §4 token lock (Obsidian-only) with the theme-aware Ledger system.
> Subordinate to: master-blueprint-v2 (product decisions), architecture (module law), wedge-and-pricing
> (brand/price rules). Red-lines unchanged: dumb pipe, browser-only plane of truth, paise integers,
> no silent anything.

---

## 1. Scope

**In scope — this phase:**
1. The **landing page** — a scroll-driven cinematic trailer (the "art piece") that ends at the dropzone.
2. The **app journey** — the 4-stage locked flow (drop → extraction → review/questions → regime compare →
   download + 2-minute utility-import guide), extended with the review-ledger chapters.

**Out of scope (explicit):** programmatic SEO pages (later phase), payments plug (blueprint Appendix B,
deferred), Hindi/Hinglish (copy layer is i18n-ready; data-only later), user accounts (never), analytics/tracker
calls of any kind in v1.

## 2. Design pillars (locked in brainstorming)

1. **Understanding is the product; the JSON is the receipt.** Every figure drills to its *why* — what was
   computed, from which inputs, under which rule, in plain words.
2. **Zero jargon — explain like to a kid.** Statutory terms (80D, 10(13A), 234F) never lead; they live in
   expandable "for the curious" layers.
3. **One story spine, two doors.** *"I have papers"* (dropzone fast path) and *"empty-handed"* (full manual
   path) run through the same animated story timeline. Missing info after parsing becomes scenes in the
   story, never error pages.
4. **Document-hunting guides are part of the journey.** Step-by-step pull guides (Prefill.json from the ITD
   portal, Form 16 from HR, broker P&L) that return the user to the dropzone.
5. **Review is a ledger, not a form** (the ClearTax good idea, done better): per-income-head chapters
   pre-filled with the user's real parsed data, each row confirm-or-fix, unsure rows asked plainly.
6. **Code/data separation + plugin UI**, mirroring the core's module law: copy, guides, story order and
   why-prose are pure data; UI islands are isolated modules behind contracts; UI imports `core` only.
7. **Everything is alive** — ambient motion with no input, choreographed response to every interaction,
   visible causal ripples from every edit.

## 3. Art direction — "The Ledger"

India's tax heritage is official paper: ledgers, stamp paper, embossed seals. Rendered as gallery-grade
editorial design. Distinctive — no fintech occupies this register.

### 3.1 Theme system (amends v1 §4 Obsidian-only lock)

| Token | Light (default via device) | Dark |
|---|---|---|
| Canvas | bone paper `#F7F5F0` | warm ink `#12100C` |
| Ink | warm black `#16140F` | bone `#F7F5F0` |
| Ink secondary | `#57534A` | `#A8A396` |
| Hairline | `#DDD8CC` | `#2A2721` |
| Card | `#FFFEFA` | `#1A1712` |
| Seal emerald (accent) | `#0F5132` (deep, desaturated) | same + lighter text tint |
| Gold (stamps, validation) | `#B08D57` | same |

- **Default = `prefers-color-scheme`; toggle on every screen; choice remembered in `localStorage`
  (`itrbridge.theme`).** A pre-paint read must be synchronous, which IndexedDB cannot be — a display
  preference is the one thing that may use `localStorage`; it never leaves the browser.
- Emerald is used with discipline (seals, progress, key figures). Gold marks stamps and validation states.

### 3.2 Typography

- **Fraunces** (variable serif) — chapter headlines, story moments, italic accents. Kills the AI-SaaS look.
- **Space Grotesk** — UI body, labels, buttons.
- **JetBrains Mono** — every figure, PAN, ticker, badge (v1 lock carried).
- All fonts **self-hosted woff2 in `public/fonts/`** — no Google CDN call, so "0 bytes uploaded" stays
  literally true.

### 3.3 Material & signature elements

- Paper grain (SVG noise overlay), hairline rules, layered paper stacks with real soft shadows.
- **The Seal** — an embossed emerald wax-seal stamped *"CBDT SCHEMA · VALID · AY 2026-27"* — is the
  signature moment: it is the confirm gesture (seal-press per ledger row) and the final validation stamp.
  It replaces every generic green tick in the product.
- **Anti-slop law (hard rules):** no purple-blue gradients · no neon-glow spam · no 3D blobs/clay · no
  glassmorphism stacking · no stock illustration · no generic SaaS hero layout · no chatbot bubbles.

## 4. Motion charter — "The Living Ledger"

Three layers, all mandatory in their class:

1. **Ambient** (life with zero input): daylight slowly sweeping the paper; the Dynamic Island breathing;
   a gleam travelling the journey-line fill; grain shimmer.
2. **Responsive** (every interaction choreographed): masked line-by-line headline reveals; figures
   *write themselves in ink* on entry; seal-press with paper dent + expanding ring on confirm; a dignified
   gold-edge shiver + self-writing italic message on validation (never red boxes, never bounce); odometer
   roll on every recalculation; chapter transitions cross-fade with blur + lateral drift.
3. **Causal** (edits ripple visibly): editing any figure sends a pulse to every number it changes — the
   island ticker rolls, dependent ledger rows glow then settle.

**Motion law:** transform/opacity only (60fps on a ₹8,000 phone) · `prefers-reduced-motion` kills all
ambient and swaps transitions to instant (non-negotiable) · no video files, canvas/CSS/SVG only · springs via
Framer Motion; choreography tokens centralized in `src/ui/motion/`.

**Page weight:** the 400 KB landing budget is **withdrawn** (founder decision, 2026-10-30). There is no page
weight limit and no weight check in the gate list. Keep the page sensible, but do not refuse work over bytes.

## 5. Information architecture & journey

**Landing (scroll-trailer, 6 pinned scenes — scroll is the play button):**
0. Hero — kinetic serif headline, live **"0 bytes uploaded"** badge, price card visible, one CTA.
1. The drop — papers fall in; dropzone glows awake.
2. Assembly — figures fly off the paper into the app's real "94% ready" receipt (product-is-the-demo).
3. The regime fight — old vs new bars; the cheaper regime glows ("New saves ₹18,300").
4. The file — schema-stamped JSON + the 2-minute utility-import guide.
5. The door — "The trailer is over. The movie is yours." → the dropzone itself (landing and app are one
   continuous scroll). Below the fold, static and locked: full price card + card rules, honest walls
   (wedge §4), money-back + 48h-human promises.

**App story spine (scenes; order/conditions are data in `story.en.json`):**
1. `dropHero` — zero-scroll dropzone, two doors (papers / empty-handed).
2. `docGuides` — per-document pull guides (ITD prefill, Form 16, broker P&L), returning to `dropHero`.
3. `extraction` — live receipt assembles ("94% ready · 3 tiny questions").
4. `review` — **ledger chapters** per income head (salary / house / bank interest / capital gains /
   business / deductions): rows with value + source tag + seal-to-confirm; unsure rows ask plainly
   (gold-dashed); every figure opens its why (§8).
5. `questions` — plain-language scenes for the Task-24 manual inputs (employer address/nature, bank
   account type, `basicPlusDa`, 10-IEA answer, DOB if missing…). Empty-handed users get the full manual
   path here.
6. `regimeCompare` — old vs new computed live; the engine's pick is advisory; the user confirms.
7. `downloadGuide` — JSON download + validation report + 2-minute utility-import guide.

**Persistent chrome:** the **Dynamic Island** (top center; AY + live refund/payable ticker) and the
**Journey Line** across the top beneath it (V2 decision: stops with labels, fill advances per chapter).

**Four-form integration (founder directive 2026-10-28):** backend and frontend features are integrated for
**all four forms**. The spine composes per selected form — `review` chapters cover every head the pipeline
supports (salary, house property, other sources, capital gains incl. Schedule 112A rows, presumptive
business 44AD/44ADA on 3/4, business BP/PL summary on 3, deductions, TDS/TCS credits, loss offset on 2/3),
and `questions` asks exactly what the pipeline asks (e.g., the Form 10-IEA answer required on ITR-4,
employer nature for Schedule S on 2/3). **Heads and forms are data-driven**: a new head or a new form is a
data change in `story.en.json`, not a scene-code change. **The question set is fixed data in `data/ui/`** —
the pipeline exposes warnings and typed refusals, not a structured gap list, so the questions are authored
in data and keyed to the pipeline's refusal messages.

## 6. UI module architecture (folder-law amendment)

Architecture §3 gains two `src/` roots and one `data/` root:

```
src/
├── pages/                  # Astro routes only — thin shells, zero logic
├── ui/
│   ├── scenes/             # one folder per story scene (React island + contract.ts)
│   │   ├── dropHero/ · docGuides/ · extraction/ · review/ · questions/
│   │   ├── regimeCompare/ · downloadGuide/ · manualReview/
│   ├── components/         # JourneyLine, DynamicIsland, WhyReceipt, WhyDrawer, MoneyFig,
│   │                       # SealButton, GuideCard, LedgerRow — primitives, no business logic
│   ├── motion/             # Framer variant library + choreography tokens (durations/easings/springs)
│   ├── theme/              # design tokens (ledger.css), theme resolution, pre-paint bootstrap
│   └── session/            # THE ONLY core importer: bridge, view-model mappers, IndexedDB island
└── modules/ sections/ forms/ core/   # untouched
data/ui/
├── copy.en.json            # every user-facing string, keyed
├── story.en.json           # scene order, doors, conditions — the UI manifest (pure data)
├── guides/*.en.json        # document-hunting guides (steps + deep links)
└── why/*.en.json           # ruleId → plain step templates + curious-layer statutory refs
```

**Boundary laws:**
1. `core` is imported **only** inside `src/ui/session/`. Scenes/components receive typed view-models (VMs)
   from the bridge; they never see fragments, engine types, or `core`.
2. **Copy never lives in code.** Components take copy keys; a build-time type is generated from
   `copy.en.json`; a missing key is a compile error; a grep gate rejects literal UI strings in
   `src/ui/{scenes,components}/`.
   *Recorded exception (Task 8, 2026-10-28):* `src/ui/session/` emits **file-level warnings and refusal
   reasons as English sentences that name the file** (`.txt` skipped, second workbook ignored, quota
   fallback). A keyed string cannot carry a user's filename, and hiding which paper was dropped would
   violate the no-silent-failure red-line. Machine-readable `code`s ride alongside every refusal; the
   UI renders reasons as data, not as its own copy. Gate B therefore does not scan `src/ui/session/`.
3. **The story is data.** `story.en.json` lists scenes + conditions; deleting a scene = delete its folder
   + one manifest line. A build test asserts manifest ↔ folder integrity both ways (mirrors the core's
   manifest-coverage invariant).
4. **Paise-only at the component boundary.** `MoneyFig` accepts integer paise and formats Indian grouping
   (₹12,45,000). No float crosses into `src/ui/`.
5. i18n is data-only later: all four data files are `.en.json`; a locale adds files, never code.
6. Each scene folder contains exactly: `index.tsx` (the island) + `contract.ts` (its VM type + the copy
   keys it consumes). Scenes never import each other; sharing happens only via `components/`.
7. **Scene-root exception:** `src/ui/scenes/` also holds the non-scene files `_runner.tsx`, `_landing.tsx`,
   `_trailer.tsx`, `_manifest.ts`, `_contract.ts`. Underscore-prefixed entries are not scenes and are excluded
   from the manifest ↔ folder integrity test.

## 7. Data flow & session

1. Drop → bridge runs parsers **in a Web Worker** (pdf.js/SheetJS stay off the main thread) → fragments +
   warnings → session state, autosaved to IndexedDB (autosave / export / "Delete my data" — architecture
   §1 persistence row).
2. Bridge maps fragments → VMs: `ReviewLedgerVM` per head (rows: value, source, sealed), `QuestionVM`
   for gaps, `RegimeVM` (both regimes + advisory pick), `GuideVM` for the download chapter.
3. Seal/edit → bridge → core recompute → new VMs → causal pulses (§4.3).
4. Compile: orchestrator (sanitize → L1 → L2 → L3) → download chapter receives the JSON bytes + the L1/L2
   report + warnings. **L3 is not presented as a verdict** — it runs against the AY-2024 fallback maps
   (D46), so the chapter shows one fixed line naming the pending AY-2026 utility-template check.
5. **Zero network in v1**: no analytics, no CDN, no beacons. The "0 bytes uploaded" badge is enforced by a
   test that asserts no request leaves the origin — not marketed.

## 8. The explainability contract (additive core change)

- Core (engine + summaries) emits, per displayed figure, an **`ExplanationRef`**:
  `{ ruleId: string; inputs: { key: string; valuePaise: number; source: 'engine'|'form16'|'prefill'|'manual'|'broker'|'summary' }[]; flags?: string[] }`
  — **semantic keys and values only, never prose and never display strings** (the engine stays
  language-dumb; the UI maps each key to a copy string). `flags` carries machine identifiers such as
  `'fee234i_unaudited'`, so an unaudited rule is visible without core owning English.
- `data/ui/why/*.en.json` maps `ruleId → { steps: string[]; curious: string[] }` (plain templates + statutory
  refs). Chained figures (refund ← tax ← slabs) form a ref tree.
- **UI reveal = hybrid (locked):** inline `WhyReceipt` for chains ≤ 4 lines; "read the full story ▸"
  escalates to the `WhyDrawer` (step-by-step + sources + curious layer).
- Additive contract field: existing behavior untouched; the 795-test suite stays green; trace stability
  pinned by a golden trace test.

## 9. Error handling

- **Pipeline hard-fail** → `manualReview` scene: plain-language what/why, exactly what to do manually,
  partial-data export. Never a half-JSON (red-line).
- **Unparseable document** → that lane shows "we couldn't read this one" + manual-entry fallback for that
  head; loud leftover; the story continues.
- **L1/L2 failure** → unsealed ledger row: gold edge, shiver, self-writing plain message, tap-to-fix.
  (L3 is not a user-facing verdict while D46 is open.)
  Validation is a story beat, not an error page.
- **Session corruption** → fresh-start offer + export-if-recoverable.
- **No silent anything:** every auto-filled value carries a source tag; every assumption is a question row.

## 10. Accessibility & performance

- `prefers-reduced-motion` respected everywhere (§4). Focus rings, keyboard-complete journey, ARIA on
  seal/validation states, contrast AA in both themes. Journey line has a text equivalent (chapter x of y).
- Worker-based parsing; transform/opacity motion; self-hosted fonts; static on Cloudflare Pages. **No page
  weight limit** — the 400 KB landing budget was withdrawn by the founder on 2026-10-30.

## 11. Testing strategy

- `test/ui/` mirrors `src/ui/` 1:1. **No existing test case is changed or weakened** — new cases may be added
  to mirrored files, and a new module gets a new mirrored file. The 795 existing core cases stay untouched.
- Unit: bridge VM mappers · `MoneyFig` (paise-only, Indian grouping) · copy-key gate (used ⊆ defined;
  no literals in `src/ui/`) · story-manifest integrity (manifest ↔ folders, order, doors).
- Contract: seal/edit emits correct bridge calls · L1/L2 failure renders unsealed row · golden trace
  test (fixed pipeline input → fixed `ExplanationRef` set).
- Smoke: Playwright drop → review → regime → download happy path (`@playwright/test` is a **new** dev
  dependency and needs `npx playwright install`; the repo has no Playwright tooling today); reduced-motion
  assertion (ambient off, via the `data-motion` DOM signal); zero-cross-origin-request assertion. The
  PDF-drop leg needs a founder-supplied AY 2025-26 certificate — the two fixtures
  in the repo are FY 2018-19 and 2021-22, which the pipeline refuses.
- The visual layer is gated by a class-coverage unit test (every class used in `src/ui/scenes|components`
  has a selector in `src/ui/theme/*.css`) and Playwright baseline screenshots for `/app` (drop, questions
  at 390 px, dark). A passing suite without these is not evidence that the UI is styled.

## 12. Dependencies & recorded amendments

**New dependencies (named, nothing else).** The UI stack is not yet in this repo: runtime `astro@^5`,
`@astrojs/react`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, `tailwindcss@^4`,
`@tailwindcss/vite`, `framer-motion`, `@radix-ui/react-dialog`, `@radix-ui/react-switch`; dev
`@testing-library/react`, `jsdom`, `fake-indexeddb`, `@playwright/test`. Fonts are self-hosted files, not
packages. **Playwright tooling is not already in the repo** — it needs installing. `@astrojs/check` is
**not** added: this project pins TypeScript 7, whose native compiler no longer exposes the API it needs, so
`.astro` files are checked by `astro build` and all TS/TSX by `tsc --noEmit`.

**Founder amendments recorded 2026-10-27:**
1. v1 §4 "Obsidian & Emerald" token lock → theme-aware Ledger (§3.1); emerald/gold accents carried.
2. UI phase scope includes the landing page as the cinematic trailer (§1).
3. Review-ledger chapters join the 4-stage journey between extraction and questions (§5).
4. Hybrid why-reveal (inline receipt ≤ 4 lines → drawer) locked (§8).
5. Top journey line under the island (V2) locked (§5).

**Amendments recorded 2026-10-28 (independent review of the implementation plan):**
6. §6 gains `src/ui/theme/`; §6 records the scene-root exception for `_`-prefixed files.
7. §8's `ExplanationRef` becomes key-based (`key` + `source` union + `flags`) — core owns no display strings.
8. §5's "VMs are data-driven from the pipeline's actual gaps" is narrowed: heads/forms are data-driven; the
   question set is authored data.
9. §7/§9: L3 is not a user-facing verdict while D46 is open; the badge is enforced by a request test.
10. §10: the 400 KB landing budget was withdrawn on 2026-10-30; no page weight limit and no weight check.
11. §11/§12: Playwright is a new dependency needing an install step; the PDF-drop leg is founder-gated.
12. §3.1: the theme choice lives in `localStorage`, not IndexedDB (pre-paint reads must be synchronous).

**Amendment recorded 2026-10-29 (UI visual-layer plan):**

13. The visual layer (`src/ui/theme/app.css`) is part of §3 and was omitted from the 2026-10-28 implementation
    plan. The 2026-10-29 plan implements the static layer for `/app`. The landing trailer (six pinned scroll
    scenes, §5) and the §4 motion charter on `/app` remain a separate phase B build. The ledger's
    salary/deductions chapters need per-form readers, not styling, and are not part of either phase.

**Amendments recorded 2026-10-29 (UI phase B plan):**

14. §5's illustrative "New saves ₹18,300" is not rendered. The trailer prints no rupee figure and no
    percentage: every figure in this product must come from a compiled return, and the trailer has none.
    The regime fight shows two unlabelled bars.
15. §4's "cross-fade with blur" ships as a cross-fade with lateral drift. §4's own motion law
    (transform/opacity only) forbids animating `filter`; the law wins over the flourish.
16. §6 item 7 gains `_trailer.tsx` to the scene-root exception list.
17. §4 causal layer ships in the two beats that can be told truthfully from the UI's own data: the island
    figure rolls when the tax changes and a ledger figure that changed rewrites itself. A row-level colour
    glow is not built — colour is outside the motion law, and the diff store it would need does not exist.
18. §5 scene 0 says "price card visible". The hero carries an anchor to the card instead of a second copy
    of the prices: the "no rupee figure outside the price card" invariant (already pinned by a test) wins
    over the duplication.
19. §3.1's toggle on every screen exposed a latent defect: `/` is server-rendered (`client:load`) while
    `/app` is not (`client:only`), and `ThemeToggle` reads `document` during render. The component becomes
    SSR-safe with a mounted-flag, which is the same pattern `src/ui/motion/reduced.ts` already uses.
20. §4's `/app` ambient layer ships as the island breathing and the journey-line gleam. The grain shimmer is
    **not** built on `/app`: the static grain overlay that exists there is a 4 %-opacity texture, and
    animating it is a repaint of a full-viewport layer with no perceptual payoff on a phone. The landing's
    grain keeps its existing CSS shimmer.

## 13. Explicit non-goals

Payments · SEO programmatic pages · Hindi launch copy · WebGL/Three.js heroes · video-sequence scroll ·
mascot character (storybook option rejected) · analytics/tracking · accounts/login of any kind · any change
to `src/modules|sections|forms|core` behavior beyond the additive contracts in the implementation plan
(explanation refs, read totals, canonical plugin export, manual certificate carrier) — no behaviour change
to any existing path.
