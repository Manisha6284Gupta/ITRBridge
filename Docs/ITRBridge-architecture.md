# ITRBridge — Module/Plugin Architecture (Approved + Schema-Verified)

> Status: founder-approved; reviewer pass applied 22 Oct 2026 — per-form plugin scopes and all §7 claims re-verified against the four official schemas on disk. On plan-amendment approval, Tasks 1 & 12–17 get restructured to this shape.
> Parent decision doc: `Docs/ITRBridge-master-blueprint-v2.md` (§3 keeps the elevator view; this doc is the law for file placement + module boundaries).

## 0. Rules the architecture enforces

1. **No random files.** `src/` code lives only under `modules/ | sections/ | forms/ | core/`; static data under `data/`; mirrors under `test/`; tooling under `scripts/`. Anything outside is a review defect.
2. **Module/plugin behavior.** Each feature (a schedule group, a parser, a validator) is an isolated folder talking only through declared contracts. No plugin imports another plugin.
3. **Feature removal is harmless.** Deleting a plugin = delete folder + manifest line. Two invariants keep it true (§4): cross-schedule reconciliation rules live in `core/`, and a build check requires the selected form's manifest to still cover every fragment the gates used.
4. **One ITR is composed, never rewritten.** Subsets hold **per plugin**, not per definitions-map (schemas prove it in §7): `ITR-3 = ITR-2's plugin set + businessPresumptive + businessBooks`; `ITR-2 = ITR-1's set + capGains + lossoffset`; ITR-4 swaps base-form node names for the same income heads.
5. **Contracts over contents.** Coupling points are exactly: `modules/types`, `sections/_contract.ts`, `core/compilePipeline()`.

## 1. Tech stack and interactions

Runs identically in Node (build/test) and the user's browser (compile time) — ajv@6, pdfjs, SheetJS are all browser-capable; all three validation layers execute client-side, per spec §5.

| Layer | Tech | Talks to | Why |
|---|---|---|---|
| Shell/UI (later) | Astro 5 + React islands + Tailwind | imports `core` only | islands hydrate where needed |
| Engine | TypeScript 5, Node 24, integer-only math | `modules/types`, `modules/money` | pure functions; no IO |
| Parsers/fragments | pdf.js · SheetJS · prefill mapper | → typed fragments | docs in → fragments out |
| Section plugins | TS, one per schedule group | `_contract.ts` + types only | skeleton+map+rules per section |
| Forms (composition) | manifests (data only) | plugin registry | which plugins per ITR |
| Compiler/orchestrator | TS | engine + plugins + manifests | assembles CBDT JSON |
| L1 | ajv@6 (draft-04) + official schemas | compiled JSON | schema gate |
| L2 | plugin rules + core reconciliation rules | compiled JSON | correctness gate |
| L3 | utility templates + sanitizer | compiled JSON | conformance + ASCII |
| Oracle (dev-only) | Python itr-wala | writes `test/golden/` | truth for expected values |
| Output | JSON bytes in browser | user → ITD Offline Utility | portal never touched |
| Hosting | Cloudflare Pages, static MVP | — | zero server state |
| Persistence | IndexedDB/localStorage islands | device only | autosave/export/delete |

## 2. Full architecture diagram

