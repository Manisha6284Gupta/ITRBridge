# ITRBridge — Product UX Overhaul & Multi-File Processing Spec + Implementation Plan

> **Status:** `DRAFT` — checked against the working tree on 2026-11-26. Factual corrections have been applied; founder approval is still needed before any code edits.
> **Governance:** Governed by `AGENTS.md`. Plan/spec amendments require a reviewer pass with source checks plus explicit founder approval before execution. Each task executes strictly **one item per founder approval**.
> **Supersedes / Extends:**
> - Benchmark & gap input: [`Docs/2026-11-24-quicko-vs-itrbridge-ux-comparison.md`](./2026-11-24-quicko-vs-itrbridge-ux-comparison.md)
> - Base UI spec: [`Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md`](./superpowers/specs/2026-10-27-itrbridge-ui-design.md)
> - App flow & guided journey specs: [`Docs/superpowers/specs/2026-10-31-itrbridge-app-flow-design.md`](./superpowers/specs/2026-10-31-itrbridge-app-flow-design.md), [`Docs/superpowers/specs/2026-11-22-itrbridge-manual-return-design.md`](./superpowers/specs/2026-11-22-itrbridge-manual-return-design.md). The 2026-11-08 guided-journey spec named in the old draft is not in the repo.
> - Open product/UI findings: [`Docs/ITRBridge-ui-findings-2026-10-29.md`](./ITRBridge-ui-findings-2026-10-29.md), [`Docs/ITRBridge-gap-register-2026-10-31.md`](./ITRBridge-gap-register-2026-10-31.md), [`Docs/ITRBridge-deferred.md`](./ITRBridge-deferred.md)
> - ClearTax visual study: the `Research/cleartax-ux-2026-11-08/INDEX.md` named in the old draft is not in the repo.

> **Source check 2026-11-26:** A reviewer read this plan against the working tree. Several "current gap" claims were written against an older build and are corrected in place below. Tasks that would change product scope are marked **needs founder decision**; this check does not approve them.

---

## 0. Executive Purpose & Non-Negotiable Product Pillars

This document specifies and plans the upgrade of ITRBridge from a draft utility-form prototype into a finished tax-filing product at the UX/UI level of **ClearTax** and **Quicko**, with modern kinetic craft inspired by **MotionSites.ai** (`React` + `Tailwind CSS` patterns + `Framer Motion`), while keeping ITRBridge's architectural guarantees 100% intact:

1. **Zero server-side user data:** No login, no phone/email account wall, no cloud storage, no API upload of PAN/salary/JSON. Everything stays in browser RAM and `IndexedDB`.
2. **Offline-first browser processing:** All parsing (`pdfjs-dist`, `xlsx`, JSON/CSV), reconciliation, tax math, CBDT schema validation (`ajv@6`), and utility template assembly run locally inside the browser.
3. **Multi-file document engine + full manual fallback:** Users can drop multiple documents at once (multiple Form 16 PDFs, multiple broker Excel/CSV workbooks, ITD Prefill JSON, AIS PDF/CSV/JSON, Form 26AS PDF, Bank Interest certificates, Form 12BB, and 80C/80D PDF receipts), manage/remove individual files anytime, and edit or manually fill every figure when a document is missing or scanned.
4. **Income-tax accuracy first:** Core engine, integer paise / basis-point math, itr-wala oracle parity, and `data/cbdt/` schemas remain untouched.

---

## 1. Ground-Truth Diagnosis of Current Gaps

Inspection of the live codebase (`src/ui/`, `src/core/`, `src/modules/parsers/`, `test/e2e-ui/`) and the one checked-in screenshot (`test/e2e-ui/visual.spec.ts-snapshots/landing-hero-chromium-win32.png`) identified root causes making the current `/app` build look unfinished and blocking multi-file workflows. The `walk-*.png` images are not in this repo, so screen claims below were re-checked against the code and the running app, not those pictures:

### 1.1 Why Multiple File Processing Fails Today (Exact Code Defects)

| Layer | File | Observed Defect | Impact on User |
| :--- | :--- | :--- | :--- |
| File Picker UI | `src/ui/scenes/documents/index.tsx:47-54`, `src/ui/scenes/start/index.tsx:152-161` | `<input type="file" ... />` has no `multiple` and takes `event.target.files?.[0]`; one receipt replaces the slot and Continue advances. | Cannot pick or drop several files at once, even though the session already stores arrays for Form 16, broker and deduction proofs. |
| Sequential Step Gate | `src/ui/session/documents.ts:93-105` | `nextDocument()` still asks one kind at a time, now across all six kinds in `DOCUMENTS`; a filled or skipped kind is done. | A second Form 16 or broker file cannot be added from the document steps; there is no add/remove workspace after facts. |
| Legacy Classifier | `src/ui/session/runFiling.ts:44-59` | `classifyFiles()` skips a second PDF with a warning and ignores AIS/26AS/12BB/bank interest. It is used by the quick-drop path (`_runner.tsx:200`, `dropHero/index.tsx:18`), not by the document steps. | A mixed drop through the quick path loses the second Form 16; the two paths behave differently. |
| Partial Save Bug | `src/ui/scenes/_runner.tsx:145-149`, `:945-950` | `readAndSeed()` saves seeded answers before `onStored()` saves the document. The start-screen path saves both together at `:882-884`. | Backing out or replacing a paper can leave figures without their source. This finding stands; keep its task. |
| Main-Thread Freeze | `src/ui/session/documents.ts:115-252` | Readers use dynamic `import()` (good for first paint) but parse PDF/Excel on the main thread; the existing worker only compiles (`runFiling.ts:144-171`). | Large drops can make the screen feel stuck; D8 browser `workerSrc` ergonomics stay fragile. |
| Disconnected Parsers | `src/modules/parsers/bankInterest.ts:27-48`, `form12bb.ts:52-64` | AIS, 26AS and deduction-proof parsers are already wired through `READERS`; only bank interest and Form 12BB exist without a `DocumentKind`, a reader or seeded answers. | Those two papers can only be typed today. Their readers are heuristic text-layer readers with no real filled samples (D26). |
| Index-Based Seeding | `src/ui/session/seed.ts:128-155`, `:414` | Form 16 rows are matched to existing rows by array index, and prefill interest is written to the `fd` bucket. | A second employer or a prefill with separate savings/FD can overwrite or merge rows. This finding stands. |

> **Verified Ready Core Capabilities:** `src/core/form16Set.ts` (`aggregateForm16(summaries: Form16Summary[])`) already aggregates multi-employer Form 16s, detects exact duplicates (`employerName` + `employerTan` + `grossSalary`), rejects mixed FYs, warns on line `1(e)` (`otherEmployerSalary`), sums deductions, and enforces section `16(ii)` caps. `src/core/brokerWorkbook.ts` (`brokerReadFromWorkbook`) already pools multiple broker formats (`Upstox`, `Angel One`, `Zerodha`, `Groww`). `src/ui/session/documents.ts:158-252` already reads AIS, 26AS and deduction proofs. The single-file picker and classifier are the gap, not the storage or those readers.

### 1.2 Why `/app` UI/UX Looks Unfinished vs ClearTax, Quicko & MotionSites.ai

1. **Token Regression (`ledger.css` vs `landing.css`):** `src/ui/theme/landing.css` uses modern `14px`–`20px` corners (`--land-radius`, `--land-radius-lg`), layered shadows (`--land-shadow-sm/md/lg`), soft accent washes (`--land-accent-tint`, `--land-accent-soft`), and structured cards. Inside `/app`, `ledger.css` locks `--ledger-radius: 2px`, producing sharp 1990s-style square boxes, flat hairline dividers, and weak visual hierarchy.
2. **Overlapping Floating Bottom Pill (`DynamicIsland`):** In `_runner.tsx`, `DynamicIsland` renders fixed at the bottom center and visibly cuts across salary fields (`walk-salary-strip-1440.png`) and review rows (`walk-review-1440.png`).
3. **Unpolished Data Entry (`Facts` & `Section`):** Raw `<input>` and `<select>` boxes lack `₹` prefix cells, live Indian comma formatting (`12,00,000`), segmented toggles for Yes/No/enums, blank empty `<option value="" />` placeholders, collapsible cards with right-aligned subtotals (`ClearTax` pattern), and inline real-time calculators (HRA least-of-3, Salary gross check, 80C/80D cap progress meters, 44AD/44ADA floor readout).
4. **Weak Summary & Computation (`Review` & `RegimeCompare`):** `Review` dumps one flat vertical scroll where even `₹0` rows repeat stamped `THIS LOOKS RIGHT` buttons (`walk-review-1440.png`), instead of Quicko's tabbed Summary Dashboard (`Overview`, `Tax Computation & Why`, `Tax Credits`, `Regime Analyser`), hero KPI cards, income/tax visuals, and head-level confirmation. `RegimeCompare` renders two heavy flat grey/brown rectangles (`walk-regime-1440.png`) instead of modern selectable comparison cards with animated horizontal bars and savings callouts.
5. **Unfinished Start & Landing Consistency:** `Start` now has two entry cards, paper chips with guides and a privacy line, but no walkthrough of the real flow. On the landing page, L10 (drifting dots), L16 (six screens) and L18 (papers table) are already built; L17 (paper guides band) is still missing. Recheck L3/L4/L7/L9/L13/L14 against the current build before planning them.

Items 2–4 above were written from screenshots that are not in this repo. Re-check each against the running app before turning it into a task.

---

## 2. Spec Amendments Required (Draft for Approval)

Once reviewed and approved by the founder, this document amends the UI specs as follows:

