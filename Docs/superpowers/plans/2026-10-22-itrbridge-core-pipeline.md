# ITRBridge Core Pipeline (Engine → Parsers → Compiler) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Headless TypeScript pipeline that turns draft documents (Form 16 PDF, broker P&L Excel, ITD Prefill.json) into a CBDT-schema-valid ITR-1/2/3/4 JSON for AY 2026-27 that passes all three validation layers — before any UI work (UI = later plan).

**Architecture:** One npm package in the repo root (`itrbridge-core`), organized **modules / section-plugins / form-manifests / core** per `Docs/ITRBridge-architecture.md`. Engine (slabs/regimes/CG/interest/gates), parsers (pdf.js, SheetJS, mapped Prefill), core compiler (skeleton walker + per-schedule plugins + summaries pass + L1/L2/L3). Oracle cross-check: itr-wala's `tax_engine.py` runs locally via child_process; its expected values are snapshotted into `test/golden/cases.json` once and committed so `npm test` never requires Python.

**Tech Stack:** Node ≥ 20 · TypeScript 7 (strict) · vitest · ajv@6 (draft-04) · pdfjs-dist · SheetJS CE 0.20.3 (official CDN tarball; npm `xlsx` is frozen at 0.18.5) · child_process (oracle only, dev-time).

**Spec:** `Docs/ITRBridge-master-blueprint-v2.md` (§2 scope, §3 architecture, §4 ground truths, §5 validation doctrine, §7 build order). **Module law (binding on every task):** `Docs/ITRBridge-architecture.md` — plugin contract, folder law, per-form schema matrix. Evidence: `Research/direct-upload-verification.md`; extracted utility source stays local-only (git-ignored `Research/cbdt-utility/`) — never committed.

## Global Constraints

- Money = integer paise everywhere; floats prohibited in the engine/parsers; all rates are integer basis-points (per 10,000). The compiled JSON is rupee-denominated: plugins convert with `toRupees` (integer, nearest rupee, halves away from zero) at the write boundary; the internal contract stays paise. Tax totals round per s.288A/288B (nearest ₹10); interest per Rule 119A — the oracle bakes both in.
- All `CreationInfo` is emitted as defaults (`SWCreatedBy: "SW00000000"` …) — the ITD utility re-stamps it at import.【spec §4】
- Every outgoing string passes the ASCII sanitizer (`/\u00A0/→space` + non-ASCII strip) before hashing/shipping.【research §2Q3】
- **One contract home:** cross-module contract types (`NormalizedIncome`, `TaxResult`, `CGResult`/`CGRow`, `Form16Summary`, `BrokerRow`/`BrokerSegment`, fragment carriers, `Fragments`, `SectionTotals`) live only in `src/modules/types/` (arch §3). Engine-local helpers stay in `modules/engine`; never declare a second copy anywhere.
- Engine constants (slabs, rates, SW IDs, schema filenames) live in config modules — never inline where they'd survive an ITD patch.【spec §3】
- Official schemas fetched once into `data/cbdt/`: base https://www.incometax.gov.in/iec/foportal/sites/default/files/ + `2026-06/ITR-1_2026_Main_V1.1.json`, `2026-08/ITR-2_2026_Main_V1.2.json`, `2026-07/ITR-3_2026_Main_V1.1.json`, `2026-07/ITR-4_2026_Main_V1.1.json`.
- TallyBridge files are **copied** (Point 8 option A); the TallyBridge repo is never modified.
- No server, no DB, no CI requirement; commits only. Windows dev box; PowerShell-safe commands.

## Review Focus

1. **Non-ASCII corruption**: ₹, curly quotes, NBSP in names/fields must survive into valid JSON (sanitized), never break bytes — test in Task 23.
2. **Silent Prefill drop**: any camelCase key we don't map must surface loudly, not vanish — test in Task 11.
3. **Paise drift**: gross salary vs component sums; net-tax mismatch of ₹1 must fail — tests in Task 2/9.
4. **Form mis-selection**: any business head (including CG + F&O) must never silently file ITR-1/4 when a disqualifier is present — CG + F&O turnover resolves to **ITR-3** as the form gate (form-selector L42-44; superseded the older "hard-error" reading, 2026-10-23), while actual F&O/intraday business income is refused for manual review (Task 24) — test in Task 8.
5. **112A boundary**: exactly ₹1,25,000 with no loss stays in **ITR-1/ITR-4** (112A no-loss carve-out; aggregate `LTCG112A` node); ₹1,25,001 or any capital loss → ITR-2 — tests in Task 6 (engine), Task 8 (gates), Task 16 (plugin writer).

---

### Task 1: Repo scaffold (full folder law)