```
                ┌──────────────────────────── ITRBridge system ────────────────────────────┐
                │                                                                          │
 USER INPUTS    │  PARSER ADAPTERS            FRAGMENT TYPES        SECTION PLUGINS        │
                │                      (fragments are the ONLY payloads plugins see)          │
 Form16 PDF ──pdf.js────► form16 ─────────► Form16Summary            ┌────────────────────┐
                │                                                   │ identity           │ PersonalInfo/FilingStatus/
 Broker xlsx ─SheetJS     broker ─────────► BrokerRows ──►         │                    │ Refund/Verification/CreationInfo
 (4 brokers)    │                              NormalizedIncome     │ salary             │ salary head + TDS-on-salary
                │   prefill ─────────────────► + TaxPayments rows     │ houseProperty      │ HP head
 Prefill.json ────────────  (adapter, whitelist)  + TaxPaymentsFrag   │ otherSources       │ OS head + 111A
                │                              + LossFrag (CYLA/     │ capGains           │ CG buckets + 112A
 Manual Qs ────UI──── disqualifiers[]       BBuckets)          │ businessPresumptive│ 44AD/44ADA columns (ITR-3+4)
                │                              + IdentityFrag        │ businessBooks      │ BP+PL+BS (books only, ITR-3)
                │                                 │                  │ deductions         │ 80* (per-form list)
                │                                 ▼                  │ lossoffset         │ CYLA/BFLA/CFL rows (ITR-2/3)
                │                       ┌─────────────────┐           │ tdsTcs             │ non-salary TDS + TCS
                │                       │    TS ENGINE    │           │ taxes              │ IT/TaxPayments + EI/exempts
                │                       ├─────────────────┤           └─────────┬──────────┘
                │                       │ computeBothRegimes(87A/surcharge/cess)        │ each exposes
 Dev-lane ──────┴─► itr-wala oracle ────► │ computeCG (111A/112A/112)      SECTION        │ map(form,...)+rules+sectionTotals
 (build/test only;    golden values      │ computeInterest(234A/B/C — AFTER gates set   │ manifest (composition, data
  golden snaps in     test/golden/*.json │             dueDate)   ═══►  PLUGINS ═══►    only):
  repo, Python     (committed once;      │ selectForm (gates cascade)                    itr2.manifest = itr1 + [capGains,
  never shipped)      oracle wins)       │ money (paise integers, bp rates)                 lossoffset]  · itr3 = itr2 +
                │                       └─────────────────┘                                 [businessPresumptive, businessBooks]
                │                                 │                                         itr4 = base + [businessPresumptive]
                │                                 ▼                                                │
                │              ┌──────────────────────── ORCHESTRATOR core/ ◄────────────────────┘
                │              │  1 skeleton walker (from selected form's official schema)
                │              │  2 per-plugin map() FILLS its own schemaRef paths only
                │              │  3 CORE SUMMARIES PASS — core (no plugin) writes the shared
                │              │    computed blocks: ITR1_IncomeDeductions / IncomeDeductions
                │              │    head totals, PartB-TI, PartB-TTI, TaxComputation×2
                │              │    (sectionTotals inputs; totals computed, never typed — spec §5)
                │              │  4 ASCII sanitizer ──► 5 L1 ajv@6 ──► 6 L2 (plugin rules + core
                │              │    reconciliation) ──► 7 L3 template conformance
                │              │  any hard-fail ⇒ manual_review_needed report (never a half JSON)
                │              └──────────────────────────────┬──────────────────────────┘
                │                                            ▼
                │                  compiled {ITR:{ITRx:{…}}} PascalCase full skeleton JSON bytes
                │                                            │
                └── download ──► USER imports ITD Offline Utility (validates+signs+files+e-verify: FIRE)
                                 ▲
   UI islands (later): dropzones · regime compare · session island (IndexedDB autosave/
   export·import/"Delete my data") · payment plug (Phase 5, deferred) · Cloudflare Pages static host
```

Lane laws: (a) every input passes a parser adapter — including Prefill.json (engine never sees raw documents); (b) engine consumes fragments only; (c) plugins are the only schedule writers; (d) core writes ONLY the shared computed blocks (single totals owner); (e) validation order is canonical: sanitize → L1 → L2 → L3; (f) nothing we build talks to the portal.

## 3. Folder tree (file-placement law)