1. **Amendment UI-21 — Modern Surface & Radius Scale (superseding `--ledger-radius: 2px`):** Retain the signature Ledger color identity (`--ledger-bg: #f7f5f0` / `#12100c`, `--ledger-card: #fffefa` / `#1a1712`, `--ledger-ink: #16140f` / `#f7f5f0`, `--ledger-seal: #0f5132`, `--ledger-gold: #b08d57`) in `src/ui/theme/ledger.css`, while introducing refined surface/elevation/radius tokens (`6px` badges, `10px` controls, `14px` cards, `20px` hero/modals) aligning `/app` with `src/ui/theme/landing.css`. Both `@media (prefers-color-scheme: dark)` and `:root[data-theme='dark']` must stay synchronized.
2. **Amendment UI-22 — Docked Header & Context Chrome (retiring floating `DynamicIsland` overlay):** Remove bottom-overlapping fixed bars over content. **Keep the agreed top bar:** "ITRBridge" hard left linking to `/app`, "You / Start" in a pill, save state as an icon with the words still read by screen readers, and the theme switch at the far right. Any extra step pills, form badge or papers button needs founder approval. `DynamicIsland` may move into a rail only if approved; reserve bottom space on mobile so fields are never covered. `Docs/ITRBridge-deferred.md` marks money rows (including D1) as blockers for a final payable/refund figure, so show **Estimated Tax** while those rows are open.
3. **Amendment UI-23 — Unified Multi-File Document Workspace (replacing single-file `nextDocument` wall):** Replace the rigid 1-file-per-screen `Documents` gate with a drag-and-drop **Multi-File Document Hub** supporting `multiple` selection, Web Worker off-thread parsing, client-side auto-detection across all supported file kinds, multi-Form 16 stacking + duplicate alerts, multi-broker XLSX pooling, explicit per-file add/remove/re-read/reclassify actions, atomic session commits, guided "Where to get each file" slide-over drawers, and anytime re-entry from Topbar / Section Menu / Section headers.
4. **Amendment UI-24 — Wire the two remaining document kinds:** `DocumentKind` in `src/ui/session/record.ts:9` already has `form16`, `prefill`, `broker`, `ais`, `26as` and `deductions`. The two missing kinds are `bankInterest` and `form12bb`; their parsers exist with tests but are not wired into `READERS`, `seed.ts` or the guides. Add those two kinds, a Form 12BB guide (the bank-interest guide already exists as `bank-interest.en.json`), and plain-English result banners. Do not replace the working AIS, 26AS or deduction-proof readers.
5. **Amendment UI-25 — Tabbed Tax Summary Dashboard & Head-Level Confirmation:** Upgrade `Review` into a Quicko-inspired 4-tab Tax Dashboard (`Overview`, `Computation & Why`, `Tax Credits & Checks`, `Regime Analyser`) with a pure-SVG Income Mix Donut + Tax Breakdown Bar, KPI hero strip, per-head confirmation toggles (suppressing noisy confirmation stamps on `₹0` unpopulated heads), and upgraded `RegimeCompare` / `FixThese` / `DownloadGuide` views.
6. **Amendment UI-26 — D55 Visual Snapshot Refresh:** After the founder reviews the finished screens, update Playwright visual snapshots in `test/e2e-ui/visual.spec.ts`.

---

## 3. Global Engineering Constraints (Hard Repo Gates)

Every executing agent MUST obey all existing automated test contracts. Breaking any gate below blocks task completion:

1. **No new npm dependency unless a plan names it or `AGENTS.md` allows it:** `package.json` already has `astro`, `tailwindcss`, `tesseract.js`, `react`, `framer-motion`, `pdfjs-dist`, `xlsx` and `ajv@6`; `tesseract.js` is now allowed by `AGENTS.md`. Build new icons, donut rings, progress bars and comparison bars with semantic SVG + Framer Motion + CSS tokens. Do not add a package for a few lines.
2. **Strict UI -> Core Layer Boundary & Lazy Bundle Rule (`AGENTS.md`, `D47`):**
   - `src/ui/scenes/**` and `src/ui/components/**` may import ONLY from `src/ui/session/**`, `src/ui/motion/**`, React, Framer Motion, and Radix.
   - Only `src/ui/session/**` may import from `src/core/**` and `src/modules/parsers/**`.
   - **D47 Initial-Paint Bundle Rule:** Heavy reader libraries (`xlsx`, `pdfjs-dist`) and parser modules MUST stay behind dynamic `import()` inside `READERS` (`documents.ts`) / Web Worker boundaries — never statically imported by `_runner.tsx`, `AppHeader`, `Start`, `Documents`, or `SectionMenu`. D47 is marked DONE in `Docs/ITRBridge-deferred.md`; the 400 KB rule was withdrawn.
   - The layer boundary above is a rule in `AGENTS.md`, **not** checked by `test/ui/deps.test.ts` — that test only checks the Vite version. Add a test as its own task if the team wants an automatic check.
3. **Money & Rate Arithmetic Red-Line (`AGENTS.md`):**
   - Integer **paise** (`number` rounded/parsed as integer) and integer **basis points** everywhere. Zero floating-point rupees in UI/session calculations.
   - Always reuse `formatRupees`, `parseRupeesToPaise`, and `rupeesText` from `src/ui/components/MoneyFig/format.ts` and `MoneyFig` (`MotionValue<number>`) from `src/ui/components/MoneyFig/index.tsx` instead of writing duplicate formatters/parsers.
4. **Strict CSS Scan, Contrast & Hex Ban (`test/ui/theme/app-css.test.ts`, `css-scan.ts`, `contrast.test.ts`):**
   - `css-scan.ts` parses ONLY `src/ui/theme/{ledger,app,landing,classic}.css`.
   - Every static `className` in `src/ui/scenes/**` and `src/ui/components/**` (except `MoneyFig/index.tsx`) MUST exist as a `.class` rule in those 4 CSS files.
   - **Never** write dynamic JS expressions in `className={expr}` (only string literals or backtick templates with static class tokens) — use static base class names + `data-*` attributes (`data-state="active"`, `data-tone="warn"`, `data-selected="true"`, `data-open="true"`)!
   - **Never** put Tailwind utility classes into JSX `className` unless matching CSS classes exist in the 4 scanned files; author semantic UI classes in `app.css` / `landing.css` consuming CSS tokens from `ledger.css`.
   - `src/ui/theme/app.css` MUST contain **zero hex color literals** (`/#[0-9a-f]{3,8}\b/i` fails `app-css.test.ts`). Define all colors/shadows/alphas as CSS variables in `src/ui/theme/ledger.css` (mirrored across `@media (prefers-color-scheme: dark)` AND `:root[data-theme='dark']`).
   - Raw `--ledger-seal` (`#0f5132`) fails 4.5:1 text contrast on dark `#12100c` / `#1a1712` (`contrast.test.ts`), so dark-mode seal text / links MUST use a lightened mix token (e.g. `--app-seal-text` / `--ledger-seal-text`), and `landing.css` MUST keep zero raw `color: var(--ledger-seal)` or hex literals outside `rgba?()`.
5. **Strict Motion Safety (`test/ui/motion/motion.test.ts`):**
   - `test/ui/motion/motion.test.ts` asserts exact equality (`toEqual`) on `DURATION`, `EASE.standard`, and `EASE.inOut`, plus checks `SPRING` and `AMBIENT`. Never rename or modify existing keys in `src/ui/motion/tokens.ts`; add only new properties alongside them.
   - Every key in Framer Motion `Variants` inside `src/ui/motion/variants.ts` MUST be inside `['opacity', 'x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate', 'transformOrigin', 'transition']`, and every new `Variants` object MUST be registered in `motion.test.ts`'s `VARIANTS` check. Never animate `width`, `height`, `padding`, `margin`, `top`, `left`, `background`, or `boxShadow` in `variants.ts`! Use `scaleX` on fixed/filled track bars for progress animations and Framer's `layout` prop cleanly on accordions/tabs.
   - Every `@keyframes` rule in `ledger.css`, `app.css`, `landing.css` MUST animate ONLY `transform` and `opacity`.
   - Respect `useMotionPrefs()` (`src/ui/motion/reduced.ts`) and `html[data-motion='reduced']`: zero ambient loops and instant transitions when reduced motion is active.
6. **Strict Copy, Key Format & Plain-English Gates (`test/ui/copy/gate.test.ts`, `test/ui/copy/plain-words.test.ts`):**
   - **Zero bare JSX text strings** inside `src/ui/scenes/**` and `src/ui/components/**` — even stray symbols or labels like `>₹<`, `>1<`, or `>26AS<` fail `findBareText` unless read through `copy(...)` or JS expressions (`>{'₹'}<`). Every visible string MUST come from `copy('section.key')` in `data/ui/copy.en.json`, typed via `npm run copy:types` (`src/ui/session/copy.types.ts`).
   - All keys in `data/ui/copy.en.json` MUST match `/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/`.
   - Non-landing keys MUST NEVER contain any of the banned jargon/slang terms enforced by `plain-words.test.ts` (`'the ledger'`, `'seal this row'`, `'the gaps'`, `'needs your eyes'`, `'the journey'`, `'the regime fight'`, `'the door'`, `'the drop'`, `'assembly'`, `'price card'`, `'what i read'`, `'read the full story'`, plus `BANNED` words: `load-bearing`, `crossover`, `surface`, `land`, `ship`, `gate`, `gated`, `park`, `plumbing`, `wire up`, `blast radius`, `footgun`, `nit`, `punt`, `de-risk`, `sanity check`, `spin up`, `fan out`, `happy path`, `thread through`, `first-class`, `orthogonal`, `bespoke`, `net-new`, `tl;dr`).
   - Write short, direct, plain-English UI labels suitable for everyday Indian taxpayers.
7. **Scene & Manifest Equality (`test/ui/scenes/manifest.test.ts`):**
   - `SceneId` (`src/ui/scenes/_contract.ts`), non-underscore folder names in `src/ui/scenes/`, and `data/ui/story.en.json` `scenes` + `NOT_A_STOP` must match. Any non-scene helper UI folder inside `src/ui/scenes/` MUST be `_`-prefixed (like `_landingPage`) or placed under `src/ui/components/`.
8. **Stale File, Blocker Download & Responsive Layout Invariants (`journey.spec.ts`, `visual.spec.ts`):** The guided-journey spec named here in the old draft is not in the repo; use the specs that exist under `Docs/superpowers/specs/`.
   - **No stale file:** Adding, removing, replacing, or editing any document or answer MUST clear `session.result`, `confirmed.reviewed`, and `confirmed.downloaded` before saving.
   - **Must-fix blocks download completely:** When `fixClassification` has `mustFix.length > 0`, `DownloadGuide` MUST omit `<a download>` completely (absent, not merely disabled); `factsStop` locks all sections and blocks compile/download.
   - **Layout invariants verified by E2E:** Keep `.spine` (`maxWidth !== 'none'`) and `.section` (`display: grid`), keep `.section` computed width `> 700px` at `1440px` (`journey.spec.ts:132`), keep `.theme-toggle` `< 40px` tall at `1024px` (`journey.spec.ts:85`), keep `390px` mobile single-column with zero horizontal overflow, and preserve `rgb(18, 16, 12)` dark canvas.
    - D1 is the 234F/234-I fee and revised-return-facts item (`Docs/ITRBridge-deferred.md:15`); it is marked on the final payable figure. D47 is DONE (`:61`). Neither is a new task from this plan.

---

## 4. Target Product Architecture & UX Design Specification

### 4.1 Visual Design Language ("Warm Editorial Precision" + MotionSites.ai Craft)

Keep the distinctive trustworthy financial warmth that sets ITRBridge apart from generic blue tax templates, while giving `/app` true SaaS polish matching `landing.css`:

- **Color Identity (defined as CSS variables in `ledger.css`):**
  - Existing Ledger tokens preserved: warm paper canvas (`--ledger-bg: #f7f5f0` light / `#12100c` dark), elevated card (`--ledger-card: #fffefa` light / `#1a1712` dark — already defined), primary ink (`--ledger-ink: #16140f` light / `#f7f5f0` dark), secondary ink (`--ledger-ink-2: #57534a` light / `#a8a396` dark), hairline border (`--ledger-hairline: #ddd8cc` light / `#2a2721` dark), seal green (`--ledger-seal: #0f5132`), and warm brass (`--ledger-gold: #b08d57`). Add secondary muted/hover tokens, accessible high-contrast dark green text token (`--ledger-seal-text`), and status tones (`ok`, `warn`, `error`, `info`).
