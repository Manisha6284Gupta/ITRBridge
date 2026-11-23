# Manual Return — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the manual return correct, stop asking for data the app already read, and give the app a persistent section panel and a wide form.

**Architecture:** Extend the existing section data and `buildManualInputs`; add a seed layer for Form 16, prefill and broker documents; widen `PipelineInputs.manualCertificate` to a list. The engine's tax calculation, schemas, oracle, goldens and landing page are untouched.

**Tech Stack:** TypeScript, React 18, Astro 5, Vitest 5, Playwright, IndexedDB, the existing `src/core` pipeline.

**Spec:** `Docs/superpowers/specs/2026-11-22-itrbridge-manual-return-design.md`

## Global Constraints

- Money is integer paise; percentages are integer basis points. No float touches money.
- Do not change `data/cbdt/`, `scripts/`, `test/golden/`, `src/modules/engine/` tax math, or the landing page.
- Allowed core changes only: widen `PipelineInputs.manualCertificate` to `Form16Summary | Form16Summary[]`; stop the runner passing `live.documents` to `buildManualInputs`; skip the printed-standard-deduction warning for a hand-typed certificate. No tax value changes.
- No new dependency. Use the existing dependencies.
- Any task that adds a copy key runs `npm run copy:types` and commits `src/ui/session/copy.types.ts`. The copy-gate test compares it exactly.
- Tests mirror `src` 1:1. Every commit lands green: `npx vitest run` and `npx tsc --noEmit`.
- No test assertion is weakened. A selector change must check the same fact; say so in the commit message.
- Copy is plain English. No engine path shown to a person. No “Business — Yes. We will open Business.”
- The four spec defaults are assumed: no Aadhaar; combined basic+DA; seven savings groups; six other-income kinds with no winnings.
- One HRA worksheet per return, not per employer. The `HraFrag` is one fragment; the HRA exemption and `10(13A)` item go on the **first** employer certificate, never on every certificate.
- HRA gate and savings gate answers are stored but not sent to the engine as income.
- Tests use the real fixtures: `COMPLETE_ANSWERS` (`test/fixtures/answers.ts`), `form16Summary()` (`test/fixtures/compile.ts`), and a locally built result for the refund case. Do not invent `COMPLETE`, `SUMMARY` or `resultWithRefundNoBank`.
- `JourneyLine` stays: `test/ui/components/chrome.test.tsx` and `test/ui/theme/app-css.test.ts` use it. The new panel is additive; the runner stops rendering the horizontal rail.
- Visual snapshots are recaptured only after the founder looks at the new screens. Until then, update the visual spec’s interactions, not its stored images.

## Review Focus

Each line has a test in the task that owns the code.

1. A manual salary with TDS and a TAN, versus TDS 0 with no TAN: the first writes the TDS row; the second writes no row and no warning.
2. A government employer’s NPS at 14%, versus a private employer’s 10% (old regime; the new regime is 14% for every employer).
3. A broker share row with a pre-2018 FMV, STT, or an OTHER segment: the manual row must carry the same fields or the gain differs.
4. A seeded document value followed by a person’s edit: the edit wins; the compile does not also receive the raw document.
5. A refund due with no bank account: the file is blocked with a Must fix.
6. A flat saved record from before the row change: it opens filled and compiles, not empty.
7. A hidden required field inside a row: it does not block; a visible positive-TDS row without a TAN does.

---

## Part 1 — Money correctness

### Task 1: Section visibility, positive dependency and nested row rules

**Files:**
- Modify: `src/ui/session/sections.ts` (`SectionField`, `parseField`)
- Modify: `src/ui/scenes/section/index.tsx` (render, `requiredFor`, `missingRequired`, `formatProblem`)
- Test: `test/ui/session/sections.test.ts`
- Test: `test/ui/scenes/section/index.test.tsx`

**Interfaces:**
- Produces:
  - `SectionField.visibleWhen?: { field: keyof ManualAnswers; equals: string | string[] }`
  - `SectionField.requiredWhenPositive?: keyof ManualAnswers`
  - `SectionField.rowRequired?: string[]` for a `rows` field: every row present must satisfy these fields; the person removes a row they do not want. This matches the existing house test, which requires the fields in a row the person added.
  - `visible(field, values)`; hidden fields are skipped in render, missing and format checks.
  - Nested row fields use `requiredFor` and `visible`, not `required === true`.

- [ ] **Step 1: Write the failing tests**

```ts
const RAW = {
  id: 'details', titleKey: 'section.details.title', appliesTo: ['ITR-1'], canBeEmpty: false,
  fields: [
    { id: 'revised', labelKey: 'q.revised', kind: 'choice', options: [{ value: 'yes', labelKey: 'q.revised.yes' }] },
    { id: 'pan', labelKey: 'q.pan', kind: 'text', visibleWhen: { field: 'revised', equals: 'yes' } },
    { id: 'email', labelKey: 'q.email', kind: 'text', requiredWhenPositive: 'revised' },
  ],
};
it('parses the rules against an earlier field', () => {
  const spec = parseSection(RAW);
  expect(spec.fields[1].visibleWhen).toEqual({ field: 'revised', equals: 'yes' });
  expect(spec.fields[2].requiredWhenPositive).toBe('revised');
  expect(() => parseSection({ ...RAW, fields: [{ id: 'pan', labelKey: 'q.pan', kind: 'text', visibleWhen: { field: 'email', equals: 'x' } }] })).toThrow(/earlier/);
});
```

In the section test: a hidden field is absent; a visible positive-TDS row with no TAN blocks; a hidden required row field does not block; a format error on a hidden field is not shown; a partially filled row and a blank added row both block until completed or removed.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/sections.test.ts test/ui/scenes/section/index.test.tsx`
Expected: FAIL — the rules are unknown; the row checks only `required === true`.

- [ ] **Step 3: Implement the rules**

Parse both keys with the earlier-field check, and validate `rowRequired` names against the row fields. In the Section, calculate `visible` and `requiredFor` for top-level and nested fields; use them in render, `missingRequired` and `formatProblem`. A positive dependency is a money/number value greater than zero; missing, zero and negative do not require. Every row present must satisfy its required and `rowRequired` fields; the remove button is the way to drop one.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/sections.test.ts test/ui/scenes/section/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/sections.ts src/ui/scenes/section/index.tsx test/ui/session/sections.test.ts test/ui/scenes/section/index.test.tsx
git commit -m "feat(ui): add visible, positive-dependency and nested row rules"
```

