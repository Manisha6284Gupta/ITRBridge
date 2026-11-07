# ITRBridge Issue Closure — Implementation Plan (source-verified 2026-11-07)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking.
>
> **Execution rule:** one task per founder approval. Start the next task only after the founder names it
> in a new message. Stop after each task's commit and report.

**Goal:** Close the open and partial items in `Docs/ITRBridge-deferred.md`, starting with the two that
can produce a wrong tax figure today (D28 and D32), then the pilot stopper (D1).

**Status of this plan:** the facts below were checked on 2026-11-07 against the code, the four AY 2026-27
government form definitions in `data/cbdt/`, the CBDT AY 2026-27 validation rules, and the official
1.2.5 utility's own labels. **A reviewer has not yet opined.** AGENTS.md requires a reviewer pass before
a plan is executed; the first task starts only after the founder either approves a reviewer pass or
explicitly waives it in that session.

**Architecture:** keep the existing `modules` / `sections` / `forms` / `core` split. Each fix lands in
the shared code that owns the behaviour, with a red-first test, and the register row is updated in the
same commit. No new dependency. No screen shows a final payable or refund figure while D1 is partial.

**Tech Stack:** TypeScript (strict), Vitest, Ajv (L1), integer paise, integer basis-points, the pinned
AY 2026-27 card in `src/modules/engine/constants.ts`, the CBDT schemas in `data/cbdt/`.

**Spec:** `Docs/ITRBridge-deferred.md` (living register) and `Docs/ITRBridge-rules-audit.md` (audit
record). AGENTS.md red-lines govern. Use the capital `Docs/` path.

---

## Sources used for this plan

Government documents:

- CBDT, *ITR-1 Validation Rules for AY 2026-27*, v1.0, 15 May 2026 —
  rules 52, 53, 324, 328.
  <https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT_e-Filing_ITR%201_Validation%20Rules_AY%202026-27.pdf>
- CBDT, *ITR-2 Validation Rules for AY 2026-27*, v1.0, 26 May 2026 —
  rules 190, 193, 206, 208, 215, 291–301, 694, 695, 696.
  <https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT__e-Filing_ITR%202_Validation%20Rules_AY%202026-27_V1.0.pdf>
- CBDT, *ITR-3 Validation Rules for AY 2026-27*, v1.0, June 2026 —
  rules 509–511, 531, 990, 991.
  <https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-06/CBDT_e-filing_ITR-3_Validation%20Rules_V1.0_AY%2026-27.pdf>
- CBDT, *ITR-4 Validation Rules for AY 2026-27*, v1.0, May 2026 —
  rules 392, 397, 696.
  <https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT_e-Filing_ITR%204_Validation%20Rules_AY%202026-27.pdf>
- Memorandum explaining the Finance Bill 2026 (clause 12 inserts s.234-I; applicable AY 2026-27):
  <https://www.incometaxindia.gov.in/documents/81799/11848482/memo-2026.pdf>
- Income Tax Department FAQ: 234-I applies from 1 January 2027 for AY 2026-27.
  <http://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/ITR1-FAQ>
- The four AY 2026-27 form definitions: `data/cbdt/ITR-1_2026_Main_V1.1.json`,
  `ITR-2_2026_Main_V1.2.json`, `ITR-3_2026_Main_V1.1.json`, `ITR-4_2026_Main_V1.1.json`.

Official utility labels (same package and hashes as `Docs/D46-extraction-notes.md`):

- `Research/cbdt-utility/mac2026/sections/__TEXT__rodata` carries the utility's label table. The entries
  used below are:
  - `scheduleos_incoththanownracehorse_anyotherincome` = "e. Any other income (please specify nature)".
  - `scheduleos_scheduleos_gr105` = "d. Any other income chargeable at special rate (total of di to dxx)".
  - `scheduleos_incoththanownracehorse_balancenoracehorse` = line 6.
  - `scheduleos_totothsrcnoracehorse` = line 7, "(2+6)".
  - `scheduleos_incchargeable` = line 9, "(7+8e)".
  - `scheduleos_incoththanownracehorse_othersgrossdtls_sourceamount` = "If Any other income chargeable
    at special rate is selected then amount is mandatory or else delete the selected dropdown."

