# ITRBridge Pending Fixes — Implementation Plan (reviewer-verified)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the 15 deferred items that remain after the 2026-10-27 verification pass, starting with the one that silently produces a wrong tax figure today (D27).

**Architecture:** Keep the existing plugin/module/core split. Each fix lands in the shared code that owns the behavior, with a red-first test, and updates the deferred register in the same commit. No new dependencies. D27/D1/D32/D25/D6/D8 are code changes; D46/D28/D29/D17/D24/D26/D7/D4/D5 are tooling, verification, or decision gates that must not change a filed figure until evidence exists.

**Tech Stack:** TypeScript (strict), Vitest, Ajv (L1), the pinned AY-2026 rate card in `src/modules/engine/constants.ts`, the CBDT schemas in `data/cbdt/`.

**Spec:** `Docs/ITRBridge-deferred.md` (living register) and `Docs/ITRBridge-rules-audit.md` (authoritative audit, findings F1–F18). AGENTS.md red-lines govern. This checkout uses `Docs/superpowers/plans/` (capital `D`) — use the existing path, not the lowercase form in AGENTS.md line 52.

**Execution order (required):** Task 1 (D27) → Task 2 (D1) → Task 3 (D46 payload) → Task 4 (D28/D29) → Task 5 (D32) → Task 6 (D17) → Task 7 (D25) → Task 8 (D6) → Task 9 (D8) → Tasks 10–13 (rest) → Task 14 (close-out).

## Global Constraints

- Money = integer paise, rates = integer basis-points; no float touches money anywhere in `src/`.
- Tests mirror `src/` 1:1 (`test/<area>/<name>.test.ts`); every commit lands green.
- **Every task's final gate is the full suite:** `npx vitest run && npx tsc --noEmit`. A per-file run is only the red-first step, never the commit gate.
- No silent guesses: missing/unfillable input → loud `leftovers[]` / warning / `manual_review_needed`, never a default.
- Oracle wins: expected values come from `test/golden/cases.json`; a hand-computed expectation never overrides a golden.
- Ground truth = `data/cbdt/` schemas (sha256 in `data/cbdt/MANIFEST`); the upload key-trees are `data/cbdt/templates/*.json` (sha256 in `data/cbdt/templates/MANIFEST`). Field-name claims are checked with node one-liners against these files, not memory.
- Folder law: files land in `src/{modules,sections,forms,core}` + mirrored `test/`; plugins write only inside their per-form `schemaRef` paths.
- No new dependency without the plan naming it (current allowed: ajv@6, pdfjs-dist, xlsx, js-yaml).

## Review Focus (each maps to a real assertion)

1. A taxpayer turning 60 on 31 Mar 2026 (age-band boundary) — Task 1: `ageFromDob` boundary tests + an e2e old-regime slab assertion.
2. A revised return filed on 1 Jan 2027 with total income exactly ₹5,00,000 (fee boundary) — Task 2: interest unit test.
3. An 80G 50% donee with cash ₹1,500 + non-cash ₹1 (cash within cap, fractional 50% result) and a second case with cash ₹2,500 (over cap) — Task 5.
4. An HRA fragment with commission and `da` supplied — Task 7. (`HraFrag.da` is required; the type forbids omitting it.)
5. A browser environment where `window` is defined and no `workerSrc` has been set — Task 9, manual verification only.

---

### Task 1: D27 — derive age band from DOB at the previous-year end (P0)

**Why P0:** `src/core/orchestrator.ts:610` is `const age = inputs.age ?? 18;` and nothing in the pipeline supplies `inputs.age`. Every taxpayer is therefore taxed on the 18-year old-regime slabs, silently understating the senior/super-senior exemption and mis-splitting 80TTA/80TTB.

**Files:**
- Create: `src/core/age.ts`
- Create: `test/core/age.test.ts`
- Modify: `src/modules/engine/constants.ts` (add `PREVIOUS_YEAR_END`)
- Modify: `src/core/orchestrator.ts:120-146, 610` and its imports
- Modify: `test/core/e2e.test.ts` (add two cases)
- Modify: `test/modules/engine/constants.test.ts` (pin the new constant)

**Interfaces:**
- Produces: `ageFromDob(dob: string, onDate: string): 18 | 60 | 80` in `src/core/age.ts`; `PREVIOUS_YEAR_END = '2026-03-31'` in `src/modules/engine/constants.ts`.
- Consumes: `isRealDate` from `src/modules/validation/patterns.ts` (`isRealDate(value: string): boolean`, round-trips through `Date.UTC`); `resolvedIdentity` (built at `src/core/orchestrator.ts:578`).

- [ ] **Step 1: Write the failing test** in `test/core/age.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { ageFromDob } from '../../src/core/age';

describe('ageFromDob (previous-year end 2026-03-31)', () => {
  it('turns 60 on 31 Mar 2026 (band 60)', () => expect(ageFromDob('1966-03-31', '2026-03-31')).toBe(60));
  it('turns 60 on 1 Apr 2026 (band 18 for FY 2025-26)', () => expect(ageFromDob('1966-04-01', '2026-03-31')).toBe(18));
  it('turns 80 on 31 Mar 2026 (band 80)', () => expect(ageFromDob('1946-03-31', '2026-03-31')).toBe(80));
  it('turns 80 on 1 Apr 2026 (band 60 for FY 2025-26)', () => expect(ageFromDob('1946-04-01', '2026-03-31')).toBe(60));
  it('rejects an invalid date', () => expect(() => ageFromDob('1966-02-30', '2026-03-31')).toThrow(/DOB/));
  it('rejects a DOB after the reference date', () => expect(() => ageFromDob('2026-04-01', '2026-03-31')).toThrow(/DOB/));
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run test/core/age.test.ts` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/core/age.ts`**

```ts
import { isRealDate } from '../modules/validation/patterns';