```
src/
├── modules/                 # shared building blocks (loosely coupled)
│   ├── types/               # NormalizedIncome, Form16Summary, BrokerRows, TaxPaymentsFrag,
│   │                        #   LossFrag, IdentityFrag, TaxResult, CGResult … (contract layer)
│   ├── money/               # TallyBridge copy + toPaise/fromPaise
│   ├── validation/          # shared form patterns + per-form TDS section data loader
│   ├── engine/              # constants.ts, compute.ts, capitalGains.ts, interest.ts, gates.ts, losses.ts
│   └── parsers/             # form16.ts, broker.ts, prefill.ts — never import each other
├── sections/                # ★ plugins — per-form schemaRef lists (§5 matrix); each owns
│   ├── _contract.ts         #   index.ts + rules.ts (plugin-scoped L2 only)
│   ├── identity/            # all forms — no income-informed logic; prefill/manual-fed
│   ├── salary/              # all forms
│   ├── houseProperty/       # all forms (income-block on 1/4)
│   ├── otherSources/        # 1,2,3,4 (income-block on 1/4)
│   ├── capGains/            # 1–4: LTCG112A aggregate (1,4); Schedule112A ISIN rows + CGFor23 (2,3)
│   ├── businessPresumptive/ # 3,4 (44AD/44ADA)
│   ├── businessBooks/       # 3 only (BP/PL/BS/OI; DPM/DOA/DEP/DCG/GST/ICDS = skeleton-empty v1)
│   ├── deductions/          # all (80GGA absent on 4 — per-form list from §5)
│   ├── lossoffset/          # 2,3
│   ├── tdsTcs/              # all (per-form split: salary-TDS handled by salary plugin)
│   └── taxes/               # all (TaxPayments on 1; ScheduleIT on 2/3/4; EI per-form node)
├── forms/                   # manifests — composition data only, zero logic
│   ├── itr1.manifest.ts     # [identity, salary, houseProperty, otherSources, capGains, deductions, tdsTcs, taxes]
│   ├── itr2.manifest.ts     # itr1 + [lossoffset] (plugin set, different def names)
│   ├── itr3.manifest.ts     # itr2 + [businessPresumptive, businessBooks]
│   └── itr4.manifest.ts     # base + [businessPresumptive] (no lossoffset: B/F loss ⇒ not ITR-4)
├── pages/                   # UI phase — Astro routes only, thin shells, zero logic (UI spec §6)
├── ui/                      # UI phase — scenes/ components/ motion/ session/ theme/; imports core only via session/
└── core/                    # orchestrator, skeleton walker, plugin registry, summaries pass,
                             #   L1/L2/L3 runners, core reconciliation rules, sanitizer
data/cbdt/                   # schemas + MANIFEST(url+sha256) + templates/ (L3)
data/ui/                     # UI phase — copy/story/guides/why, pure data, .en.json (UI spec §6)
data/profiles/, data/prefill-map.json, data/loss-fields.json, data/tds-sections.json, data/validation-patterns.json
test/                        # mirrors src/ 1:1 (test/<area>/<name>.test.ts) + golden/ + fixtures/
scripts/                     # build-golden.mjs, oracle_run.py, build-profiles.mjs, gen-manifest.mjs
```

> **UI phase (founder-approved 2026-10-28):** file placement, art direction ("The Ledger"), the motion
> charter ("Living Ledger"), and the scene/data contracts for `src/pages/` + `src/ui/` + `data/ui/` are
> specified in **`Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md`** — the law for the UI layer.
> All four forms' income heads get ledger chapters; the UI composes them from the selected form's story
> manifest (data), never hardcoding a form.

## 4. Plugin contract + the two removal-safety invariants

```ts
// src/sections/_contract.ts
export type FormKey = 'ITR-1'|'ITR-2'|'ITR-3'|'ITR-4';

export interface Rule { id: string; check(json: object): string | null }

export interface SectionPlugin {
  id: string;
  forms: FormKey[];                                        // verified at build time vs schemas (per form)
  // Per-form write permit — same plugin owns differently-named defs in different forms (§5):
  // Entries are node paths — a def name or dotted path inside the form object (e.g. `PartB_TTI.Refund`).
  schemaRef: Partial<Record<FormKey, string[]>>;
  map(form: FormKey, income: NormalizedIncome & { fragments: Fragments },
      into: object, ctx: { regime: 'old' | 'new'; age?: 18 | 60 | 80 })
    : { sectionTotals: SectionTotals; leftovers: string[] };
  rules?: Rule[];                                          // scoped ONLY to this plugin's own block
}
```

`ctx.regime` is required (no default). Task 24 builds one side per regime: the old and new returns are
produced side by side and the user makes the final choice; the engine's pick is advisory only.