No assumption is recorded here about the utility's internal arithmetic beyond what those labels and the
CBDT rules state.

---

## Execution order (required)

| Task | Item | Kind | Why this order |
|---|---|---|---|
| 1 | D28 | code | Confirmed bug in the ITR-2/3 other-sources lines; can misplace income. |
| 2 | D32 | code | Confirmed over-claim in the 80D and 80G tax math. |
| 3 | D1 | code + doc | Citation found; the app cannot ask for revised-return facts. Pilot stopper. |
| 4 | D48 | doc only | Code is already fixed and tested; close the stale row. |
| 5 | D56 | code | The only failing browser check. |
| 6 | D59 | code | Business name and nature code; the list is in the schema. |
| 7 | D29 | verification | Needs a real utility import; no code until a mismatch is found. |
| 8 | D7 | verification | Needs one non-zero oracle case and a founder golden review. |
| 9 | D8 | verification | Needs a real AY 2025-26 Form 16. |
| 10 | D26 | verification + decision | Needs masked real samples; then decide whether AIS/26AS/bank enter the loop. |
| 11 | D47 | code | Split the fallback bundle, or refuse PDFs there loudly. |
| 12 | D55 | visual | Needs the founder to look first, then the spec and pictures. |
| 13 | close-out | doc + checks | Update status, run the full suite, report. |

Not in this plan:

- **D4 / D5 (second year).** A second year is a new rate card, schema pack and golden return, not a fix.
  It needs its own plan after AY 2026-27 is closed.
- **D17 (actual business profit).** The v1 refusal stays. Supporting it needs a contract field, PGBP math,
  an oracle case and Schedule BP mapping; that is a new feature plan, not a citation task.
- **D55 picture regeneration** waits on the founder's look; Task 12 covers it after that look.

---

## Global constraints

- Money = integer paise; rates = integer basis-points. No float touches money in `src/`.
- Tests mirror `src/` 1:1. Every task ends with `npx vitest run && npx tsc --noEmit`.
- Ground truth is `data/cbdt/`; field names are checked with node one-liners, never memory.
- No silent guess: a missing or unfillable input becomes a loud leftover, warning or refusal.
- The oracle wins: expected tax values come from `test/golden/cases.json`; a hand value never overrides it.
- One task, one commit, one approval. The register row moves in the same commit.
- If a task changes a golden value, stop and ask the founder to review the golden before committing.

---

### Task 1: D28 — correct the ITR-2/3 other-sources lines (P0)

**Why:** the plugin writes ordinary other income into `OthersGross`, which the official utility labels
as line 2d ("Any other income chargeable at special rate"), and writes line 7 (`TotOthSrcNoRaceHorse`)
as gross instead of net. The L2 rule repeats the wrong formula, so tests pass. A family pension on
ITR-2/3 overstates line 7; ordinary `OTH` income can land in the special-rate line.

**Files:**
- Modify: `src/sections/otherSources/index.ts`
- Modify: `src/sections/otherSources/rules.ts`
- Modify: `test/sections/otherSources/index.test.ts`
- Modify: `test/sections/otherSources/rules.test.ts`
- Modify: `Docs/ITRBridge-deferred.md` (D28 row)

**Official line meanings:**

| Field | Form line | Rule |
|---|---|---|
| `GrossIncChrgblTaxAtAppRate` | 1 | 1a+1b+1c+1d+1e (ITR-2 rule 190) |
| `AnyOtherIncome` | 1e | normal rates |
| `OthersGross` / `OthersGrossDtls` | 2d | special rates only |
| `BalanceNoRaceHorse` | 6 | 1 − 3 + 4 + 5 − 5a (ITR-2 rule 206) |
| `TotOthSrcNoRaceHorse` | 7 | 2 + 6 (ITR-2 rule 193, ITR-3 rule 509) |
| `IncChargeable` | 9 | 7 + 8e (ITR-3 rule 511) |

- [ ] **Step 1: Write the failing map test** in `test/sections/otherSources/index.test.ts`

The existing `frag` has salary-style rows including FAP ₹90,000 and OTH ₹10,000. Change the ITR-2
expectation to:

```ts
expect(os.IncOthThanOwnRaceHorse).toMatchObject({
  GrossIncChrgblTaxAtAppRate: toRupees(30_000_000),
  AnyOtherIncome: toRupees(1_000_000),
  OthersGross: 0,
  BalanceNoRaceHorse: toRupees(28_500_000),
});
expect(os.TotOthSrcNoRaceHorse).toBe(toRupees(28_500_000));
expect(os.IncChargeable).toBe(toRupees(28_500_000));
```

Add a second case with only `OTH` ₹10,000 and no family pension: line 7 and line 9 are ₹10,000, and
`OthersGross` stays 0.

Add a third case with `OthersGross > 0` on the written form: the rule must reject it with a message
naming line 2d, because v1 has no special-rate detail rows.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run test/sections/otherSources/index.test.ts`
Expected: FAIL — `TotOthSrcNoRaceHorse` is 30,000,000, and `OthersGross` is 1,000,000.

- [ ] **Step 3: Fix the writer** in `src/sections/otherSources/index.ts`
  - Delete `horse.OthersGross = toRupees(computed.other);`.
  - Change `os.TotOthSrcNoRaceHorse = toRupees(computed.gross);` to
    `os.TotOthSrcNoRaceHorse = toRupees(computed.net);`.
  - Keep `horse.BalanceNoRaceHorse = toRupees(computed.net);` and
    `os.IncChargeable = toRupees(computed.net);`.
  - Do not add a special-rate path in this task. If a special-rate row is ever added, it needs its own
    contract field and detail rows.

- [ ] **Step 4: Replace the rule** in `src/sections/otherSources/rules.ts`

The rule must read the written form only, treat an absent optional block as zero, and check:

```text
line1  = IncOthThanOwnRaceHorse.GrossIncChrgblTaxAtAppRate
line3  = IncOthThanOwnRaceHorse.Deductions.TotDeductions
line4  = IncOthThanOwnRaceHorse.AmtNotDeductibleUs58 (or 0)
line5  = IncOthThanOwnRaceHorse.ProfitChargTaxUs59 (or 0)
line5a = IncOthThanOwnRaceHorse.Increliefus89AOS (or 0)
line6  = IncOthThanOwnRaceHorse.BalanceNoRaceHorse
line7  = ScheduleOS.TotOthSrcNoRaceHorse
line8e = ScheduleOS.IncFromOwnHorse.BalanceOwnRaceHorse (or 0)
line9  = ScheduleOS.IncChargeable

line6 must equal line1 - line3 + line4 + line5 - line5a
line7 must equal line2 + line6
line9 must equal line7 + line8e
```

For line 2, the utility field is `IncChargeableSpecialRates`. Before coding, confirm from the utility
that it is the line-2 total; if it is only one special-rate line, sum every special-rate field the
schema exposes instead. For v1, line 2 and line 8e must be 0; a nonzero value is a loud leftover, not
silently accepted. Use messages that name the form line, not only the field.

- [ ] **Step 5: Update the rule tests** in `test/sections/otherSources/rules.test.ts`
  - A correct form passes.
  - `TotOthSrcNoRaceHorse = gross` fails with a line-7 message.
  - `IncChargeable` not equal to 7+8e fails with a line-9 message.
  - `OthersGross > 0` fails with a line-2d message.

- [ ] **Step 6: Run the focused tests, then the full suite**

Run: `npx vitest run test/sections/otherSources && npx vitest run && npx tsc --noEmit`
Expected: PASS. If a golden changes, stop and ask before committing.

- [ ] **Step 7: Update the register and commit**

Change D28 to `DONE` with the commit hash and a one-line description of the corrected lines.

```bash
git add src/sections/otherSources/index.ts src/sections/otherSources/rules.ts \
  test/sections/otherSources/index.test.ts test/sections/otherSources/rules.test.ts \
  Docs/ITRBridge-deferred.md