/** Statutory age band as of `onDate` (ISO). "At any time during the previous year". */
export function ageFromDob(dob: string, onDate: string): 18 | 60 | 80 {
  if (!isRealDate(dob)) throw new Error(`DOB "${dob}" is not a real ISO date.`);
  if (!isRealDate(onDate)) throw new Error(`reference date "${onDate}" is not a real ISO date.`);
  if (dob > onDate) throw new Error(`DOB "${dob}" is after the reference date "${onDate}".`);
  const [dy, dm, dd] = dob.split('-').map(Number);
  const [ry, rm, rd] = onDate.split('-').map(Number);
  let years = ry - dy;
  if (rm < dm || (rm === dm && rd < dd)) years -= 1;
  if (years >= 80) return 80;
  if (years >= 60) return 60;
  return 18;
}
```

Add to `src/modules/engine/constants.ts` after `INTEREST_234`: `export const PREVIOUS_YEAR_END = '2026-03-31';` (single AY-2026 card; a new year is a new card). Add the pin to `test/modules/engine/constants.test.ts`.

- [ ] **Step 4: Wire into the pipeline** in `src/core/orchestrator.ts`
  - Remove `age?: 18 | 60 | 80;` from `PipelineInputs` (line 142). It has no other caller.
  - Add imports: `import { ageFromDob } from './age';` and `PREVIOUS_YEAR_END` from `../modules/engine/constants`.
  - Replace line 610 `const age = inputs.age ?? 18;` with:

```ts
const resolvedDob = resolvedIdentity?.dob;
if (!resolvedDob) {
  throw new PipelineError('manual_review_needed', [
    'Age band cannot be derived: identity.dob is missing - confirm the date of birth (drives the old-regime slabs and the 80TTA/80TTB split).',
  ]);
}
let age: 18 | 60 | 80;
try {
  age = ageFromDob(resolvedDob, PREVIOUS_YEAR_END);
} catch (error) {
  throw new PipelineError('manual_review_needed', [(error as Error).message]);
}
```

  The `try`/`catch` is required: `ageFromDob` throws a plain `Error`, whose `name` is not in `TYPED_ERRORS` (`orchestrator.ts:185-197`), so without the catch it would escape `compilePipeline` untyped (`:807-812`).

- [ ] **Step 5: Add the two e2e cases** in `test/core/e2e.test.ts`
  - Missing DOB: compile with `manualIdentity: { ...identityFrag(), dob: undefined }` → rejects with `{ code: 'manual_review_needed' }` and a message matching `/date of birth/i`.
  - Age wiring: compile salary-only with `manualIdentity: { ...identityFrag(), dob: '1966-03-31' }` and `form16: [summary({ grossSalary: 65_000_000, salary17_1: 65_000_000, basicSalary: 65_000_000, stdDedCalculated: 5_000_000, tds: 0 })]`, `today: '2026-07-01'`. Old-regime taxable total is ₹6,00,000, so the 60-band slab tax is ₹30,000 (`3_000_000` paise) versus ₹32,500 (`3_250_000`) on the 18-band. Assert `result.forms.old.totals.slabTax === 3_000_000`.
  - Do **not** edit the existing ITR-2 capital-gains-only case: it already passes `manualIdentity` (`test/core/e2e.test.ts:338`).

- [ ] **Step 6: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/core/age.ts src/core/orchestrator.ts src/modules/engine/constants.ts test/core/age.test.ts test/core/e2e.test.ts test/modules/engine/constants.test.ts
git commit -m "fix(D27): derive age band from DOB at previous-year end; refuse when missing"
```

---

### Task 2: D1 — s.234-I revised-return fee + revised-return filing facts (P1)

**Files:**
- Modify: `src/modules/types/index.ts` (add `RevisedReturnFrag`)
- Modify: `src/core/orchestrator.ts` (`PipelineInputs`, validation, original-vs-revision filing dates, `PluginContext` thread, `applySummaries` input)
- Modify: `src/modules/engine/constants.ts` (add `fee234i` to `INTEREST_234`)
- Modify: `src/modules/engine/interest.ts` (`InterestArgs`, `InterestResult`, `computeInterest`)
- Modify: `src/core/summaries.ts` (`SummaryEngine.interest`, both branches, total)
- Modify: `src/sections/_contract.ts` (`PluginContext.revisedReturn`)
- Modify: `src/sections/identity/index.ts` (write `ReturnFileSec`/`ReceiptNo`/`OrigRetFiledDate`)
- Test: `test/modules/engine/constants.test.ts`, `test/modules/engine/interest.test.ts`, `test/core/summaries.test.ts`, `test/core/reconciliation.test.ts`, `test/sections/identity/index.test.ts`, `test/core/e2e.test.ts`

**Interfaces:**
- Consumes: `RevisedReturnFrag` from `src/modules/types`.
- Produces: `InterestResult.i234: number` (paise); `INTEREST_234.fee234i`; `PluginContext.revisedReturn?: RevisedReturnFrag`.

**Statutory basis (recording the rule; NOT yet source-verified):** s.234-I applies to a revised return u/s 139(5) filed after nine months and within twelve months from the end of the assessment year — ₹1,000 if total income ≤ ₹5,00,000, else ₹5,000. For AY 2026-27 that window is 1 Jan 2027 – 31 Mar 2027. No Act/CBDT text is present in this repo and the founder has confirmed there is no government-doc reference on hand, so **do not mark D1 DONE**: the code lands behind the register status PARTIAL until an Act/CBDT citation is supplied. Do not re-derive the rule in code — the constants below are the single source.

**Filing-date model (the correction that matters):** `filingDate` remains the date this (revised) return is filed and drives 234A/234B/234C. The **original** filing date drives 234F and the s.115BAC(6) belated lock. A timely original revised late must not be locked to the new regime nor charged 234F again.