- **Elevation & Radius Scale (in `ledger.css`, mirrored across both dark-mode blocks):**
  - `--ledger-radius-xs: 6px` (pills, source tags, badges)
  - `--ledger-radius-sm: 10px` (inputs, secondary buttons, segmented pill options)
  - `--ledger-radius: 14px` (section cards, repeater row cards, category menu cards — matching `--land-radius: 14px`)
  - `--ledger-radius-lg: 20px` (onboarding cards, dropzone tray, summary hero, modals — matching `--land-radius-lg: 20px`)
  - `--ledger-shadow-xs`, `--ledger-shadow-sm`, `--ledger-shadow-md` (subtle warm-ink drop shadows matching landing page depth, plus `--ledger-shadow-paper` inside `:root[data-theme='dark']`).
- **Typography & Tabular Discipline:**
  - Editorial display headings (`Fraunces`), UI labels and controls (`Space Grotesk`), rupee figures / PAN / TAN / percentages (`JetBrains Mono` with `font-variant-numeric: tabular-nums`).
- **MotionSites.ai Kinetic Patterns (GPU-Only `transform` & `opacity`):**
  - **Spring Physics:** Keep existing `DURATION`, `EASE`, `SPRING`, and `AMBIENT` keys intact (`motion.test.ts`); add additive `SPRING.snappy` / `SPRING.settle` presets on tabs, segmented pill indicators (`layoutId`), button presses (`whileTap={{ scale: 0.98 }}`), and checkmarks, plus calm editorial reveals on step/scene changes.
  - **Dropzone Feedback:** Active drag enters subtle scale (`1.01`) + pulsing dashed border glow via opacity-only overlay pseudo-layer; each dropped file springs into the list, morphs from spinning ring to drawn SVG checkmark on parse completion.
  - **Chapter & Row Transitions:** `AnimatePresence mode="wait"` on scene switches; smooth `layout` + `opacity`/`y` on collapsible repeater cards (`salaryRows`, `house`, `shareSales`, `tdsRows`, `donations`); smooth `scaleX` bar fills on 80C/80D/Regime comparison bars.
  - **Strict Accessibility:** Every animation short-circuits cleanly under `prefers-reduced-motion: reduce` / user motion toggle (`useMotionPrefs()`).

### 4.2 Responsive App Shell (`_runner.tsx` + Navigation Parity)

Match **Quicko's clean 4-phase flow** and **ClearTax's 3-column desktop clarity** while removing all overlapping elements and preserving `journey.spec.ts` width checks (`--ledger-max` widened to `84rem` at `>= 1280px`, collapsing `ContextRail` below `1280px` so `.section` stays `> 700px` wide at `1440px` and `.theme-toggle` stays single-line `< 40px` at `1024px`). The agreed top bar (brand to `/app`, "You / Start" pill, save icon, theme switch far right) stays; a 5-step header or brand to `/` needs founder approval:

```
+---------------------------------------------------------------------------------------------------+
| STICKY APP HEADER (zero overlap)                                                                  |
| [ITRBridge -> /app]  [You / Start]                         [save icon]  [theme switch]            |
+---------------------------------------------------------------------------------------------------+
| LEFT STEP RAIL (248px desktop)  | MAIN WORKSPACE (>= 700px at 1440)| RIGHT CONTEXT RAIL (>=1280px)|
|                                 |                                  |                              |
| • Setup & Papers (3)            |  [Scene Header + Progress / Back]|  TAX SNAPSHOT                |
|   ✓ Upload / Manage Docs        |                                  |  Form: ITR-2 (Auto)          |
|   ✓ About you                   |  [Unified Dropzone / Category    |  Regime: New Regime          |
| • You                           |   Cards / Collapsible Forms /    |  --------------------------  |
|   ✓ Personal & Address          |   Tabbed Summary Dashboard]      |  Gross Income     ₹18,50,000 |
|   ○ Bank Accounts (Primary)     |                                  |  Deductions          ₹75,000 |
| • Income & Tax                  |                                  |  Taxable          ₹17,75,000 |
|   ✓ Salary (2)    ₹18,50,000    |                                  |  Est. Tax          ₹1,12,000 |
|   ○ House Property              |                                  |  (Refund/due awaits D1 review)|
|   • Capital Gains (Shares)      |                                  |  --------------------------  |
|   ○ Other Sources               |                                  |  QUICK ACTIONS               |
|   ○ Business / Profession       |                                  |  [+ Add another paper]       |
| • Deductions & Credits          |                                  |  [Switch New/Old preview]    |
|   ○ 80C / 80D / 80G / 80CCD     |                                  |                              |
|   ✓ TDS / TCS / Advance Tax     |                                  |  PRIVACY GUARANTEE           |
| • Summary & File                |                                  |  0 bytes sent anywhere.      |
|   ○ Review & Computation        |                                  |  Stored only in browser.     |
|   ○ Regime Compare              |                                  |                              |
|   ○ Fix Issues & Download JSON  |                                  |                              |
+---------------------------------------------------------------------------------------------------+
```

- **No overlapping bottom pill:** `DynamicIsland` is retired from floating over page content. Its live estimate (`Estimated Tax`, never `"final"`, with Net Refund / Tax Payable gated on `D1` statutory reviewer sign-off), active regime, save state, and status updates move into `AppHeader` + the desktop Right Context Rail.
- **Mobile (`< 900px`) & Compact Desktop (`900px–1279px`):** Below `1280px`, Right Context Rail tucks into the tap-to-expand live Estimate chip in `AppHeader` so `.section` stays wide at `1024px` (`journey.spec.ts`). Below `900px`, Left Rail collapses into a slide-out step drawer and primary `Back` / `Continue` CTA sits in a dedicated sticky footer strip with matching `padding-bottom` on `<main>` so zero fields are ever obscured.

### 4.3 Unified Multi-File Document Engine & Workspace

#### Supported File Types & Client-Side Auto-Classification
Extend `DocumentKind` in `src/ui/session/record.ts`:
`'form16' | 'prefill' | 'broker' | 'ais' | '26as' | 'bankInterest' | 'form12bb' | 'deductions'`

| File Kind | Accepted Formats | Detection / Classification Rules | Core / Parser Reader | Multi-File Policy |
| :--- | :--- | :--- | :--- | :--- |
| **Form 16 (`form16`)** | `.pdf` | PDF text check via `detect.ts` / Form 16 markers (`FORM NO. 16`, `Certificate under section 203`, Part A/B TAN + salary headers) | `src/modules/parsers/form16.ts` + `src/core/form16Set.ts` (`aggregateForm16`) | **Multiple allowed** (job switches / 2+ employers). Detect & flag exact duplicates (`employerName` + `employerTan` + `grossSalary`), PAN mismatches across batches, and mixed FYs. |
| **ITD Prefill JSON (`prefill`)** | `.json` | JSON root containing ITD prefill schema markers (`personalInfo` / `filingStatus` / `form3cd` / prefill keys in `prefill.ts`) | `src/modules/parsers/prefill.ts` | 1 taxpayer return -> single active prefill; confirm/warn when replacing previous prefill. |
| **Broker Tax P&L (`broker`)** | `.xlsx`, `.xls`, `.csv` | Sheet/column headers matching Zerodha, Groww, Upstox, Angel One via `brokerWorkbook.ts` | `src/core/brokerWorkbook.ts` (`brokerReadFromWorkbook`) | **Multiple allowed** across multiple brokers or accounts; pooled cleanly into `BrokerRow[]` + `StatementChargeRow[]`, per-file provenance kept cleanly. |
| **AIS (`ais`)** | `.json`, `.csv`, `.pdf` | AIS JSON markers, AIS CSV headers, or AIS PDF markers tested by `ais.ts` | `src/modules/parsers/ais.ts` (`aisFromJson`, `aisFromCsv`, `parseAisPdf`) | **Multiple allowed** -> seeds interest/dividend/TDS verification hints cleanly. |
| **Form 26AS (`26as`)** | `.pdf` | TRACES / Form 26AS header markers (`FORM 26AS`, `Annual Tax Statement under section 203AA`, Part A/B/C tables) | `src/modules/parsers/statement26as.ts` (already wired at `documents.ts:200`) | Single/multi-part; extracts Part A TDS, Part A1/A2/B TCS, Part C Advance/Self-Assessment tax + cross-check diffs vs Form 16. |
| **Bank Interest (`bankInterest`)** | `.pdf` | Savings/FD interest certificate markers handled by `bankInterest.ts` | `src/modules/parsers/bankInterest.ts` (`parseBankInterestPdf`) | **Multiple allowed** (multiple banks) -> aggregates into savings (`SAV`) and FD (`IFD`) rows cleanly. |
| **Form 12BB (`form12bb`)** | `.pdf` | Form 12BB markers (`FORM NO. 12BB`, rent/home loan declaration headings) | `src/modules/parsers/form12bb.ts` (`parseForm12bb`) | Multiple allowed -> populates rent paid (HRA helper) and home loan interest hints with loud review tag. |
| **80C / 80D Receipts (`deductions`)** | `.pdf` | Insurance premium / PPF / ELSS / Health 80D receipt keywords in selectable text layer | `src/modules/parsers/deductionProof.ts` (already wired at `documents.ts:228`) | **Multiple allowed**; parses selectable PDF text, loudly emits `manual_review_needed` + clear notice when a receipt is a scanned image (`Scanned PDF — enter amount manually`). |

The AIS, 26AS and deduction rows above are already wired. Only `bankInterest` and `form12bb` need a new kind, reader and seed path; their parsers and tests already exist.

#### Unified Multi-File UX Flow
1. **Primary Workspace (`Documents` scene):**
   - Large MotionSites-crafted **Unified Drag-and-Drop Zone** (`<input type="file" multiple accept=".pdf,.json,.xlsx,.xls,.csv" />`) that accepts 1 or 10+ files in a single drop or file dialog.
   - Users can **also** click specific quick-upload chips (`+ Form 16`, `+ Broker Excel`, `+ Prefill JSON`, `+ AIS / 26AS`, `+ Bank / 12BB / Proofs`) or open **"Where to download these?"** slide-over drawer (reusing `data/ui/guides/*.en.json` without kicking users into a dead-end scene).
   - **Manual Override / Reclassify Control:** Every parsed card shows its detected document type (with an inline dropdown to override classification if ambiguous, e.g., Form 16 vs 26AS), parsed summary strip (e.g., `2 employers · Acme Pvt Ltd · Gross ₹14,50,000 · TDS ₹1,42,000` or `Zerodha P&L · 38 trades · Net STCG ₹48,200`), warning pills (`Image-only PDF`, `Duplicate Form 16 ignored`, `Cross-check mismatch`), and **`Remove` button**.
   - **Worker-Based Batch Queue:** Dropping 6 files parses them asynchronously inside a Web Worker (`docParse.worker.ts` / `pipeline.worker.ts`) while keeping UI smooth at 60fps. Files show individual progress rings (`Reading...` -> `Ready` / `Needs check` / `Could not read`).
   - **Atomic Session Commit:** Clicking `Continue with these files` (or removing a file) runs deterministic atomic batch seeding (`rebuildSeedFromDocuments` + preserving user-edited answers with conflict/source tracking — never leaving orphan pre-Continue mutations in `session.answers`).