git commit -m "fix(D28): ITR-2/3 other-sources line 7 is net; ordinary income is not special-rate"
```

---

### Task 2: D32 — derive the 80D and 80G tax deduction from the detail (P0)

**Why:** the engine uses `deductionsOld['80d']`, the raw self + parents sum, and caps it at ₹1,00,000;
it does not apply the ₹25,000/₹50,000 tiers. For 80G it uses the gross donation sum, not the 50%/100%
eligible amount after the ₹2,000-per-PAN cash cap. The writer derives the correct schedule amounts, but
the tax math does not read them, so a 50% donation can be deducted at 100% and an 80D claim can exceed
its tier.

**Official rules:** ITR-2 AY 2026-27 rules 291–301 (80D: self ₹25k/₹50k senior, parents ₹25k/₹50k
senior, preventive ₹5k, total ₹1L) and rule 696 (80G donee PAN). The 80G cash cap and 100/50 rates are
already in `RATE_80G_BP` and `CAP_80G_CASH`.

**Files:**
- Modify: `src/core/deductions.ts`
- Modify: `src/sections/deductions/index.ts` (share the 80G eligible helper)
- Modify: `src/ui/session/answers.ts` (set the claim from the derived amount, not the raw sum)
- Modify: `test/core/deductions.test.ts`
- Modify: `test/sections/deductions/index.test.ts`
- Modify: `test/ui/session/answers.test.ts` (if present; otherwise `test/ui/session/vm.test.ts`)
- Modify: `test/core/e2e.test.ts`
- Modify: `Docs/ITRBridge-deferred.md` (D32 row)

- [ ] **Step 1: Write the failing 80D tests**
  - Self premium ₹50,000, parents premium ₹50,000, both non-senior → allowed ₹50,000.
  - Self ₹60,000 senior, parents ₹30,000 non-senior → allowed ₹75,000 (₹50k + ₹25k).
  - Self ₹30,000 non-senior, parents ₹60,000 senior → allowed ₹75,000 (₹25k + ₹50k).
  - No detail but an aggregate ₹80,000 → refuse with a loud error: the tiers cannot be verified. An
    aggregate of ₹25,000 or less may pass with a warning, because it is inside the smallest self tier.

- [ ] **Step 2: Write the failing 80G tests**
  - ₹1,00,000 to a 50% donee in other mode → allowed ₹50,000.
  - ₹1,00,000 to a 100% donee → allowed ₹1,00,000.
  - Two cash donations to the same PAN, ₹1,500 + ₹1,500 → only ₹2,000 is eligible before the rate.
  - Aggregate claim ₹1,00,000 but eligible detail ₹50,000 → allowed ₹50,000.

- [ ] **Step 3: Run to verify they fail**

Run: `npx vitest run test/core/deductions.test.ts test/sections/deductions/index.test.ts`
Expected: FAIL on the tier and 50% cases.

- [ ] **Step 4: Move the 80G derivation into one shared helper**

Create the helper next to the existing 80G math (in `src/core/deductions.ts` or a small shared module),
and use it from both:
- `src/sections/deductions/index.ts` for the schedule rows (remove its private copy), and
- `src/core/deductions.ts` for `claims.Section80G` / `allowed.Section80G`.

The helper takes the `section80G` rows and returns the eligible amount after the per-PAN cash cap and
the 100/50 rate. It must not trust a user-supplied `eligible` field; if one is supplied and differs,
keep the loud leftover.

- [ ] **Step 5: Derive 80D from the tier fields**

In `src/core/deductions.ts`, when `fragments.deductions.section80D` exists, compute:

```text
selfCap   = seniorSelfFamily === 'Y' ? 5_000_000 : 2_500_000
parentsCap = parentsSenior === 'Y' ? 5_000_000 : 2_500_000
allowed   = min(selfPremium, selfCap) + min(parentsPremium, parentsCap)
```

Preventive health check-up stays inside the same cap; it is not an addition. If the detail is missing,
refuse a claim above ₹25,000 with a loud error (the tiers cannot be verified); allow ₹25,000 or less with
a warning. Do not keep a ₹1,00,000 aggregate backstop for an unverified claim.

- [ ] **Step 6: Set the claims from the derived amounts**

In `src/ui/session/answers.ts`, set `deductionsOld['80d']` from the derived tier amount and
`deductionsOld['80g']` from the derived eligible amount. This keeps the screen's claim and the engine's
claim on one number. Do not keep two independent sums.

- [ ] **Step 7: Run the focused tests, then the full suite**

Run: `npx vitest run test/core/deductions.test.ts test/sections/deductions/index.test.ts test/ui/session && npx vitest run && npx tsc --noEmit`
Expected: PASS. If a golden changes, stop and ask for a golden review before committing.

- [ ] **Step 8: Update the register and commit**

```bash
git add src/core/deductions.ts src/sections/deductions/index.ts src/ui/session/answers.ts \
  test/core/deductions.test.ts test/sections/deductions/index.test.ts test/ui/session \
  test/core/e2e.test.ts Docs/ITRBridge-deferred.md