- [ ] **Step 1: Add the carrier type** in `src/modules/types/index.ts` (next to `IdentityFrag`):

```ts
export interface RevisedReturnFrag {
  /** Original return's 15-digit acknowledgement number. */
  originalAckNumber: string;
  /** ISO date the original return was filed (must be <= the revised filing date). */
  originalFiledOn: string;
}
```

Add `revisedReturn?: RevisedReturnFrag;` to `PipelineInputs` in `src/core/orchestrator.ts`, and `revisedReturn?: RevisedReturnFrag;` to `PluginContext` in `src/sections/_contract.ts` (import the type).

- [ ] **Step 2: Add the window/fee constants** in `src/modules/engine/constants.ts`, inside `INTEREST_234`:

```ts
fee234i: { windowStart: '2027-01-01', windowEnd: '2027-03-31', low: 100_000, high: 500_000, incomeCutoff: 50_000_000 },
```

`low`/`high`/`incomeCutoff` are paise, matching `fee234f`. **Update the exact `toEqual` pin** at `test/modules/engine/constants.test.ts:167-181` with the same object; otherwise the commit lands red.

- [ ] **Step 3: Compute the fee** in `src/modules/engine/interest.ts`
  - Add to `InterestArgs`:

```ts
/** Revised-return fact: s.234-I applies only inside its statutory window. */
revisedReturn?: boolean;
/** First filing date of the original return; defaults to `filingDate`. Drives 234F only. */
originalFilingDate?: Date;
```

  - Add to `InterestResult`: `i234: number;`.
  - Replace the `f234` block with:

```ts
const originalFiling = args.originalFilingDate ?? filing;
/** s.234F: no fee at or below the basic exemption; ₹1,000 up to ₹5L, else ₹5,000. */
const f234 = originalFiling.getTime() > due.getTime() && args.totalIncome > args.basicExemption
  ? (args.totalIncome <= I.fee234f.incomeCutoff ? I.fee234f.low : I.fee234f.high)
  : 0;

/** s.234-I: revised return filed inside the 1 Jan – 31 Mar 2027 window for AY 2026-27. */
const i234 = args.revisedReturn
  && filing.getTime() >= new Date(`${I.fee234i.windowStart}T00:00:00Z`).getTime()
  && filing.getTime() <= new Date(`${I.fee234i.windowEnd}T00:00:00Z`).getTime()
  ? (args.totalIncome <= I.fee234i.incomeCutoff ? I.fee234i.low : I.fee234i.high)
  : 0;
```

  - Return **with the existing s.288B rounding intact**:

```ts
return { a234: round10r(a234), b234: round10r(b234), c234: round10r(c234), f234, i234, assumptions };
```

- [ ] **Step 4: Write `FeeFurnish234I` in both branches** in `src/core/summaries.ts`
  - `SummaryEngine.interest` (line 34) becomes `{ a234: number; b234: number; c234: number; f234: number; i234: number }`.
  - Add `const i234 = toRupees(engine.interest.i234);` next to `f234`; include it in the non-negative loop and in `totalInterest` (`a234 + b234 + c234 + f234 + i234`).
  - ITR-1/4 branch: `interestBlock.FeeFurnish234I = i234;` (replace `0`).
  - ITR-2/3 branch: `FeeFurnish234I: i234,` (replace `0`).
  - `FeeFurnish234I` is schema-bounded 0..5000 rupees in `defs.IntrstPay` for all four forms; `toRupees(100_000) = 1000` and `toRupees(500_000) = 5000`, so the units are correct.

- [ ] **Step 5: Thread the facts through the pipeline** in `src/core/orchestrator.ts`
  - Add imports: `isRealDate` from `../modules/validation/patterns`, `RevisedReturnFrag` from `../modules/types`.
  - After `filingDate` is defined (line 636), validate and derive:

```ts
const revision = inputs.revisedReturn;
if (revision) {
  if (!/^\d{15}$/.test(revision.originalAckNumber)) {
    throw new PipelineError('manual_review_needed', [
      'revisedReturn.originalAckNumber must be the 15-digit acknowledgement number of the original return.',
    ]);
  }
  if (!isRealDate(revision.originalFiledOn)) {
    throw new PipelineError('manual_review_needed', [
      `revisedReturn.originalFiledOn "${revision.originalFiledOn}" is not a real ISO date.`,
    ]);
  }
  if (new Date(`${revision.originalFiledOn}T00:00:00Z`).getTime() > filingDate.getTime()) {
    throw new PipelineError('manual_review_needed', [
      'revisedReturn.originalFiledOn is after the revised filing date - confirm the two dates.',
    ]);
  }
  if (filingDate.getTime() > new Date('2027-03-31T00:00:00Z').getTime()) {
    throw new PipelineError('manual_review_needed', [
      'A revised return cannot be filed after 31 Mar 2027 for AY 2026-27.',
    ]);
  }
}
const originalFilingDate = revision
  ? new Date(`${revision.originalFiledOn}T00:00:00Z`)
  : filingDate;
```

  - Change the s.115BAC(6) lock to the original filing date:

```ts
const filedLate = originalFilingDate.getTime() > new Date(`${dueDate}T00:00:00Z`).getTime();
```

  - Pass to `computeInterest(...)`: `originalFilingDate` and `revisedReturn: !!revision` (keep `filingDate` as the revision date).
  - Thread `revisedReturn: revision` into `ctx`.
  - Pass `i234: taxes.i234` into `applySummaries` (line 761 currently omits it).

- [ ] **Step 6: Identity plugin writes the revised markers** in `src/sections/identity/index.ts`

```ts
if (ctx.revisedReturn) {
  filing.ReturnFileSec = 17;
  filing.ReceiptNo = ctx.revisedReturn.originalAckNumber;
  filing.OrigRetFiledDate = ctx.revisedReturn.originalFiledOn;
}
```

  Skeleton default is 11 (schema `default: 11`, enum includes 17 = 139(5)). Leave it otherwise. All three fields live in `defs.FilingStatus`; `ReceiptNo` pattern is `[0-9]{15}` and `OrigRetFiledDate` is an ISO-date pattern.