2. **Anytime Access After Passing Onboarding:**
   - Top bar `[Papers (N)]` button opens a modal/drawer OR returns smoothly to the Document Workspace without losing manual edits.
   - `SectionMenu` cards (`Salary`, `Capital Gains`, `Other Sources`, `Deductions`, `Taxes Paid`) each offer a compact `+ Upload paper` button so users who started manually can drop a Form 16 or Broker XLSX mid-journey!

### 4.4 Quicko + ClearTax Parity Across Every `/app` Screen

1. **`Start` (`src/ui/scenes/start/`) & `Resume` (`src/ui/scenes/resume/`):**
   - Split showcase layout: bold headline + zero-upload privacy guarantee bar (`100% browser processing · IndexedDB only · Export CBDT JSON`) + two tactile action cards (`Start by uploading tax files` [Recommended, shows multi-file icons & supported formats] vs `Fill manually step by step` [Shows time & section checklist]).
   - If a saved draft exists in IndexedDB, show a crisp top banner (`Welcome back — you left off at Deductions · Last saved 4m ago`) with `Continue draft` and `Start fresh` (with confirmation dialog via `@radix-ui/react-dialog`).
2. **`Facts` (`src/ui/scenes/facts/`):**
   - Icon-led clickable answer tiles with smooth animated selection & concise explanations (replacing plain vertical text buttons), finishing with a live recommended-form confirmation strip (`We will prepare ITR-2 for your Salary + Share Sales`).
3. **`SectionMenu` (`src/ui/scenes/section/SectionMenu.tsx`):**
   - Visual grid of ClearTax-style category cards (`Personal Details`, `Salary`, `House Property`, `Capital Gains`, `Other Sources`, `Business / 44AD / 44ADA`, `Deductions 80C–80U`, `Tax Credits`), each displaying: custom icon badge, item count (`2 employers`), live rupee total (`₹18,50,000`), source pill (`From Form 16` / `Edited` / `Optional`), status dot, `Edit` CTA, and quick `Upload paper` link where relevant.
4. **`Section` Forms (`src/ui/scenes/section/index.tsx`):**
   - **Field Primitives:**
     - `MoneyField`: Attached `₹` prefix box, live Indian grouping (`12,00,000`), clean numeric keyboard (`inputMode="numeric"`), exact rupee-string -> integer paise parsing, error hint below.
     - `PillSelect`: Horizontal pill group for 2–4 short options (Yes/No, Resident status, Let-out type, Employer category, 80G 100%/50%) eliminating empty blank `<select>` boxes.
     - `CollapsibleGroupCard`: Each form section group rendered inside an elevated card with live group subtotal in the header right (`1. Gross Salary   ₹18,50,000`) and expand/collapse control.
     - `CollapsibleRowCard`: Repeating items (`salaryRows`, `house`, `shareSales`, `donations`, `tdsRows`, `tcsRows`, `advanceRows`, `selfAssessmentRows`, `otherRows`) render as scannable summary cards (`Employer #1 · TAN BLRA12345B · ₹14,50,000 · From Form 16`) that expand smoothly (`layout`) when editing.
   - **Live Inline Tax Helpers:**
     - Salary: Live `Gross Salary = 17(1) + 17(2) + 17(3)` formula bar + Standard Deduction note + interactive **HRA Calculator Strip** showing the live 3-part Rule 2A comparison (`Actual HRA received`, `Rent paid − 10% of Basic+DA`, `40% or 50% Metro Basic+DA`) and highlighting the lowest figure + existing HRA commission warning (`D25`).
     - Deductions: Animated horizontal cap progress bars (`scaleX`) for `80C` (`₹X / ₹1,50,000`), `80CCD(1B)` (`₹X / ₹50,000`), `80D` self & senior parents caps, and `80G` live qualifying/cash-cap (`₹2,000`) feedback.
     - House Property: Live `Gross Rent − Municipal Tax = NAV`, `30% Standard Deduction`, and `₹2,00,000` self-occupied interest cap note.
     - 44AD / 44ADA Business: Live 6% digital / 8% non-digital (or 50% 44ADA) statutory profit floor indicator.
5. **`Review` Summary Dashboard (`src/ui/scenes/review/`):**
   - **Hero Summary Strip:** Form badge (`ITR-1`..`ITR-4`) + `"Why this form?"` modal, Active Regime switch pill, 5 bold tabular KPIs (`Gross Income`, `Deductions`, `Taxable Income`, `Tax + Cess`, `Taxes Paid`), prominent Estimated Tax summary card (respecting `D1` — never `"final"`, keeping refund/payable label aligned with `D1` sign-off), plus a clean **Pure SVG Income Mix Donut** + **Effective Tax Rate** figure.
   - **Quicko-style 4 Sub-Tabs** (animated shared `layoutId` underline):
     - `Overview`: Grouped summary cards by head (`Salary & House`, `Shares & Other Income`, `Deductions`, `Taxes Already Paid`) showing individual line sources (`Form 16`, `Broker`, `AIS`, `You typed`), flagged items (`Capped under 80C` / `234-I revised return note`), and ONE head-level confirmation toggle (`Confirm this head` — zero noisy buttons on `₹0` unpopulated items). Also preserves existing `paused` section reminders, `summaries`, and `taxChangePaise` delta banner.
     - `Tax Computation`: Full Quicko-grade slab-by-slab worksheet showing Old/New slabs applied, `87A` rebate line, surcharge, `4% Health & Education Cess`, `234A / 234B / 234C / 234F / 234I` breakdown, with clickable `WhyReceipt` / `WhyDrawer` proof on every computed line.
     - `Tax Credits`: Itemized TDS (salary & non-salary), TCS, Advance Tax, and Self-Assessment Tax + Form 26AS / AIS match status chips.
     - `Regime Analyser`: Seamless inline or one-click link to full Regime Comparison.
6. **`RegimeCompare` (`src/ui/scenes/regimeCompare/`):**
   - Savings hero pill (`New Regime saves you ₹42,800 on tax liability`).
   - Two clean selectable elevated cards (`Old Tax Regime` vs `New Tax Regime`) with animated SVG/CSS horizontal tax comparison bar, `Recommended` badge, and clean select button (`data-selected`).
   - Line-by-line delta breakdown table (`Gross Total Income`, `Salary Std Deduction & HRA`, `Chapter VI-A (80C/80D/80G/80CCD)`, `Net Taxable Income`, `Slab Tax + Rebate`, `Cess & Interest`, `Total Tax`).
7. **`FixThese` (`src/ui/scenes/fixThese/`) & `DownloadGuide` (`src/ui/scenes/downloadGuide/`):**
   - `FixThese`: Separates **Blockers (Must fix to export)** from **Advisory checks**; every item includes a direct `Go to this field ->` deep-link opening that exact `Section` & row/field!
   - `DownloadGuide`: Visual L1 (`ITD Schema Match`) / L2 (`Validation Rules`) / L3 (`Utility Template Check`) green seal cards, honest warning banner when `D1` statutory confirmation or non-zero golden review notes apply, prominent `Download ITR-X JSON` primary button with file size + SHA-256 checksum preview, and 3-step illustrated ITD Offline Utility import walkthrough cards.
8. **Landing Page (`/`) Consistency (`_landingPage/` + `landing.css`):**
   - Close documented open items (`L3`, `L4`, `L7`, `L9`, `L10`, `L13`, `L14`, `L16–L18`) from `Docs/ITRBridge-ui-findings-2026-10-29.md` so the public `/` entry page and `/app` workspace share one continuous product craft standard.

---

## 5. Architecture & File Change Map

### Existing Files Modified
- **Theme & Motion:** `src/ui/theme/ledger.css`, `src/ui/theme/app.css`, `src/ui/theme/landing.css`, `src/ui/motion/tokens.ts`, `src/ui/motion/variants.ts`, `src/ui/motion/reduced.ts`
- **Session & Parsers:** `src/ui/session/record.ts`, `src/ui/session/store.ts` (`AnswerSource`), `src/ui/session/documents.ts`, `src/ui/session/seed.ts`, `src/ui/session/pipeline.worker.ts`, `src/ui/session/vm.ts`, `src/ui/session/summaries.ts`, `src/ui/session/ledger.ts`, `src/ui/session/messages.ts`, `src/ui/session/sections.ts`, `src/ui/session/runFiling.ts`
- **Components & Scenes:** `src/ui/components/DynamicIsland/index.tsx` (retired/replaced in `_runner.tsx` & `test/ui/theme/app-css.test.ts`), `src/ui/components/LedgerPanel/index.tsx`, `src/ui/components/SectionMap/index.tsx`, `src/ui/components/LedgerRow/index.tsx`, `src/ui/components/Icon/index.tsx`, `src/ui/scenes/_runner.tsx`, `src/ui/scenes/start/index.tsx`, `src/ui/scenes/resume/index.tsx`, `src/ui/scenes/documents/{index.tsx,contract.ts}`, `src/ui/scenes/docGuides/contract.ts`, `src/ui/scenes/facts/index.tsx`, `src/ui/scenes/section/{index.tsx,SectionMenu.tsx,contract.ts}`, `src/ui/scenes/review/{index.tsx,contract.ts}`, `src/ui/scenes/regimeCompare/index.tsx`, `src/ui/scenes/fixThese/index.tsx`, `src/ui/scenes/downloadGuide/index.tsx`, `src/ui/scenes/_landingPage/{index.tsx,ScrollStage.tsx,Calculator.tsx,FormPicker.tsx,PapersTable.tsx,ScreenSection.tsx}`
- **Copy & Data:** `data/ui/copy.en.json`, `data/ui/documents.en.json`, `data/ui/story.en.json`, `data/ui/guides/bank-interest.en.json` already exists; add only `form12bb.en.json`, `src/ui/session/copy.types.ts` (via `npm run copy:types`)
- **Tests:** `test/ui/theme/app-css.test.ts`, `test/ui/motion/motion.test.ts`, `test/ui/scenes/documents/index.test.tsx`, `test/ui/scenes/section/menu.test.tsx`, `test/ui/scenes/manifest.test.ts`, `test/e2e-ui/journey.spec.ts`, `test/e2e-ui/visual.spec.ts`