git commit -m "fix(D32): 80D follows its tiers; 80G follows the eligible donation after the cash cap"
```

---

### Task 3: D1 — record the 234-I source and ask for revised-return facts (P0)

**Why:** the 234-I rule now has an official source, but no screen asks for the revised-return facts, so
`PipelineInputs.revisedReturn` is unreachable and the fee can never fire in the app. The register still
calls the rule unaudited.

**Official source:** CBDT AY 2026-27 validation rules: ₹1,000 if filed after 31/12/2026 under s.139(5)
and total income ≤ ₹5 lakh, else ₹5,000 (ITR-1 324/328, ITR-2 694/695, ITR-3 990/991, ITR-4 392/397).
The ITD FAQ sets 1 January 2027 for AY 2026-27. The revised-return deadline is 31 March 2027.

**Files:**
- Modify: `src/modules/engine/constants.ts` (citation comment only)
- Modify: `data/ui/sections/details.en.json`
- Modify: `data/ui/copy.en.json`
- Regenerate: `src/ui/session/copy.types.ts` (`npm run copy:types`)
- Modify: `src/ui/session/sections.ts` (field type: add `requiredWhen`)
- Modify: `src/ui/scenes/section/index.tsx` (honour `requiredWhen`)
- Modify: `src/ui/session/answers.ts` (`readyToCompile` + mapper)
- Modify: `test/ui/scenes/section/details.test.tsx`
- Modify: `test/ui/session/answers.test.ts` (or the nearest answers test)
- Modify: `test/core/e2e.test.ts`
- Modify: `src/core/explain.ts`, `src/ui/session/chapters/tax.ts` and their tests only when the flag is
  removed (Step 6)
- Modify: `Docs/ITRBridge-deferred.md`, `Docs/ITRBridge-rules-audit.md`

- [ ] **Step 1: Write the failing screen tests**
  - The details screen asks "Is this a revised return?" with a yes/no choice.
  - "Yes" without the 15-digit acknowledgement or the original filing date blocks Continue.
  - The acknowledgement must be exactly 15 digits; the date must be a real ISO date not after today.
  - "No" passes without the two fields.
  - The block uses one small, general addition: `SectionField.requiredWhen` (a field and a value). The
    screen's `missingRequired` treats the field as required when the named answer equals the value. Do
    not hard-code the details section into the screen.

- [ ] **Step 2: Write the failing mapper test**

`buildManualInputs` must produce:

```ts
revisedReturn: {
  originalAckNumber: '123456789012345',
  originalFiledOn: '2026-07-15',
}
```

only when the answer is "yes" and both fields are valid. A "yes" with a missing field must throw a typed
error, never silently drop it.

- [ ] **Step 3: Write the failing e2e case**

With `today: '2027-01-15'`, a revised return with a timely original and total income ₹6,00,000 must write
`FeeFurnish234I = 5_000`, `ReturnFileSec = 17`, `ReceiptNo` and `OrigRetFiledDate`. With total income
₹5,00,000, the fee is ₹1,000. A return filed on 2027-01-01 is inside the window; 2026-12-31 is outside.

- [ ] **Step 4: Add the screen fields and the mapper**

Add the choice and the two optional fields to `details.en.json`; add the copy keys; regenerate the copy
types; map the answers in `answers.ts`. Keep the existing resident-only address logic unchanged.

- [ ] **Step 5: Record the citation**

Add the citation to the `fee234i` comment in `constants.ts` and to the D1 row. Do not change the window
logic; it already matches the CBDT rule. Note in the comment that the Bill wording says "assessment
year" while the memorandum says "tax year"; the CBDT rule's 31/12/2026 is the operating start.

- [ ] **Step 6: Remove the unaudited flag only after a reviewer pass**

The `UNAUDITED_234I` flag stays until the founder approves a reviewer to read the citation. When that
happens, remove the flag from `explain.ts`, `chapters/tax.ts`, the copy and the tests in one commit.
This step is separate from Step 5 and needs its own approval.

- [ ] **Step 7: Run the focused tests, then the full suite**

Run: `npx vitest run test/ui/scenes/section/details.test.tsx test/ui/session test/core && npx vitest run && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add data/ui/sections/details.en.json data/ui/copy.en.json src/ui/session/copy.types.ts \
  src/ui/session/answers.ts src/modules/engine/constants.ts \
  test/ui/scenes/section/details.test.tsx test/ui/session test/core/e2e.test.ts \
  Docs/ITRBridge-deferred.md Docs/ITRBridge-rules-audit.md