- [ ] **Step 7: Red-first tests**
  - `test/modules/engine/constants.test.ts`: `fee234i` pin (Step 2).
  - `test/modules/engine/interest.test.ts`:
    - Golden sweep: add `i234: 0` to the exact `toEqual` — the oracle has no 234-I, so the sweep must stay oracle-authoritative.
    - Unit cases: not revised → `i234 === 0`; revised filed `2026-12-31` → 0; revised filed `2027-01-01` with TI `50_000_000` → `100_000`; same date with TI `50_000_001` → `500_000`; revised filed `2027-03-31` → fee applies.
    - 234F basis: revised with `originalFilingDate: 2026-07-31`, `filingDate: 2027-01-15` → `f234 === 0`; revised with `originalFilingDate: 2026-08-15` → `f234` per TI.
  - `test/core/summaries.test.ts`: update the interest type (line 211), zero default (line 247), mapping (line 283) and case (line 350) to include `i234`; add one case with `i234: 100_000` asserting `FeeFurnish234I` and `TotalIntrstPay` in ITR-1 and ITR-2/3 branches. `test/core/reconciliation.test.ts:34` `zeroInterest` gains `i234: 0`.
  - `test/sections/identity/index.test.ts`: `ctx.revisedReturn` → `ReturnFileSec === 17`, `ReceiptNo`, `OrigRetFiledDate`; without it → 11.
  - `test/core/e2e.test.ts`:
    - Timely original: `today: '2027-01-15'`, `revisedReturn: { originalAckNumber: '123456789012345', originalFiledOn: '2026-07-15' }` → `recommended.reasonCode !== 'belated_locked'`, `LateFilingFee234F === 0`, `FeeFurnish234I === 5000`, `ReturnFileSec === 17`.
    - Belated original: `originalFiledOn: '2026-08-15'` → `reasonCode === 'belated_locked'`, `LateFilingFee234F === 5000`, `FeeFurnish234I === 5000`.
    - Keep the existing "locks a belated return to the new regime" case unchanged (no `revisedReturn`, so `originalFilingDate === filingDate`).

- [ ] **Step 8: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/ test/
git commit -m "fix(D1): s.234-I revised-return fee; 234F and regime lock follow the original filing date"
```

---

### Task 3: D46 — extract the AY-2026 utility key-trees and make L3 a real gate (tooling)

**Precondition:** Task 3 is founder-gated at Step 1. If the payload cannot be unpacked or verified, stop with the payload gap recorded — do not hand-build a key-tree and do not switch the pipeline.

**Files:**
- Create: `data/cbdt/templates/uploaditr{1..4}_2026.json`
- Modify: `data/cbdt/templates/MANIFEST` (this file, not `data/cbdt/MANIFEST`)
- Modify: `src/core/orchestrator.ts` (swap the four template imports; update the header comment at line 6)
- Modify: `test/core/templateL3.test.ts` (keep the AY-2024 mechanism tests; add the AY-2026 gate)
- Modify: `test/core/e2e.test.ts` (update the D46 comments at the file header and at the first L3 assertion; with 0 errors the `.every(/key-tree/)` check is vacuously true, so the comment must stop calling L3 a fallback smoke test)
- Create: `Docs/D46-extraction-notes.md` (artifact hash + steps)

**Interfaces:**
- Produces: the four `uploaditr{1..4}_2026.json` maps in the same shape as the 2024 ones; `validateTemplateL3` runs against them in the pipeline.

- [ ] **Step 1 (founder-gated): Acquire and verify the payload.** Download `ITDe-Filing-2026-Setup-1.2.5.zip` from the official manifest (`https://www.incometax.gov.in/iec/foportal/sites/default/files/utility/fullupdate/2026/latest2026.json`); re-verify the served zip's sha512 against the manifest (`eb1b532d...7797a61`; the register records a served-zip sha mismatch — re-verify before trusting). Install/run the payload in an isolated VM; locate `uploaditr{1..4}_2026.json` inside the unpacked `resources/`.

- [ ] **Step 2: Copy and hash.** Copy the four files into `data/cbdt/templates/`. Record their sha256 in `data/cbdt/templates/MANIFEST` alongside the 2024 entries and update its header comment (currently says AY 2024-25). Do not hand-build or edit the key-trees.

- [ ] **Step 3: Switch the pipeline** in `src/core/orchestrator.ts`: replace the four `uploaditr*_2024.json` imports (lines 12-15) with the 2026 files and point `TEMPLATES` (lines 80-85) at them. The 2024 imports must be removed, not left unused. Update the line-6 comment.

- [ ] **Step 4: Switch the test** in `test/core/templateL3.test.ts`: keep the existing AY-2024 mechanism/smoke tests (they read the 2024 files directly), and add a 2026 block:

```ts
describe('validateTemplateL3 - real AY-2026 utility templates', () => {
  for (const form of [1, 2, 3, 4] as const) {
    it(`ITR-${form} skeleton has no unmapped leaves against AY-2026`, () => {
      const schema = JSON.parse(
        readFileSync(join(HERE, `../../data/cbdt/ITR-${form}_2026_Main_V${form === 2 ? '1.2' : '1.1'}.json`), 'utf8'),
      ) as Record<string, unknown>;
      const parsed = JSON.parse(
        readFileSync(join(HERE, `../../data/cbdt/templates/uploaditr${form}_2026.json`), 'utf8'),
      ) as Record<string, string>;
      expect(validateTemplateL3(buildSkeleton(schema, `ITR-${form}`), parsed)).toEqual({ pass: true, errors: [] });
    });
  }
});
```

  Note the schema file names: ITR-2 is `V1.2`; ITR-1/3/4 are `V1.1`.