Invariants enforced by `core/` (build-time tests):
1. **Cross-schedule truth lives in core** — reconciliation rules (`sectionSum ↔ IncomeDeductions totals ↔ PartB-TI ↔ engine` totals) are core-owned, so deleting a plugin can't silently delete the net that would catch it.
2. **Manifest coverage** — for the form the gates selected, every fragment the gates consumed must still have a plugin to fill (else build fails). Never-guessed truth.

Shared computed blocks (`ITR1_IncomeDeductions`/`IncomeDeductions` head totals, `PartB-TI` + `PartB_TTI` — exact names, hyphen TI / underscore TTI, ITR-2/3 only, `TaxComputation`/`ITR1_TaxComputation`) are written by the **core summaries pass**, not by plugins — one owner, totals-never-typed, removal-safe. `TaxPaid` is also core-summaries-owned (ITR-1/4: direct form-object child; ITR-2/3: `PartB_TTI.TaxPaid`). `Refund` → identity (ITR-1/4: direct child; ITR-2/3: the `PartB_TTI.Refund` subtree — bank/refund fields only). `Form_ITRx` (`FormName/Description/AssessmentYear/SchemaVer/FormVer` — verified required list) → identity.

## 5. Verified per-form write matrix (from `data/cbdt/` — the ground truth)