### New Files Proposed (`[NEW]`)
- **Parsers:** wire the existing `src/modules/parsers/bankInterest.ts` and `form12bb.ts` (their 1:1 tests exist). Do not add `form26as.ts` or `taxProofs.ts` — `statement26as.ts` and `deductionProof.ts` already read those papers.
- **Session Helpers / Workers:** `src/ui/session/classifyBatch.ts` (+ test), `src/ui/session/docParse.worker.ts` (or typed parse message handler inside `src/ui/session/pipeline.worker.ts` — see Task 5 decision rule), `src/ui/session/reconcileDocs.ts` (+ test) only for the sources missing from `src/core/sourceReconciliation.ts` and for plain-English Review banners — do not duplicate its four-source comparison
- **Reusable UI Components (following `src/ui/components/<Name>/index.tsx`):**
  - `src/ui/components/AppHeader/index.tsx`
  - `src/ui/components/ContextRail/index.tsx`
  - `src/ui/components/MoneyField/index.tsx`
  - `src/ui/components/PillSelect/index.tsx`
  - `src/ui/components/CollapsibleCard/index.tsx`
  - `src/ui/components/CapProgressBar/index.tsx`
  - `src/ui/components/IncomeMixChart/index.tsx` (pure SVG donut + bar)
  - `src/ui/components/DocManageDrawer/index.tsx` (or Radix Dialog overlay reusing unified dropzone)

> **Folder Law Check:** Every new file respects `src/modules/parsers/*`, `src/ui/session/*`, `src/ui/components/*`, `src/ui/scenes/*`, and `test/**` 1:1 mirroring. Zero scene folders added without updating `src/ui/scenes/_contract.ts` and `data/ui/story.en.json`!

---

## 6. Phased Execution Plan (Tasks 1–18)

Each task follows strict TDD: **write failing test first -> implement minimal clean code -> pass `npx vitest run` + `npx tsc --noEmit` + gate tests -> single-purpose commit -> stop and report to founder**.

---

### Phase 1 — Design Tokens, GPU Motion & Non-Overlapping App Shell

#### Task 1: Modern Surface, Elevation & Radius Tokens + App CSS Primitives
- **Goal:** Give `/app` the tactile, editorial surface polish of `landing.css` while keeping `app-css.test.ts`, `contrast.test.ts`, and Ledger light/dark themes 100% green. Changing `--ledger-radius` reaches most app cards, so capture founder-approved screens first (D55).
- **Files:**
  - Read: `src/ui/theme/ledger.css`, `src/ui/theme/app.css`, `src/ui/theme/landing.css`, `test/ui/theme/app-css.test.ts`, `test/ui/theme/contrast.test.ts`
  - Modify: `src/ui/theme/ledger.css`, `src/ui/theme/app.css`, `test/ui/theme/app-css.test.ts`, `test/ui/theme/contrast.test.ts`
- **Specification:**
  1. In `src/ui/theme/ledger.css` (preserving `--ledger-card: #fffefa` / `#1a1712` and `--ledger-ink: #16140f` / `#f7f5f0`), update `--ledger-radius` from `2px` to `14px` and add semantic variables across `:root` light AND BOTH `@media (prefers-color-scheme: dark)` + `:root[data-theme='dark']`: `--ledger-radius-xs: 6px`, `--ledger-radius-sm: 10px`, `--ledger-radius-lg: 20px`, `--ledger-surface-muted`, `--ledger-surface-hover`, `--ledger-seal-tint`, `--ledger-seal-text` (AA `>= 4.5:1` on dark canvas), `--ledger-brass-tint`, `--ledger-shadow-paper` (also synced in `:root[data-theme='dark']`), `--ledger-shadow-xs`, `--ledger-shadow-sm`, `--ledger-shadow-md`, `--ledger-tone-ok`, `--ledger-tone-ok-bg`, `--ledger-tone-warn`, `--ledger-tone-warn-bg`, `--ledger-tone-error`, `--ledger-tone-error-bg`, `--ledger-glass-bg`.
  2. Never place ANY `#hex` color literal inside `src/ui/theme/app.css` — every color rule must use `var(--ledger-*)`. Widen `--ledger-max` cleanly on `>= 1280px` desktop (`84rem`) so `.section` stays `> 700px` wide at `1440px`.
  3. Add base utility component classes in `app.css` (`.ib-header`, `.ib-shell`, `.ib-rail`, `.ib-context-rail`, `.ib-card`, `.ib-card-muted`, `.ib-pill`, `.ib-money-field`, `.ib-pill-select`, `.ib-collapsible`, `.ib-dropzone`, `.ib-tabs`, `.ib-kpi-grid`, etc.) styled with `data-state`, `data-tone`, `data-selected` selectors (zero dynamic JSX class computation).
- **TDD & Verification:**
  - Write unit checks in `test/ui/theme/app-css.test.ts` and `test/ui/theme/contrast.test.ts` verifying `--ledger-radius-lg`, matching dark tokens in both dark selectors, dark `--ledger-seal-text` >= 4.5:1 contrast, and zero hex in `app.css`.
  - Run: `npx vitest run test/ui/theme/app-css.test.ts test/ui/theme/contrast.test.ts`.

#### Task 2: MotionSites-Grade GPU Motion Library (`variants.ts`, `tokens.ts`, `reduced.ts`)
- **Goal:** Upgrade motion tokens and reusable Framer Motion variants for staggered cards, shared-pill tabs, accordion transitions, dropzone pulse, SVG check draw, and `scaleX` bars — keeping `motion.test.ts` exact assertions green.
- **Files:**
  - Read: `src/ui/motion/tokens.ts`, `src/ui/motion/variants.ts`, `src/ui/motion/reduced.ts`, `test/ui/motion/motion.test.ts`
  - Modify: `src/ui/motion/tokens.ts`, `src/ui/motion/variants.ts`, `test/ui/motion/motion.test.ts`
- **Specification:**
  1. Never change existing properties of `DURATION`, `EASE.standard`, `EASE.inOut`, `SPRING`, or `AMBIENT` (`motion.test.ts` uses `.toEqual(...)`); only add new properties (`SPRING.snappy`, `SPRING.settle`) alongside them.
  2. Add typed `Variants` exports in `variants.ts`: `staggerGrid`, `cardReveal`, `tabPanelFade`, `dropzoneHover`, `barScaleX`, `modalPop` — strictly using ONLY `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`, `transformOrigin`, `transition` — and add each new export to `VARIANTS` in `test/ui/motion/motion.test.ts`.
  3. Ensure any CSS `@keyframes` added to `app.css` animate ONLY `transform` and `opacity` (plus `html[data-motion='reduced']` suppression).
- **TDD & Verification:**
  - Add static property assertions for the new exports inside `test/ui/motion/motion.test.ts` first, observe failure, implement `variants.ts` & `tokens.ts`, re-run `npx vitest run test/ui/motion/motion.test.ts && npx tsc --noEmit`.

#### Task 3: Redesign `/app` Responsive Shell & Eliminate Floating `DynamicIsland` Overlap
- **Goal:** Replace the content-overlapping fixed bottom `DynamicIsland` with a sticky glass `AppHeader`, crisp 4-chapter top stepper, desktop 3-column shell (Left Step Rail + Main Column + Right Context Rail >= 1280px), and mobile sticky footer with reserved bottom space.
- **Files:**
  - Read: `src/ui/scenes/_runner.tsx`, `src/ui/components/DynamicIsland/index.tsx`, `src/ui/components/LedgerPanel/index.tsx`, `src/ui/components/SectionMap/index.tsx`, `test/ui/theme/app-css.test.ts`, `test/ui/components/chrome.test.tsx`
  - Create: `src/ui/components/AppHeader/index.tsx`, `src/ui/components/ContextRail/index.tsx`, `test/ui/components/AppHeader.test.tsx`, `test/ui/components/ContextRail.test.tsx`
  - Modify: `src/ui/scenes/_runner.tsx`, `src/ui/components/LedgerPanel/index.tsx`, `src/ui/components/SectionMap/index.tsx`, `src/ui/theme/app.css`, `test/ui/theme/app-css.test.ts`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
- **Specification:**
  1. `AppHeader`: keep the agreed bar — "ITRBridge" hard left linking to `/app`, "You / Start" pill, icon-only save state with words for screen readers, theme switch far right, no new animation. A form badge, papers button, step pills or motion toggle needs founder approval first. Money rows marked in `Docs/ITRBridge-deferred.md` stay closed before a final payable/refund figure; "Estimated Tax" is safe while they are open.
  2. `ContextRail` (wide desktop `>= 1280px` so `1024px` tablet/laptop keeps wide main column and `1440px` keeps `.section > 700px`): Displays live Tax Snapshot card, active Regime switch, quick `"Upload more files"` button, and honest local-only storage reminder.
  3. Update `LedgerPanel` / `SectionMap` with circular step state indicators (`done`, `active`, `warn`, `locked`, `pending`) and clean per-section rupee amounts where populated.
  4. Grep every caller of `DynamicIsland`: remove `.spine__summary` bottom fixed mount from `_runner.tsx` and update `test/ui/theme/app-css.test.ts` file list (`AppHeader`, `ContextRail`). Add `padding-bottom` reserve on `< 900px` mobile when sticky footer renders.
- **TDD & Verification:**
  - Write rendering & no-overlap tests (`AppHeader.test.tsx`, `ContextRail.test.tsx`) first -> implement -> run `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

---

### Phase 2 — Web Worker Parsing & Unified Multi-File Document Workspace

#### Task 4: Multi-File Document State Model (`record.ts`, `documents.ts`, Guides)
- **Goal:** Upgrade session document records so users can store multiple files per document kind (with unique ID, original filename, byte size, detected kind, parsed summary, warnings, duplicate flag, added timestamp), remove any individual file, and override file classification without breaking `IndexedDB` backward compatibility with existing saved drafts.
- **Files:**
  - Read: `src/ui/session/record.ts`, `src/ui/session/documents.ts`, `src/ui/session/store.ts`, `src/ui/scenes/docGuides/contract.ts`, `data/ui/documents.en.json`, `test/ui/session/`
  - Create: only `data/ui/guides/form12bb.en.json` — `bank-interest.en.json` already exists
  - Modify: `src/ui/session/record.ts`, `src/ui/session/documents.ts`, `src/ui/session/store.ts`, `src/ui/scenes/docGuides/contract.ts`, `data/ui/documents.en.json`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`, `test/ui/session/documents.test.ts`
- **Specification:**
  1. Add only `bankInterest` and `form12bb` to `DocumentKind` & `KINDS` & `READERS` & `PLAIN_NOT_RIGHT` & `figuresIn`; the other six kinds already exist (`record.ts:9-22`). Register the Form 12BB guide in `docGuides/contract.ts` + `data/ui/documents.en.json` so `parseDocuments()` passes strict startup verification. The bank-interest guide already exists as `bank-interest.en.json`.
  2. Give each stored document item a deterministic `id: string`, `name: string`, `sizeBytes: number`, `kind: DocumentKind`, `parsed: unknown`, `summaryLine: string`, `warnings: string[]`, `status: 'ready' | 'warning' | 'error'`, `addedAt: string`. Update `withoutSeededPapers()` cleanly across all newly seeded document slots.
  3. Add safe session migration in `store.ts` / `record.ts` so older saved IndexedDB sessions with only `form16` / `prefill` / `broker` load smoothly without crashing.
  4. Replace single-file sequential blocker in `nextDocument()` so `Documents` acts as a workspace rather than forcing one file per step, while preserving helper queries (`hasAnyDocument`, `getDocumentCounts`, `removeDocumentById`, `setDocumentKind`) and upholding `D47` dynamic-import boundaries inside `READERS`.