- [ ] **Step 5: Run L3 and the full suite.** Run `npx vitest run && npx tsc --noEmit`. **Exit criterion: 0 absent leaves for all four forms.** If a form is non-zero, stop and report each absent path — each one is a real schema gap to fix in its owning plugin, not a template problem. Do not proceed to Task 4 on a non-zero count.

- [ ] **Step 6: Commit**

```bash
git add data/cbdt/templates/ Docs/D46-extraction-notes.md src/core/orchestrator.ts test/core/templateL3.test.ts test/core/e2e.test.ts
git commit -m "tooling(D46): add AY-2026 utility key-trees; L3 now a real gate"
```

---

### Task 4: D28 and D29 — utility confirmation for other-sources semantics and field units (blocked by Task 3)

**Precondition:** Task 3 complete, 0 absent leaves, and `TEMPLATES` in `src/core/orchestrator.ts` points at the 2026 maps. If the pipeline is still on the AY-2024 maps, this task cannot produce evidence — stop.

**Files:**
- Modify: `src/sections/otherSources/index.ts:44-62` (only if the utility evidence disagrees)
- Modify: writers via `src/modules/money/money.ts` (only if a field's unit/rounding differs)
- Modify: `Docs/ITRBridge-deferred.md` (record the evidence under D28/D29)
- Test: `test/core/e2e.test.ts`, `test/sections/otherSources/index.test.ts`

**Interfaces:**
- Consumes: the Task 3 AY-2026 maps and a real compiled fixture.

- [ ] **Step 1: Build a real fixture.** Compile one ITR-1 and one ITR-2 return with non-zero other-sources (savings + FD + dividend + family pension) and run the pipeline; capture L1/L2/L3.

- [ ] **Step 2: D28 decision.** The open question is **what the utility means by `OthersGross`**: the "OTH" nature bucket or the whole `IncOthThanOwnRaceHorse` gross? `src/sections/otherSources/index.ts:56-57` currently sets `AnyOtherIncome` and `OthersGross` to the same `computed.other`, while `GrossIncChrgblTaxAtAppRate` already carries `computed.gross` (`:50`), so "whole gross" would double-count. A L3 "unknown leaf" report is **not** evidence: `OthersGross`/`AnyOtherIncome` are already mapped in the AY-2024 ITR-2/3 key-trees (only ITR-1/4 maps lack them). Require the utility's own on-screen label/help or an actual utility import, then either leave the mapping or change it and update the unit test that pins the interpretation. Record the evidence in the commit message.

- [ ] **Step 3: D29 decision.** Walk every written field in the compiled fixture against the utility's expected units. If any field must be paise (not rupees) or uses a different rounding, change `toRupees` usage at that write site only (not globally) and add a test. Otherwise record the confirmation.

- [ ] **Step 4: Run the full suite and commit** (even if no code changes, record the verification in a doc commit).

Run: `npx vitest run && npx tsc --noEmit`.

```bash
git add src/ test/ Docs/ITRBridge-deferred.md
git commit -m "verify(D28/D29): confirm OS semantics and rupee units against the AY-2026 utility"
```

---

### Task 5: D32 — derive the 80G 100/50% eligible amount (P2)

**Design decision:** the eligible donation is the donation **after** the ₹2,000-per-PAN cash cap, then multiplied by the 100%/50% rate. Store rates in basis points; never replace a fraction divisor with basis points without converting the arithmetic (the existing L2 cash-cap gate divides by `rate`).

**Files:**
- Modify: `src/modules/engine/constants.ts` (add `RATE_80G_BP`)
- Modify: `src/sections/deductions/index.ts:133-215` (derive eligible; cross-check supplied value)
- Modify: `src/modules/types/index.ts:384-398` (`eligible` becomes optional)
- Modify: `src/core/L2.ts:77-82, 218, 237` (basis-point table + converted arithmetic)
- Test: `test/sections/deductions/index.test.ts`, `test/core/L2.test.ts`, `test/modules/engine/constants.test.ts`

**Interfaces:**
- Produces: `RATE_80G_BP: Record<'100'|'50_no_appr'|'100_appr'|'50_appr', number>` (basis points) in `src/modules/engine/constants.ts`.

- [ ] **Step 1: Write the failing tests** in `test/sections/deductions/index.test.ts`

```ts
it('derives the 80G eligible amount after the cash cap, then applies 100/50%', () => {
  // Case A: 50% group, cash ₹1,500 (within the cap) + non-cash ₹1.
  // Eligible donation = 150_000 + 100 = 150_100 paise; 50% = 75_050 paise -> 751 rupees.
  // Assert Schedule80G.Don50PercentNoApprReqd.DoneeWithPan[0].EligibleDonationAmt === 751.

  // Case B: 50% group, cash ₹2,500 (over the cap) + no non-cash.
  // Eligible donation = 200_000 paise; 50% = 100_000 paise -> 1_000 rupees,
  // and a leftover matching /₹2,000 cap/.
  // Assert EligibleDonationAmt === 1000.

  // Case C: a supplied `eligible` that disagrees is not written; the derived
  // amount is, with a leftover matching /derived/.
});
```

  Use `registry.apply('deductions', 'ITR-1', income, form, { regime: 'old', age: 18 })` as the existing tests do; set `deductionsOld['80g']` to the derived total when asserting `leftovers` is empty.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run test/sections/deductions/index.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**
  - Add to `src/modules/engine/constants.ts`:

```ts
/** s.80G deduction rate as basis points of the eligible donation. */
export const RATE_80G_BP = { '100': 10_000, '50_no_appr': 5_000, '100_appr': 10_000, '50_appr': 5_000 } as const;
```

  - In `src/sections/deductions/index.ts`, import `RATE_80G_BP` and `CAP_80G_CASH` (already imported), and replace the current `row.eligible` cap block with a per-PAN cash budget plus the derivation:

```ts
const cashBudget = new Map<string, number>();
// ... inside details.section80G.forEach:
const budgetLeft = cashBudget.get(row.doneePan) ?? CAP_80G_CASH;
const cashEligible = Math.max(0, Math.min(row.donationCash, budgetLeft));
cashBudget.set(row.doneePan, Math.max(0, budgetLeft - cashEligible));
const rateBp = RATE_80G_BP[row.category];
const eligible = Math.round(((cashEligible + row.donationOther) * rateBp) / 10_000);
if (row.eligible !== undefined && row.eligible !== eligible) {
  leftovers.push(
    `80G donee ${index + 1}: supplied eligible ${row.eligible} paise differs from the derived ${eligible} paise (100%/50% of the eligible donation after the ₹2,000 cash cap) - the derived amount is written.`,
  );
}
```

  Delete the current two lines exactly as they stand — `if (row.eligible > row.donationCash + row.donationOther) { … }` and `const eligible = Math.min(row.eligible, row.donationCash + row.donationOther);`. Keep the existing per-PAN `cash > CAP_80G_CASH` leftover (it names the disallowed cash); it is complementary to the derivation.
  - Make `eligible?: number;` in `DeductionsFrag`'s `section80G` row type.
  - In `src/core/L2.ts`, add `category` to each `G_80G_GROUPS` entry and use `rateBp: RATE_80G_BP[group.category]`; change the entry type and the `needed` computation:

```ts
const needed = rows.reduce(
  (sum, row) => sum + Math.max(0, Math.ceil((row.eligible * 10_000) / row.rateBp) - row.other),
  0,
);
```

  This preserves the current L2 semantics exactly: `ceil(eligible / 0.5)` becomes `ceil(eligible * 10_000 / 5_000)`.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS, with the existing `test/core/L2.test.ts:160-164` cash-cap case unchanged (it must still flag `core.80g-cash-limit`).

- [ ] **Step 5: Commit**

```bash
git add src/ test/
git commit -m "fix(D32): derive the 80G eligible amount from the post-cap donation and one rate table"
```

---

### Task 6: D17 — product decision gate (business income support)

**Files:**
- Modify: `Docs/ITRBridge-deferred.md` (record the decision under D17)
- Test: `test/core/e2e.test.ts` (pin the refusal message)

**Interfaces:**
- Consumes: the existing `manual_review_needed` refusal in `src/core/orchestrator.ts:316-336` (F&O/intraday branch at `:321-325`).

**Decision record (founder fills before any code):**
- Option A (recommended for v1): keep the refusal. `NormalizedIncome` has no actual-business-profit field; broker P&L yields turnover and capital gains only. Supporting actual business profit needs a new contract field, engine math, and ITR-3 `PARTA_PL`/`ITR3ScheduleBP` writers — a separate plan.
- Option B: support it. Open a new plan (contract + engine + ITR-3 writers + goldens) before touching code.

- [ ] **Step 1: Pin the refusal message** in `test/core/e2e.test.ts:459-474`. The test already asserts `code: 'manual_review_needed'`; add the message assertion `/business income is not supported/i` for one segment. No other code change.

- [ ] **Step 2: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 3: Record the decision** in `Docs/ITRBridge-deferred.md` under D17 once the founder picks A or B. If B, open a new plan; do not implement here.

- [ ] **Step 4: Commit**

```bash
git add test/core/e2e.test.ts Docs/ITRBridge-deferred.md
git commit -m "test(D17): pin the business-income refusal; decision recorded"
```

---

### Task 7: D25 — include commission in the HRA worksheet base (P4)

**Statutory condition (Rule 2A):** commission counts in the salary base only when it is a **fixed percentage of turnover** per the terms of employment. The normalizer cannot verify that fact, so it must include the amount and warn loudly.

**Files:**
- Modify: `src/modules/types/index.ts` (`HraFrag` add `commission?`)
- Modify: `src/core/hra.ts:25` (base includes commission + Rule 2A warning)
- Test: `test/core/hra.test.ts`

**Interfaces:**
- Consumes: `HraFrag.commission` (paise, optional, default 0; `da` stays required).

- [ ] **Step 1: Write the failing test** in `test/core/hra.test.ts`

```ts
it('includes commission in the salary base and warns about the Rule 2A condition', () => {
  const r = normalizeHra({
    placeOfwork: '1', actualHra: 100_000, rentPaid: 200_000, basic: 100_000, da: 0, commission: 50_000,
  });
  expect(r.salaryBase).toBe(150_000);
  expect(r.warnings.some((warning) => /fixed percentage of turnover/i.test(warning))).toBe(true);
});
```

  Add the matching case to the existing metro/non-metro expectations if the 10%/50%/40% figures move; do not weaken them.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run test/core/hra.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**
  - Add `commission?: number;` to `HraFrag` with the Rule 2A comment.
  - In `normalizeHra`: `assertMoney(frag.commission ?? 0, 'hra.commission');` and `const salaryBase = frag.basic + frag.da + (frag.commission ?? 0);`.
  - When `frag.commission > 0`, push: `'HRA worksheet: commission is included in the salary base only when it is a fixed percentage of turnover per the terms of employment (Rule 2A) - confirm before relying on this worksheet.'`
  - `da` stays required; no undefined-`da` branch exists or is added.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ test/
git commit -m "fix(D25): HRA worksheet base includes Rule 2A commission; da stays required"
```

---

### Task 8: D6 — pin the real bucket-rounding contract (P4, no engine change)

**The contract is not what the register implies.** `computeCG()` produces **per-bucket rupee-rounded display taxes** (`src/modules/engine/capitalGains.ts:22-25`), while the engine sums **raw integer-paise bucket taxes** and rounds the sum once (`src/modules/engine/compute.ts:561, 674`). Those two can differ by ₹1 when several buckets carry sub-rupee remainders whose sum crosses a rupee boundary. There is no "schedule total = sum of rounded buckets" in the engine.

**Files:**
- Modify: `test/modules/engine/capitalGains.test.ts` (add the regression test)

**Interfaces:**
- Consumes: `computeCG` and `computeBothRegimes`.

- [ ] **Step 1: Add the regression test** (it pins existing behavior; it is expected to pass immediately)

```ts
it('pins the real split: computeCG rounds each bucket, the engine rounds the raw sum once', () => {
  const rows = [
    row('111a', 10_000_300, 0),   // 20% of 10_000_300 -> 2_000_060 paise
    row('112', 16_000_480, 0),    // 12.5% of 16_000_480 -> 2_000_060 paise
    row('112a', 28_500_480, 0),   // 12.5% of (net - 1_25_000) -> 2_000_060 paise
  ];
  const cg = computeCG(rows);
  expect(cg.stcg111aTax).toBe(2_000_100); // 2_000_060 -> +40p -> 2_000_100
  expect(cg.ltcg112Tax).toBe(2_000_100);
  expect(cg.ltcg112aTax).toBe(2_000_100);
  expect(cg.stcg111aTax + cg.ltcg112Tax + cg.ltcg112aTax).toBe(6_000_300);

  const engine = computeBothRegimes({
    salary: 47_500_000, // gross: the ₹75,000 new-regime standard deduction leaves ₹4,00,000
    dividend: 0, otherIncome: 0, houseProperty: 0, housePropertyNew: 0,
    deductionsOld: {},
    specialPlus: { stcg111a: 10_000_300, ltcg112a: 28_500_480, ltcg112: 16_000_480 },
    agricultural: 0, bflLoss: 0, capitalLossBf: 0,
    presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
  }, { age: 18 });
  // Raw sum 6_000_180 paise -> rupeeRound -> 6_000_200, one rupee below the
  // sum of the per-bucket display taxes. (Avoid remainders of exactly 50p:
  // rupeeRound is banker's rounding at the half-rupee — compute.ts:87-92.)
  expect(engine.new.specialTaxTotal).toBe(6_000_200);
});
```

- [ ] **Step 2: Run to verify it passes**

Run: `npx vitest run test/modules/engine/capitalGains.test.ts` — Expected: PASS.

- [ ] **Step 3: Record the decision.** D6 is accepted as a theoretical ₹1 edge: the utility recomputes tax from income, and the schedule's per-bucket fields are display-only. No engine change. If a real case produces a mismatch, revisit by allocating the round-off difference to the largest bucket.

- [ ] **Step 4: Run the full suite and commit**

Run: `npx vitest run && npx tsc --noEmit`.

```bash
git add test/modules/engine/capitalGains.test.ts
git commit -m "test(D6): pin per-bucket display rounding vs the engine's single rounding"
```

---

### Task 9: D8 — set the pdf.js worker in browser (P3)

**Files:**
- Modify: `src/modules/parsers/form16.ts:27-54` (`readLines`)

**Interfaces:**
- Consumes: `pdfjs-dist@6.4.299` (already a dependency; the legacy ESM exports `GlobalWorkerOptions`).

- [ ] **Step 1: Modify the existing import block** inside `readLines` (line 30) — **replace** it, do not add a second `const pdfjs` (TS2451):

```ts
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
// shortcut: the host must serve pdf.worker.mjs alongside the app; the browser
// build cannot fall back to the Node fake worker.
if (typeof window !== 'undefined' && !pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/legacy/build/pdf.worker.mjs',
    import.meta.url,
  ).href;
}
```

  Keep the existing Node comment. If the legacy typings do not expose `GlobalWorkerOptions`, use a narrow cast on the imported module rather than `any` on the whole module.

- [ ] **Step 2: Run the tests**

Run: `npx vitest run test/modules/parsers/form16.test.ts && npx tsc --noEmit` — Expected: PASS. Then run the full suite before committing.

- [ ] **Step 3: Manual verification** in a browser build where `window` exists and no `workerSrc` is pre-set: open a Form 16 PDF, confirm no "fake worker" console warning and that text extraction succeeds. This step stays OPEN until it passes; a wrong pre-set `workerSrc` is out of scope for this guard.

- [ ] **Step 4: Commit**

```bash
git add src/modules/parsers/form16.ts
git commit -m "fix(D8): set pdf.js workerSrc in browser builds (guarded for Node)"
```

---

### Task 10: D24 — HP co-ownership / multiple loans (keep refusal, pin it)

**Files:**
- Test: `test/core/houseProperty.test.ts`

**Interfaces:**
- Consumes: the refusals in `src/core/houseProperty.ts:57-64`.

- [ ] **Step 1: Verify existing coverage.** `test/core/houseProperty.test.ts:133-137` already pins the co-owned `sharePercent !== 100` refusal. Add tests only for the two missing guards, `rentNotRealized > 0` and `arrears > 0`, asserting the exact messages thrown at `src/core/houseProperty.ts:57-64`.

- [ ] **Step 2: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 3: Record.** Full support (co-owner shares, multiple loan rows) needs new oracle math + goldens — a separate plan, not this one.

- [ ] **Step 4: Commit (only if tests were added)**

```bash
git add test/core/houseProperty.test.ts
git commit -m "test(D24): pin the rent-not-realized and arrears refusals"
```

---

### Task 11: D26 — AIS/bank/FD sample sourcing (roadmap, no code)

**Files:**
- Modify: `Docs/ITRBridge-deferred.md` (add the sourcing checklist under D26)

Sourcing checklist (human task, no code):
- [ ] Obtain masked (PII-redacted) real AIS JSON, bank interest certificates, FD statements, and home-loan statements; record source URL + sha256 for each.
- [ ] Add per-bank regex patterns to `src/modules/parsers/bankInterest.ts` only after a real sample exists; unit-test each against its sample.
- [ ] AIS JSON decryption handling (if encrypted) — decide whether v1 supports it or stays manual.

No commit until at least one sample + pattern lands.

---

### Task 12: D7 — slab-rate CG (`stcg_slab`) refusal (P3, test gap only)

**Files:**
- Test: `test/core/e2e.test.ts`

**Interfaces:**
- Consumes: the refusal in `src/core/orchestrator.ts:603-607`.

- [ ] **Step 1: Pin the refusal** with a test: a non-zero `stcgSlab` input throws `manual_review_needed` with the message "Slab-rate short-term capital gains (debt funds etc.) have no schedule writer in v1 - manual review." No e2e test exists today; `test/modules/engine/gates.test.ts:93` only exercises form selection.

- [ ] **Step 2: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: PASS.

- [ ] **Step 3: Record.** Supporting `stcgSlab` needs an oracle golden case and a Schedule CG writer — a separate plan if approved.

- [ ] **Step 4: Commit**

```bash
git add test/core/e2e.test.ts
git commit -m "test(D7): pin the slab-rate capital-gains refusal"
```

---

### Task 13: D4 and D5 — multi-year support (roadmap, no code)

**Files:**
- Modify: `Docs/ITRBridge-deferred.md` (add triggers under D4/D5)

Triggers (no code until a second year is actually supported):
- D4: add a new rate card in `src/modules/engine/constants.ts`, a new `data/cbdt/` schema pack, and a golden snapshot; route the document's year to its card in the orchestrator.
- D5: add other-year static notices only after D4's second card exists.

No commit until triggered.

---

### Task 14: Close-out — update the deferred register and audit

**Files:**
- Modify: `Docs/ITRBridge-deferred.md`
- Modify: `Docs/ITRBridge-rules-audit.md` (align F11 and any row that disagrees)

- [ ] **Step 1: Update statuses row by row.** Use the commit hash from each landed task; do not pre-claim a task that did not land.

| Item | Status after this plan |
|---|---|
| D27 | **DONE** (`7d1ba7d`) — age derived at `2026-03-31`; missing/invalid DOB refuses |
| D1 | **PARTIAL** — 234-I fee + revised-return markers landed (`f684318`); 234F/regime lock follow the original filing date. **The fee window/amounts still lack an Act/CBDT citation; do not call this audited** |
| D46 | **DONE** only if Task 3 landed with 0 absent leaves; otherwise **OPEN** with the exact absent paths |
| D28 | **DONE** only if Task 4 produced utility evidence and the mapping was confirmed/changed; otherwise **OPEN** |
| D29 | **DONE** only if Task 4 confirmed every written unit; otherwise **OPEN** |
| D32 | **PARTIAL** (`e2e4d3b`) — 100/50 derivation landed; remaining: aggregate-claim ownership and the 80D tier amount being user-supplied (audit F10) |
| D17 | **OPEN** — decision recorded 2026-10-27: keep the refusal; no government source supports adding actual business profit. Refusal message pinned in `2292d51`; support needs a new plan |
| D25 | **PARTIAL** (`c71d079`) — commission included with the Rule 2A warning; worksheet field descriptions still need utility verification |
| D6 | **DONE** (`d724bd1`) — accepted as a theoretical edge; the real split is pinned |
| D8 | **PARTIAL** (`32221ed`) — code landed; the browser manual check remains OPEN until it passes |
| D24 / D26 / D7 / D4 / D5 | **OPEN** — D24 refusals pinned (`902ef94`), D7 refusal pinned (`be648cb`); D26/D4/D5 roadmap state recorded; no behavior change |

  F11 must record that the Task 2 statutory citation is still missing — do not add a fabricated one. D1 stays PARTIAL until a government source is supplied.

- [ ] **Step 2: Run the full suite**

Run: `npx vitest run && npx tsc --noEmit` — Expected: all green.

- [ ] **Step 3: Commit (name the two docs explicitly — `git add Docs/` would sweep this untracked plan into the commit)**

```bash
git add Docs/ITRBridge-deferred.md Docs/ITRBridge-rules-audit.md
git commit -m "docs(deferred): record D27/D1/D6 closures and the partial D32/D25/D8 state"
```

---

## Self-review notes (author)

- Spec coverage: all 15 items (D27, D1, D46, D28, D29, D32, D17, D24, D25, D26, D6, D7, D8, D4, D5) have a task; the order matches the required sequence.
- Verified against source (2026-10-27): `PipelineInputs`/`age` site, `filedLate`, `computeInterest` return and golden sweep, `INTEREST_234` exact pin, `SummaryEngine.interest` and both branches, `applySummaries` call site, `G_80G_GROUPS`/`L2.ts:237`, `computeCG` vs `compute.ts:561/674`, `HraFrag`, `DeductionsFrag`, `e2e.test.ts:338`, `form16.ts:30`, schema `ReturnFileSec`/`FeeFurnish234I`, and the 2024 template key sets.
- Type consistency: `RevisedReturnFrag`, `RATE_80G_BP`, `ageFromDob`, `PREVIOUS_YEAR_END`, `fee234i`, `i234` are defined once and referenced consistently.
- Every commit is gated by the full suite; each code task lists the mirrored test file.
- Reviewer round applied (2026-10-27): 234F/regime lock now follow the original filing date; the `INTEREST_234` exact pin is updated; L2 keeps fraction semantics via basis points; D6 pins the real `computeCG`-vs-engine split; Task 3 switches `TEMPLATES` to the 2026 maps; `ageFromDob` errors are wrapped as `manual_review_needed`; `i234` is threaded into `applySummaries`; the false e2e edit was removed; Task 14 statuses are per-item; `OthersGross` is treated as a semantics question, not an L3 unknown-leaf question.