**Files:** `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `src/index.ts`, plus the whole §3 tree of `Docs/ITRBridge-architecture.md`: `src/modules/{types,money,engine,parsers}/` placeholders, `src/sections/` with `_contract.ts` (contract only — plugin folders arrive in Tasks 13–19), `src/forms/` with the 4 manifest files exporting `plugins: []` (composition data only), `src/core/`, mirrored `test/` dirs, `scripts/`, `data/` (cbdt/ already populated).

**Interfaces:** `src/index.ts` empty; `_contract.ts` types compile with no plugins registered; manifests are pure arrays — zero logic lives in `forms/`.

- [x] **Step 1:** `git init`; write `package.json` (name `itrbridge-core`, scripts: `test` → `vitest run`, `oracle:sync` → `node scripts/build-golden.mjs`), `tsconfig.json` (strict, ESM; `src/modules`, `src/sections`, `src/forms`, `src/core` on the path; **relative imports only** — tsconfig `paths` aliases are not resolved at runtime without a bundler), `vitest.config.ts` (include `test/**/*.{test,spec}.ts`, `passWithNoTests: true`), `.gitignore` (`node_modules`, `dist`; `Research/` binaries — `*.asar`, `*.exe`, `*.zip`, `*.msi` — ignored; `data/`, `test/golden/`, Research text committed).
- [x] **Step 2:** `npm i -D typescript vitest @types/node js-yaml` ; `npm i ajv@6 pdfjs-dist xlsx` (js-yaml = Task 9's `build-profiles.mjs`).
- [x] **Step 3:** `tsc --noEmit` clean on contract + manifests; `npm test` → PASS with 0 tests (suite loads).
- [x] **Step 4:** Commit: `chore: scaffold folder law (modules/sections/forms/core)`.

### Task 2: Money helpers (copied from TallyBridge + paise adapter)

**Files:** Create `src/modules/money/money.ts` (copy of `C:\AI\project\TallyBridge\packages\engine\src\normalize\money.ts`), `test/modules/money/money.test.ts`.

**Interfaces:** copied string API verbatim — `parseAmount(cell: string): string` (decimal string; blank **throws** `ParseAmountError`, never a silent 0), `addMoney(a: string, b: string): string`, `negate`, `magnitude`, `moneySign`, `splitMoney`, `parseAmountUnits(cell, scale, allowFloatNoise): bigint`. NEW in this task: `toPaise(amount: string): number`, `fromPaise(paise: number): string` — the only bridge between parser decimal strings and engine integer paise. (Added 2026-10-23 review: `MoneyError` + `assertMoney(value, label, allowNegative)` also live here — the single trust-boundary validator for contract paise, consumed by engine, core and gates.)

- [x] **Step 1:** Tests: reuse TallyBridge's money cases verbatim (Indian grouping `1,23,456.78`, decimal-comma, parenthesized/leading/trailing minus, blank throws, float-noise reject/allow semantics); adapter: `toPaise("1,23,456.78") === 12345678`, `toPaise("-0.01") === -1`, round-trip `fromPaise(toPaise(x)) === x`.
- [x] **Step 2:** `npx vitest run test/modules/money/money.test.ts` → FAIL (file absent).
- [x] **Step 3:** Copy file verbatim (BigInt core, all exports unchanged), add the two adapter functions on top of `parseAmountUnits` — no behavior change to the copied API.
- [x] **Step 4:** Same vitest run → PASS.
- [x] **Step 5:** Commit: `feat(modules/money): copy paise-exact core + paise adapter`.

### Task 3: Engine constants for AY 2026-27

**Files:** Create `src/modules/engine/constants.ts`, `test/modules/engine/constants.test.ts`.

**Interfaces** (money in paise, rates in integer basis-points — per Global Constraints):
`NEW_REGIME_SLABS_AY26: Slab[]`, `OLD_REGIME_SLABS: Slab[]` (age keyed), `STD_DED_NEW = 7500000`, `STD_DED_OLD = 5000000`, `REBATE87A_NEW = { incomeLe: 120000000, max: 6000000 }`, `REBATE87A_OLD = { incomeLe: 50000000, max: 1250000 }`, `SURCHARGE_NEW: [thresholdPaise, bp][] = [[500000000, 1000], [1000000000, 1500], [2000000000, 2500]]` (new-regime max 25%), `SURCHARGE_OLD` = same plus `[5000000000, 3700]` (the 37% > ₹5 Cr band exists only in the old regime) — special-rate income capped at 1500 bp in the new regime (ported in Task 5), `CESS_BP = 400`, `CG = { LTCG112A_EXEMPT: 12500000, LTCG112A_BP: 1250, STCG111A_BP: 2000, LTCG112_BP: 1250 }`. `type Slab = { upto: number | null; rateBp: number }`.

Values (AY 2026-27 new regime): 0–4L nil; 4–8L 5%; 8–12L 10%; 12–16L 15%; 16–20L 20%; 20–24L 25%; >24L 30% (paise thresholds). Old regime: 2.5L/3L/5L exemption (age) then 5/20/30%.

- [x] **Step 1:** Test asserts each table's exact numbers and type invariants (`upto` monotonic ascending, last `null`, thresholds at paise scale).
- [x] **Step 2:** vitest → FAIL.
- [x] **Step 3:** Implement constants module (no logic).
- [x] **Step 4:** vitest → PASS. Commit: `feat(engine): AY 2026-27 rate cards (paise + basis-points)`.

### Task 4: Oracle sync (itr-wala snapshot = source of expected values)

**Files:** Create `scripts/build-golden.mjs`, `scripts/oracle_run.py` (thin wrapper), `test/golden/cases.json` (committed), `test/golden/load.ts` (rupees→paise at load), `test/oracle.spec.ts` (skipped without Python).

**Interfaces:** `npm run oracle:sync` — wrapper imports `tax_engine.py` (`C:\AI\learning\itr-wala\skills\itr-wala\scripts\`) and calls `compute(inp, today)` (public entry, tax_engine.py L752 — verify signature at implementation; local oracle patches are allowed only with a committed diff/sha256 and founder-reviewed goldens (D16 precedent); never edit TallyBridge), writes `cases.json`. **Determinism contract (mandatory):** every case pins `financial_year: "2025-26"`, `purpose: "return"`, explicit `filing_date` and `due_date`, and the wrapper passes a fixed `today` per case (never the `date.today()` default) — otherwise 234A/B and belated-state drift by snapshot day. Stored values state their unit (rupees from the oracle → ×100 paise once, at load). Python missing/path missing → warn, keep file untouched; launch via `python` or `py -3` (no `python3` on Windows). vitest `oracle.spec.ts` = `describe.skipIf(!hasPython)` recompute comparison.

Case manifest (committed with `cases.json` — later tasks consume these ids):
`simple_salary_12.5L`, `salary_12.75L_zero_tax`, `exactly_12L_full_rebate`, `just_over_12L_marginal_87a`, `surcharge_band_jump`, `cg_112a_at_exemption`, `cg_112a_boundary_plus1`, `presumptive_44ad_income`, `presumptive_44ada_income`, + salary bands × regimes to ≥30 total (41 generated: adds age slabs, CG buckets, deductions, 234A/B/C, VDA/winnings, house property, family pension, s.89). **Not oracle cases:** `fno_presumptive_cash_share` (oracle models no turnover/cash share) and `agri_under_5k` (oracle models no agricultural income) — both stay as Task 8 gate/rule tests with hand expectations; no golden value exists for them.

- [x] **Step 1:** `node scripts/build-golden.mjs` produces `cases.json` + manifest.
- [x] **Step 2:** Commit: `test(golden): snapshot itr-wala oracle values (+ manifest)`.
- [x] **Step 3:** `npx vitest run` → suite stays green. All later engine tests consume this file.

### Task 5: Old-vs-New computation + 87A + surcharge + cess

**Files:** Extend `src/modules/types/index.ts` with `NormalizedIncome` + `TaxResult`, create `src/modules/engine/compute.ts`, `test/modules/engine/compute.test.ts`.

**Interfaces (amended 2026-10-23 on reviewer evidence — amounts are integer paise; regime splits are engine-internal, ported from the oracle):**
`NormalizedIncome = { salary: number; salaryExemptAllowances?: number; professionalTax?: number; dividend: number; houseProperty: number; housePropertyNew: number; otherIncome: number; stcgSlab?: number; familyPension?: number; employerNps?: number; basicPlusDa?: number; agricultural: number; deductionsOld: Record<string, number>; specialPlus: { stcg111a: number; ltcg112a: number; ltcg112: number; vda?: number; winnings?: number }; capitalLossBf: number; bflLoss: number; presumptive: { applicable: boolean; section?: '44AD'|'44ADA'; turnover: number; profit: number; cashShare: number } }`
Field semantics (oracle-ported; golden proves each): `salary` is gross salary net of exempt-retirement amounts (exempt in BOTH regimes — the normalizer nets them); `salaryExemptAllowances` and `professionalTax` are subtracted in the OLD regime only (the new regime keeps them taxable — `hra_exempt_old` golden: new total 97,500, provably 0 under a pre-netted salary); `houseProperty` is the net under OLD rules (self-occ. interest ₹2L cap, 30% NAV on let-out in both regimes, loss clamp) and `housePropertyNew` the net under NEW rules (self-occ = 0, HP loss → 0); BOTH required — mixed portfolios can net old to 0 while new stays positive, so no single number feeds both; `dividend` is slab income but excluded from the 25%/37% surcharge measures; `employerNps` is 80CCD(2), claimed in BOTH regimes capped at 14%/10% of `basicPlusDa` (uncapped without it); `deductionsOld` applies only in the old regime, engine caps 80C ₹1.5L and 80CCD(1B) ₹50k, unknown non-zero keys are a typed error, and 80TTA/TTB must arrive pre-derived in `deductionsOld['80tta_ttb']` (the normalizer owns the savings/FD split); `stcgSlab` is slab-rate income (debt MFs — never special-rated); `familyPension` is gross, s.57(iia) one-third capped 25,000/15,000 in-engine; `agricultural` contributes 0 (exempt; the oracle models no agricultural income whatsoever); `profit` of `presumptive` is slab income, its cap/cash-share logic is Task 8's gates; `capitalLossBf`/`bflLoss` ride to Task 8 gates only (no carry-forward math in the engine).
`computeBothRegimes(income: NormalizedIncome, opts: { age: 18|60|80; filedLate?: boolean }): { old: TaxResult; new: TaxResult; selected: 'old'|'new'; reasonCode: string }` — `TaxResult = { taxableTotal, slabTax, specialTaxTotal, rebate87a, surcharge, cess, total }` where `taxableTotal` matches the oracle's `total_income` (full 112A amount, VDA/winnings included in TI), `rebate87a` FOLDS 87A marginal relief (golden `rebate_87a + marginal_relief_87a`), `surcharge` is NET of its marginal relief, `total` is s.288B-rounded (nearest ₹10) over unrounded intermediates. Selection: lower `total` wins; tie → new; `filedLate` ⇒ both computed (old is informational), `selected: 'new'`, `reasonCode: 'belated_locked'` (s.115BAC(6)); otherwise `lower_total` / `tie_default_new`.

**Port-checklist (oracle = executable spec — port each behavior, golden values prove them):**
- 87A new regime: relief = `min(slabTax, max(0, slabTax + specialTax − (TI − 12L)))` when TI > 12L (tax_engine.py L399); rebate offsets **slab tax only** (L396); max ₹60,000. Old regime: TI ≤ 5L → ₹12,500 and **excludes the 112A head** (engine L405–410).
- Surcharge: tiers 1000/1500/2500/3700 bp; dividend excluded from the >1Cr/2Cr/5Cr tier tests; dividend+CG special-rate tax capped 15% under the new regime (clause (e)); exclusive-basis tier logic (rates-fy2025-26.md L66–77, engine L516–548).
- Basic-exemption absorption order (which income soaks the nil band): port engine's permutation rules (tax_engine.py L428–437).
- Presumptive: cash receipts > 5% of turnover drop the 44AD cap ₹3 Cr → ₹2 Cr (spec §4). 44AE out of engine scope (no oracle support; form-selector L14).
- s.288A/288B nearest-₹10 tax rounding; Rule 119A in Task 7.
- Belated lock: `filedLate` ⇒ new regime forced (s.115BAC(6)).
- Agricultural: the oracle models NO agricultural income at all (verified `tax_engine.py` — no agricultural field); ≤ ₹5,000 is exempt and contributes 0 (project rule); anything greater is a typed engine error — no partial integration in engine scope.

- [x] **Step 1:** Checklist-behavior tests + golden sweep from `test/golden/cases.json` (Task 4 ids — ALL 43 except `relief_89`: 41 original + 2 review-added 2026-10-23 (`surcharge_cg_112a_relief`, `surcharge_dividend_cap`) where surcharge relief meets 112A/dividend caps; s.89 relief stays slotless), asserting `total` AND each component (`taxableTotal` against golden `total_income`, `slabTax`, `specialTaxTotal`, folded `rebate87a` = `rebate_87a + marginal_relief_87a`, net `surcharge` = gross − relief, `cess`). Golden consumers must fold the oracle's separate rebate/marginal-relief and surcharge/relief fields exactly like this.
- [x] **Step 2:** vitest → FAIL.
- [x] **Step 3:** Implement slab walker (new/old), 87A per formula both regimes, surcharge per tiers + carve-outs, absorption orders, 288A/288B, belated lock — integer math only.
- [x] **Step 4:** vitest → PASS. Commit: `feat(engine): both-regime computation (oracle-ported)`.

### Task 6: Capital gains buckets (111A / 112A / 112) + warnings channel + income assembly

**Founder amendment 2026-10-23 (in-session directive):** Task 6 also lands the two gaps the Tasks 3–5 review surfaced — the engine `warnings[]` channel and the `NormalizedIncome` assembly owner. Reviewer already opined on both gaps (ses_e98140a16ffedyABak544IdP7J, risks 1–2); founder consented in-session. No new review dispatch required.

**Files:** Extend `src/modules/types/index.ts` with `CGResult` + `CGRow` + `TaxResult.warnings` + optional `NormalizedIncome.tds`/`tcs` (mixed-presumptive warning condition; Task 11 TaxPaymentsFrag reconciles later) + optional `NormalizedIncome.hpSelfOccInterest` (display-flag input for HP warning notes ONLY — never enters math); create `src/modules/engine/capitalGains.ts`, `test/modules/engine/capitalGains.test.ts`, `src/core/income.ts`, `test/core/income.test.ts`; extend `src/modules/engine/constants.ts` with `SECTION_LABELS_FY26` (warning-text section labels as data — code stays string-free of statutory labels).

**Interfaces:** `type CGRow = { kind: '111a'|'112a'|'112'; sale: number; cost: number; expenses: number }`; `type CGResult = { stcg111aTax: number; ltcg112aTax: number; ltcg112Tax: number; breakup: Array<CGRow & { net: number }> }` (`net` = sale−cost−expenses paise; loss = negative, passes through; the three taxes are NOMINAL rupee-grid bucket taxes — before basic-exemption absorption and s.71 set-off, so they never equal `TaxResult.specialTaxTotal`); `computeCG(rows: CGRow[]): CGResult`. `assembleIncome(base: Partial<NormalizedIncome>, ...parts: Array<{ source: string; income: Partial<NormalizedIncome> }>): NormalizedIncome` — later writers fill only missing keys; ANY conflicting value, missing required key, wrong-typed sub-object, or non-integer/negative money throws `IncomeError` (typed, loud, source-named).

Checks: 112A exemption ₹1,25,000 applied across aggregated gains (not per row); review-focus boundary case `112a == ₹1,25,000 → tax 0`, `112a == ₹1,25,001 → tax 1 rupee-grid 0 (oracle rounds ₹0.125)` — **oracle values are authoritative** (Task 4).

**Warnings channel (amended scope):** `TaxResult.warnings: string[]` per regime, ported verbatim from the FY 2025-26 oracle branches (`compute_salary` L151/158, `compute_house_property` L179/187/203/207, `compute_other_sources` L234, `allowed_deductions` L251/261/268, `compute_regime` L305/335/338, 87A `notes` L412/416, special-income note L447, `compute_surcharge` d-at + relief notes, `compute()` mixed-presumptive L~800 and belated old-lock L~830). Golden sweep asserts `warnings` arrays exactly (order-sensitive). Deliberately NOT ported (engine contract cannot observe them; logged in ledger): municipal-tax-excess note, s.89 relief note (no contract slot), `financial_year omitted` / TY 2026-27 form notices (statics true of every input), legacy presumptive notes, HP-cap-note ambiguity when old net == −₹2,00,000 exactly (net pair cannot distinguish raw interest 2L vs >2L; documented approximation).

- [x] **Step 1:** `capitalGains.test.ts` RED: boundary tests (125,000 → 0; 125,001 → rounded 0 per oracle), aggregation test (two rows 62,50,000 paise each → single 1.25L exemption across aggregate, not per row), loss-row case (negative net flows through; netting direction oracle-validated).
- [x] **Step 2:** FAIL → implement `computeCG` from constants → PASS. Commit: `feat(engine): CG special rates`.
- [x] **Step 3:** Warnings RED: sweep adds `warnings` to the expected object + sweep passes `filedLate` (filing_date > due_date) and tds/tcs/hpSelfOccInterest through `fromOracleInput`; run — fails (no `warnings` field / dropped arrays).
- [x] **Step 4:** Implement the channel + ported emission sites → sweep green. Commit: `feat(engine): oracle warnings channel`.
- [x] **Step 5:** `test/core/income.test.ts` RED: fills missing keys in call order; conflict on a set key throws with both values + source; missing required key throws naming it; non-integer/negative money throws.
- [x] **Step 6:** Implement `assembleIncome` → PASS. Commit: `feat(core): income assembly owner`.
- [x] **Step 7:** Full suite + `tsc --noEmit`; brief + ledger with rulings; report findings the sweep surfaced.

### Task 7: Interest 234A/B/C

**Files:** Create `src/modules/engine/interest.ts`, `test/modules/engine/interest.test.ts`.

**Interfaces (amended 2026-10-23, oracle-verified — see ledger Task 7 rulings):** `computeInterest(args: { dueDate: Date; filingDate?: Date; taxDue: number; tds: number; advanceTax?: { date?: Date; amount: number }[]; selfAssess?: { date?: Date; amount: number }[]; age: 18|60|80; presumptive: boolean; hasBusinessIncome: boolean }): { a234: number; b234: number; c234: number; assumptions: string[] }` — all amounts integer paise; every statutory value (1%/month, Rule 119A ₹100 step, ₹10k/90% gates, the 15/45/75/100 schedule with 12%/36% safe harbours and the single 15-Mar presumptive instalment) lives in the `INTEREST_234` data card; `assumptions` carries the oracle's interpretation notes verbatim (TDS credit treatment, 234C income-timing caveat, out-of-FY advance treatment, senior waiver, presumptive instalment, filing-date default) and is golden-swept; `filingDate` defaults to now (oracle "today"); FY window derived from `dueDate` (s.211 in-FY advance vs out-of-FY self-assessment) and a non-2026 due date is a typed error; month counting = day-after-anchor whole calendar months, any part counts; payment dates stop the clock (s.234A, s.234B(2)); s.207(2) senior-no-business waiver covers 234B/234C. 234F excluded (not named by this task). Note: the oracle schedule differs from the earlier "0.5%/0.75%" note — the golden values are authority.

Checks: `filed on due date → all zero` only holds when the advance/self-assessment mix also clears 234B/234C — pin that shape explicitly.

- [x] **Step 1:** Golden sweep (all 46 ids × both regimes, asserting `234A/B/C` against `interest_and_fees`) + pins: payment-stop loop, Rule 119A floor, senior waiver, single-March presumptive instalment, out-of-FY advance behaviour, non-integer money. Golden additions 43→46: `interest_234a_belated_no_tds`, `interest_234b_payment_stop`, `interest_senior_no_advance` (the committed set had zero interest everywhere).
- [x] **Step 2:** FAIL → implement (month counting = whole-month with any part counting) → PASS. Commit: `feat(engine): interest 234A/B/C`.

### Task 8: Form eligibility gates (Point 2)

**Files:** Create `src/modules/engine/gates.ts`, `test/modules/engine/gates.test.ts`.

**Interfaces (amended 2026-10-23, execution-verified):** `selectForm(income: NormalizedIncome & { fnoTurnover: number; intradayTurnover: number; capitalGains: CGResult; hpCount: number; totalIncome: number; disqualifiers?: string[] }): { form: 'ITR-1'|'ITR-2'|'ITR-3'|'ITR-4'; reasons: string[] } | { error: string[] }` (`disqualifiers` = UI/manual answers only derivable by asking: foreign assets/RSU held, directorship, unlisted shares, 194N; `hpCount` = house-property count, manual input — >1 HP disqualifies ITR-1/4; `totalIncome` = the selected regime's engine `taxableTotal`, paise — the cascade's ₹50L test needs it and NormalizedIncome does not carry a computed total; `capitalGains` = `computeCG` over the same rows as `specialPlus`).
Hand-ruled additions (no oracle values): agricultural income ≤ ₹5,000 stays ITR-1/4, above → loud out-of-scope error (partial integration unmodelled); ITR-4 presumptive caps = 44AD ₹3 Cr when cash receipts ≤5% of turnover else ₹2 Cr, 44ADA ₹75 L. Residency (NR/RNOR) is rejected upstream by the UI — the engine is resident-only.

**Ordered cascade (verbatim form-selector.md decision procedure — stop at first hit):**
1. Any B/F loss (`bflLoss`, `capitalLossBf`) ⇒ not ITR-1/4.
2. `fnoTurnover + intradayTurnover` ≥ ₹1 Cr ⇒ error (audit — out of scope).
3. Business head present (`presumptive.applicable`, `fnoTurnover > 0`, `intradayTurnover > 0`): presumptive-eligible (within the caps AND the statutory minimum profit: 44AD 8% cash / 6% digital of turnover, 44ADA 50% of receipts) AND total income ≤ ₹50L AND no ITR-4 disqualifier (any 111A / non-112A CG / slab CG / capital loss / VDA / winnings / B/F loss / foreign / directorship / unlisted / 194N / >1 HP / intraday income — ITR-4 has no speculation schedule) ⇒ **ITR-4**; anything else ⇒ **ITR-3** (intraday = speculative business; F&O = non-speculative). The gate also REFUSES incoherent inputs: `capitalGains` row totals must equal `specialPlus` bucket amounts (`CG_INCOHERENT`), so the form is never chosen on numbers the engine won't tax.
4. No business: any ITR-1 disqualifier (the same list) ⇒ **ITR-2**.
5. Else **ITR-1**.
112A carve-out applies ONLY when 112A total ≤ ₹1,25,000 (12,500,000 paise) AND no capital loss — those users stay in ITR-1/ITR-4, never needlessly pushed to ITR-2 (form-selector L23/L85).

- [x] **Step 1:** Table-driven tests: salary-only ≤50L (ITR-1); salary-only >50L (ITR-2 fall-through); 112A exactly ₹1,25,000 (ITR-1) vs ₹1,25,001 (ITR-2); any 111A (ITR-2); capital loss current or B/F (ITR-2); **B/F business loss, no business (ITR-2 — never falls to ITR-1)**; **`hpCount` = 2 (ITR-2)**; intraday-only (ITR-3); F&O presumptive-eligible (ITR-4); F&O + 111A (ITR-3); both CG + F&O (ITR-3 — legal: ITR-3 covers everything ITR-2 does).
- [x] **Step 2:** FAIL → implement cascade → PASS. Commit: `feat(engine): form selector gates (form-selector cascade)`.

### Task 9: Broker P&L parser (Option A copy + extension)

**Files:** Copy the full `broker.ts` dependency closure so the copy compiles standalone (imports verified on disk): `normalize/broker.ts` → `src/modules/parsers/broker.ts`; `io/detect.ts` (normalizeHeader), `io/readFile.ts` (Table), `io/profiles.ts` (Profile + loader), `normalize/errors.ts` → `src/modules/parsers/io/`; declare the `BrokerRow`/`BrokerSegment` contract fields in `src/modules/types/index.ts` (drop the `@tallybridge/contracts` import). Carve `src/shapes/brokerStatement.ts` (drop its `../vouchers/broker` import, the voucher planner and the row-P&L identity check; keep the block matcher/reader). Copy `data/profiles/brokers/*.yaml` → `data/profiles/` (vouchers blocks dropped — ITRBridge books no ledgers; zerodha gains optional ISIN/buy_date/sell_date aliases), `data/fixtures/broker/*.xlsx` → `test/fixtures/broker/`; add `scripts/build-profiles.mjs` (yaml → `src/modules/parsers/profiles.gen.json`, `tsconfig.resolveJsonModule`) and `test/modules/parsers/broker.test.ts`.

**Interfaces (amended 2026-10-23, execution-verified):** copied signature verbatim: `normalizeBroker(table: Table, profile: Profile, options?): BrokerRow[]`; `brokerTotals(rows): { pnl: string }`. NEW plan-owned code: `tableFromWorkbook(workbook: Workbook, name?): { tables: Table[]; table: Table; warnings: string[] }` — `tables` carries every candidate table (the statement matcher needs one per block; the plan's single `table` alone cannot feed `normalizeBrokerStatement`), `table` is the first profile-detected candidate, ambiguity (two different profiles) is refused, empty sheets are warnings; `deriveTurnover(rows: BrokerRow[]): { fno: number; intraday: number }` in paise (absolute buy+sell per FNO/EQ_INTRADAY, feeds Task 8). Extended `BrokerRow` gains `isin?: string; buyDate?: string; sellDate?: string` (undefined when absent, never null; YAML fields `isin`/`buy_date`/`sell_date`).

- [x] **Step 1:** Tests: every copied fixture → rows parse with paise exactness; Angel/Upstox statements book their blocks with ISIN/dates (the in-memory Zerodha+ISIN sheet covers the flat-shape extension — no new binary fixture); a fixture without ISIN leaves fields undefined; `deriveTurnover` totals match fixture ground truth; malicious-workbook hygiene (formula-text cells refused as money, `__proto__` header harmless, formula header stripped, ambiguous workbook refused, empty-sheet warning).
- [x] **Step 2:** FAIL → copy + extend + wire SheetJS + `node scripts/build-profiles.mjs` → PASS.
- [x] **Step 3:** Commit: `feat(parsers): copy TallyBridge broker engine (Option A)`.

### Task 10: Form 16 parser (pdf.js)

**Files:** Extend `src/modules/types/index.ts` with `Form16Summary`; create `src/modules/parsers/form16.ts`, `test/modules/parsers/form16.test.ts`, `test/fixtures/form16/` (founder directive 2026-10-23: fixtures are real, publicly hosted sample certificates pulled from the internet — ClearTax's Deloitte sample and a GitHub-hosted TRACES Part B sample; generated fixture PDFs remain forbidden).

**Interfaces (amended 2026-10-23, execution-verified):** `parseForm16(buf: ArrayBuffer): Promise<Form16Summary>`; `Form16Summary = { employerName: string; pan: string; fy: string; grossSalary: number; exemptTotal: number; exemptRetirement?: number; exemptAllowances?: number; professionalTax?: number; stdDedCalculated: number; employerNps?: number; deductionsOld: { '80c'?: number; '80ccd_1b'?: number; '80d'?: number; '80e'?: number; '80g'?: number; '80tta_ttb'?: number; other?: number }; reportedHouseProperty?: number; reportedOtherSources?: number; tds?: number; salaryByQuarter: number[]; warnings: string[] }` — all money integer paise. **fy is parsed from the certificate's Assessment Year** (AY 2022-23 → '2021-22'), resolving the old `'2025-26'` literal: the parser reads any year, and Task 24 routes the document's year to its rate card. The product is multi-year by design — a year without a card/schema pack/golden snapshot yet produces a loud "year not yet supported" error until its data lands (the Task 3 pattern: new card + schemas + snapshot, never an engine fork; register row D4). Field semantics: `grossSalary` = 1(d); `exemptTotal` = printed 2(h); `exemptRetirement` = 2(b)+2(c)+2(d) (exempt in BOTH regimes — feeds `NormalizedIncome.salary` netting); `exemptAllowances` = 2(a)+2(e)+2(g) (old-regime-only — feeds `salaryExemptAllowances`); `professionalTax` = 16(iii); `stdDedCalculated` = printed 16(ia) (informational; the engine applies its own); `employerNps` = 10(f) 80CCD(2) deductible; `deductionsOld` = Chapter VI-A deductible amounts (80C+80CCC+80CCD(1) sum into the shared '80c' bucket); `reportedHouseProperty`/`reportedOtherSources` = 7(a)/7(b) (assembly decides treatment — register row D11). `tds`/`salaryByQuarter` only from Part A (absent + warning on a Part B-only document — never guessed). Extraction is anchor-driven (label cell → nearest money row, rightmost = deductible column); Part B line items are cross-checked against the form's printed totals (2(h), Chapter VI-A aggregate, other-income total) and drift is a warning; a missing required anchor throws `NormalizeError`.

- [x] **Step 1:** Fixtures present → tests assert employer/pan/fy plus 1(d), 2(h), 16(ia) and Part A TDS/quarterly amounts with exact paise parity; the Part B-only fixture yields no tds and a Part A warning; a non-PDF buffer is rejected. Fixture-dependent tests are `skipIf`-guarded on file presence (suite stays green without them).
- [x] **Step 2:** FAIL → implement with pdf.js text-layer + column snapshot; ambiguous/missing fields throw; optional-section gaps populate `warnings[]`. Never guess a total.
- [x] **Step 3:** PASS + commit: `feat(parsers): form16 via pdf.js`.

### Task 11: Prefill.json mapper

**Files:** Create `src/modules/parsers/prefill.ts`, `data/prefill-map.json`, `test/modules/parsers/prefill.test.ts`, `test/fixtures/prefill/` (**source of truth added 2026-10-23: the official Common Offline Utility's own prefill key maps `data/prefill/itr{1..4}_2024.json`, extracted from the git-ignored asar with a provenance README; the e-portal prefill itself is per-taxpayer PII and is never fetched. Fixtures are synthesized from the official key paths with fictional values — JSON test data, not fabricated human documents; AY-2024 is the available fallback for AY-2026 keys, same caveat as Task 23's templates**). This task declares the carrier fragment types in `modules/types`: `IdentityFrag` (PAN/name/bank → identity plugin, Task 13), `TaxPaymentsFrag` (advance/self-assessment rows → taxes plugin, Task 17), `TdsTcsFrag` (NON-salary TDS/TCS rows → ScheduleTDS2/TCS; salary TDS belongs to Task 14's TDSonSalaries/ScheduleTDS1 and is comparison-only here), `LossFrag` (B/F loss rows → lossoffset plugin, Task 18).

**Interfaces (drafted 2026-10-23 from the blueprint; NOT execution-verified until the real sample lands):** `mapPrefill(json: unknown): { mapped: Partial<NormalizedIncome>; fragments: { identity?: IdentityFrag; taxPayments?: TaxPaymentsFrag; tdsTcs?: TdsTcsFrag; loss?: LossFrag }; unknownKeys: string[]; errors: string[]; ok: boolean }`. Fragment row shapes (declared here, consumed by the named tasks): `TaxPaymentsFrag = { rows: Array<{ kind: 'advance' | 'selfAssessment'; date: string; amount: number; bsrCode?: string; serial?: string; source: 'prefill' | 'manual' }> }` — the filing schema's `definitions.TaxPayment` requires `BSRCode`/`DateDep`/`SrlNoOfChaln`/`Amt` (verified in the committed ITR-1 schema); rows missing `bsrCode`/`serial` are display-only and Task 17 must surface them as incompletes, never fabricate them. `TdsTcsFrag = { rows: Array<{ kind: 'tds' | 'tcs'; head: 'salary' | 'other'; section?: string; deductorTan?: string; amount: number; source: 'prefill' | 'manual' }> }`; Task 17 writes only `head: 'other'` rows into ScheduleTDS2/TCS, `head: 'salary'` rows exist for the D12 comparison only. `LossFrag` shape is finalized in Task 18. `ok = errors.length === 0` (unknown keys alone do not make the file invalid).

Whitelist = only keys with a mapping. Contract: camelCase Prefill keys map to **PascalCase filing-schema paths** (e.g. `pan` → `…TaxPayerInfo.Pan`); any Prefill key not whitelisted → `unknownKeys` (surfaced in UI later) — never silently dropped (review-focus 2). The whitelist is derived FROM the real sample (docs are not a schema); no key is invented.

**Prefill detail validation (added 2026-10-23; no task owned it before):** the mapper is the parse boundary and validates every whitelisted value before it enters the contract —
- structural: the root must be an object; malformed JSON is a caller error, an unknown key is `unknownKeys` (not an error);
- types: each field must have its declared type; **prefill money arrives as JSON numbers (numeric strings are also accepted for tooling)** - convert with `toPaise(String(value))` AFTER `typeof value === 'number' && Number.isFinite(value)` (or a plain numeric string) and `String(value)` matching `/^\d{1,15}(\.\d{1,2})?$/` (exponent notation, >2 decimals and negatives-where-forbidden are rejected; no float multiplication); dates must be real `YYYY-MM-DD`; booleans/strings as declared;
- formats: PAN and TAN regexes, IFSC/account shapes where carried (trim + uppercase first, never guess a correction);
- sanity: TDS/TCS and advance/self-assessment amounts ≥ 0, rows non-empty, no duplicate payment rows with identical `(kind, date, amount, bsrCode, serial)` — never on a "section" field the schema does not have;
- behavior: an invalid value is **omitted from `mapped`/fragments and reported in `errors[]` with its path** — never coerced, never a silent zero; `ok = errors.length === 0`; the orchestrator proceeds with omissions (never blocks) and surfaces `errors`/`unknownKeys` through `compilePipeline`'s `prefill` channel. Cross-source comparison (prefill vs manual vs Form 16) is Task 24's `reconcileSources` (register D12, alert-only); final-return schema/rule validation stays Tasks 21–23.

- [x] **Step 1:** Tests (after the real sample lands): mapped entries correct; an unmapped `OtherIncomePayments`-style key lands in `unknownKeys`; negative cases, one per rule: root-not-an-object, bad PAN, trim/uppercase normalization, 3-decimal and exponent money, non-ISO date, negative TDS, duplicate payment row, empty payment row, invalid IFSC — each yields an `errors[]` entry with the path, the field is omitted from `mapped` AND from fragments, `ok === false`; the valid sample is `ok === true`; `head: 'salary'` TDS rows never enter `taxPayments`.
- [x] **Step 2:** FAIL → implement table-driven mapper + validation → PASS. Commit: `feat(parsers): prefill mapper with loud unknown-keys`.

### Task 12: Core — skeleton walker (full-skeleton discipline)

**Files:** Create `src/core/skeleton.ts`, `test/core/skeleton.test.ts`.

**Interfaces:** `buildSkeleton(schemaJsonObject, form: 'ITR-1'|'ITR-2'|'ITR-3'|'ITR-4'): object` — draft-04 `$ref` traversal walks every property under `{ITR: {ITR<digit>: {…}}}`, instantiates: object → `{}`; array → `[]`; enum -> neutral member (schema default, else NA/N, else empty; no statutory claim); numeric → `0`; string → `""`; boolean → `false`; adds every `required` key. Empirical rule (CivicTaxes + utility templates in the local-only, git-ignored `Research/cbdt-utility/u2024/src/dist/main/main.js` @ `assets/js/upload…`): **totals-only files import blank ⇒ full skeleton discipline is mandatory**.

- [x] **Step 1:** Record fetched URL + sha256 for each schema in `data/cbdt/MANIFEST` (schemas already downloaded 22 Oct 2026; commit MANIFEST). Test: skeleton of ITR-1 schema == deep-equals frozen golden file `test/golden/itr1-skeleton.json` (first run writes it; founder spot-checks against the utility's `uploaditr1` template before it's frozen). Snapshot refrozen 2026-10-23 under the neutral-enum policy after the Tasks 12–14C review; the structural audit was re-run.
- [x] **Step 2:** FAIL → implement traversal (≈ 80 lines; one algorithm the tests don't determine — this block is allowed) → PASS. Commit: `feat(core): schema-driven full skeleton`.

### Task 13: Plugin contract + registry + first plugin (identity)

**Files:** Fill `src/sections/_contract.ts` (Task 1 stub), create `src/core/registry.ts`, `src/sections/identity/` (index.ts + rules.ts; no skeleton files — the Task 12 walker owns structure), fill `src/forms/*.manifest.ts` as real arrays, `test/core/registry.test.ts`, `test/core/write-permit.test.ts`, `test/sections/identity/`.

**Interfaces:** `SectionPlugin` per architecture §4 — `schemaRef: Partial<Record<FormKey, string[]>>` where each entry is a **node path**: a def name or dotted path inside the form object (e.g. `PartB_TTI.Refund` — verified: ITR-2/3 keep `Refund`/`TaxPaid` inside `PartB_TTI`; ITR-1/4 have them as direct form-object children). `registerPlugins(list)` builds a per-plugin write-permit table from `schemaRef` (registry side-table; the Task 12 walker stays pure) + `manifestFor(form)`. identity schemaRefs (verified from schemas): ITR-1/4 → `PersonalInfo`, `FilingStatus`, `Verification`, `CreationInfo`, `Form_ITRx`, `Refund`, `TaxReturnPreparer`; ITR-2/3 → `PartA_GEN1` (holds PersonalInfo+FilingStatus), `Verification`, `CreationInfo`, `Form_ITRx`, `PartB_TTI.Refund`, `TaxReturnPreparer`. Fed by `IdentityFrag` (Task 11) — zero engine numbers. The `Refund` subtree is user bank/refund fields only — `TaxPaid` belongs to core summaries (Task 20), never to identity.

- [x] **Step 1:** Tests: registry resolves each manifest to the declared plugin order; identity map() fills only its own paths; **write-permit test** — registry-side path-permit table (built at `registerPlugins`), walker stays pure — no plugin writes outside its per-form `schemaRef`; **manifest-coverage test** — gates' consumed fragments ⊆ selected form's remaining plugin schemaRefs (Task 13 can only check registered plugins; the complete all-manifest sweep is Task 19's — register D21).
- [x] **Step 2:** FAIL → implement contract + registry + identity plugin → PASS.
- [x] **Step 3:** Commit: `feat(core+sections): plugin contract, registry, identity`.

### Task 14: Base incomes — salary, houseProperty, otherSources (rewritten 2026-10-23)

**Founder directives (2026-10-23):** extraction-first (upload -> extract -> user confirms; **no AI in v1**);
multiple Form 16s allowed; both regime returns built side by side (user chooses; Task 24); per-employer/per-row
detail AND combined totals. "Form 12" in the founder's list = **Form 12BB/124** employee declaration (official
Form 12 is a statutory authority form, not a taxpayer document). Documents: Form 16, Form 12BB/124, AIS
(PDF/JSON/CSV), bank/FD/home-loan interest certificates; rent receipts/images fall back to manual entry in v1
(no OCR/AI).

Split into three sequenced sub-tasks; each: tests first -> implement -> green -> single-purpose commit -> review.

#### Task 14A — Contract + salary end-to-end

**Files:** `src/sections/_contract.ts`, `src/core/registry.ts`, `src/modules/types/index.ts`,
`src/modules/parsers/form16.ts`, `src/core/form16Set.ts` (multi-employer aggregation),
`src/sections/salary/{index,rules}.ts`, mirrored tests. Reuse the two real Form 16 fixtures; never generate
Form 16 PDFs.

**Interfaces:**
- `map(form, income, into, ctx: { regime: 'old' | 'new' })` — ctx required, no default; `registry.apply`
  threads it. Task 24 builds one side per regime; its recommendation is advisory only.
- `Form16Summary` gains employer TAN + address, nature of employment (when printed), salary 1(a)/(b)/(c), and
  per-code section-10 amounts. Parser extracts; anything absent is a loud leftover, never guessed.
- `Fragments.form16?: Form16Summary[]` — multiple employers; `aggregateForm16` sums heads/TDS, detects
  duplicate certificates, and cross-checks 1(e). Separate per-employer rows + combined totals are both required.
- Salary plugin: ITR-1/4 salary block + `TDSonSalaries` rows; ITR-2/3 `ScheduleS` rows + `ScheduleTDS1`;
  one row per employer + totals; both regimes. 16(ia) standard deduction from the regime (75k new / 50k old,
  capped); exempt allowances + professional tax old-only. HRA worksheet is 14B.
- Regime declaration: ITR-1/2 `OptOutNewTaxRegime` from ctx; ITR-3/4 Form10-IEA fields are user facts
  (**D23**) — carrier + confirmation, no default.

- [x] **Step 1:** Tests: parser extracts employer identity + salary split from both real PDFs; two-summary
  aggregation (same FY) yields per-employer and combined rows; both regimes; missing TAN/address -> leftover;
  duplicate/1(e) warnings; salary rules (TDS per employer; cross-check).
- [x] **Step 2:** FAIL -> implement -> PASS.
- [x] **Step 3:** Commit: `feat(sections): salary intake + per-employer rows (both regimes)`.

#### Task 14B — House property + Form 12BB/124

**Files:** `src/modules/parsers/form12bb.ts` (HRA/home-loan/80C declaration; deterministic PDF text),
`src/core/houseProperty.ts` (raw rows -> old/new net pair; D3 warning),
`src/sections/houseProperty/{index,rules}.ts`, mirrored tests, real sample fixtures
(+ README URLs/hashes; mask PII).

**Interfaces:** `HousePropertyFrag` (per property: let-out/self-occupied/deemed, address, 100% share only in
v1, rent received, municipal taxes, rent not realized, arrears, loan rows with lender/account/date/amounts/
interest); `HraFrag` from Form 12BB (metro/non-metro, HRA received, rent paid, basic+DA via `basicPlusDa`).
Normalizer mirrors the oracle's `{type, rent_received, municipal_taxes, interest_paid}` model; entries outside
that model (co-ownership, multi-loan detail) are refused loudly (**D24**). HRA worksheet: ITR-1/4
`ScheduleEA10_13A`; ITR-2/3 `ScheduleS.Section10_13A`; compute for cross-check only, never override the
Form 16 printed 2(e) (no oracle — **D25**). HP plugin: property rows + `TotalIncomeChargeableUnHP` (schedule)
both regimes; core summaries owns the income-block total.

- [x] **Step 1:** Tests: Form 12BB extraction; HP normalizer vs golden `house_property_*` cases both regimes;
  HRA worksheet both form families + cross-check warning; missing/refused detail loud; per-form fill.
- [x] **Step 2:** Implement -> PASS. **Step 3:** Commit:
  `feat(sections): house property + Form 12BB intake (both regimes)`.

#### Task 14C — Other income (AIS + bank/FD)

**Files:** `src/modules/parsers/ais.ts` (PDF/CSV/decrypted JSON), `src/modules/parsers/bankInterest.ts`
(bank/FD certificate text; per-bank patterns, user confirmation), `src/core/otherSources.ts`,
`src/sections/otherSources/{index,rules}.ts`, mirrored tests, real samples
(+ README URLs/hashes; mask PII).

**Interfaces:** `OtherSourcesFrag` nature-coded rows (`SAV`, `IFD`, `DIV`, `OTH`, family pension...).
AIS/bank/FD extraction yields draft rows; user confirms/edits. Normalizer sums `dividend` + `otherIncome` and
derives the `80tta_ttb` split (D10). OS plugin: ITR-1/4 nature rows; ITR-2/3
`IncOthThanOwnRaceHorse` aggregates; totals both regimes. Bank layouts without a matching pattern fall back to
manual entry (no AI in v1 — **D26**).

- [x] **Step 1:** Tests: AIS extraction (available format); bank/FD sample extraction + confirmation leftovers;
  normalizer totals/80TTA-TTB; per-form fill both regimes.
- [x] **Step 2:** Implement -> PASS. **Step 3:** Commit:
  `feat(sections): other income + AIS/bank intake (both regimes)`.

### Task 15: Plugin — deductions (chapter VIA)

**Files:** `src/sections/deductions/`, mirrored tests.

**Interfaces:** ITR-1/4 → `UsrDeductUndChapVIA` inside `ITR1_IncomeDeductions`/`IncomeDeductions` + 80C/80D/80G/80GGC/80DD/80U/80E/80EE/80EEA/80EEB defs; ITR-2/3 → `ScheduleVIA` + the same 80* defs. **`Schedule80GGA` is absent in ITR-4** (verified) — per-form list excludes it. Plugin-scoped rules (batch 1): 80C effective-cap ₹1.5L, 80D tier caps, 80G qualifying-limit variants (80GGC/80GGA are 100% uncapped) — values oracle-pinned where computable.

**v1 scope (2026-10-23):** the aggregate `UsrDeductUndChapVIA`/`DeductUndChapVIA` block is implemented
for the engine-supported keys (80C, 80CCD(1B), 80CCD(2), 80D, 80E, 80G, 80TTA/TTB). Itemized 80* schedules (and
80D tier caps / 80G 10%-AGI variants) need user-confirmed detail inputs (**D32**); 80DD/80U/80GGC/80GGA/80EE/
EEA/EEB have no engine/oracle field (**D33**) and must be refused/asked, never fabricated. Statutory/eligibility evidence: Docs/ITRBridge-deduction-rules-sources.md (official ITD pages + CBDT AY 2026-27 validation rules).

- [x] **Step 1:** Tests: per-form fill + each rule ≥1 positive / ≥1 negative fixture.
- [x] **Step 2:** FAIL → implement → PASS. Commit: `feat(sections): deductions plugin`.

#### Task 15A — Itemized supported schedules (D32) [implemented 2026-10-23]

Files: `src/sections/deductions/{index,rules}.ts`, `src/core/deductions.ts`, types. Writes itemized
`Schedule80C` (identification/amount rows + total), `Schedule80D` (senior flags + eligible amount + tier
amounts), `Schedule80E` (loan rows + total) and `Schedule80G` (donee rows, category totals, eligible total)
for ITR-1/2/3/4. Detail totals cross-check the aggregate block; missing rows are loud leftovers. Commit
carries the tests.

#### Task 15B — Engine/oracle + itemized D33 sections (split)

**15B1 — oracle + engine contract + founder-reviewed goldens [implemented 2026-10-23; 65 goldens frozen 2026-10-23 under founder delegation]**
**Files:** local `tax_engine.py` patch + committed diff/sha256, `src/modules/engine/{constants,compute}.ts`,
`src/modules/types/index.ts`, `test/golden/cases.json`, tests.
**Interfaces:** add old-regime keys `80dd`, `80u`, `80ddb`, `80ee`, `80eea`, `80eeb`, `80ggc`,
`80gga`. Amounts are **tier-derived once at assembly**, not free claims:
80DD/80U = ₹75k normal / ₹1.25k severe (severity from the confirmed detail); 80DDB = ₹40k
(`Section80DDBUsrType=1`) / ₹1L (`=2`) — **not a flat ₹1L**; 80EE ₹50k; 80EEA/EEB ₹1.5L;
80GGC/GGA uncapped. Engine/oracle cap at the statutory maximum and apply old-regime-only; rules assert the
exact tier amount and consistency. `Schedule80DDB` does not exist: DDB amount goes in both blocks, but
`Section80DDBUsrType`/`NameOfSpecDisease80DDB` only in `UsrDeductUndChapVIA`. New-regime skip labels are
added in the same order/text in oracle + engine, without `section()` keys. Golden: one case per key + at-cap +
over-cap + an all-keys case for the label order; existing 56 cases regenerate with only `engine_version`
changing; **founder reviews the oracle diff and values before freeze**.
- [x] Step 1: oracle patch + goldens + engine caps/warnings (RED). Step 2: engine -> PASS. Step 3: commit.

**15B2 — plugin aggregate + detail schedules [implemented 2026-10-23; rules 15B3 + golden review pending]**
**Files:** `src/core/deductions.ts`, `src/sections/deductions/{index,rules}.ts`, `src/modules/types`,
`src/modules/parsers/form16.ts`, mirrored tests.
**Interfaces:** `DeductionsFrag` rows for 80DD/U (nature/type/dependent/IDs), 80DDB (UsrType/disease),
80EE/EEA/EEB (loan rows; 80EEB `VehicleRegNo`; 80EEA `PropStmpDtyVal` ≤ ₹45L; 80EE loan ≤ ₹35L),
80GGC (DonationDate; cash never eligible), 80GGA (RelevantClause/name/PAN/address; ITR-4 has **no**
80GGA field/schedule — refuse; ITR-1/2/3 have them). ITR-3 also needs `TotPartBchapterVIA`,
`TotPartCchapterVIA`, `TotPartCAandDchapterVIA` rollups. Form 16 `chapterVia()` gains the printed
80DD/80DDB/80U/80GGA/80GGC/80EE/EEA/EEB labels or records a loud intake gap.
- [x] Step 1: tests per form + details. Step 2: implement -> PASS. Step 3: commit.

**15B3 — rules [implemented 2026-10-23; golden review pending]**
**Files:** `src/sections/deductions/rules.ts`, mirrored tests.
**Interfaces:** exact tier membership + severity/UsrType consistency; 80EE loan window 1-Apr-2016–31-Mar-2017
and ₹35L/₹50L limits; 80EEA 1-Apr-2019–31-Mar-2022 + stamp ≤₹45L + not with 80EE; 80EEB 1-Apr-2019–31-Mar-2023
+ EV; 80GGC cash never eligible; 80GGA barred when GTI includes PGBP and cash eligibility unresolved

Rule IDs: `deductions.tier-amounts`, `deductions.80ee-windows`, `deductions.80ggc-cash`, `deductions.80gga-cash`, `deductions.80gga-business`, `deductions.80d-tiers`. Caps/tiers/windows come from `DEDUCTION_*` data in `modules/engine/constants.ts`; 80G 10%-AGI remains D32 and the founder golden review (65 cases) remains the D33 gate.
(**D34**: v1 excludes cash with a warning); 80DD (dependent) and 80U (self) may both be claimed when the facts support both.
- [x] Step 1: rule tests positive/negative. Step 2: implement -> PASS. Step 3: commit.

**Review corrections (2026-10-23):** 80D writes premiums to `HealthInsPrem*` and eligible amounts to
`SelfAndFamily*`/`Parents*` by senior flag; 80DDB carries the actual paid amount and is capped (not a flat
tier); 80G/80GGA require PIN on all forms; ITR-3 80GGC requires party name/PAN; ITR-3 rollups group Part B
(80C..80GGC), Part C (80IA..80RRB) and Part C-A/D (80TTA/80TTB/80U/AnyOth); old-regime detail schedules are
skipped on the new side. The 80E golden was restored (65 total).

### Task 16: Plugin — capGains (all four forms)

**Files:** `src/sections/capGains/` (+ `classifyCG.ts`), mirrored tests.

**Interfaces:** ITR-1/4 → aggregate `LTCG112A` node (`TotSaleCnsdrn` / `TotCstAcqisn` / `LongCap112A` columns — verified; the schema has NO exempt field, the ₹1,25,000 exemption is engine math — the "112A ≤ ₹1,25,000 no-loss stays ITR-1/4" headline keeps its writer); ITR-2/3 → `Schedule112A` ISIN-wise rows + `ScheduleCGFor23`; `ScheduleVDA` def exists but is v1-cut (skeleton-empty, never mapped). `classifyCG(row: BrokerRow): CGRow | { business: 'intraday'|'fno' }` — listed-equity ST → 111a; LT → 112a; other LT → 112; intraday → business (never CG); losses pass as negative nets. Plugin writes only; the math stays in Task 6's engine and must match it. **D20 (review 2026-10-23):** the utility requires quarter-wise CG accrual (Table F) to tie to BFLA; broker rows carry buy/sell dates only when the file has them - extend `CGRow` with dates at assembly or refuse Table F loudly when dates are missing.

**Ruling (2026-10-24):** `BrokerRow.stt` is an optional carrier. When a profile/manual source supplies it, the deductible tax portion is `taxes − STT`; when it is absent, Task 16 books **brokerage only**, excludes `taxes`, and emits a loud leftover. This may overstate the gain but never understate tax. Add the STT column to a broker profile when its file exposes one.

**Ruling (2026-10-25):** current-year capital losses are **not representable** in the non-negative `specialPlus` contract. `computeCG` still accepts negative `CGRow` nets for schedule-view math, but `capGains` refuses any negative broker row with `CG_CURRENT_YEAR_LOSS_UNSUPPORTED` and routes it to the manual path. Do not clamp a loss to zero. `OTHER` broker rows require an explicit asset class: unlisted shares use the 24-month test; debt funds (s.50AA) and missing classes are refused. Pre-2018 112A rows carry `fmv31Jan2018` per share (optional broker/profile column); the classifier refuses a missing FMV and writes the 112A grandfathering columns when supplied.

- [x] **Step 1:** Tests: classification table (ST/LT/other/intraday/loss); aggregate-writer vs ISIN-row-writer per form; 112A boundary rides on Task 6's engine tests (no new math).
- [x] **Step 2:** FAIL → implement → PASS. **Implemented 2026-10-24; 446/446 tests, `tsc --noEmit` exit 0.** Commit: `feat(sections): capGains plugin (+ classifier)`.

### Task 17: Plugins — tdsTcs · taxes

**Files:** `src/sections/{tdsTcs,taxes}/`, mirrored tests.

**Interfaces:** tdsTcs (non-salary TDS + TCS — the def is `ScheduleTCS` in all four forms, verified): ITR-1/4 → `TDSonOthThanSals` + `ScheduleTDS3Dtls` + `ScheduleTCS`; ITR-2/3 → `ScheduleTDS2` + `ScheduleTDS3` (taxpayer-deducted — v1 rule: skeleton-empty rows, never fabricated) + `ScheduleTCS`. taxes: ITR-1 → `TaxPayments` (advance/SS rows from `TaxPaymentsFrag` — ITR-1 is the only form with it and without `ScheduleIT`, verified); ITR-2/3/4 → `ScheduleIT`; exempt-income per form (`ExemptIncAgriOthUs10` in 1, `ScheduleEI` in 2/3, `TaxExmpIntIncDtls` in 4). `ScheduleEA10_13A` belongs to salary (Task 14) — noted, never duplicated.

**D19 (review 2026-10-23):** `definitions.TDSonOthThanSal` requires `TDSSection` and `DeductedYr`, which the official prefill map does not carry - source them from the user/Form 16A or keep non-salary TDS rows display-only; never fabricate.

**Ruling (2026-10-24):** `NormalizedIncome.agriculturalGross`/`agriculturalExpenses` carry the ScheduleEI split. If absent, `ScheduleEI` reports the exempt net as gross with zero expenses and emits a leftover; if supplied but `gross − expenses ≠ net`, it keeps the net and emits a leftover. No silent gross/expense assumption.

- [x] **Step 1:** Tests: per-form variant matrix (esp. `TaxPayments` vs `ScheduleIT`); TDS3-empty assertion; a payment row with no plugin target → `leftovers[]`, not silence.
- [x] **Step 2:** FAIL → implement both → PASS. **Implemented 2026-10-24; 467/467 tests, `tsc --noEmit` exit 0.** Commit: `feat(sections): tdsTcs + taxes plugins`.

### Task 18: Plugin — lossoffset (CYLA/BFLA/CFL, ITR-2/3) + engine loss blame

**Files:** `src/sections/lossoffset/`, mirrored tests; `LossFrag` shape finalized in `modules/types`; **new pure export** `placeBFLossesBucketed(...)` in `modules/engine/` (plus `applyLossSetOff`; `computeBothRegimes` gained optional `loss`/`form` inputs on 2026-10-25, existing calls unchanged).

**Interfaces:** `LossFrag = { cylaBuckets: { head: 'Salary'|'HP'|'STCG20Per'|'STCG30Per'|'STCGAppRate'|'LTCG12_5Per'|'OthSrcExclRaceHorse'|'BusProfExclSpecProf'|'SpeculativeInc'|'SpecifiedInc'; currentYear: number }[]; bfla: same-bucket row[]; cfl: { head: string; fromAY: string; amount: number; dateOfFiling?: string }[]; dateOfFiling?: string }` — heads ARE the real `ScheduleCYLA` property names (verified; ITR-3 adds the three business buckets). DTAA (`STCGDTAARate`/`LTCGDTAARate`/`IncOSDTAA`) and racehorse buckets deliberately unmapped — resident-only v1, no racehorse income (comment in code). `placeBFLossesBucketed` emits per-head/per-bucket placement (oracle-validated); map() writes `ScheduleCYLA`/`ScheduleBFLA`/`ScheduleCFL` rows — `ScheduleCFL` has eight AY columns; a scalar cannot fill them.

**Rulings (2026-10-25):** `cylaBuckets.currentYear` is the current-year income under that head; `bfla.amount` is the same-head brought-forward set-off (validated against current-year income); `cfl` is the remaining carry-forward. `dateOfFiling` is mandatory whenever CFL rows exist because the schema requires `DateOfFiling`; each `cfl` row may carry its own filing date, with the top-level value as fallback. Task 24 supplies it. ITR-2 uses the eight `Prev…YearFromAY` columns; ITR-3 uses `LossCFFromPrevYrToAY` for AY 2018-19 plus `LossCFCurrentAssmntYear`/`…2021…2026` for AY 2019-20 through 2025-26. A CFL row older than AY 2018-19 is a typed error.

**Bug fix (2026-10-25) — loss set-off must reach tax:** `computeBothRegimes` accepts optional `{ loss: LossFrag; form: 'ITR-2'|'ITR-3' }` and applies `applyLossSetOff` before computing tax. A non-zero `bflLoss`/`capitalLossBf` with no `LossFrag` is now a typed refusal (`LOSS_BUCKETS_REQUIRED`), never a silent tax overstatement. `applyLossSetOff` reduces the named non-HP same-head income; BF HP set-off is applied inside each regime and returned as `hpBfLossSetOff`, with unabsorbed balance warned. `LossSetOffSummary.totalRupees` is the form-grid total for Task 20; `RegimeOutcome.hpBfLossSetOff` reports the BF house-property amount absorbed per regime (renamed 2026-10-26 — see the round-2 fixes below). `STCG30Per`, `SpeculativeInc`, and `SpecifiedInc` have no engine bucket and are typed manual-review refusals. Task 24 must pass `fragments.loss` into the engine call.

- [x] **Step 1:** Tests: bucket-row fill from `LossFrag`; 8-AY column placement; a CFL row older than available columns → loud error.
- [x] **Step 2:** FAIL → implement engine extension + plugin → PASS. **Implemented 2026-10-25; 493/493 tests, `tsc --noEmit` exit 0.** Commit: `feat(engine+sections): binned loss placement + lossoffset plugin`.

### Task 16–18 review fixes (2026-10-25)

- Current-year capital losses are refused by `capGains` (`CG_CURRENT_YEAR_LOSS_UNSUPPORTED`); `computeCG` keeps negative-row math only. Blank STT cells stay undefined; `OTHER` rows require `UNLISTED_SHARES` (24-month s.112 test) and refuse debt funds/missing class.
- Slab STCG, VDA and winnings are never silent: capGains reports leftovers; the forced zero VDA write was removed. ITR-1/4 aggregate 112A now applies the pre-2018 grandfather guard.
- Taxes/TDS/CG `sectionTotals` are the written rupee total × 100, so Task 20's ₹1 reconciliation can compare them with the form. TDS/TCS totals derive from written rupee rows; TDS2 writes only the OwnHands pair; missing deducted amounts are loud; invalid TAN is skipped.
- Table F follows Schedule BFLA after set-off (plus HP set-off by head), not gross CG; the set-off consumes the earliest quarters first (the official FAQ allows the net gain in any quarter). Amounts are whole rupees; no "round up" step exists. Section 288A ₹10 rounding applies only to total income and tax. (Superseded in detail by the 2026-10-26 round-2 fixes: set-off amounts are core-owned, applied in paise, quarters round on the running total.)
- Loss: empty/CYLA-only fragments with an unaccounted scalar BF loss refuse; HP set-off runs per regime with a per-regime result and no clamping; unsupported `STCG30Per`/speculative/specified buckets refuse; CYLA buckets are checked against salary-net/other-source (including family pension)/HP by regime; CFL dates are per-AY; the engine returns `lossSetOff.totalRupees` for Task 20; the engine and plugin share loss-fragment validation.
- Shared validation patterns live in `modules/validation/patterns.ts`; `EngineError` moved to `modules/engine/errors.ts` (no import cycle). D19 is PARTIAL (policy landed; Task 24 input).

### Task 16–18 review fixes, round 2 (2026-10-26)

All eight findings from the focused review of `e73de1c` are fixed:

1. **HP loss semantics split.** `RegimeOutcome.hpBfLossSetOff` (was `hpLossSetOff`) is the **brought-forward** HP loss absorbed against current-year HP income (Schedule BFLA). New `hpCurLossSetOff` + `hpCurLossSetOffByHead` carry the **current-year** HP loss set off per regime, emitted whenever a current-year HP loss exists in either regime. The by-head split covers slab heads (Schedule CYLA row order: Salary → business → STCG-slab → other sources — presentational only; the engine absorbs the slab pool as one sum, tax identical) plus the s.71 CG heads. `lossoffset` writes Schedule CYLA (rows + `TotHPlossCurYr`/`TotHPlossCurYrSetoff`/`BalHPlossCurYrAftSetoff`) even with **no** `LossFrag`, and throws `LOSS_ENGINE_CONTEXT_REQUIRED` when a current-year HP loss exists without the engine result in the plugin context (never a guessed set-off).
2. **Schedule 112A official columns.** Col 7 `CostAcqWithoutIndx` = deemed cost (higher of col 8 and col 9); col 8 `AcquisitionCost` = actual cost; col 9 `LTCGBeforelower…` = lower of sale and total FMV for BE rows (0 for AE); col 13 = col 7 + col 12; col 14 = col 6 − col 13. The earlier build had cols 7/8 swapped and col 9 wrong.
3. **112A flags and summaries.** `ShareOnOrBefore` is `BE`/`AE` from the buy date; grouping is per **(ISIN, BE/AE)** so mixed lots never merge. All summaries are sums of the written rows, including `FairMktValueCapAst112A` (no longer hard-coded 0).
4. **FMV precision.** The per-share 31-Jan-2018 FMV parses at **four decimals** (the form's `multipleOf: 0.0001`); `CGRow.fmv31Jan2018` is 1/10000-rupee units, `fmvTotal` is computed exactly (BigInt) into paise. The broker FMV column validates at four decimals and keeps the stated string; a manual `Fragments.broker` row carries the same field (visual input box = Task 24 UI).
5. **Table F ownership.** `src/core/tableF.ts` (`tableFSetOff`) is the single owner of the BFLA-same-head + current-year-HP → Table F set-off mapping; `capGains` only applies those paise amounts to its own quarter fields (cross-schedule reconciliation stays in core; Task 20 reconciles against the same helper).
6. **₹1 grid.** Table F quarters keep paise through the set-off and round on the running total, so the quarters always sum to the schedule total; 112A summaries are sums of the written rows.
7. **Manual FMV path.** `Fragments.broker` rows (manual or parsed) carry `fmv31Jan2018` with four-decimal validation; the visible input box remains Task 24 UI work.
8. **Tests.** 112A tests assert the official column values (incl. BE/AE split and 4-decimal FMV); HP tests integrate through `computeBothRegimes` (no hand-built engine context); Table F has HP-set-off and same-grid quarter tests.

**552/552 tests, `npx tsc --noEmit` exit 0.**

### Task 19: Plugins — businessPresumptive (ITR-3/4) · businessBooks (ITR-3)

**Files:** `src/sections/{businessPresumptive,businessBooks}/`, mirrored tests.

**Interfaces:** businessPresumptive: ITR-3 → presumptive columns inside `PARTA_PL` + `ITR3ScheduleBP` set-off block; ITR-4 → `ScheduleBP` + `PersumptiveInc44AD` (44ADA/44AE blocks skeleton-empty v1). businessBooks (ITR-3 only): `ITR3ScheduleBP` + `PARTA_PL` (F&O/speculative turnover) + `PARTA_OI`; `PARTA_BS` stays skeleton-only (spec §2: no accounts summary). `ScheduleDPM/DOA/DEP/DCG/GST/ICDS/ESR/IF/TPSA/10AA` = skeleton-empty v1. Cash-share > 5% cap-drop honored from `presumptive.cashShare`. **D21 (Task 13 carry-over):** after both business plugins register, complete the manifest-coverage test — every fragment the gates consume must resolve to a manifest-listed plugin for the selected form, across all four forms; registration-time membership is already enforced.

- [x] **Step 1:** Tests: presumptive fill per form; books def list; skeleton-empty assertions for every cut def; manifest coverage (D21) across all four forms once every manifest plugin is registered.
- [x] **Step 2:** FAIL → implement both → PASS. Commit: `feat(sections): business plugins`.

### Task 19A: s.89 salary-arrears relief (D2)

**Files:** `src/modules/types/index.ts`, `src/modules/engine/compute.ts`, `scripts/build-golden.mjs`,
`test/golden/cases.json`, mirrored tests; Task 20 writes the form field.

**Interfaces:** `NormalizedIncome.relief89?: number` — the **transcribed Form 10E relief**, user-confirmed
(never auto-computed from raw arrears in v1). Engine applies it **after cess**, capped at the pre-relief tax,
and emits the oracle warning that Form 10E must be filed before the return. The interest stage uses the
post-relief assessed tax for 234A/B/C (Explanation 1 to s.234B); Task 24 wires that input. Task 20 writes
`Section89` in `ITR1_TaxComputation`/`TaxComputation` (ITR-1/4) or `TaxRelief` (ITR-2/3) from the engine result.
Enable the existing `relief_89` golden case (currently excluded) and pin both regimes; founder reviews the new
golden value before freeze.

- [x] Step 1: contract + oracle-pinned engine test + golden (RED). Step 2: implement -> PASS.
  Step 3: commit `feat(engine): s.89 salary-arrears relief`.

### Task 19B: Government-source rules audit (remaining engine rules)

**Files:** `Docs/ITRBridge-rules-audit.md`, official ITD/CBDT sources; engine/oracle/golden files only if a
mismatch is found. Mirrored tests.

**Scope:** finish the rule-by-rule audit for: capital-gains rates and the 112A ₹1.25L exemption; HP 30%/₹2L/
₹2L clamp; family-pension old ₹15k cap; 234A/234B/234C and 234F current-year sources; 288A/288B rounding;
due dates; old-regime 80CCD(2) 10%; 15% surcharge-cap interactions. A rule is not “validated” until the audit
doc cites an official URL. **Audit-only:** every mismatch is recorded in the audit doc + deferred register
with its owning task. Task 19B does not edit engine/oracle/golden code; the owning task fixes it before the
affected final-payable or form claim. F1–F9/F12/F17/F18 are fixed by Tasks 19C–19G; F10/F11/F15 stay with
Task 20/24; F13 with D25; F14 with the Task 20 utility comparison; F16 with Task 19A.

- [x] Step 1: source every rule; mark Verified/Partial/Mismatch/Not implemented. Step 2: record findings +
  owners (no code). Step 3: commit `docs: statutory rules audit`.

### Task 19C: 87A new-regime special-rate correction (D38)

**Files:** `src/modules/engine/compute.ts`, `test/modules/engine/compute.test.ts` (mirrored),
`scripts/build-golden.mjs`, `test/golden/cases.json`, `Docs/ITRBridge-rules-audit.md`.

**Rule:** the new-regime 87A threshold and marginal relief use the **s.288A-rounded slab-rate income**
(`round10r(slabIncome)`), not `taxableTotal` (which includes special-rate income). Rebate and marginal relief
offset only `taxSlab`; `taxSpecial` is never rebated. Replace the “special-rate income erodes the rebate”
warning with “special-rate income is outside 87A; only slab-rate income is tested.” `taxableTotal` still feeds
surcharge/other tests unchanged.

**Oracle:** patch the local `tax_engine.py` 87A block to the same rule; `new_rebate_special_note` now computes
42,500 rebate + 9,375 special tax + 375 cess = **₹9,750** (not ₹26,000). Founder reviews the regenerated
golden before re-freeze.

- [x] Step 1: RED tests: 10.25L slab + 2L 112A -> rebate 42,500, total 9,750; 12.1L slab -> marginal relief
  51,500, total 10,400; 12.1L slab + 1L special -> 1L special tax untouched; 12L boundary.
  Step 2: oracle + engine -> PASS. Step 3: regenerate goldens, founder review/freeze, commit
  `fix(engine): 87A special-rate rebate (D38)`.

### Task 19D: AY 2026-27 gate corrections (D39)

**Files:** `src/modules/engine/gates.ts`, `src/modules/engine/constants.ts`,
`test/modules/engine/gates.test.ts`, `test/modules/engine/constants.test.ts`.

**Rule:** ITR-1/4 allow up to **two** house properties (`hpCount > 2` disqualifies, not `> 1`). The ₹50L gate
uses total income **minus positive 112A up to ₹1.25L**. 44ADA is eligible at turnover ≤₹50L, or ≤₹75L only
when cash receipts ≤5%; above that it is ITR-3. Gate constants are statutory paise values:
`income50L=500_000_000`, `auditTurnover1Cr=1_000_000_000`, `ad3cr=3_000_000_000`, `ad2cr=2_000_000_000`,
`ada75l=750_000_000`, new `ada50l=500_000_000`. Tests use the real rupee values; delete the 10× test pins.

- [x] Step 1: RED table tests (paise): 2 HP -> ITR-1/4, 3 -> ITR-2; `totalIncome=510_000_000` +
  `ltcg112a=10_000_000` -> ITR-1/4; 44ADA turnover `600_000_000` cash 0 -> ITR-4, same turnover cash
  `60_000_000` -> ITR-3, turnover `500_000_000` cash `50_000_000` -> ITR-4; 44AD turnover
  `3_000_000_000` cash `150_000_000` -> ITR-4, turnover `2_500_000_000` cash `250_000_000` -> ITR-3;
  F&O `1_000_000_000` -> audit error. Step 2: implement -> PASS. Step 3: commit
  `fix(gates): AY 2026-27 thresholds and two-house eligibility (D39)`.

### Task 19E: House-property self-occupied correction (D40)

**Files:** `src/core/houseProperty.ts`, `src/sections/houseProperty/index.ts`,
`src/sections/houseProperty/rules.ts`, `src/modules/types/index.ts`, `src/modules/engine/constants.ts`,
mirrored tests.

**Rule:** a self-occupied property’s annual value is **nil**; a non-zero rent on a self-occupied row is a loud
`HP_SOP_RENT` refusal, never silently taxed. Add a user-confirmed `loan.qualifiesFor2L: boolean` to the HP
contract: true = purchase/construction 2L category; false = repair/pre-1999/construction >5 years 30k category;
missing with interest >0 = loud `HP_LOAN_QUALIFICATION_MISSING` refusal (never default 2L). Apply the old-regime
cap **aggregate across all self-occupied properties** (₹2L for the 2L category; ₹30k where the 30k category
applies); mixed categories are a loud manual-review refusal in v1. Allocate the aggregate cap in input order so
form rows sum to the allowed total. New regime self-occupied interest remains 0.

- [x] Step 1: RED tests: two SOP loans 1.5L+1L -> total 2L; one repair loan 1L -> 30k; missing qualification ->
  refusal; SOP rent -> refusal; new regime 0. Step 2: implement -> PASS. Step 3: commit
  `fix(house-property): aggregate SOP cap and NAV (D40)`.

### Task 19F: Salary/NPS/deduction-cap corrections (D41/D42/D14/D44)

**Files:** `src/modules/types/index.ts`, `src/modules/parsers/form16.ts`, `src/core/form16Set.ts`,
`src/sections/salary/index.ts`, `src/modules/engine/constants.ts`, `src/modules/engine/compute.ts`,
`src/core/deductions.ts`, `src/sections/deductions/rules.ts`, mirrored tests, `scripts/build-golden.mjs`,
`test/golden/cases.json`.

**Rules:**
- **s.16(ii) entertainment allowance:** parser reads 16(ii); contract carries it; old regime only; allowed
  ₹5,000 or 1/5 of salary under 17(1), whichever is lower, for CGOV/SGOV/PSU employers. Others get 0 with a
  loud leftover if claimed. Salary plugin writes `EntertainmntalwncUs16ii` and includes it in the 16 deduction;
  engine subtracts it in the old regime only and warns in the new.
- **80CCD(2):** old cap is 14% of basic+DA for CGOV/SGOV employers, 10% for others; new is 14% for all. Add an
  assembly-supplied `employerNpsGovernment` flag; unknown old category uses 10% plus a loud warning. If
  `basicPlusDa` is missing/zero and NPS is claimed, throw a typed refusal (D14) — never leave it uncapped.
- **80CCD(1):** add a separate `80ccd_1` claim; cap at 10% of salary (20% of GTI when no salary), inside the
  ₹1.5L 80C/80CCC/80CCD(1) aggregate. If only the Form 16 aggregate is available, emit a loud warning that
  the sub-cap cannot be proven; never treat the aggregate as fully 80CCD(1).
- **80EEA stamp cap:** keep units consistent (paise internally, rupees in the form). The statutory ceiling is
  ₹45 lakh; fix the current `toRupees(4_500_000)` path that makes it ₹45,000. Add a ₹1L pass / ₹50L fail test.

- [x] Step 1: RED tests for each rule; Step 2: implement + oracle patch where the new inputs affect goldens ->
  PASS; Step 3: founder-review changes, commit `fix(salary,deductions): 16(ii), NPS caps, 80EEA units`.

### Task 19G: 234C special-income exception and ₹10 rounding (D43)

**Files:** `src/modules/engine/interest.ts`, `src/modules/engine/compute.ts` (export the s.288B rounding helper
if reused), `src/modules/types/index.ts`, mirrored tests, `scripts/build-golden.mjs`, `test/golden/cases.json`.

**Rule:** 234C must not charge interest on the shortfall attributable to capital gains/dividend/winnings when
that tax is paid by the next instalment or 31-March. Add `specialRateTax` and `specialRateTaxPaidBy` to
`InterestArgs`: if the tax is paid by FY-end, subtract `specialRateTax` from the 234C shortfall base; if the
timing is absent, keep the current warning and do not pretend it was exempt. Round each computed 234A/234B/234C
component to the nearest ₹10 at the output boundary (ITD “Interest and Fees”); use the same half-up rule as
s.288B. `234F` stays D1/Task 20.

- [x] Step 1: RED tests: special-income shortfall paid by 31-Mar -> no 234C on that slice; unpaid -> interest
  remains; ordinary shortfall unchanged; ₹10 rounding boundaries. Step 2: oracle + engine -> PASS. Step 3:
  founder-review changed interest goldens, commit `fix(engine): 234C special-income and ₹10 rounding (D43)`.

### Task 19H: Statutory salary bases for s.16(ii) and 80CCD(1) (freeze review 2026-10-26)

**Files:** `src/modules/types/index.ts`, `src/core/form16Set.ts`, `src/core/deductions.ts`,
`src/modules/engine/compute.ts`, mirrored tests.

**Rule:** s.16(ii)'s 20% limb is measured on **basic salary** — the Act says "his salary (exclusive of any
allowance, benefit or other perquisite)", and the ITR-2/3/4 AY 2026-27 validation rules say "1/5th of basic
salary". Add `Form16Summary.basicSalary`; a claim without it is dropped with a loud leftover, never computed
from 17(1) salary. 80CCD(1)'s 10% sub-cap is measured on **basic + DA** — the s.80CCD Explanation includes DA
and excludes all other allowances/perquisites. A salary-based 80CCD(1) claim without `basicPlusDa` throws typed
`CCD1_BASIC_DA_REQUIRED` (the D14 pattern); the 20%-GTI branch is unchanged. This supersedes Task 19F's
17(1)-salary and gross-salary base wording.

- [x] Step 1: RED tests: basic salary 20% limb below ₹5,000; missing basic salary drops the claim; 80CCD(1)
  cap at 10% of basic+DA; missing basic+DA refusal. Step 2: implement -> PASS. Step 3: commit
  `fix(salary,deductions): statutory salary bases (19H)`.

### Task 20: Core summaries pass (single owner of shared computed blocks)

**Files:** `src/core/summaries.ts`, `test/core/summaries.test.ts`, `test/core/reconciliation.test.ts`; committed `test/golden/itr1-populated.json` (first run writes; founder reviews, then frozen).

**Interfaces:** `applySummaries(form, sectionTotals[], engine: { tax: TaxResult & CGResult; interest: { a234: number; b234: number; c234: number }; lossSetOff?: LossSetOffSummary }, skeleton): object` — writes the blocks NO plugin owns: `ITR1_IncomeDeductions`/`IncomeDeductions` head-total rows (`GrossTotIncome`, `GrossTotIncomeIncLTCG112A`, `TotalIncome`), `PartB-TI` + `PartB_TTI` (exact names — hyphen TI, underscore TTI, verified; ITR-2/3 only — no `PartB_*` defs exist in ITR-1/4, their counterparts are `TaxComputation`/`ITR1_TaxComputation`), `TaxComputation`/`ITR1_TaxComputation` incl. `IntrstPay` (fed by the interest param), and `TaxPaid` (ITR-1/4 direct form-object child; ITR-2/3 → `PartB_TTI.TaxPaid`) derived as TaxesPaid = TDS/TCS sectionTotals + `TaxPaymentsFrag` rows + interest 234A/B/C (totals computed, never typed — spec §5). Core reconciliation rules born here (never in a plugin — removal invariant #1): section sums ↔ block totals ↔ PartB ↔ engine results — paise drift re-checked against review-focus 3 (a ₹1 mismatch fails). It also writes the s.89 `Section89` field from the engine result (Task 19A). Loss reconciliation uses the engine's `lossSetOff` summary: head totals and Schedule BFLA/CFL must tie to the same set-off total; no second loss calculation in core. Table F ties to Schedule BFLA through `src/core/tableF.ts` (`tableFSetOff`, single owner since 2026-10-26) — validate the written quarters against it, never re-derive the mapping.

**HP income-block total (S5, Task 14B):** the houseProperty plugin writes only the property rows on
ITR-1/4; core summaries writes `ITR1_IncomeDeductions.TotalIncomeChargeableUnHP` /
`IncomeDeductions.TotalIncomeChargeableUnHP` from that plugin's section total. On ITR-2/3 the plugin writes
`ScheduleHP.TotalIncomeChargeableUnHP`; core summaries writes `PartB-TI.IncomeFromHP`.

**D28 (Task 14C carry-over):** the populated ITR-1 golden must pin the other-sources gross/net
semantics — `IncomeOthSrc` is gross, `DeductionUs57iia` is the family-pension deduction, and no second
deduction may enter the totals. If the utility's reading differs, fix the plugin before freezing the golden.

**D29 — filing units (review 2026-10-23):** every section plugin writes whole rupees via `toRupees`; core
summaries converts its totals the same way. Internal section totals stay integer paise.

**D32 (80G 10%-AGI):** core summaries/L2 computes the 80G qualifying limit (10% of adjusted GTI) per
category and rejects an eligible amount above it; until then the schedule trusts the user's eligible amount.
- [x] **Step 1:** Test: full populated ITR-1 golden deep-equals (walker + plugins + summaries, the first complete compile); reconciliation rule positive/negative per mismatch path.
- [x] **Step 2:** FAIL → implement → PASS. Commit: `feat(core): summaries + reconciliation single-owner`.

### Task 21: Layer 1 — ajv draft-04 gatekeeper

**Files:** Create `src/core/validateSchemaL1.ts`, `test/core/L1.test.ts`.

**Interfaces:** `validateSchemaL1(compiled: object, schema: object): { pass: boolean; errors: { path: string; message: string }[] }`.

- [x] **Step 1:** Test: Task 12 skeleton alone must FAIL — root-level `required` is undefined in the schemas (verified), so rejects arrive as draft-04 `pattern`/enum/empty-string constraint failures; assert those error kinds; a minimal user-complete ITR-1 form must PASS. Task 20's populated golden pass is **deferred to Task 24 (D45)**: it still lacks verification, the filing due date and unused-schedule pruning, so it currently fails 47 draft-04 checks.
- [x] **Step 2:** FAIL → implement with `new Ajv({ schemaId: 'id', meta: false, allErrors: true })` + `addMetaSchema(json-schema-draft-04.json)` + `$ref` resolution check → PASS. Ajv 6.15 ships only the draft-07 meta-schema; the draft-04 `$schema` key needs its own meta registered. Commit: `feat(core): L1 schema gate`.

### Task 22: Layer 2 — rule wiring (plugin rules + core rules)

**Files:** Create `src/core/L2.ts`, `test/core/L2.test.ts`; also `src/sections/_contract.ts` (`RuleFinding` may carry an explicit path), `src/core/registry.ts` (export the permit check), `src/sections/deductions/rules.ts` + its test (the 80GGA business bar moves to core), `test/core/architecture.test.ts` (allow the `_contract` type import in core, matching arch §0.5).

**Interfaces:** `runL2(form, compiled, plugins): { violations: { id; path; message }[] }` — aggregates each plugin's `rules.ts` (registry-wrapped, path-permitted, scoped to its own block) + core batch: Verification-block completeness; 80G cash above ₹2,000 per donee PAN (ITR-1 Validation Rules AY 2026-27 rules 88/327; ITR-4 rule 108 — the draft's "cash > ₹2,00,000" has no source in the official PDFs; the check is skipped for aggregate-only claims, where the plugin leftover owns the path); rent→HRA handoff (`s.80GG`: HRA received or exempt under s.10(13A) ⇒ no 80GG; ITR-1 rule 119). The 80GGA business-income bar moves from the deductions plugin to core because it reads the computed `PartB-TI.ProfBusGain.TotProfBusGain` (a positive business head, not the form-choice flag), outside that plugin's permit. Plugin rule checks may never cross blocks: each rule gets a read-scoped projection of the form, and a finding whose path is outside its `schemaRef` throws `L2ScopeError`. **Task 20 reconciliation is not re-run in L2:** `applySummaries` writes the totals and throws on drift before the validation layers; `runL2` carries no section/engine inputs, so re-deriving them would duplicate the single totals owner.

- [x] **Step 1:** Tests: aggregation ordered by path; core batch rules ≥1 positive/negative each (verification, 80G cash, HRA/80GG, 80GGA business); a plugin rule reporting a path outside its `schemaRef` throws `L2ScopeError`; a plugin rule cannot read another block; the real ITR-1 plugin rules pass through the scoped view.
- [x] **Step 2:** FAIL → implement → PASS. Commit: `feat(core): L2 wiring (plugin rules + core batch)`.

### Task 23: Layer 3 — utility-template conformance + ASCII sanitizer

**Files:** Create `src/core/asciiSanitizer.ts`, `src/core/validateTemplateL3.ts`, `test/core/ascii.test.ts`, `test/core/templateL3.test.ts`; template extraction = Step 1.

**Interfaces:** `sanitizeForUtility(d: object): object` (string walk: `\u00A0`→`" "`, strip `[^\x20-\x7E]`; a string that would empty after strip → error, never a silently blanked field); `validateTemplateL3(compiled, template): { pass; errors }` where `template` = the utility's mapping files — **real filenames are lowercase** `uploaditr1..4_<AY>.json`, living inside `Research/cbdt-utility/u2024/resources/app.asar` (520 MB; the extracted `u2024/src/dist/main/assets/js/` does NOT hold them). Pass criterion: every non-total leaf path in `compiled` exists in the template key-tree, or is in `data/cbdt/templates/totals-ok.json` (data module, committed). Canonical order locks here: map → summaries → **sanitize** → L1 → L2 → L3.

- [x] **Step 1:** Extract templates from the asar (`npx @electron/asar extract`) into `data/cbdt/templates/` (commit the JSONs). The encrypted 2026 container makes the AY-2024 templates the forced fallback — they prove the *mechanism* (TODO pinned: regenerate exact AY-2026 key-trees from a v1.2.5 unlock). Extracted 2026-10-26 from `dist/main/assets/js/uploaditr{1..4}_2024.json`; `MANIFEST` records the asar and per-file hashes. `totals-ok.json` is a JSON array of full form-root paths covering the unambiguous aggregate leaves (summaries + schedule totals); the AY-2024 maps still report 32/117/160/40 absent leaves on the AY-2026 skeletons (deferred D46).
- [x] **Step 2:** ASCII test: `sanitizeForUtility({ nam: "Rāmeš ₹" })` → non-ASCII stripped, empty-field case errors; NBSP → `" "`.
- [x] **Step 3:** FAIL → implement both → PASS. Commit: `feat(core): L3 conformance + sanitizer`.

### Task 24: End-to-end compile + full pipeline test

**Files:** Create `src/core/orchestrator.ts`, `src/core/form16Income.ts`, `src/core/sourceReconciliation.ts`, `test/core/e2e.test.ts`, `test/core/form16Income.test.ts`, `test/core/sourceReconciliation.test.ts`, `test/fixtures/e2e/` (broker xlsx + prefill.json + form16.pdf per form scenario; the prefill sample follows Task 11's official-key-map fixture rule).

**Interfaces:** `type LayerResult = { pass: boolean; errors: string[] }`; `type SourceAlert = { path: string; used: { source: string; value: string | number }; other: { source: string; value: string | number } }`; `mapForm16Income(summary: Form16Summary): { income: Partial<NormalizedIncome>; reported: { houseProperty?: number; otherSources?: number }; warnings: string[] }` — **the Form 16 → contract bridge (added 2026-10-23; it had no owner before)**: `salary = grossSalary − exemptRetirement` (an unreadable exemption split throws `IncomeError('FORM16_UNUSABLE')` — the `income.ts` code union gains that member), `salaryExemptAllowances`, `professionalTax`, `employerNps`, `deductionsOld` (zero entries dropped), and the 7(a)/7(b) numbers surfaced as `reported`. **Salary TDS is NOT emitted here** — Task 14's salary plugin owns `TDSonSalaries`/`ScheduleTDS1` from `Form16Summary`; putting it also into `TaxPaymentsFrag` would credit it twice in Task 20's `TaxesPaid`. **Line-7 policy (register D11):** `reported` is NEVER auto-added to the assembled income — the HP head requires the `houseProperty`/`housePropertyNew` pair (both required by the contract; one 7(a) net figure cannot derive them, and 7(a) may be a loss). The orchestrator surfaces a warning for each non-zero line ("Form 16 reports ₹X house-property / ₹Y other-sources income already offered for TDS - add it to that head if applicable"); zero means "none" and warns nothing. `compilePipeline(inputs: { form16?: ArrayBuffer; broker?: Workbook; prefill?: object; manual?: Partial<NormalizedIncome>; loss?: LossFrag; manualIdentity?: IdentityFrag; disqualifiers?: string[] }): Promise<{ json: object; warnings: string[]; alerts: SourceAlert[]; prefill: { unknownKeys: string[]; errors: string[] }; runs: { L1: LayerResult; L2: LayerResult[]; L3: LayerResult[]; selectedForm; regime; reasons } }>` — **every validation channel reaches the caller (architecture: output = JSON + warnings + reasons)**. **D22 (Task 13 carry-over):** `manualIdentity` must carry refund-bank `accountType`/`useForRefund`; when absent, identity reports a leftover and the refund bank block stays unfilled — never guessed. `disqualifiers` are the UI Q&A feeding Task 8's gate. **Age category (D27):** derive 18/60/80 from the confirmed DOB and the pinned `today`; if DOB is missing, ask the user (no default). It drives the engine and the 80TTA/80TTB split. **D32 e2e:** the ITR-2/3 donation scenario asserts the 10%-AGI limit rule. **D36 (tier derivation at assembly):** the orchestrator derives 80DD/80U (75k/1.25L by severity) and
80DDB (40k/1L by patient type) from the confirmed detail and passes those amounts into `deductionsOld` — the
engine must never receive a free aggregate claim for these tiers. **D31 — lifecycle fields (review 2026-10-23):** the orchestrator writes `FilingStatus.ItrFilingDueDate` from the computed due date and `CreationInfo.JSONCreationDate` from the pinned today; identity writes the static `Form_ITRx`/`CreationInfo` placeholders. **D32/D33:** itemized deduction schedules/tiers and unsupported Chapter VI-A sections are user-confirmation/refusal paths; never fabricate them. **D30 (employer confirmation):** the orchestrator supplies the structured employer address + nature of employment for each Form 16 after user confirmation; the salary plugin skips a ScheduleS row without them, and salary.rows-present flags a non-zero salary total with no employer row. **D28:** the ITR-1 e2e scenario asserts `IncomeOthSrc` (gross) and `DeductionUs57iia`
(separately); the founder-led utility import is the final confirmation of the ScheduleOS subtotals. Orchestrator order (locked): `mapPrefill` → `mapForm16Income` → **`reconcileSources`** → engine (with `fragments.loss` passed to `computeBothRegimes`) → gates → selectForm → dueDate (no-business → 2026-07-31, presumptive → 2026-08-31) → computeInterest → manifest → walker → plugin maps (context carries `loss` and engine `hpBfLossSetOff`/`hpCurLossSetOff`/`hpCurLossSetOffByHead`) → summaries (receives interest `{a234, b234, c234}` from Task 7's output) → sanitize → L1 → L2 → L3; pinned `today` under test. A prefill `ok === false` never blocks: omissions proceed, `errors`/`unknownKeys` are returned. **Year consistency is a hard typed error, not an alert:** `form16.fy` must equal the prefill/rate-card year before any computation (two different years is a wrong-return risk). The printed 16(ia) is cross-checked against the engine's standard deduction — a warning only, distinct from D12's source-vs-source std-deduction row (do not duplicate). **Broker wiring (review 2026-10-23):** parse broker workbooks with `tableFromWorkbook` + `normalizeBroker`/`normalizeBrokerStatement`; feed `deriveTurnover` into Task 8's `fnoTurnover`/`intradayTurnover`; map only capital-gains data into the return. Actual F&O/intraday BUSINESS income is unsupported (no contract field, no oracle math) - hard-refuse with `manual_review_needed`; only 44AD/44ADA presumptive business is computable (register D17). Form 16 line 1(e) multi-employer salary is a cross-check warning; multiple-certificate aggregation is implemented by Task 14A (D18) and duplicate/missing-certificate cases stay loud.

**Dual-regime amendment (2026-10-23, reviewer-opined):** `compilePipeline` returns
`forms: { old: RegimeSide; new: RegimeSide }` plus `recommended: { regime, reasonCode } | null`
(advisory only). A `RegimeSide` carries `{ regime, form, json, reasons, totals, runs: { L1, L2, L3 }, manualReview }`.
Gates, due date, interest and summaries run per side; regime-independent hard errors fire once before the loop.
The old `json` / `runs.selectedForm` / `runs.regime` shape is superseded. ITR-4's required Form10-IEA answer
is a user fact (D23), never defaulted.

**Source reconciliation (register D12 — founder directives 2026-10-23):** module `src/core/sourceReconciliation.ts`: `reconcileSources(values: SourceValue[]): { alerts: SourceAlert[]; use: Array<{ path: string; source: string; value: string | number }> }` — **every field provided by more than one source is compared**, not only TDS/TCS: PAN/name/address/bank (identity requires `manualIdentity`, otherwise prefill-only fields are simply not compared), salary gross / section-10 split / professional tax / printed standard deduction, TDS + TCS (salary TDS via Form 16 vs prefill `head: 'salary'` rows; other TDS/TCS via prefill vs manual), advance + self-assessment tax, interest/dividend income, brought-forward losses, Chapter VI-A claims, and Form 16 line-7 income against manual entries. Every parsed/entered value carries its source (`prefill`, `form16`, `broker`, `manual`); agreement is exact to the paisa (identity exact). **A mismatch NEVER blocks** — it is a visible `SourceAlert` listing both values and their sources. Because completion is never blocked, the module ALSO returns the resolved `use` values (single owner of the precedence rule, resolved PER LEAF KEY so uncontested keys from a lower-precedence source survive): **manual > form16 > prefill**; manual > broker for capital-gains overlaps (alert names the broker figure); broker is the sole source for its own domain otherwise. `assembleIncome` receives only resolved values, so its conflict check never sees a source pair. **The onus for the figures stays with the user — the tool never files and never signs.** Tests: a fully matching matrix yields no alerts; each mismatch class yields one alert (never a throw) with both numbers and the used value per precedence; leaf-level resolution keeps form-16-only keys when a manual partial overlaps another key; a field present in only one source is not compared; broker-vs-manual CG produces an alert.

- [x] **Step 1:** E2E test: 4 scenarios (ITR-1 salaried + small 112A; ITR-2 CG-only; ITR-3 presumptive blocked from ITR-4; ITR-4 presumptive; actual F&O/intraday business income is the mandated hard refusal, tested separately) → assert `L1.pass && L2 clean` per scenario; scenario with a non-zero Form 16 line 7 → warning present and the value NOT added; scenario with a deliberate model-vs-manual mismatch → alert present and JSON still produced; scenario without prefill → `unknownKeys`/`errors` empty and the return still builds. L3 in e2e = **mechanism smoke** (the skeleton shape against the AY-2024 template; exact AY-2026 leaf-tree = pinned TODO); the real door remains the founder-led utility import (definition of done).
- [x] **Step 2:** FAIL → wire all prior core + section tasks. **Hard-fail (`manual_review_needed`) ONLY for engine/gate/typed-input errors (audit turnover, agri > ₹5,000, year mismatch, form-selection error) — source mismatches and prefill omissions never hard-fail.** → PASS.
- [x] **Step 3:** Commit: `feat(core): end-to-end pipeline (3 layers)`.
- [x] **Step 4:** Full `npx vitest run` clean → final commit (empty): `chore: pipeline green`.

---

## Notes for implementers

- Oracle (`scripts/build-golden.mjs`) never auto-commits engine behavior — golden values come from itr-wala runs **with the founder reviewed them** once; after that, tests fail on drift and a new review gates every change.
- No new runtime deps beyond spec'd ones. Zig beyond ESM. `prefill-map.json` initially covers top ~40 prefill keys (PAN, name, address, TDS, interest, dividend) — mapping table grows with user data; **no silent `null`**.
- When an expected engine value conflicts with a hand-written test (Task 6 rounding note), **the oracle wins** — update the hand test rather than the engine math.
- Every commit lands green (`npx vitest run`).
- Folder law is binding (architecture doc §3): every file lives in `modules/|sections/|forms/|core/` (+`data/`,`test/`,`scripts/`); manifests are pure data; plugins write only inside their per-form `schemaRef`; tests mirror `src/` 1:1 (`test/<area>/<name>.test.ts`).