- **TDD & Verification:**
  - Keep the existing multi-Form 16, multi-broker and remove-one-file tests. Add tests for the two new kinds, a legacy record migration, and `parseDocuments()` validating all 8 kinds -> implement -> run `npm run copy:types && npx vitest run test/ui/session/`.

#### Task 5: Off-Thread Web Worker Document Parser + Atomic Session Commit (`D47` Safe)
- **Goal:** Parse PDFs (`pdfjs-dist` with `workerSrc` D8 hygiene), Excel workbooks (`xlsx`), CSVs, and JSONs off the main UI thread, and fix `_runner.tsx`'s pre-Continue partial-save bug so `documents`, `answers`, and stale-result resets commit atomically.
- **Files:**
  - Read: `src/ui/session/pipeline.worker.ts`, `src/ui/scenes/_runner.tsx`, `src/ui/session/seed.ts`, `src/ui/session/documents.ts`
  - Create or Modify: `src/ui/session/docParse.worker.ts` (or extend `src/ui/session/pipeline.worker.ts` with typed `{ type: 'parseDoc', ... }` union while preserving `FilingRequest` backward compatibility and `D47` lazy loading), `test/ui/session/docParse.test.ts`
  - Modify: `src/ui/scenes/_runner.tsx`, `src/ui/session/seed.ts`
- **Specification:**
  1. Transfer `ArrayBuffer` cleanly into worker (`postMessage` transferable) so 10MB multi-file PDF/Excel drops keep main thread animation fluid (`D47`: `xlsx` / `pdfjs-dist` stay out of main app bundle). Fall back synchronously via dynamic import when `Worker` is undefined in Node/Vitest.
  2. **Atomic staging & No-Stale-File invariant:** Selecting/dropping files populates transient workspace state (`pendingDocs` / staged list) and preview summaries without mutating committed `session.answers` half-way before confirmation; `commitDocumentsAndReseed(session, docs)` stores `documents`, rebuilds auto-seeded rows deterministically when files are added/removed, preserves per-field `answerSources[path] === 'edited'`, and clears `result`, `confirmed.reviewed`, and `confirmed.downloaded` cleanly on any document change.
- **TDD & Verification:**
  - Write worker message contract + atomic re-seed/remove-file + stale-result clearing tests -> implement -> run `npx vitest run test/ui/session/`.

#### Task 6: Smart Multi-File Batch Auto-Classifier (`classifyBatch.ts`)
- **Goal:** Automatically identify mixed dropped files (`Form 16 PDF`, `ITD Prefill JSON`, `Broker Excel/CSV`, `AIS CSV/JSON/PDF`, `Form 26AS PDF`, `Bank Interest PDF`, `Form 12BB PDF`, `80C/80D PDF receipt`), aggregate multiple Form 16s via `aggregateForm16`, and flag duplicate, PAN-mismatched, or unrecognized files clearly.
- **Files:**
  - Read: `src/ui/session/runFiling.ts`, `src/modules/parsers/io/detect.ts`, `src/core/form16Set.ts`, `src/core/brokerWorkbook.ts`
  - Create: `src/ui/session/classifyBatch.ts`, `test/ui/session/classifyBatch.test.ts`
  - Modify: `src/ui/session/runFiling.ts` (fix legacy `if (inputs.form16 === undefined)` in `classifyFiles` to pass `Form16Summary[]` or keep array handling without silent skips)
- **Specification:**
  1. Sniff extension + magic bytes + lightweight JSON keys / XLSX header scan / PDF first-page text markers in `detect.ts` order, loaded lazily (`D47`).
  2. Route `Form 16[]` through `aggregateForm16` to catch duplicates (`employerName` + `employerTan` + `grossSalary`), per-card PAN mismatches across multiple Form 16s, and mixed FYs immediately at intake time!
  3. Pool all broker Excel/CSV rows via `brokerReadFromWorkbook` while keeping per-file parsed counts and filename provenance so deleting one workbook cleanly drops only its rows.
  4. Return structured per-file result `{ detectedKind, confidence, parsedSummary, warnings, duplicateOfName?, errorMessage? }`. Any unparseable PDF/image/corrupt file produces a loud typed card warning — never silent discard.
- **TDD & Verification:**
  - Test mixed batch `[2x Form16 (1 duplicate, 1 distinct), 1x PAN-mismatched Form16, 2x Broker XLSX, 1x Prefill JSON, 1x AIS CSV, 1x corrupted file]` -> implement -> `npx vitest run test/ui/session/`.

#### Task 7: Unified Multi-File Document Workspace & Anytime Re-Entry UI
- **Goal:** Replace the single-file sequential `Documents` screen with a polished, motion-rich drag-and-drop Multi-File Document Hub plus an accessible `DocManageDrawer` reachable anytime from the Topbar and Income/Deduction cards.
- **Files:**
  - Read: `src/ui/scenes/documents/{index.tsx,contract.ts}`, `data/ui/documents.en.json`, `data/ui/guides/*.en.json`, `test/ui/scenes/documents/index.test.tsx`
  - Create: `src/ui/components/DocManageDrawer/index.tsx`
  - Modify: `src/ui/scenes/documents/{index.tsx,contract.ts}`, `src/ui/scenes/_runner.tsx`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `data/ui/documents.en.json`, `src/ui/session/copy.types.ts`, `test/ui/scenes/documents/index.test.tsx`
- **Specification:**
  1. Dropzone supports drag-over spring animation, clicking to select **multiple files** (`multiple` attribute), and quick-filter chips (`Form 16`, `Prefill JSON`, `Broker P&L`, `AIS / 26AS`, `Bank / 12BB / Deductions`).
  2. Uploaded file list (`AnimatePresence` + `layout`) shows each file as a polished card: file icon + filename + size, detected kind selector (manual override dropdown if misclassified), status pill (`Ready` / `Needs check` / `Unreadable`), parsed preview (`2 employers · Gross ₹14,50,000`), inline warning banner (`Duplicate Form 16`), and `Remove` icon button.
  3. `"Where to find these papers?"` opens a clean Radix Dialog / drawer displaying `data/ui/guides/*.en.json` step-by-step instructions without navigating away from uploaded files.
  4. Bottom actions: `Continue with N files` (disabled only while a file is actively parsing) and secondary `Skip papers & enter manually`.
  5. `DocManageDrawer` mounts from `AppHeader` `[Papers (N)]` and from SectionMenu `"Upload paper"` actions so users can attach/remove papers anytime without losing manual edits.
  6. Update `test/ui/scenes/documents/index.test.tsx` from single-file assertions to multi-file workspace assertions cleanly (preserving refusal/warning coverage).
- **TDD & Verification:**
  - Update + add RTL tests in `test/ui/scenes/documents/index.test.tsx` simulating multi-file selection (2 Form 16s + 1 Broker XLSX), individual file removal, kind reclassification, and drawer open/close -> implement -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

---

### Phase 3 — Connecting Unwired Parsers & Adding 26AS / 80C-80D Readers

#### Task 8: Wire `ais`, `bankInterest`, `form12bb` + Multi-Source Seeding & Reconciliation (`seed.ts`)
- **Goal:** Connect the three existing disconnected parsers (`src/modules/parsers/ais.ts`, `bankInterest.ts`, `form12bb.ts`) into `documents.ts` and `seed.ts`, expand `AnswerSource`, fix multi-employer Form 16 TAN+name matching, and preserve `SAV` vs `IFD` other-income buckets cleanly.
- **Files:**
  - Read: `src/modules/parsers/{ais.ts,bankInterest.ts,form12bb.ts}`, `src/ui/session/seed.ts`, `src/ui/session/documents.ts`, `src/ui/session/store.ts`, `test/ui/session/`
  - Create: `src/ui/session/reconcileDocs.ts`, `test/ui/session/reconcileDocs.test.ts`
  - Modify: `src/ui/session/documents.ts`, `src/ui/session/seed.ts`, `src/ui/session/store.ts`, `src/ui/scenes/_runner.tsx`, `src/ui/session/vm.ts`, `src/ui/session/ledger.ts`
- **Specification:**
  1. Add only `bankInterest` and `form12bb` to `AnswerSource` in `src/ui/session/store.ts` and update `loadSession` + `_runner.tsx` source helpers. The other sources already exist; migrate old saved drafts safely.
  2. Add `bankInterest` and `form12bb` reader handlers in `src/ui/session/documents.ts` (`READERS`, dynamic imports for D47) invoking `parseBankInterestPdf` and `parseForm12bb`. AIS, 26AS and deduction proofs are already wired and must stay.
  3. Refactor `seedFromForm16` in `seed.ts` to match Form 16 employer rows by normalized `TAN + employerName` (replacing bare array index lookup) with source `'form16'`.
  4. Add `seedFromAis`, `seedFromBankInterest`, and `seedFromForm12bb` in `seed.ts`: keep Savings (`SAV`), Fixed Deposit (`IFD`), and Dividend (`DIV`) types distinct; populate Form 12BB `rentPaid` / `homeLoanInterest` when empty or create an explicit `AnswerProposal` / entry in `reconcileDocs.ts` on disagreement.
  5. `reconcileDocs.ts`: reuse `src/core/sourceReconciliation.ts` for the pairs it already compares (manual, Form 16, prefill, broker). Add only the new sources and plain-English Review banners; do not build a second comparison engine.
- **TDD & Verification:**
  - Add tests for 2-employer Form 16 TAN merging, Form 12BB rent seeding and `AnswerSource` migration. Keep the existing AIS `SAV`/`DIV` seeding and Prefill-vs-Form-16 reconciliation tests; reuse the core comparison rather than adding a new one.

#### Task 9: Form 26AS PDF / TRACES Parser (`form26as.ts`, kind `'26as'`)

> **Needs founder decision:** this task was written when no 26AS reader existed. `src/modules/parsers/statement26as.ts` is already wired at `documents.ts:200`. Do not build a second reader. Re-scope this task to the two missing kinds or drop it.
- **Old draft (do not execute):** Support Form 26AS PDF upload (`DocumentKind = '26as'`, matching existing `data/ui/guides/26as.en.json`) so users pull Part A TDS, Part B TCS, and Part C Advance/SA Tax directly in browser and compare against Form 16 / AIS.
- **Files:**
  - Read: `src/modules/parsers/ais.ts`, `src/modules/parsers/form16.ts`, `src/modules/parsers/io/detect.ts`
  - Create: `src/modules/parsers/form26as.ts`, `test/modules/parsers/form26as.test.ts`
  - Modify: `src/modules/parsers/io/detect.ts`, `src/ui/session/documents.ts`, `src/ui/session/seed.ts`, `src/ui/session/reconcileDocs.ts`