git commit -m "feat(D1): ask for revised-return facts; record the 234-I source"
```

---

### Task 4: D48 — close the stale row (no code)

**Why:** the mobile field is already asked, validated and written, and the details test asserts it. The
register row still says no mobile is asked.

**Files:**
- Modify: `Docs/ITRBridge-deferred.md` (D48 row only)

- [ ] **Step 1: Run the existing test**

Run: `npx vitest run test/ui/scenes/section/details.test.tsx`
Expected: PASS, including `MobileNo = 9876543210`.

- [ ] **Step 2: Mark D48 closed**

Use: `CLOSED 2026-11-07 — `details.en.json` asks a required mobile; `answers.ts` maps it;
`identity/index.ts` writes `MobileNo` + `CountryCodeMobile`; the details test pins it. No code change.`

- [ ] **Step 3: Commit**

```bash
git add Docs/ITRBridge-deferred.md
git commit -m "docs(register): close D48; the manual path asks for a mobile"
```

---

### Task 5: D56 — find and fix the 390 px landing overflow

**Why:** `a phone keeps the page readable and unclipped` fails because
`document.documentElement.scrollWidth > window.innerWidth + 1` at 390 px. The cause is not named in the
register or the error file; guessing is not allowed.

**Files:**
- Modify: the component or `src/ui/theme/landing.css` that owns the widest element
- Modify: `Docs/ITRBridge-deferred.md` (D56 row)

- [ ] **Step 1: Measure, do not guess**

Run the phone test with a one-off diagnostic (not committed) that returns every element whose
`getBoundingClientRect().right > innerWidth + 1` or `left < -1`, with its tag, class and width. Record
the widest element and the chain of parents.

- [ ] **Step 2: Fix at the cause**

Fix the owning CSS or markup. Do not add a blanket `overflow-x: hidden`; that hides the problem and
leaves content clipped.

- [ ] **Step 3: Re-run the phone test**

Run: `npx playwright test test/e2e-ui/journey.spec.ts -g "phone"`
Expected: PASS. Then run the full journey spec to ensure no other check moved.

- [ ] **Step 4: Update the register and commit**

```bash
git add src/ui/theme/landing.css test/e2e-ui/journey.spec.ts Docs/ITRBridge-deferred.md
git commit -m "fix(D56): keep the landing inside a 390 px phone"
```

---

### Task 6: D59 — ask for the business name and the nature of business

**Why:** every presumptive ITR-3/4 carries a warning that the utility needs the business name and the
nature code. The official schema already carries the code list in the `Code` description; the app must
not ask for the code.

**Official field paths (verify with `buildSkeleton` before writing):**
- ITR-3: `PartA_GEN2.NatOfBus.NatureOfBusiness[]` — each item has `Code` (required), `TradeName1`,
  `Description`.
- ITR-4: `ScheduleBP.NatOfBus44AD[]` and `ScheduleBP.NatOfBus44ADA[]` — each item requires
  `NameOfBusiness` and `CodeAD` / `CodeADA`.

**Files:**
- Create: `scripts/build-business-codes.mjs`
- Create: `data/ui/business-natures.en.json` (generated)
- Modify: `data/ui/sections/business.en.json`
- Modify: `data/ui/copy.en.json` and regenerate `src/ui/session/copy.types.ts`
- Modify: `src/ui/session/answers.ts`
- Modify: `src/sections/businessPresumptive/index.ts`
- Modify: `test/ui/scenes/section/*` (business screen test)
- Modify: `test/sections/businessPresumptive/index.test.ts`
- Modify: `Docs/ITRBridge-deferred.md` (D59 row)

- [ ] **Step 1: Generate the list from the schema**

The script reads the `Code` description from the ITR-3 and ITR-4 definitions, splits the entries into
`{ code, description }`, sorts them, and writes `data/ui/business-natures.en.json`. It must fail loudly
if an entry cannot be parsed. Do not hand-edit the output; regenerate it.

- [ ] **Step 2: Write the failing writer test**

A presumptive 44AD case with `businessName: 'Acme Traders'` and a code must write, on ITR-4,
`ScheduleBP.NatOfBus44AD[0].NameOfBusiness` and `CodeAD`; on ITR-3, `PartA_GEN2.NatOfBus.NatureOfBusiness[0]`
with `Code` and `TradeName1`. A 44ADA case uses `CodeADA`. A missing name or code is a loud leftover.

- [ ] **Step 3: Add the screen question**

Ask "What work does the business do?" with the official descriptions (not the code) and "What is the
business name?". Store the description and the code behind it. Do not put a code box on the screen.

- [ ] **Step 4: Map and write**

`answers.ts` carries `businessName` and `businessNature`; `buildManualInputs` passes them; the writer
writes the fields for ITR-3/4. The screen must show the chosen description back, not the number.

- [ ] **Step 5: Run the focused tests, then the full suite**

Run: `npx vitest run test/sections/businessPresumptive test/ui/scenes && npx vitest run && npx tsc --noEmit`
Expected: PASS. If the utility key-tree lacks a path, stop and report; do not invent a field.

- [ ] **Step 6: Commit**

```bash
git add scripts/build-business-codes.mjs data/ui/business-natures.en.json \
  data/ui/sections/business.en.json data/ui/copy.en.json src/ui/session/copy.types.ts \
  src/ui/session/answers.ts src/sections/businessPresumptive/index.ts \
  test/sections/businessPresumptive/index.test.ts test/ui/scenes Docs/ITRBridge-deferred.md
git commit -m "feat(D59): ask for the business name and the nature of business from the official list"
```

---

### Task 7: D29 — compare rounding against the 2026 utility

**Why:** the schemas type aggregate money as integers and the app keeps per-share decimals, but no one
has compared the app's line totals with the utility's own sums. This is a verification task; no code
unless a mismatch is found.

- [ ] **Step 1: Build one test return** with a family pension, a 50% 80G donation and a 112A row whose
  per-share price has four decimals. Use the pin dates from `test/golden` and `today: '2026-07-01'`.
- [ ] **Step 2: Import the generated JSON** into the official 1.2.5 utility on the machine the founder
  approves. Do not hand-edit the JSON after generation.
- [ ] **Step 3: Compare every total** the utility computes, including `FeeFurnish234I`, `TotalIncome`,
  `Section80G`, `Section80D`, the 112A totals and `TotalTax`.
- [ ] **Step 4: Record the result** in the D29 row. If every total matches, close it. If not, write a new
  task with the exact field and the two values; do not adjust a hand value.

No commit unless a code change is needed.

---

### Task 8: D7 — add one non-zero `stcg_slab` golden

**Why:** every golden `stcg_slab` value is 0, so the slab-rate capital-gains path has no discriminating
case.

- [ ] **Step 1: Add one case** to `test/golden/cases.json` through `scripts/build-golden.mjs`, using the
  reference calculator (itr-wala), with a non-zero `stcg_slab` that changes the tax from a 111A case.
- [ ] **Step 2: Run** `npx vitest run test/golden`.
- [ ] **Step 3: Founder reviews the new golden.** Do not commit the case until the founder approves it.
- [ ] **Step 4: Update the D7 row and commit.**

---

### Task 9: D8 — run the real Form 16 PDF through the browser

**Why:** the worker code is fixed, but the only Form 16 files in the repo are for older years and the
pipeline refuses them by design; the browser PDF leg is skipped.

- [ ] **Step 1: Get one real, masked AY 2025-26 Form 16** from the founder and place it in
  `test/fixtures/form16/` with the year in the name.
- [ ] **Step 2: Run the PDF-drop leg** in the browser, not only in Node.
- [ ] **Step 3: Fix only a real worker failure.** If it parses, close D8 with the fixture hash. If it
  fails, record the exact error and fix the worker path; do not fabricate a fixture.

---

### Task 10: D26 — take in real AIS/26AS/bank samples

**Why:** the AIS and bank parsers exist, but no real samples have been read; the papers loop also asks
only Form 16, prefill and broker.

- [ ] **Step 1: Founder supplies masked real samples** for AIS, 26AS and a bank interest certificate,
  with the source URL and sha256 recorded. Do not use a generated sample as proof.
- [ ] **Step 2: Run each parser** against its sample; record every field it reads and every leftover.
- [ ] **Step 3: Decide, with the founder,** whether those documents enter the per-document loop or stay
  manual. If they enter, write a new task for the screen and the mapper; do not add a dead screen.

---

### Task 11: D47 — stop the no-worker fallback from carrying the parsers

**Why:** `runFiling` imports xlsx directly, and the no-worker fallback compiles on the main thread with
the PDF parser in the same chunk. The app's first load is not measured since the 400 KB rule was
withdrawn.

- [ ] **Step 1: Choose the small fix:** split xlsx/pdf.js out of the fallback, or make the fallback
  refuse PDFs with a loud message ("this browser cannot read PDFs; use a browser with Web Workers").
- [ ] **Step 2: Test the fallback** with a PDF and a broker workbook. The PDF refusal must be loud; the
  workbook must still work.
- [ ] **Step 3: Measure `/app`** before and after. If the founder wants a size check, add one; otherwise
  record the numbers in the D47 row and close it.

---

### Task 12: D55 — regenerate the app pictures after the founder's look

**Why:** three baselines show the old one-page form, and `visual.spec.ts` still checks `.drop-hero__zone`,
which the new flow no longer renders.

- [ ] **Step 1: Founder looks** at the new start, document loop and detail screens. Record the approval
  in the task.
- [ ] **Step 2: Update the spec** to the screens that exist now; do not keep a selector for a removed
  screen.
- [ ] **Step 3: Regenerate** `app-drop`, `app-questions` and `app-questions-mobile-dark`; rename them if
  the screen names changed.
- [ ] **Step 4: Run** `npx playwright test test/e2e-ui/visual.spec.ts` and commit.

---

### Task 13: close-out

- [ ] Run `npx vitest run`, `npx tsc --noEmit`, and `npx playwright test`.
- [ ] Move every completed row to `DONE` with its commit hash.
- [ ] Update the AGENTS.md status with the new test count, the open items and the next task.
- [ ] Commit the docs only.

---

## Completion record (2026-11-08)

| Task | Item | Commit | Status |
|---|---|---|---|
| 1 | D28 | `65005a3` | DONE — 1342 tests passed at this commit |
| 2 | D32 | `544b928` | DONE — 1346 tests passed at this commit |
| 3 | D1 | `8de8a35` | CODE DONE — citation and revised-return question; the unaudited flag waits for a reviewer |
| 4 | D48 | `57b1b9a` | CLOSED — no code change |
| 5 | D56 | `fc53d73` | DONE — 24 journey tests passed, 1 skipped |
| 6 | D59 | `f45a046` | DONE — 1351 tests passed |
| 11 | D47 | `2fc1e33` | DONE — `runFiling` 3.5 kB, no pdf.js; papers journey passed |

Outside the plan, added on the founder's instruction: **D24** (`720abdd`) — co-owner rows and several home
loans; a 50% case matches the oracle golden. Not started: D29 (utility import), D7 (golden review), D8 (real
Form 16), D26 (samples), D55 (founder look). D4/D5 and D17 stay outside this plan. The full suite is 1361/1361
and `tsc --noEmit` is clean at `720abdd`.

## What "done" looks like

- D28: ITR-2/3 line 7 is net; ordinary income is not in the special-rate line; the L2 rule matches the
  CBDT formulas.
- D32: 80D is capped by its tiers; 80G is capped by the eligible donation after the cash cap; the tax
  and the schedule use one number.
- D1: the citation is recorded; the app asks for revised-return facts; 234-I fires only inside the
  window; the unaudited flag is removed after a reviewer pass.
- D48: closed, no code.
- D56: the 390 px check passes.
- D59: a plain-word business question writes the official code.
- D29/D7/D8/D26: closed with recorded evidence, or a new task names the exact gap.
- D47/D55: closed with measured numbers or new pictures.