### Task 2: Salary fields, HRA and certificate

**Files:**
- Modify: `data/ui/sections/salary.en.json`
- Modify: `data/ui/copy.en.json`
- Modify: `src/ui/session/answers.ts` (`ManualAnswers`, `ANSWER_KEY_SET`, `buildManualInputs`)
- Test: `test/ui/scenes/section/salary.test.tsx`
- Test: `test/ui/session/answers.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `ManualAnswers`: `employerTan`, `tds`, `basicSalary`, `entertainmentAllowance`, `professionalTax`, `employerNps`, `hraReceived`, `hraActual`, `hraRent`, `hraPlace`, `hraCommission`, and a hidden `section10Items?: Array<{ code: string; amount: number }>` for a seeded Form 16.
  - `buildManualInputs` writes the certificate fields `employerTan`, `tds`, `professionalTax`, `entertainmentAllowance`, `basicSalary`, `employerNps`, `section10Items`, `exemptTotal`, `exemptAllowances`; sets `manual.basicPlusDa` and `manual.employerNpsGovernment`; builds `inputs.hra`. The seeded `section10Items` are merged; if the HRA gate is yes, the computed `10(13A)` wins, so the item appears once.
  - **Do not set `manual.employerNps`**: `salaryOverrides` in `src/core/orchestrator.ts:491` refuses it. Employer NPS lives only on the certificate.

- [ ] **Step 1: Write the failing tests**

Use `COMPLETE_ANSWERS` from `test/fixtures/answers.ts`. In `answers.test.ts`:

```ts
const inputs = buildManualInputs({
  ...COMPLETE_ANSWERS, tds: 5_000_000, employerTan: 'DELH12345A',
  professionalTax: 200_000, basicSalary: 6_000_000, entertainmentAllowance: 100_000,
  employerNps: 1_000_000, basicPlusDa: 6_000_000, natureOfEmployment: 'CGOV',
  hraReceived: 'yes', hraActual: 2_400_000, hraRent: 2_400_000, hraPlace: '2',
});
expect(inputs.manualCertificate).toMatchObject({
  employerTan: 'DELH12345A', tds: 5_000_000, professionalTax: 200_000,
  basicSalary: 6_000_000, entertainmentAllowance: 100_000, employerNps: 1_000_000,
});
expect(inputs.hra).toEqual({ placeOfwork: '2', actualHra: 2_400_000, rentPaid: 2_400_000, basic: 6_000_000, da: 0 });
expect(inputs.manual?.employerNpsGovernment).toBe(true);
expect(inputs.manual?.employerNps).toBeUndefined();
expect(inputs.manualCertificate?.section10Items).toContainEqual({ code: '10(13A)', amount: expect.any(Number) });
```

Also compile the same claim with `CGOV` and `OTH` in the **old** regime, with an NPS claim above both caps: the government deduction is 14% of basic+DA, the private one 10%; no “employer category is unknown” warning for the government case.

Compile the HRA case and assert the old-regime salary income falls by the least-of-three exemption, the certificate’s `exemptTotal` includes it, and the `10(13A)` item is present. A person cannot enter HRA twice: the `exemptions` label says “other than HRA”.

Add the field-destination test: every salary field id maps to a certificate field, the HRA fragment, or a manual income key; an unmapped field fails. This is the spec §5.7 check.

The salary section test asserts the fields exist, `hraActual` is hidden until the gate is yes, and the exemptions label contains “other than HRA”.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/section/salary.test.tsx test/ui/session/answers.test.ts`
Expected: FAIL — fields and mappings are missing.

- [ ] **Step 3: Implement**