- **Specification:**
  1. Pure text-layer PDF parser (`pdfjs-dist` dynamic text extraction via parser IO helpers) converting amounts to integer paise cleanly (`parseRupeesToPaise` / safe integer parsing) returning Part A TDS, Part B TCS, and Part C Challan rows.
  2. Handle password/empty-text/scanned 26AS loudly (`typed error` or explicit warning, zero silent skipping).
  3. Cross-check 26AS TDS totals against Form 16 in `reconcileDocs.ts` so missing Q4 employer TDS deposits display clearly in plain words.
- **TDD & Verification:**
  - Create anonymized synthetic TRACES text-layer fixture tests (`Part A`, `Part B`, `Part C`, scanned-PDF error case, paise integer checks) -> implement -> `npx vitest run test/modules/parsers/form26as.test.ts`.

#### Task 10: 80C / 80D Deduction Receipt Text Reader (`taxProofs.ts`, kind `'deductions'`)

> **Needs founder decision:** `src/modules/parsers/deductionProof.ts` already reads 80C/80D receipts and is wired at `documents.ts:228`, including the loud fallback when text cannot be read. Do not build a second reader.
- **Old draft (do not execute):** Let users upload digital 80C/80D PDF receipts (`DocumentKind = 'deductions'`, matching existing `data/ui/guides/deductions.en.json`) for selectable-text extraction, with loud manual-entry fallback if a receipt is a scanned image.
- **Files:**
  - Read: `src/modules/parsers/bankInterest.ts`, `src/modules/parsers/form12bb.ts`
  - Create: `src/modules/parsers/taxProofs.ts`, `test/modules/parsers/taxProofs.test.ts`
  - Modify: `src/modules/parsers/io/detect.ts`, `src/ui/session/documents.ts`, `src/ui/session/seed.ts`
- **Specification:**
  1. Extract recognizable policy/ELSS/PPF/health-insurance amounts (`paise` integers) and suggested section bucket (`80C`, `80CCD1B`, `80D_SELF`, `80D_PARENTS`) using conservative pattern rules; mark extracted values `needsConfirmation: true` (`From receipt — please confirm`).
  2. When selectable text yields no readable amount (image scan), loudly emit warning (`Could not read text from scan — add this figure manually under Deductions`) rather than returning silent `0`.
- **TDD & Verification:**
  - Test digital ELSS statement + health policy receipt + image-only warning case -> implement -> `npx vitest run test/modules/parsers/taxProofs.test.ts`.

---

### Phase 4 — Polished Onboarding, Smart Inputs & Category Section Cards

#### Task 11: MotionSites-Inspired `Start` & `Resume` Onboarding Hub
- **Goal:** Replace bare `Start` buttons with an editorial split onboarding screen that gives ClearTax/Quicko clarity and immediate privacy confidence.
- **Files:**
  - Read: `src/ui/scenes/start/index.tsx`, `src/ui/scenes/resume/index.tsx`, `src/ui/components/Icon/index.tsx`, `test/e2e-ui/visual.spec.ts`
  - Modify: `src/ui/scenes/start/index.tsx`, `src/ui/scenes/resume/index.tsx`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
- **Specification:**
  1. Crisp Hero intro (AY 2026-27 badge, `.start__question` semantic class preserved or updated in sync with `visual.spec.ts`, local-only `0 bytes uploaded` seal strip). Do not promise a filing time.
  2. Two rich elevated cards side-by-side (`cardReveal` + hover lift):
     - Card 1 (`Recommended`): **Upload your tax papers** — supports multiple PDFs/JSON/Excel (`Form 16`, `Broker P&L`, `AIS`, `26AS`, `Prefill JSON`, `12BB`, `80C/80D`), auto-fills income & tax paid.
     - Card 2: **Fill step by step** — clear guided questions without needing documents upfront, can attach papers anytime later.
  3. When a local draft exists (`Resume`), show an elevated `"Continue where you left off"` banner with chapter progress summary, last saved time, `Resume filing` primary button, and `Start over` confirmation via `@radix-ui/react-dialog`.
- **TDD & Verification:**
  - Test `Start` render + both entry actions + `Resume` draft vs fresh reset -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

#### Task 12: Visual Tile Redesign for `Facts` (`About you`)
- **Goal:** Replace plain list choices in `Facts` with icon-led interactive tile cards, subtle progress indicator, and an immediate recommendation banner while strictly preserving `factsStop` refusal protections. The screen has four fixed questions and seven refusal boxes in `data/ui/facts.en.json`; changing them needs data, copy and test updates. Do not name a form before all facts and refusals are in.
- **Files:**
  - Read: `src/ui/scenes/facts/index.tsx`, `data/ui/facts.en.json`, `src/ui/session/facts.ts`
  - Modify: `src/ui/scenes/facts/index.tsx`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
- **Specification:**
  1. Interactive multi-select / single-select cards for income types (`Salary / Pension`, `House Property`, `Stocks / Mutual Funds`, `Interest / Dividends`, `Freelance / Business 44AD-44ADA`, `Foreign Assets / Crypto / Disqualifiers`) with custom SVG icons (`Icon/index.tsx`), `data-selected` ring, `[data-fact]` test hooks, and animated checkmark.
  2. Live plain-English form estimator strip at bottom (`Based on your picks, we will prepare ITR-2`) OR clear refusal trigger preserving `factsStop` -> `ManualReview` lock rules cleanly.
- **TDD & Verification:**
  - Test selection state toggles, `factsStop` refusal blocking, keyboard accessibility (`Enter`/`Space`/buttons), and predicted form card -> `npm run copy:types && npx vitest run test/ui/`.