Def-presence matrix (Y = def exists in that form's `definitions`):

| def | ITR-1 | ITR-2 | ITR-3 | ITR-4 | owning plugin |
|---|---|---|---|---|---|
| `ITR1_IncomeDeductions` / `IncomeDeductions` | Y / – | – | – | – / Y | salary/HP/OS/deductions write blocks inside; core writes its totals rows |
| `ScheduleS` / `ScheduleHP` / `ScheduleOS` / `ScheduleEI` | – | Y / Y / Y / Y | Y / Y / Y / Y | – | salary / houseProperty / otherSources / taxes |
| `TaxPayments` (IT) | Y | – | – | – | taxes |
| `ScheduleIT` | – | Y | Y | Y | taxes |
| `TDSonSalaries` / `TDSonOthThanSals` | Y | – | – | Y | salary / tdsTcs |
| `ScheduleTDS1` / `ScheduleTDS2` | – | Y | Y | – | salary / tdsTcs |
| `ScheduleTDS3Dtls` / `ScheduleTDS3` | Y / – | – / Y | – / Y | Y / – | tdsTcs (TDS3 = taxpayer-deducted — skeleton-empty v1) |
| `ScheduleEA10_13A` (HRA worksheet) | Y | – | – | Y | salary |
| `LTCG112A` (aggregate) | Y | – | – | Y | capGains |
| `Schedule112A` `ScheduleCGFor23` | – | Y | Y | – | capGains |
| `ScheduleVDA` | – | Y | Y | – | — VDA cut v1 (skeleton-empty) |
| `ScheduleVIA` | – | Y | Y | – | deductions (2/3); 1/4 use the Deductions block |
| `Schedule80GGA` | Y | Y | Y | – | deductions (not on 4) |
| `ScheduleAL` | – | Y | Y | – | — user-typed net-worth > ₹50L; v1 fallback cut (gate reason) |
| `ScheduleSI` | – | Y | Y | – | — special-rate attribution; v1 cut (gate reason) |
| `ScheduleBP` / `ITR3ScheduleBP` | – | – | Y | Y | businessBooks (3) / businessPresumptive (4) |
| `PARTA_PL` / `PARTA_BS` / `PARTA_OI` | – | – | Y | – | businessBooks (BS stays skeleton-only) |
| `PersumptiveInc44AD` | – | – | – | Y | businessPresumptive (44 cols in PARTA_PL on 3) |
| `TaxComputation` / `ITR1_TaxComputation` | – | – | – | Y / – | core summaries |

Rules the matrix dictates (verified, then applied):
- ITR-1 and ITR-4 share one def family (TDSonSalaries/TDSonOthThanSals/ScheduleTDS3Dtls/ScheduleEA10_13A/LTCG112A); ITR-2/3 share the other. A plugin's `schemaRef` is per-form (§4), never a flat list.
- **Def-level "ITR-2 ⊇ ITR-1" is false**; plugin-level reuse is what compiles (§0.4 stays true).
- ITR-4 covers 112A the same as ITR-1 (aggregate `LTCG112A` node) — the plan's headline "₹1.25L stays in ITR-1/ITR-4" keeps its writer under `capGains` for all four forms.
- identity nodes (verified against `ITR1..ITR4` form-object properties): ITR-1/4 → `PersonalInfo`, `FilingStatus`, `Verification`, `CreationInfo`, `Form_ITRx`, `Refund`, `TaxReturnPreparer`; ITR-2/3 → the identity block is `PartA_GEN1` (`PersonalInfo`+`FilingStatus` inside) plus `Verification`/`CreationInfo`/`Form_ITRx`, while `Refund`+`TaxPaid` live inside `PartB_TTI` there. ITR-3's `FilingStatus.IncFrmBusOrProf` is not an identity fact: it follows the computed business income. `core/summaries.ts` writes it (`Y` only when `PartB-TI.ProfBusGain.TotProfBusGain > 0`) because ITR-3 can be selected for a business head showing a loss, and s.80GGA bars the deduction only when GTI includes business/profession income.
- `LTCG112A` columns (verified): `TotSaleCnsdrn`, `TotCstAcqisn`, `LongCap112A` — no exempt field in the schema; the ₹1,25,000 exemption is engine math only.

## 6. Runtime call order

1. Island(s) parse inputs → fragments (`Form16Summary`, `BrokerRows`, `TaxPaymentsFrag`, `LossFrag`, `IdentityFrag`) + `warnings[]`.
2. Engine: `computeBothRegimes` → `computeCG` → gates → **`selectForm`** → derive `dueDate` from form class (31-Jul no-business / 31-Aug presumptive) → `computeInterest` (needs dueDate — full order preserved per Method 17, Plan §5 steps).
3. Orchestrator: manifest → walker (official schema of that form) → per-plugin `map()` (writes own schemaRef-only paths) → core summaries/stamp totals → sanitize → L1 → L2 (plugin block rules + core reconciliation rules) → L3.
4. Hard-fail at any point ⇒ `manual_review_needed` report (never half-filled output).
5. Output = JSON bytes + warnings + reasons; browser-only IndexedDB persistence; portal never touched.

## 7. Evidence

The four schemas on disk were parsed for §5 (byte counts and matrix verified 22 Oct 2026). ITR-2's live URL is `2026-08/ITR-2_2026_Main_V1.2.json` (390,622 B — V1.2 under a later timestamp path); the plan's Global Constraints were corrected to this URL. "Definitions" counts type/reusable defs (enums, `nonEmptyString`, etc.) alongside schedule defs — the subset verdicts use def-presence, not def-shape.

## 8. Plan amendment on approval (file-by-file, not waved)

- Task 1 scaffold: creates exactly the §3 tree (empty sections with `_contract.ts`, 4 manifest data files, core stub) — steps rewritten.
- Task 2 money → `modules/money/` (+ test mirror layout `test/modules/money/money.test.ts`, 1:1 mirror law).
- Tasks 3–8 engine → `modules/engine/…`.
- Task 9 broker → `modules/parsers/…` (fixture copy noted in data/test trees).
- Task 11 prefill → `modules/parsers/prefill.ts` + `data/prefill-map.json` + **carrier addition:** `TaxPaymentsFrag`, `LossFrag`, `IdentityFrag` fragment types.
- Tasks 12–17 compiler → `core/`; new plugin tasks inserted (one per section plugin, salary first — hardest def to get right); `schemaRef` per-form from §5; core summaries pass is a named task; plugin build order: identity → salary → deductions → houseProperty → otherSources → capGains(with 112A boundary tests) → tdsTcs → taxes → lossoffset → businessPresumptive → businessBooks.
- Global-Constraints URL fix: ITR-2 schema = `2026-08/ITR-2_2026_Main_V1.2.json`.
- Every new file enters a §3 root; review checklist rejects strays.