Add the copy keys and salary fields. Add the hidden `section10Items` answer key (not rendered). Add the HRA block gated by `hraReceived`. Relabel `exemptions` to “Section 10 exemptions other than HRA (include the retirement part; the next answer splits it out)”. In `answers.ts`, compute HRA with `normalizeHra`, set `exemptTotal = otherExemptions + hraExempt`, `exemptAllowances = exemptTotal - exemptRetirement`, merge the seeded `section10Items` with the computed `10(13A)` (the computed item wins when the gate is yes), and set `inputs.hra`. Set `manual.basicPlusDa` and `manual.employerNpsGovernment`; never `manual.employerNps`. Run `npm run copy:types`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/section/salary.test.tsx test/ui/session/answers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/salary.en.json data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/session/answers.ts test/ui/scenes/section/salary.test.tsx test/ui/session/answers.test.ts
git commit -m "feat(salary): add TDS, HRA, professional tax and employer NPS to the manual certificate"
```

### Task 3: Employer TDS and TAN guard

**Files:**
- Modify: `data/ui/sections/salary.en.json` (`tds` required, `employerTan` positive-dependent)
- Modify: `src/ui/session/answers.ts` (reject positive TDS without TAN; keep zero)
- Modify: `src/sections/salary/index.ts` (zero TDS: no row, no TAN warning)
- Test: `test/ui/scenes/section/index.test.tsx`
- Test: `test/ui/session/answers.test.ts`
- Test: `test/sections/salary/index.test.ts`
- Test: `test/ui/scenes/runner.test.tsx` (`COMPLETE` gains `tds: 0`)

**Interfaces:**
- Produces: `buildManualInputs` throws `"Employer TAN is needed when tax was deducted."` for a positive; zero TDS with no TAN keeps `tds: 0`, writes no row and no warning; a blank TDS blocks. The runner’s complete fixture gains the zero answer so the section walk can continue.

- [ ] **Step 1: Write the failing tests**

```tsx
it('blocks a positive employer tax with no TAN', () => {
  render(<Section spec={loadSection('salary')} values={{ employerName:'A', grossSalary: 100, tds: 100 }} onChange={vi.fn()} onNext={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  expect(screen.getByText(/employer TAN is needed/i)).toBeTruthy();
});
```

```ts
it('writes no TDS row and no TAN warning when the employer deducted zero', async () => {
  const inputs = buildManualInputs({ ...COMPLETE_ANSWERS, tds: 0, employerTan: undefined });
  expect(inputs.manualCertificate?.tds).toBe(0);
  const result = await compilePipeline(inputs, ALL_PLUGINS);
  expect(result.warnings.join(' ')).not.toMatch(/TDS unavailable|TAN missing/i);
  expect(() => buildManualInputs({ ...COMPLETE_ANSWERS, tds: 100, employerTan: undefined })).toThrow(/TAN/);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/section/index.test.tsx test/ui/session/answers.test.ts`
Expected: FAIL — the screen continues; the converter keeps zero TDS.

- [ ] **Step 3: Implement**

Set `tds` required and `employerTan` `requiredWhenPositive: 'tds'`. In `answers.ts`, throw for positive TDS without TAN; keep `tds: 0` on the certificate. In the salary plugin, return before the TAN check when `tds === 0`; the undefined-TDS warning stays for a papers certificate without Part A.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/section/index.test.tsx test/ui/session/answers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/salary.en.json src/ui/session/answers.ts src/sections/salary/index.ts test/ui/scenes/section/index.test.tsx test/ui/session/answers.test.ts test/sections/salary/index.test.ts test/ui/scenes/runner.test.tsx
git commit -m "fix(salary): block positive employer TDS without a TAN"
```

### Task 4: Refund bank Must fix

**Files:**
- Modify: `src/ui/session/journey.ts` (`fixClassification`)
- Modify: `data/ui/copy.en.json` (`fix.refundBank`)
- Modify: `src/ui/scenes/fixThese/contract.ts` (`onOpenDetails`)
- Modify: `src/ui/scenes/fixThese/index.tsx` (link)
- Modify: `src/ui/scenes/_runner.tsx` (pass `onOpenDetails`)
- Test: `test/ui/session/journey.test.ts`
- Test: `test/ui/scenes/fixThese/index.test.tsx`

**Interfaces:**
- Produces: `fixClassification` adds `"Add the bank account that should receive the refund."` when refund > 0 and `BankAccountDtls.AddtnlBankDetails` is empty; `FixTheseProps.onOpenDetails?: () => void`; the runner passes `() => openSection('details')`.

- [ ] **Step 1: Write the failing test**

Build a result fixture in the test with a refund and no bank; assert the sentence. In `fixThese`, assert the sentence renders with a working “Your details” link.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/journey.test.ts test/ui/scenes/fixThese/index.test.tsx`
Expected: FAIL — no bank item.

- [ ] **Step 3: Implement**

Read the form’s refund and bank list; append `copy('fix.refundBank')` when both conditions hold. Add the prop and link. Run `npm run copy:types`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/journey.test.ts test/ui/scenes/fixThese/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/journey.ts data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/scenes/fixThese/contract.ts src/ui/scenes/fixThese/index.tsx src/ui/scenes/_runner.tsx test/ui/session/journey.test.ts test/ui/scenes/fixThese/index.test.tsx
git commit -m "fix(fix): block a refund return with no bank account"
```

### Task 5: Quiet the hand-typed certificate warning

**Files:**
- Modify: `src/core/orchestrator.ts` (printed-standard-deduction warning)
- Test: `test/core/manualCertificate.test.ts`

**Interfaces:**
- Produces: no “Form 16 prints a standard deduction of…” warning for a manual certificate with no raw Form 16; the result is unchanged.

- [ ] **Step 1: Write the failing test**

```ts
it('does not warn about a printed standard deduction on a hand-typed certificate', async () => {
  const result = await compileSample({ form16: undefined, manualCertificate: form16Summary() });
  expect(result.warnings.join(' ')).not.toMatch(/Form 16 prints a standard deduction/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run test/core/manualCertificate.test.ts`
Expected: FAIL — the warning is present.

- [ ] **Step 3: Implement**

Skip that one warning when `inputs.manualCertificate` is defined and `inputs.form16` is undefined. Keep every other warning and the arithmetic.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run test/core/manualCertificate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/orchestrator.ts test/core/manualCertificate.test.ts
git commit -m "fix(core): skip the printed-standard-deduction warning for a hand-typed certificate"
```

---

## Part 2 — Repeatable rows

### Task 6: Widen the manual certificate list

**Files:**
- Modify: `src/core/orchestrator.ts` (`PipelineInputs.manualCertificate`, guard, summaries, `certificateSource`, `keepLastPerSource`)
- Modify: `src/ui/session/answers.ts` (return one or many)
- Test: `test/core/manualCertificate.test.ts`
- Test: `test/ui/session/answers.test.ts`

**Interfaces:**
- Produces: `manualCertificate?: Form16Summary | Form16Summary[]`; two manual certificates produce the summed salary TDS (7,000,000 paise in the test); `form16` plus a manual certificate is still refused.

- [ ] **Step 1: Write the failing test**

```ts
it('accepts several hand-typed certificates as one manual source', async () => {
  const result = await compileSample({ form16: undefined, manualCertificate: [form16Summary(), form16Summary({ employerName: 'Beta', employerTan: 'MUMB12345B', tds: 2_000_000 })] });
  expect(result.forms.old.paid?.tds).toBe(7_000_000);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/core/manualCertificate.test.ts test/ui/session/answers.test.ts`
Expected: FAIL — the type is singular.

- [ ] **Step 3: Implement**

Normalize the input to an array at the top; update the guard, `certificateSource` and `keepLastPerSource`. The row converter is Task 7; this task only widens the input.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/core/manualCertificate.test.ts test/ui/session/answers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/orchestrator.ts src/ui/session/answers.ts test/core/manualCertificate.test.ts test/ui/session/answers.test.ts
git commit -m "feat(core): accept a list of hand-typed certificates"
```

### Task 7: Employer rows

**Files:**
- Modify: `data/ui/sections/salary.en.json` (`salaryRows` rows; return-level HRA/basic outside)
- Modify: `src/ui/session/sections.ts` (`ROW_KEYS.salaryRows`)
- Modify: `src/ui/session/answers.ts` (`SalaryRowAnswer`, `salaryRowsFromFlat`, converter)
- Modify: `src/ui/session/journey.ts` (`withoutPausedSections`, `removeSectionAnswers`)
- Modify: `src/ui/scenes/_runner.tsx` (pass legacy-mapped values; update browser selectors in the spec)
- Modify: `test/e2e-ui/journey.spec.ts` (`#section-0-employerName`, `#section-0-grossSalary`, `#section-0-employerAddress`, `#section-0-employerCity`, `#section-0-employerState`, `#section-0-natureOfEmployment`)
- Test: `test/ui/session/answers.test.ts`
- Test: `test/ui/scenes/section/salary.test.tsx`
- Test: `test/ui/session/journey.test.ts`

**Interfaces:**
- Produces: `SalaryRowAnswer`; `ManualAnswers.salaryRows?: SalaryRowAnswer[]`; `salaryRowsFromFlat(answers)`; `buildManualInputs` uses `salaryRows` when present, else the flat keys as one row; removal clears both. The HRA exemption and `10(13A)` go on the first certificate only.

- [ ] **Step 1: Write the failing tests**

Two rows produce two certificates and two schedule rows; a flat record produces one certificate and one row; the HRA total appears once, not on every certificate; removing the section clears `salaryRows` and the flat keys. Update the flat salary tests from Tasks 2–3 to the row ids (`section-0-employerName`, `section-0-tds`) so the same facts stay pinned. Update the existing “shows the employer type by name” salary test to a row with `natureOfEmployment`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/section/salary.test.tsx test/ui/session/journey.test.ts`
Expected: FAIL — `salaryRows` is unknown; the flat record builds one shape only.

- [ ] **Step 3: Implement**

Add the row shape/data and the legacy mapper. The return-level HRA/basic fields stay outside the row. The runner passes `salaryRowsFromFlat(session.answers)` to the Section when the new shape is absent. Update the browser selectors.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/section/salary.test.tsx test/ui/session/journey.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/salary.en.json src/ui/session/sections.ts src/ui/session/answers.ts src/ui/session/journey.ts src/ui/scenes/_runner.tsx test/ui/session/answers.test.ts test/ui/scenes/section/salary.test.tsx test/ui/session/journey.test.ts test/e2e-ui/journey.spec.ts
git commit -m "feat(salary): support several employers and keep flat records readable"
```

### Task 8: Bank rows

**Files:**
- Modify: `data/ui/sections/details.en.json` (replace the four bank fields with `bankRows`)
- Modify: `src/ui/session/sections.ts` (`ROW_KEYS.bankRows`)
- Modify: `src/ui/session/answers.ts` (`BankRowAnswer`, `bankRowsFromFlat`, converter)
- Modify: `src/ui/session/journey.ts` (clear both shapes)
- Modify: `src/ui/scenes/_runner.tsx` (pass the legacy-mapped values)
- Test: `test/ui/session/answers.test.ts`
- Test: `test/ui/scenes/section/details.test.tsx`
- Test: `test/ui/session/journey.test.ts`

**Interfaces:**
- Produces: `BankRowAnswer`; `bankRows?: BankRowAnswer[]`; the first row has `useForRefund: true`; a flat record maps to one row; removal clears both.

- [ ] **Step 1: Write the failing tests**

Two rows produce two `identity.banks`, only the first with `useForRefund`; a partial row blocks Continue; a flat record maps to one row; removal clears `bankRows` and the flat keys.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/section/details.test.tsx test/ui/session/journey.test.ts`
Expected: FAIL — `bankRows` is unknown.

- [ ] **Step 3: Implement**

Add the row keys/data, converter, legacy mapper and removal. Set `rowRequired: ['bankName', 'accountNumber', 'ifsc', 'accountType']` on the `bankRows` field, so an added row blocks until complete or removed.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/section/details.test.tsx test/ui/session/journey.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/details.en.json src/ui/session/sections.ts src/ui/session/answers.ts src/ui/session/journey.ts src/ui/scenes/_runner.tsx test/ui/session/answers.test.ts test/ui/scenes/section/details.test.tsx test/ui/session/journey.test.ts
git commit -m "feat(details): support several bank accounts and keep flat records readable"
```

### Task 9: Challan rows

**Files:**
- Modify: `data/ui/sections/paid.en.json` (`advanceRows`, `selfAssessmentRows`)
- Modify: `src/ui/session/sections.ts` (`ROW_KEYS.advanceRows`, `ROW_KEYS.selfAssessmentRows`)
- Modify: `src/ui/session/answers.ts` (`ChallanAnswer`, `challanRowsFromFlat`, `taxPayments` mapping)
- Modify: `src/ui/session/journey.ts` (clear both shapes)
- Modify: `src/ui/scenes/_runner.tsx` (pass the legacy-mapped values)
- Test: `test/ui/session/answers.test.ts`
- Test: `test/ui/scenes/section/paid.test.tsx`
- Test: `test/ui/session/journey.test.ts`

**Interfaces:**
- Produces: `ChallanAnswer { amount?; bsrCode?; serial?; date? }`; two entries produce two `taxPayments` rows and the summed total; a flat record maps to one row; a row with any value must have amount and date; a completely blank row is ignored; removal clears both.

- [ ] **Step 1: Write the failing tests**

Two entries produce two rows and the summed total; a partial row is an inline error; a flat record maps to one row; removal clears both.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/section/paid.test.tsx test/ui/session/journey.test.ts`
Expected: FAIL — the row fields do not exist.

- [ ] **Step 3: Implement**

Add the row keys/data, converter, legacy mapper and removal. Set `rowRequired: ['amount', 'bsrCode', 'serial', 'date']` on both challan fields: `buildManualInputs` needs all four, so the screen must not accept a partial challan that compile will refuse. An added row blocks until complete or removed.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/answers.test.ts test/ui/scenes/section/paid.test.tsx test/ui/session/journey.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/paid.en.json src/ui/session/sections.ts src/ui/session/answers.ts src/ui/session/journey.ts src/ui/scenes/_runner.tsx test/ui/session/answers.test.ts test/ui/scenes/section/paid.test.tsx test/ui/session/journey.test.ts
git commit -m "feat(paid): support several challans and keep flat records readable"
```

---

## Part 3 — Form 16 seed

### Task 10: Seed the Form 16 into the answers

**Files:**
- Create: `src/ui/session/seed.ts`
- Modify: `src/ui/session/store.ts` (`answerSources`, `AnswerSource`, `answerProposals`)
- Modify: `data/ui/copy.en.json`
- Test: `test/ui/session/seed.test.ts`

**Interfaces:**
- Produces:
  - `AnswerSource = 'manual' | 'form16' | 'prefill' | 'broker' | 'edited'`
  - `seedFromForm16(documents: DocumentSlots, answers: ManualAnswers): { answers; sources; proposals }`
  - Source keys are answer paths: `pan`, `salaryRows.0.tds`, `savings80C`.
  - The seed fills only empty fields; a field with an answer becomes a proposal `{ path, value, source }`.
  - It copies `deductionsOld` into the fields that have a home; a key with no field goes into `proposals`/warnings, never silently dropped.
  - It copies the summary’s `section10Items` into the hidden `section10Items` answer, so the certificate keeps the `10(13A)` line even though the HRA worksheet is empty. The HRA total goes on the first certificate only.
  - It checks the FY. If an answer PAN exists and differs, it refuses; otherwise it seeds the certificate PAN into the details and tags it `form16`.

- [ ] **Step 1: Write the failing tests**

Use `form16Summary()` and the real `Form16Slot` shape (`{ name, figures, summary }`). Assert salary/TDS/deductions/source, the FY refusal, the wrong-PAN refusal when an answer PAN exists, the PAN seed when empty, and the seeded `10(13A)` item. The two-certificate HRA duplication is Task 7’s test, not this one.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run test/ui/session/seed.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement the seed**

Map the first summary into one salary row and the savings fields; set the source map; leave the HRA gate empty (the certificate total and `section10Items` carry it). Do not overwrite an answer; return the proposal. Add the store fields.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run test/ui/session/seed.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/seed.ts src/ui/session/store.ts data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/session/seed.test.ts
git commit -m "feat(seed): fill the visible answers from a Form 16"
```

### Task 11: Seed on document read, show sources and proposals

**Files:**
- Modify: `src/ui/scenes/_runner.tsx` (seed after a document; no raw documents; source and proposal state)
- Modify: `src/ui/scenes/section/contract.ts` (`sources`, `proposals`, `onChange` path)
- Modify: `src/ui/scenes/section/index.tsx` (source tag, proposal control, path on change)
- Modify: `src/ui/scenes/documents/index.tsx` (receipt lists the seeded fields and conflicts)
- Test: `test/ui/scenes/runner.test.tsx`
- Test: `test/ui/scenes/section/index.test.tsx`

**Interfaces:**
- Consumes: Task 10.
- Produces: the runner calls `seedFromForm16` after a Form 16 is stored; `buildManualInputs(answers, undefined)`; the Section shows “From your Form 16” / “You changed this”; a conflicting value shows “From your Form 16: X” with “Use this”/“Keep mine”; `SectionProps.onChange(id, value, path?)`; the row edit sets `answerSources[path] = 'edited'`.

- [ ] **Step 1: Write the failing tests**

The runner passes no raw `form16` to the engine after seeding; an edited seeded row changes its source to `edited` (not just the PAN); a conflicting value shows a proposal and “Keep mine” leaves the answer; the receipt lists the seeded fields.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/runner.test.tsx test/ui/scenes/section/index.test.tsx`
Expected: FAIL — the runner passes `live.documents`; no source/proposal UI.

- [ ] **Step 3: Implement**

Call the seed in the document save path; save `answers`, `answerSources`, `answerProposals`; pass them to the Section. The `onChange` path for a row is `salaryRows.0.tds`; the runner uses it. In `compileAnswers`, call `buildManualInputs(answers, undefined)`. The receipt reads the seed result.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/runner.test.tsx test/ui/scenes/section/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/scenes/_runner.tsx src/ui/scenes/section/contract.ts src/ui/scenes/section/index.tsx src/ui/scenes/documents/index.tsx test/ui/scenes/runner.test.tsx test/ui/scenes/section/index.test.tsx
git commit -m "feat(seed): show seeded answers, conflicts and edits"
```

---

## Part 4 — Prefill seed

### Task 12: Seed the portal prefill

**Files:**
- Modify: `src/ui/session/seed.ts` (`seedFromPrefill`)
- Test: `test/ui/session/seed.test.ts`
- Fixture: `test/fixtures/prefill/sample_itr1.json`

**Interfaces:**
- Produces: `seedFromPrefill(documents, answers)` fills identity, banks, challan rows, savings fields, other income and dividend; a TDS row without a section code becomes a proposal; the interest keys kept separate fill SAV/IFD; a combined key fills one “other interest” row with a note.

- [ ] **Step 1: Write the failing test**

Use the real `PrefillSlot` shape (`{ name, raw, mapped, fragments, warnings }`). Assert PAN, bank rows, two challan rows, the TDS proposal, and the source tags.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run test/ui/session/seed.test.ts`
Expected: FAIL — `seedFromPrefill` does not exist.

- [ ] **Step 3: Implement**

Use `mapPrefill`. Map only fields that have an answer shape; keep the rest as proposals/warnings. Never overwrite an answer.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run test/ui/session/seed.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/seed.ts test/ui/session/seed.test.ts
git commit -m "feat(seed): fill the answers from the portal prefill"
```

---

## Part 5 — Broker seed

### Task 13: Broker share fields and seed

**Files:**
- Modify: `src/ui/session/answers.ts` (`ShareSaleAnswer`, converter)
- Modify: `src/ui/session/sections.ts` (`ROW_KEYS.shareSales`)
- Modify: `src/ui/session/securities.ts` (lookup by symbol and ISIN)
- Modify: `data/ui/sections/shares.en.json`
- Modify: `src/ui/session/seed.ts` (`seedFromBroker`)
- Test: `test/ui/session/seed.test.ts`
- Test: `test/ui/session/answers.test.ts`

**Interfaces:**
- Produces: `ShareSaleAnswer` gains `isin`, `segment`, `assetClass`, `taxes`, `stt`, `fmv31Jan2018`; the lookup accepts name, symbol or ISIN; the seed fills the rows and the share fact. A manual row with `taxes` but no `stt` must not silently deduct the taxes.

- [ ] **Step 1: Write the failing tests**

A broker row with ISIN, segment, STT, taxes and FMV compiles to the same capital-gains lines as the broker path; a symbol lookup finds the security; an OTHER row keeps its segment; a row with taxes and no STT is loud, not silently different.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/seed.test.ts test/ui/session/answers.test.ts`
Expected: FAIL — the fields are missing.

- [ ] **Step 3: Implement**

Add the fields to the row/data/keys; use them in the converter when present; add the symbol/ISIN lookup; seed the broker rows. A row that cannot be represented stays a proposal.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/seed.test.ts test/ui/session/answers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/answers.ts src/ui/session/sections.ts src/ui/session/securities.ts data/ui/sections/shares.en.json src/ui/session/seed.ts test/ui/session/seed.test.ts test/ui/session/answers.test.ts
git commit -m "feat(seed): carry the broker share fields into the manual rows"
```

---

## Part 6 — Facts

### Task 14: Natural facts cards, order, house, stops and Change

**Files:**
- Modify: `data/ui/facts.en.json`
- Modify: `data/ui/copy.en.json`
- Modify: `src/ui/scenes/facts/index.tsx`
- Modify: `src/ui/scenes/facts/contract.ts` (if needed)
- Modify: `test/e2e-ui/visual.spec.ts` (`pastFacts` uses the new controls)
- Modify: `test/e2e-ui/journey.spec.ts` (`answerFacts` uses the new controls)
- Test: `test/ui/scenes/facts/index.test.tsx`

**Interfaces:**
- Produces: questions render in data order; a card settles into a natural sentence with a “Change” control; the house question uses rent/home-loan wording; the stops are behind one question with “None of these”.

- [ ] **Step 1: Write the failing tests**

Assert the order `business, house, shares, carriedLoss`; the house label matches `/rent out|home loan/i`; after business yes the card text is “You have business or professional income.”, has no “We will open Business.”, and has a “Change” control; the stops are hidden until “Some of these”.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/facts/index.test.tsx`
Expected: FAIL — the order and copy are old.

- [ ] **Step 3: Implement**

Render one `QUESTIONS.map` in data order; add the natural summary copy, the Change control, the house wording and the stop disclosure. Keep `stops[]` and the stop page. Run `npm run copy:types`. Update both browser helpers (`visual.spec.ts` `pastFacts` and `journey.spec.ts` `answerFacts`) to the new controls.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/facts/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/facts.en.json data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/scenes/facts/index.tsx src/ui/scenes/facts/contract.ts test/ui/scenes/facts/index.test.tsx test/e2e-ui/visual.spec.ts test/e2e-ui/journey.spec.ts
git commit -m "feat(facts): ask in the person's words, in the right order"
```

### Task 15: Likely form and field filtering

**Files:**
- Create: `src/ui/session/form.ts` (`likelyForm`)
- Modify: `src/ui/scenes/section/contract.ts` (`form`)
- Modify: `src/ui/scenes/section/index.tsx` (`appliesTo` filter for top-level and nested fields)
- Modify: `data/ui/sections/salary.en.json` (`appliesTo` on employer address and nature)
- Modify: `src/ui/scenes/_runner.tsx` (pass the likely form)
- Modify: `test/e2e-ui/journey.spec.ts` (the ITR-1 salary fill stops filling the hidden address/nature)
- Test: `test/ui/session/form.test.ts`
- Test: `test/ui/scenes/section/index.test.tsx`

**Interfaces:**
- Produces: `likelyForm(facts: FilingFacts, documents: DocumentSlots): FormKey | null`; `appliesTo` excludes a field from render, required and format checks, including nested row fields; `null` keeps it.

- [ ] **Step 1: Write the failing tests**

Facts with no business/house/shares/loss return `'ITR-1'`; a broker document returns `'ITR-2'`; a prefill that disqualifies ITR-1 returns a later form; a Form 16 with capital gains returns ITR-2; the declaration date is hidden for ITR-1; the employer address/nature stay visible for ITR-2/null; a hidden required row field does not block.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/form.test.ts test/ui/scenes/section/index.test.tsx`
Expected: FAIL — the helper does not exist; the date is shown.

- [ ] **Step 3: Implement**

Use the orchestrator/`selectForm` rules as the reference; include the documents; filter top-level and nested fields; keep the compile authoritative. Update the journey spec so the ITR-1 salary fill no longer targets the hidden employer address/nature.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/form.test.ts test/ui/scenes/section/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/form.ts src/ui/scenes/section/contract.ts src/ui/scenes/section/index.tsx data/ui/sections/salary.en.json src/ui/scenes/_runner.tsx test/ui/session/form.test.ts test/ui/scenes/section/index.test.tsx test/e2e-ui/journey.spec.ts
git commit -m "feat(sections): hide fields the likely form does not need"
```

---

## Part 7 — Savings

### Task 16: Savings groups and 80DDB

**Files:**
- Modify: `data/ui/sections/savings.en.json`
- Modify: `data/ui/copy.en.json`
- Modify: `src/ui/session/answers.ts` (gates, 80DDB fields, `manual.deductionsOld['80ddb']` and `DeductionsFrag.section80DDB`)
- Test: `test/ui/scenes/section/savings-details.test.tsx`
- Test: `test/ui/session/answers.test.ts`

**Interfaces:**
- Produces: seven gates; the investments gate owns `nps` (80CCD(1)); 80DDB fields `savings80DdbUserType`, `savings80DdbDisease`, `savings80DdbAmount`; both the aggregate `manual.deductionsOld['80ddb']` and the detail `section80DDB` are set; “Nothing here applies” is a valid path.

- [ ] **Step 1: Write the failing tests**

Only the chosen group shows; 80DDB fields map to the aggregate and detail; the old-regime tax falls by the 80DDB amount; “Nothing here applies” continues; the existing caps stay green.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/section/savings-details.test.tsx test/ui/session/answers.test.ts`
Expected: FAIL — the gates/fields are missing.

- [ ] **Step 3: Implement**

Add the gates and `visibleWhen`; add the 80DDB fields with the 14 disease labels (`a`–`n`) and map both the aggregate and detail. Run `npm run copy:types`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/section/savings-details.test.tsx test/ui/session/answers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/savings.en.json data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/session/answers.ts test/ui/scenes/section/savings-details.test.tsx test/ui/session/answers.test.ts
git commit -m "feat(savings): ask which deductions apply and add 80DDB"
```

---

## Part 8 — Other income

### Task 17: Other-income kinds

**Files:**
- Modify: `data/ui/sections/other.en.json` (`otherRows`)
- Modify: `data/ui/copy.en.json`
- Modify: `src/ui/session/answers.ts` (kinds to SAV/IFD/DIV/FAP/TAX/OTH; scalars)
- Test: `test/ui/scenes/section/other.test.tsx`
- Test: `test/ui/session/answers.test.ts`

**Interfaces:**
- Produces: `OtherIncomeRowAnswer { kind: 'savings' | 'fd' | 'dividend' | 'familyPension' | 'taxRefund' | 'other'; amount? }`; no winnings kind; the scalar and rows come from the same answers; the old two boxes map to one row.

- [ ] **Step 1: Write the failing tests**

Two kinds produce two rows with the right natures and scalars; a winnings figure still reaches the facts stop; the old two boxes map to one row.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/section/other.test.tsx test/ui/session/answers.test.ts`
Expected: FAIL — the row shape does not exist.

- [ ] **Step 3: Implement**

Add the row keys/data; map each kind; keep the legacy mapper. Run `npm run copy:types`. Do not add a winnings option.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/section/other.test.tsx test/ui/session/answers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add data/ui/sections/other.en.json data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/session/answers.ts test/ui/scenes/section/other.test.tsx test/ui/session/answers.test.ts
git commit -m "feat(other): ask for the kinds of other income the form has"
```

---

## Part 9 — Shell and wide form

### Task 18: Ledger panel

**Files:**
- Create: `src/ui/components/LedgerPanel/index.tsx`
- Modify: `src/ui/scenes/_runner.tsx` (render the panel; stop rendering the horizontal rail on desktop)
- Modify: `data/ui/copy.en.json` (`shell.position`)
- Modify: `src/ui/theme/app.css`
- Modify: `test/ui/theme/app-css.test.ts` (add the panel file to the class check)
- Modify: `test/e2e-ui/visual.spec.ts` (start-screen interactions; its stored image waits for founder approval)
- Test: `test/ui/components/LedgerPanel.test.tsx`
- Test: `test/ui/scenes/runner.test.tsx` (the 8-point selector updates to `.ledger-panel__point`)
- Keep: `src/ui/components/JourneyLine/index.tsx` and `test/ui/components/JourneyLine.test.tsx` — the chrome test and the stylesheet check still use them.

**Interfaces:**
- Produces: `<LedgerPanel points chapters readiness current onSelect onLocked />`; 8 points, chapter captions, ticks, current marker, sections under the current point, readiness text `done of open`, and a text equivalent “Chapter x of 4, step y of 8” for screen readers. The mobile step sheet stays.

- [ ] **Step 1: Write the failing test**

Build the fixture with `journeyPlan(emptySession(), 'start', null)`; render with `current="income"`; assert 8 `.ledger-panel__point`, “2 of 4 ready”, “Your salary”, one current marker, a done tick, a locked explanation, a selectable visited point, and the text equivalent.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run test/ui/components/LedgerPanel.test.tsx`
Expected: FAIL — the component does not exist.

- [ ] **Step 3: Implement**

Use the `journeyPlan` shapes. Desktop: 17rem panel with the ring, chapters, points and the current point’s sections. Mobile: keep the step sheet. Remove the horizontal rail from the runner; keep `JourneyLine` for its legacy test. Add `shell.position` (“Chapter {chapter} of 4, step {step} of 8”) as the panel’s aria-label; run `npm run copy:types`. Add the panel to the stylesheet class check.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run test/ui/components/LedgerPanel.test.tsx test/ui/scenes/runner.test.tsx test/ui/components/chrome.test.tsx test/ui/theme/app-css.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/components/LedgerPanel src/ui/scenes/_runner.tsx data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css test/ui/components/LedgerPanel.test.tsx test/ui/scenes/runner.test.tsx test/ui/theme/app-css.test.ts test/e2e-ui/visual.spec.ts
git commit -m "feat(shell): add the persistent ledger panel"
```

### Task 19: Wide form and section groups

**Files:**
- Modify: `src/ui/theme/app.css` (grid, two-column fields, group headings)
- Modify: `src/ui/scenes/section/index.tsx` (field grid classes)
- Modify: `data/ui/sections/{salary,house,shares,paid}.en.json` (group keys)
- Modify: `data/ui/copy.en.json` (group headings)
- Modify: `test/e2e-ui/visual.spec.ts` (the grid and mobile checks)
- Test: `test/ui/theme/app-css.test.ts`
- Test: `test/e2e-ui/journey.spec.ts` (1440/1024/390 checks)

**Interfaces:**
- Produces: money/number/date/choice half width, text/rows full width; group headings for the long sections; no horizontal clip at 1024 or 390.

- [ ] **Step 1: Write the failing test**

Add a `'the wide form uses the laptop width'` test at 1440 (`> 700px`), a 1024 no-clip check, and a 390 single-column check. The class-coverage test includes every new class.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/theme/app-css.test.ts`; `npx playwright test test/e2e-ui/journey.spec.ts -g "wide"`
Expected: FAIL — the form is 46rem and the grid is missing.

- [ ] **Step 3: Implement**

Set the main width, the field grid, `data-kind` spans and the group headings. Run `npm run copy:types`. Update the visual spec’s grid/mobile checks; do not recapture the stored images yet.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/theme/app-css.test.ts`; `npx playwright test test/e2e-ui/journey.spec.ts -g "wide"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/theme/app.css src/ui/scenes/section/index.tsx data/ui/sections data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/theme/app-css.test.ts test/e2e-ui/journey.spec.ts test/e2e-ui/visual.spec.ts
git commit -m "feat(shell): use the width and group the long forms"
```

### Task 20: Answer summaries and the review input list

**Files:**
- Create: `src/ui/session/summaries.ts` (`sectionSummary`)
- Modify: `src/ui/session/journey.ts` (`JourneySection.summary?`)
- Modify: `src/ui/components/SectionMap/index.tsx` (summary)
- Modify: `src/ui/scenes/_runner.tsx` (pass summaries; review input list)
- Modify: `src/ui/scenes/review/contract.ts` and `src/ui/scenes/review/index.tsx` (input list with source and edit link)
- Modify: `data/ui/copy.en.json`
- Test: `test/ui/session/summaries.test.ts`
- Test: `test/ui/components/SectionMap.test.tsx`
- Test: `test/ui/scenes/review/index.test.tsx`

**Interfaces:**
- Produces: `sectionSummary(session, id): string | undefined`; `JourneySection.summary?`; `ReviewProps.summaries?: Array<{ id; label; source; onEdit }>`; the review shows the person’s answers with the source and an edit link before the computed ledger.

- [ ] **Step 1: Write the failing tests**

A salary card shows “Acme Systems · ₹12,00,000”; the review lists the answer with “From your Form 16” and “Change”; the edit link calls `onEdit`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/session/summaries.test.ts test/ui/components/SectionMap.test.tsx test/ui/scenes/review/index.test.tsx`
Expected: FAIL — no summary or input list.

- [ ] **Step 3: Implement**

Build the summaries from the answers; add the `summary` to the section view; render the input list in the review with source and edit. Run `npm run copy:types`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/session/summaries.test.ts test/ui/components/SectionMap.test.tsx test/ui/scenes/review/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/summaries.ts src/ui/session/journey.ts src/ui/components/SectionMap/index.tsx src/ui/scenes/_runner.tsx src/ui/scenes/review/contract.ts src/ui/scenes/review/index.tsx data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/session/summaries.test.ts test/ui/components/SectionMap.test.tsx test/ui/scenes/review/index.test.tsx
git commit -m "feat(shell): show answer summaries and the review input list"
```

### Task 21: Plain fix and file messages

**Files:**
- Create: `src/ui/session/messages.ts` (`humanMessage`)
- Modify: `src/ui/scenes/fixThese/index.tsx` and `downloadGuide/index.tsx`
- Test: `test/ui/session/messages.test.ts`
- Test: `test/ui/scenes/fixThese/index.test.tsx`

**Interfaces:**
- Produces: `humanMessage(path: string): string`; known engine paths become sentences with no path; an unknown path keeps its original text in a disclosure.

- [ ] **Step 1: Write the failing test**

`humanMessage('employers[0]…')` returns a sentence without `employers[`; an unknown path returns the original text and the “could not place” sentence.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run test/ui/session/messages.test.ts test/ui/scenes/fixThese/index.test.tsx`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement**

Add the mapping table and the fallback; use it in Fix and File.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run test/ui/session/messages.test.ts test/ui/scenes/fixThese/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/session/messages.ts src/ui/scenes/fixThese/index.tsx src/ui/scenes/downloadGuide/index.tsx test/ui/session/messages.test.ts test/ui/scenes/fixThese/index.test.tsx
git commit -m "feat(shell): show plain fix messages"
```

### Task 22: Quiet required mark and the estimate strip

**Files:**
- Modify: `src/ui/scenes/section/index.tsx` (mark with accessible name)
- Modify: `src/ui/scenes/_runner.tsx` (estimate strip only with a result)
- Modify: `src/ui/theme/app.css`
- Test: `test/ui/scenes/section/index.test.tsx`
- Test: `test/ui/scenes/runner.test.tsx` (the “estimate appears after” case)

**Interfaces:**
- Produces: a quiet required mark whose accessible name is “Required”; optional fields keep `aria-required` false; the estimate strip is absent on screens without a result; the existing “estimate appears after” case is updated to the new rule, not deleted.

- [ ] **Step 1: Write the failing tests**

The required field’s accessible name contains “Required”; an optional field has `aria-required` false; the details screen has no estimate strip; a result screen does.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/section/index.test.tsx test/ui/scenes/runner.test.tsx`
Expected: FAIL — the words are visible; the strip is on every screen.

- [ ] **Step 3: Implement**

Replace the visible word with the mark and the accessible name; hide the strip without a result. Update the runner test to the same fact.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/section/index.test.tsx test/ui/scenes/runner.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/scenes/section/index.tsx src/ui/scenes/_runner.tsx src/ui/theme/app.css test/ui/scenes/section/index.test.tsx test/ui/scenes/runner.test.tsx
git commit -m "feat(shell): quiet the required mark and the estimate strip"
```

---

## Final checks

- [ ] `npx vitest run` — all tests pass.
- [ ] `npx tsc --noEmit` — clean.
- [ ] `npx playwright test test/e2e-ui/journey.spec.ts` — the full manual return and the wide/laptop/phone checks pass.
- [ ] The two-employer, two-bank, two-challan, refund-no-bank, flat-record and seeded-edit cases pass in their unit and scene tests.
- [ ] The founder looks at the new screens; then recapture `test/e2e-ui/visual.spec.ts` baselines and run the full Playwright suite.
- [ ] Inspect the diff for an engine tax-math, schema, oracle, golden or landing-page change; there must be none.
- [ ] Inspect the diff for a weakened test assertion; there must be none.
- [ ] Confirm `src/ui/session/copy.types.ts` matches the copy deck (`npm run copy:types` is clean).