#### Task 13: Smart Financial Form Primitives (`MoneyField`, `PillSelect`, `CollapsibleCard`, `CapProgressBar`)
- **Goal:** Replace raw `<input>` and blank `<select>` controls across `/app` with purpose-built, accessible Indian-tax input components reusing house money helpers and obeying `gate.test.ts`.
- **Files:**
  - Create: `src/ui/components/MoneyField/index.tsx`, `src/ui/components/PillSelect/index.tsx`, `src/ui/components/CollapsibleCard/index.tsx`, `src/ui/components/CapProgressBar/index.tsx`, plus 1:1 tests in `test/ui/components/*.test.tsx`
  - Modify: `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
- **Specification:**
  1. **`MoneyField`:** Reuses `formatRupees`, `parseRupeesToPaise`, and `rupeesText` from `src/ui/components/MoneyFig/format.ts` (never duplicates conversion math), renders attached `₹` prefix via `{...}` / `copy(...)` (never bare JSX text per `gate.test.ts`), displays Indian grouping (`12,00,000`) while keeping stable edit caret on focus, renders `From paper` / `Edited` pill + inline `answerProposals` `"Use paper value"` quick-apply button when present, and displays inline validation errors.
  2. **`PillSelect`:** Accessible radiogroup/button segmented control replacing `<select>` boxes with 2–4 choices (`data-selected`, Framer Motion `layoutId` active indicator, `aria-checked`, optional `data-option` / role selectors for Playwright).
  3. **`CollapsibleCard`:** Elevated section/repeater card with header title, summary pill/count, right-aligned formatted `₹` subtotal, expand/collapse chevron, and Framer Motion `layout` transition.
  4. **`CapProgressBar`:** Horizontal meter (`transform: scaleX(...)` inside overflow-hidden rounded track) displaying e.g. `80C used: ₹1,10,000 of ₹1,50,000` with status color (`seal` -> `brass` at 100% cap -> `warn` note when over statutory ceiling).
- **TDD & Verification:**
  - Unit tests per component (reusing `parseRupeesToPaise`, invalid chars rejected, cap ratio clamped at `[0, 1]`, keyboard navigation on `PillSelect`) -> implement -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

#### Task 14: ClearTax/Quicko Category Cards (`SectionMenu`) & Live Inline Section Calculators (`Section`)
- **Goal:** Upgrade `SectionMenu` into high-craft category cards with live totals + `"Add paper"` triggers, and refactor `Section` (preserving `.section` `display: grid` + desktop width `> 700px` + 1-col mobile) to use Task 13 primitives, `answerProposals`, and live inline tax helpers.
- **Files:**
  - Read: `src/ui/scenes/section/SectionMenu.tsx`, `src/ui/scenes/section/index.tsx`, `src/ui/scenes/section/contract.ts`, `data/ui/sections/*.en.json`, `test/ui/scenes/section/menu.test.tsx`
  - Modify: `src/ui/scenes/section/SectionMenu.tsx`, `src/ui/scenes/section/index.tsx`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`, `test/ui/scenes/section/menu.test.tsx`, `test/ui/scenes/section/index.test.tsx`
- **Specification:**
  1. `SectionMenu`: Grid of cards across `Income` and `Deductions & Tax Paid`, each showing icon, title, subtitle, item count (`2 employers`), live formatted rupee total, paper source badge, status pill, `Open ->` CTA, and `+ Upload paper` quick action opening `DocManageDrawer` (`D47` lazy).
  2. `Section`:
     - Keep `.section` CSS Grid (`display: grid`, 1 column on `390px`, `> 700px` at `1440px`).
     - Render logical field groups inside `CollapsibleCard` with right-aligned group subtotals, and preserve inline `answerProposals` (`onUseProposal` / `onDismissProposal`) inside fields/rows.
     - Render repeatable records (`salaryRows`, `house`, `shareSales`, `donations`, `tdsRows`, `tcsRows`, `advanceRows`, `selfAssessmentRows`, `otherRows`) as collapsible summary cards (`Employer #1 · ₹14,50,000 · Edit / Remove`).
     - Add non-intrusive live calculator strips powered strictly by `src/ui/session/` pure integer-paise helpers:
       - **Salary & HRA:** Live `17(1)+17(2)+17(3)` gross check + visual Rule 2A **HRA Exempt Least-of-3** card (`D25` commission note intact).
       - **Deductions:** Live `CapProgressBar` for `80C` (₹1.5L), `80CCD(1B)` (₹50k), `80D`, and `80G` ₹2,000 cash cap notice.
       - **House Property:** Live `NAV`, `30% std deduction`, and `₹2,00,000` self-occupied cap indicator.
       - **Business (44AD/44ADA):** Live minimum 6% / 8% / 50% presumptive floor badge.
- **TDD & Verification:**
  - Extend `test/ui/scenes/section/menu.test.tsx` and `index.test.tsx` verifying HRA least-of-3 live UI card, `MoneyField` integer paise binding, proposal accept/dismiss, repeatable row expand/collapse, and SectionMenu totals -> implement -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

---

### Phase 5 — Quicko/ClearTax Tax Computation Dashboard, Regime Analyser & Filing Flow

#### Task 15: Pure-SVG Visual Charts (`IncomeMixChart`) & Tabbed `Review` Summary Dashboard
- **Goal:** Replace the noisy vertical list (where every `₹0` row repeats `THIS LOOKS RIGHT`) with Quicko/ClearTax-grade Summary Dashboard KPIs, SVG donut + tax bars, 4 crisp sub-tabs, and head-level verification while preserving existing `Review` guided-journey features.
- **Files:**
  - Read: `src/ui/scenes/review/{index.tsx,contract.ts}`, `src/ui/session/ledger.ts`, `src/ui/session/summaries.ts`, `src/ui/components/WhyDrawer/index.tsx`, `src/ui/components/WhyReceipt/index.tsx`
  - Create: `src/ui/components/IncomeMixChart/index.tsx`, `test/ui/components/IncomeMixChart.test.tsx`, `test/ui/scenes/review/index.test.tsx`
  - Modify: `src/ui/scenes/review/{index.tsx,contract.ts}`, `src/ui/session/ledger.ts`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
- **Specification:**
  1. **`IncomeMixChart`:** Accessible pure SVG donut ring (zero new deps) visualizing income heads (`Salary`, `House`, `Shares/CG`, `Other`, `Business`) + legend using `MoneyFig` integer formatting; respects `useMotionPrefs()`.
  2. **Summary Hero Banner & Preserved Features:** Form pill (`ITR-1`..`ITR-4`) with `"Why this form?"` (`Verdict`), Active Regime quick toggle, 5 tabular KPI tiles (`Gross Total`, `Deductions`, `Taxable Income`, `Tax + Cess`, `Taxes Paid`), Net Outcome card (respecting `D1`: keep `Estimated Tax` prominent and label refund/payable accurately per `D1` reviewer clearance, never `"final"`), plus `IncomeMixChart`. Preserve `paused` sections list, `summaries` answers recap, and `taxChangePaise` change alert banner!
  3. **4 Sub-Tabs inside `Review`** (`Overview`, `Tax Computation`, `Tax Credits`, `Regime Analyser`):
     - `Overview`: Grouped cards for Income, Deductions, and Credits; hides `Confirm` stamp noise on untouched `₹0` rows; keeps `SealButton` (`applySeals`) clean at head/chapter level (`Confirmed` toggle + `Edit` link + `reconcileDocs.ts` conflict banner).
     - `Tax Computation`: Slab-by-slab breakdown, `87A` rebate, surcharge, `4% Cess`, `234A/B/C/F/I` interest & fee lines, each wired to `WhyReceipt` / `WhyDrawer` statutory citations (`D1` notice intact).
     - `Tax Credits`: Itemized TDS (salary + other), TCS, Advance Tax, Self-Assessment Tax + 26AS/AIS discrepancy indicators.
     - `Regime Analyser`: Live Old vs New delta preview + CTA straight to `RegimeCompare`.
- **TDD & Verification:**
  - Test tab switching (`Overview` -> `Tax Computation` -> `Tax Credits`), preserved `paused` & `taxChangePaise` rendering, `₹0` row suppression of noisy confirm boxes, `IncomeMixChart` SVG segments, and `WhyDrawer` drilldown -> implement -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

#### Task 16: Modern `RegimeCompare` Analyser Screen
- **Goal:** Replace flat dark brown/grey boxes in `RegimeCompare` with clear side-by-side cards, savings callout badge, horizontal animated bars, and full head-by-head difference table.
- **Files:**
  - Read: `src/ui/scenes/regimeCompare/index.tsx`, `src/ui/session/ledger.ts`
  - Modify: `src/ui/scenes/regimeCompare/index.tsx`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
  - Create: `test/ui/scenes/regimeCompare/index.test.tsx`
- **Specification:**
  1. Top savings banner (`New Regime saves ₹42,800` on tax liability or `Both regimes cost the same`).
  2. Side-by-side elevated comparison cards (`Old Regime` vs `New Regime`) with `Recommended` badge, prominent Total Tax figure (`D1` consistent), horizontal `scaleX` tax burden bar, `data-selected` ring + accessible `role="radio"` / `input[name="regime"]` selector, and `Use this regime` action.
  3. Clean comparison table below showing exact line differences (`Gross Income`, `Salary Std Ded + HRA`, `Chapter VI-A Deductions`, `Taxable Income`, `Slab Tax & 87A`, `Cess & Interest`, `Total Tax`) and rule reminder on section `115BAC(6)` lock (`D1`).
- **TDD & Verification:**
  - Test selection toggling, savings banner accuracy with integer paise inputs, and accessibility -> implement -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

#### Task 17: Actionable `FixThese` Deep-Links & Guided `DownloadGuide` Seal Screen
- **Goal:** Give `FixThese` one-click field navigation back to exact inputs, and turn `DownloadGuide` into a reassuring verification & ITD utility-import screen honoring all hard download blockers.
- **Files:**
  - Read: `src/ui/scenes/fixThese/index.tsx`, `src/ui/scenes/downloadGuide/index.tsx`, `src/ui/scenes/_runner.tsx`
  - Modify: `src/ui/scenes/fixThese/index.tsx`, `src/ui/scenes/downloadGuide/index.tsx`, `src/ui/scenes/_runner.tsx`, `src/ui/theme/app.css`, `data/ui/copy.en.json`, `src/ui/session/copy.types.ts`
  - Create/Update: `test/ui/scenes/fixThese/index.test.tsx`, `test/ui/scenes/downloadGuide/index.test.tsx`
- **Specification:**
  1. `FixThese`: Distinct `Must fix to export` (errors blocking JSON export) vs `Double-check before filing` (advisories/caps) cards; each card carries a plain-English reason and a `Fix this now ->` button that navigates `_runner.tsx` straight to the owning `section` and highlights/scrolls to the target group/field ID!
  2. `DownloadGuide`:
     - **Strict blocker rule:** If `fixClassification` has `mustFix.length > 0` or `factsStop` active, omit `<a download>` (`a.guide__download`) completely (never just disabled!).
     - Verification Trust Strip displaying L1 (`ITD Schema Check`), L2 (`Validation Rules`), and L3 (`Utility Template Match`) real `[data-layer][data-verdict]` outcomes from `compile`.
     - Explicit clear callout if any non-audited `D1` statutory warning or `manual_review_needed` flag applies.
     - Prominent green `Download ITR-X JSON` CTA (`a.guide__download`) with file size + local privacy note (`Never sent to any server`).
     - Clean 3-step illustrated import cards (`1. Open ITD Offline Utility -> 2. Click Import Pre-filled JSON -> 3. Verify & e-Verify on portal`).
- **TDD & Verification:**
  - Test `FixThese` section deep-link navigation callback + `DownloadGuide` L1/L2/L3 `[data-verdict]`, `<a download>` absence on `mustFix`, and JSON download blob trigger -> implement -> `npm run copy:types && npx vitest run test/ui/ && npx tsc --noEmit`.

---

### Phase 6 — Landing Page Polish Closure & End-to-End Verification

#### Task 18: Landing Page Remaining Polish (`L3–L18`) & Comprehensive E2E + Visual Snapshot Proposal
- **Goal:** Recheck the documented polish items on `/` against the current build before closing any of them (`L10`, `L16` and `L18` are already landed; `L17` is still missing; `L3`, `L4`, `L7`, `L9`, `L13`, `L14` need a fresh look), update & expand `test/e2e-ui/journey.spec.ts` to match the redesigned components and test multi-file batches end-to-end, and prepare clean D55 screenshot artifacts for founder approval.
- **Files:**
  - Read: `Docs/ITRBridge-ui-findings-2026-10-29.md`, `src/ui/scenes/_landingPage/{index.tsx,ScrollStage.tsx,Calculator.tsx,FormPicker.tsx,PapersTable.tsx,ScreenSection.tsx}`, `src/ui/theme/landing.css`, `test/e2e-ui/journey.spec.ts`, `test/e2e-ui/visual.spec.ts`
  - Modify: `_landingPage` scene modules as listed in `Docs/ITRBridge-ui-findings-2026-10-29.md`, `src/ui/theme/landing.css`, `test/e2e-ui/journey.spec.ts`, `test/e2e-ui/visual.spec.ts`
- **Specification:**
  1. Close only the `L*` items still open after the recheck in `_landingPage/` & `landing.css` while keeping `contrast.test.ts`, `motion.test.ts`, and `app-css.test.ts` green. Ensure landing CTA (`Start your return`) transitions cleanly into the redesigned `/app` `Start` screen with matching design tokens.
  2. Update & extend `test/e2e-ui/journey.spec.ts`:
     - Update existing manual-path selectors to work cleanly with redesigned `Start`, `PillSelect` (replacing `#section-revised` `.selectOption`), `MoneyField`, and head-level `Review` confirmation while keeping assertions `.section > 700px` at `1440px`, `.theme-toggle < 40px` at `1024px`, 1-col mobile `390px`, `L1/L2/L3` `[data-verdict="pass"]`, JSON filename `ITR-1-*.json`, and zero cross-origin requests.
     - Replace old sequential paper-loop check with real **multi-file batch upload** flow (2 synthetic/fixture Form 16 or Prefill + Broker Excel + AIS JSON/CSV in one batch drop), individual file removal, re-adding via Topbar `[Papers]`, editing with `MoneyField`, switching `Review` tabs, and `390x844` mobile no-overlap check.
     - Test `prefers-reduced-motion: reduce` clean rendering.
  3. Capture new screenshots (`desktop 1440px` + `mobile 390px` light/dark) and **present them to the founder before updating baseline snapshots in `test/e2e-ui/visual.spec.ts` (`D55`)**.
- **Verification:**
  - Full suite: `npm run copy:types && npx tsc --noEmit && npx vitest run && npm run build && npx playwright test`.

---

## 7. Handoff Checklist for Any Picking Agent

Before starting Task 1 (or any subsequent task):
1. Confirm **founder approval** in the active chat session for this plan/spec amendment AND confirm whether a reviewer check has been approved first (`AGENTS.md`). A reviewer checked the facts in this document on 2026-11-26; that check is not approval of any task.
2. Confirm **which single Task ID** (`Task 1`, `Task 2`, ...) is approved in that message. Do not batch unapproved tasks together.
3. Run baseline health check first (`npx vitest run` & `npx tsc --noEmit`) before touching code.
4. For every UI text change: add keys to `data/ui/copy.en.json`, run `npm run copy:types`, and ensure `test/ui/copy/gate.test.ts` + `test/ui/copy/plain-words.test.ts` pass cleanly.
5. For every style/component change: use static classes + `data-*` attributes in JSX, zero hex literals in `app.css`, GPU-only `transform`/`opacity` in `variants.ts` and `@keyframes`, and verify `test/ui/theme/app-css.test.ts`, `test/ui/theme/contrast.test.ts`, and `test/ui/motion/motion.test.ts`.
6. Never alter `src/core/` tax formulas, `data/cbdt/`, or `test/golden/` oracle expectations.
