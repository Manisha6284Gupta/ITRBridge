# ITRBridge — manual return, interview and shell design (2026-11-22)

Status: **proposed for founder review.** An independent reviewer read the first draft on 2026-11-22;
its blocking findings are addressed in this revision. This spec amends the guided journey design
(`Docs/superpowers/specs/2026-11-08-itrbridge-guided-journey-design.md`) and the UI design
(`Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md`). It is subordinate to `AGENTS.md`, the
master blueprint and the architecture. The red-lines are unchanged.

**Hard rules kept.** Money stays integer paise. The engine's tax calculation, schemas, oracle,
goldens, refusal rules and the landing page are not changed. The core input list is widened to accept
a list of manual certificates, and one printed-certificate warning is skipped for a hand-typed
certificate; no tax value changes. The manual path and the papers path converge on one visible answer
set, but the tax calculation stays the engine's. No test assertion is weakened. No new dependency. A
stop still ends the filing and never produces a partial file.

---

## 1. Why this change

The app reads papers well and then asks the person to type the same data. Its manual screens mirror
the income-tax form instead of the person's situation. That produces three kinds of failure.

### 1.1 A wrong return is possible today

The manual salary screen has no employer TAN and no tax deducted. The manual certificate is built
without them. The salary plugin skips its TDS row and adds a warning. The warning is a **Please
check** item, so after ticking it the person can download a return that says no salary tax was paid.
For a ₹12,00,000 salary that can overstate the tax due by the whole TDS amount.

The same screen asks for Basic plus DA, but today it is only read when the person claims personal NPS
80CCD(1). Employer NPS 80CCD(2) is never asked, and the government 14% cap has no input. It asks for
one "Exemptions under section 10" total, so HRA cannot be worked out. Professional tax is not asked
at all. These are not layout problems; they are missing inputs and a dead field.

### 1.2 The questions mirror the form, not the person

- "Business — Yes. We will open Business." repeats the field and talks about our screens.
- "How many houses or flats do you own?" asks ownership. A self-occupied home with no loan adds a
  House step with nothing to report.
- Savings shows twenty deduction fields at once. Other income is two boxes for interest, pension,
  winnings and everything else.
- The facts screen renders yes/no questions first, then counts, so the house question is asked last
  even though it is second in the data.

### 1.3 The person retypes what the app already read

Form 16, portal prefill and broker files fill `PipelineInputs`. The visible fields read
`session.answers` only. The "From your papers" line is a label, not data. The person reads the
certificate, then types it.

---

## 2. Goals

1. The manual path produces a correct return: employer TAN and TDS, professional tax, HRA, employer
   NPS, and a refund bank when one is due.
2. Papers seed the visible answers. The person corrects, never retypes.
3. Questions are about the person's situation, in a natural order, with natural answers.
4. The app asks only what the return needs, and only what the facts call for.
5. The screen uses the whole width, with a persistent list of what is done and pending.
6. Every engine message shown to the person is a sentence with a link to the thing to change.

**Plan shape.** This is one product design and one implementation plan. The plan carries these
ordered parts: money correctness; repeatable employers, banks and challans; Form 16 seed; prefill
seed; broker seed; facts and house; savings; other income; shell and wide form. Each task lands green
on its own and leaves the manual path at least as correct as before.

## 3. Non-goals

- No change to tax law, rates, slabs, rebate, interest, the 234-I rule or any calculation.
- No change to `data/cbdt/` schemas or `test/golden/`.
- No change to the landing page.
- No e-filing, portal login, upload or credential storage.
- No new forms (ITR-5 and later), no business books, no capital-gains contract notes.
- No Aadhaar question in this pass. The schema has it optional; the portal can ask. Add it when the
  founder wants it.
- No multi-year returns.
- No automatic acceptance of a paper value. Every seeded value is shown and editable.

---

## 4. One answer set

Today there are two paths:

- Papers: `form16` / `prefill` / `broker` go to the engine.
- Manual: `ManualAnswers` go to the engine through `manualCertificate`, `manualIdentity`, `tdsTcs`,
  `taxPayments`, `deductionsDetail`, `otherSources`, `houseProperty`, `hra` and `manual`.

The two paths cannot both supply salary: the orchestrator refuses `form16` and `manualCertificate`
together because that would double count.

**The new rule.** A paper seeds the visible answers, and the visible answers are the only source the
engine receives. The raw document slots stay for provenance, the receipt and the source tags. Once a
paper has been read:

1. The parser output is mapped into the answer fields (salary card, details, bank rows, TDS rows,
   share rows, deductions, tax paid).
2. The person sees the values with a source tag ("From your Form 16", "From the portal file").
3. An edit updates the answer. The source tag changes to "You changed this".
4. Compile uses the answers, not the raw document again. No double count.
5. Values the parser could not map stay absent and are asked for, with a loud reason.

This requires the manual certificate to carry everything the Form 16 path carries: employer TAN,
TDS, professional tax, employer NPS, HRA, section-10 items, basic salary, entertainment allowance,
address, nature. The model already has these fields; the manual screen and converter do not use them
yet. The work is to use them.

The rule is explicit in the code: `buildManualInputs` is called without `documents`, and `runFiling`
receives no raw document slots once the person is on the manual answer set. The receipt reads the
document slots directly; it does not feed compile.

---

## 5. Slice 1 — money correctness

This slice lands before any visual work. It changes no tax math.

### 5.1 Salary card fields

Each employer card asks:

| Field | Required | Notes |
|---|---|---|
| Employer name | yes | as printed |
| Employer TAN | when tax deducted > 0 | ten characters; on Form 16 Part A |
| Gross salary | yes | Part B 1(d) |
| Tax deducted by this employer | yes, including 0 | Part A total; blank is not zero |
| Salary 17(1) | no | Part B 1(a) |
| Basic salary | when entertainment allowance > 0 | Part B; the s.16(ii) 20% limb |
| Perquisites 17(2) | no | Part B 1(b) |
| Profit in lieu 17(3) | no | Part B 1(c) |
| HRA received | when HRA applies | Part B 2(a), if the person has it |
| Rent paid | when HRA applies | Form 12BB / rent receipts |
| Place of work | when HRA applies | metro or non-metro |
| HRA commission | no | fixed percentage only; Rule 2A warning |
| Section 10 exemptions other than HRA | no | LTA and the rest; include the retirement part, split below |
| Retirement part of exemptions | no | gratuity, commuted pension, leave encashment |
| Professional tax | no | old regime only; Part B 16(iii) |
| Entertainment allowance | no | old regime, government/PSU only; Part B 16(ii) |
| Employer NPS 80CCD(2) | no | Part B 10(f) |
| Basic plus DA | when NPS or HRA applies | the base for both |
| Employer address, city, state | required until slice 4 | slice 4 hides them for a likely ITR-1 |
| Nature of employment | required until slice 4 | slice 4 hides it for a likely ITR-1 |

The screen does not silently write zero for tax deducted. A blank tax field blocks Continue with
"Enter the tax deducted by this employer, even if it is zero." A positive tax with no TAN blocks with
"Enter the employer TAN from Form 16 Part A." A zero tax needs no TAN.

### 5.2 HRA worksheet

The salary card asks one gate question, "Did you receive HRA?", and shows the HRA fields only when
the answer is yes:

- Basic plus DA (already in the card)
- HRA received
- Rent paid
- Metro or non-metro
- Commission (optional, with the Rule 2A note)

The gate and the fields use one small contract addition, `visibleWhen`, the same shape as
`requiredWhen`. A field whose `visibleWhen` does not match is not rendered, not counted as missing,
and not format-checked. A group heading is hidden when every field under it is hidden.

There is one HRA worksheet for the whole return, not one per employer: the `HraFrag` model is one
fragment. Its exemption and `10(13A)` item go on the **first** employer certificate only. Do not add
the same HRA total to every certificate, or a two-employer return doubles the exemption.

The converter computes the exemption with the same `normalizeHra` function the engine uses. It
writes a `10(13A)` section-10 item, sets
`exemptTotal = otherExemptions + hraExempt`, keeps `exemptRetirement` from the retirement field,
sets `exemptAllowances = exemptTotal - exemptRetirement`, and passes `inputs.hra` for the schedule.
Metro maps to `placeOfwork: '1'`, non-metro to `'2'`. The combined basic plus DA is passed as
`basic` with `da: 0`; the schedule shows the combined figure as basic salary. The person never
computes the least-of-three themselves.

The existing `exemptions` field is relabelled "Section 10 exemptions other than HRA (include the
retirement part; the next answer splits it out)" so the HRA amount is not counted twice and the
retirement part still belongs to the total.

### 5.3 Professional tax and employer NPS

- Professional tax is a salary field, applied by the engine in the old regime only.
- Employer NPS 80CCD(2) is a salary field, applied in both regimes and capped by the engine.
- The converter sets `employerNpsGovernment` true when the employer nature is CGOV or SGOV. Without
  it the engine applies the 10% old-regime cap and warns; with it, the 14% cap.
- Basic plus DA is the base for personal NPS 80CCD(1), employer NPS 80CCD(2) and HRA. The personal
  NPS field already lives in Savings and its `basicPlusDa` answer already feeds the engine; the
  salary card is the one place that base is asked. With several employers the converter sums the
  bases for the engine's scalar and keeps each employer's own amount in the card.
- Basic salary and entertainment allowance are separate salary fields. The engine uses basic salary
  for the s.16(ii) 20% limb and entertainment allowance only for government/PSU employers. Without
  the fields, a seeded Form 16 loses them.
- The dead-field check is part of the test: every salary field must reach the certificate, the HRA
  fragment, or the manual income. A field with no destination is removed.

### 5.4 Refund bank

- The bank block becomes a repeatable list (slice 2). In this slice, the single account stays but it
  is checked after compile.
- When the return has a refund greater than zero and no bank account, the fix screen adds a
  **Must fix**: "Add the bank account that should receive the refund." It links to Your details.
- When the return is payable, no bank is required.
- The first account is the refund account. The converter sets `useForRefund: true` on it and false on
  the rest.

### 5.5 The file cannot leave with an unanswered salary tax

- The salary section blocks on a blank tax field and on a positive tax with no TAN.
- When the person enters 0 and no TAN, the converter keeps `tds: 0`. The salary plugin writes no TDS
  row and adds no "TAN missing" warning for a zero. The UI stores the 0 answer.
- The engine's "TDS unavailable" warning remains for the papers path, where a Part-B-only certificate
  genuinely lacks Part A.
- A warning is no longer the only protection on the manual path.

### 5.6 Data and contract changes

- `data/ui/sections/salary.en.json`: add the fields above; split the HRA inputs; relabel
  `exemptions`.
- `src/ui/session/answers.ts`: build the certificate with `employerTan`, `tds`, `professionalTax`,
  `entertainmentAllowance`, `basicSalary`, `employerNps`, `section10Items` (including HRA),
  `exemptTotal`, `exemptAllowances`; build `inputs.hra`; set `employerNpsGovernment` from the nature;
  map `basicPlusDa`; reject a certificate with a positive TDS but no TAN before the engine sees it.
  The `10(13A)` item is the only section-10 item the manual path can code; the other exemption lines
  stay a total and keep the existing loud "detail rows cover X of Y" warning.
- The manual certificate sets `stdDedCalculated` to 0, which is honest for a hand-typed certificate.
  The orchestrator skips its "Form 16 prints a standard deduction of ₹0" warning when
  `manualCertificate` is used and no printed Form 16 is present; the engine applies its own standard
  deduction as it does today. No tax value changes.
- `ManualAnswers` and `ANSWER_KEYS` gain the HRA gate and the HRA fields. The gate is a stored
  answer so a resume remembers it; the converter uses it only to decide whether to build `inputs.hra`.
- `src/ui/scenes/section/index.tsx`: support `requiredWhenPositive` for the TAN and `visibleWhen` for
  a field or group. Both are optional rules on the field, parsed and tested, and work inside a row as
  well as at the top level.
- `requiredWhenPositive` is `{ field: keyof ManualAnswers }`. "Positive" means a money or number
  value greater than zero; a missing, zero or negative value does not make the field required.
- `src/ui/session/sections.ts`: parse `visibleWhen` and `requiredWhenPositive`; keep the existing
  loud load errors for an unknown or forward-pointing field.
- No engine tax-math change. The salary plugin already writes the row when the certificate carries
  TDS and TAN, and already uses the HRA fragment and professional tax. One writer condition changes:
  a zero TDS returns before the TAN requirement, so a zero needs no TAN and no warning.

### 5.7 Tests

- A manual certificate with TDS and TAN writes one salary TDS row and the credit lowers the tax due.
- A positive TDS without TAN is refused by the screen and by the converter.
- A zero TDS is accepted without TAN and writes no TDS row.
- HRA: basic 6,00,000 + DA 0, HRA 2,40,000, rent 2,40,000, non-metro → the engine's exemption and
  the `10(13A)` item agree; the old-regime tax reflects it.
- Professional tax and employer NPS change the old-regime tax in the expected direction and write
  their schedule lines. A government employer gets the 14% cap; a private employer gets 10%.
- Basic salary and entertainment allowance are written for a government employee and the s.16(ii)
  cap is applied.
- A manual certificate does not raise the printed-standard-deduction warning.
- A refund with no bank adds a Must fix; a payable return does not.
- Every salary field has a destination (a field-to-certificate test).

---

## 6. Slice 2 — repeatable employers and banks

### 6.1 Employers

- The salary screen becomes a list of employer cards. The first is open; "Add another employer" adds
  a card; each card can be removed.
- The manual answer shape becomes `salaryRows: SalaryRow[]`. The old flat salary keys stay readable
  as one row for records saved before this change.
- The converter builds an array and passes it as `manualCertificate: Form16Summary | Form16Summary[]`
  — the existing field widened, not a second field. The orchestrator appends every manual certificate
  to the summary list and labels the set `manual`.
- The same task updates the double-count guard, `certificateSource` and `keepLastPerSource` to the
  widened type. The existing singular tests keep their meaning: one certificate is a list of one.
- `form16` and a manual certificate remain mutually exclusive. The prefill slice makes the answers
  the only source, so this rule is not a conflict in practice.
- The salary plugin already loops `set.employers`; no calculation change.

### 6.2 Banks

- The four bank fields in Your details become `bankRows: BankRow[]`, with name, account number,
  IFSC and type.
- The first row is marked "Receives any refund." The converter maps the rows to `identity.banks`
  with `useForRefund` on the first.
- Old single bank fields stay readable as the first row.
- A row is written only when name, number, IFSC and type are all present. A partial row is a loud
  inline error, not a silent skip.

### 6.3 Tax-payment rows

- The Paid screen's single advance and self-assessment blocks become repeatable rows: kind, amount,
  BSR code, serial and date. The engine's `taxPayments` rows already carry these.
- The prefill can hold several challans; without rows, a seed would lose them or merge them under one
  identifier. Old single answers open as one row.

### 6.4 Saved records

- The store keeps reading the old flat salary and bank keys. A record with both the old and new shape
  uses the new shape.
- The section screen maps the old flat salary and bank keys into one card at read time, so an old
  record opens filled, not empty.
- `withoutPausedSections`/`removeSectionAnswers` clear both the old flat keys and the new row field.
- No destructive migration. Nothing is rewritten on open; the converter chooses the shape.

### 6.5 Tests

- Two employers: two certificate rows, two salary schedule rows, two TDS rows, the tax is the sum.
- Two banks: two `identity.banks`; only the first has `useForRefund`.
- Two challans: two `taxPayments` rows; the total is the sum.
- Old record with one flat employer, one flat bank and one advance opens as one card and compiles
  unchanged; removing the section clears the old keys too.
- A partial bank row blocks Continue with a plain message.

---

## 7. Slice 3 — papers seed the answers

### 7.1 What seeds what

| Paper | Seeds |
|---|---|
| Form 16 | employer card (name, TAN, TDS, address, nature), salary split, basic salary, entertainment allowance, HRA, professional tax, NPS, section-10 items, the Chapter VI-A amounts the certificate carries, and the reported house/other income warnings |
| Portal prefill | PAN, name, DOB, contact, address, bank rows, employer salary TDS, other TDS/TCS rows whose section code is known, the repeatable challan rows, deductions, other income, dividend |
| Broker file | share sale rows with name, quantity, dates, values, charges, ISIN, segment, asset class, STT, other taxes and 31 Jan 2018 FMV, plus the capital-gains facts |

The prefill adapter is updated in the same slice that changes an answer shape (for example, the
other-income kinds in slice 4), so a seeded value always lands in the field the person sees.

The share answer grows the broker fields, including `stt`, and `ROW_KEYS.shareSales` grows with it.
The converter stops hard-coding `segment: 'EQ_DELIVERY'` and `taxes: '0.00'` when the row supplies
them. A row with other taxes but no STT must stay loud: the engine treats only the non-STT balance as
deductible when the split is present. The security lookup matches by symbol and ISIN as well as by
name. A broker row that cannot be represented stays a loud proposal, never a silent drop.

The Form 16 seed checks the certificate's FY before writing. If an answer PAN already exists and
differs, it refuses; if the PAN is empty, it seeds the certificate's PAN into the details and tags it
`form16`. The raw path checks the year, not the PAN. The salary seed writes `basicSalary` and
`entertainmentAllowance`; the savings seed writes the certificate's `deductionsOld` where a field
exists. A Chapter VI-A key with no field (80G total, 80EE, 80GGA, 80EEA) stays a loud proposal or
warning, never a silent drop. The HRA total and `10(13A)` go on the first certificate only.

The prefill seed writes the paid-screen rows from slice 2, so several challans survive. A TDS row
without a section code is shown as a proposal, not written. The prefill interest keys that are kept
separate fill SAV and IFD; keys it combines fill one "other interest" row with a note.

### 7.2 Rules

- The seed runs after the document is read and before the first section screen. It writes only empty
  answer fields by default. If a field already has a person's answer, it is not overwritten; the
  person sees a proposal instead.
- `SessionState` gains `answerSources: Record<string, 'manual' | 'form16' | 'prefill' | 'broker' |
  'edited'>`. Every seeded field shows its source; editing it marks it "You changed this".
- The section screen shows the tag and a proposal control for a field that already has an answer,
  using the same proposal pattern as the facts screen. No second pattern is invented.
- The document receipt (`src/ui/scenes/documents`) is the "what I found" panel. It lists the seeded
  fields and warnings; no new screen is invented.
- `buildManualInputs` is called without `documents`; `runFiling` receives no raw document slots once
  the person is on the manual answer set. The raw slots stay for the receipt.
- A prefill value that the parser cannot map stays a loud unknown; it is never guessed.
- The manual and papers paths now show the same fields. A papers user can correct a misread value.

### 7.3 Tests

- The prefill sample fills the details and bank fields; editing one changes the compiled return.
- A Form 16 fixture fills the salary card with TAN, TDS, HRA, professional tax, basic salary and
  entertainment allowance; the compiled return matches the papers path (founder-gated real
  certificate for the final check).
- A wrong-year Form 16 is refused before it seeds anything; a wrong PAN is refused when an answer PAN exists. When the PAN is empty, the certificate's PAN is seeded and tagged.
- A broker file fills the share rows, including ISIN, segment, STT and 31 Jan 2018 FMV; the
  capital-gains lines match the broker path.
- A form-16 seed writes the Chapter VI-A amounts into the Savings groups; a second document does not
  overwrite a person's edit.
- No document is passed twice: `runFiling` receives no raw slots after the seed; the salary schedule
  has one row per employer, not two.
- A TDS row without a section code becomes a proposal, not a silent row.

---

## 8. Slice 4 — the interview

### 8.1 Facts

- One card per question, in data order: business, house, shares, carried loss.
- Yes / No / Not sure as large choices. After an answer the card settles into a sentence:
  - "You have business or professional income."
  - "No shares or mutual funds sold this year."
  - "One property with rent or a home loan."
  - "You are not sure about business income; we will keep that step open."
- A small "Change" control reopens the choices.
- No "Business — Yes. We will open Business."

### 8.2 House

The question becomes: "How many houses or flats do you rent out, or pay a home loan on?" with the
line "A home you live in with no loan is not counted." The choices stay None / One / Two / More than
two. `FilingFacts.house` stays a count, so the plan and engine do not change. A self-occupied home
with no loan answers None and adds no House step.

### 8.3 Stops

- One question: "Does any of this apply?" with "None of these" as the normal answer.
- Choosing "Some of these" reveals the seven checkboxes.
- The record keeps `stops[]`; the stop page is unchanged.
- The default is empty, and the screen says "None of these" when empty.

### 8.4 Ask only what the return needs

- A small `formForFacts(facts, documents)` helper predicts the likely form from the facts **and the
  documents**. A broker file, a Form 16 with capital gains, or a prefill that disqualifies ITR-1
  keeps the later form. It is used only to hide fields that cannot apply; the compile remains the
  authority.
- Fields with `appliesTo` are shown only when the likely form is in the list. The ITR-3 declaration
  date no longer appears for a likely ITR-1.
- Employer address and nature are shown for likely ITR-2/3 only; ITR-1 does not need them. If the
  helper cannot decide, both stay visible.
- A test pins the mismatch: facts point to ITR-1 but a broker file selects ITR-2; the employer
  address and nature stay visible, and the salary schedule row is not skipped.

### 8.5 Savings gating

- First ask seven yes/no gate questions: investments (80C, personal NPS 80CCD(1), and 80CCD(1B)),
  savings-account interest (80TTA/TTB), health insurance (80D), medical treatment (80DDB), education
  loan (80E), disability (80DD/80U), donations (80G). The personal NPS field already exists; the
  investments gate owns it. The home-loan interest and employer NPS stay in House and Salary; they
  are not repeated here.
- The 80DDB group adds the three fields the engine needs: user type (self or dependent), disease
  code (the fourteen `a`–`n` options), and amount. The current screen has no 80DDB input; this slice
  adds it. The converter sets **both** `manual.deductionsOld['80ddb']` for the tax and
  `DeductionsFrag.section80DDB` for the schedule. The first without the second writes a line with no
  deduction; the second without the first writes a deduction with no line.
- Each gate's fields use `visibleWhen`, so only the chosen groups appear. Every group keeps its
  existing fields and rules; 80DDB adds its three fields. The gate answers are stored so a resumed
  session remembers them; they are not sent to the engine.
- The screen says "Nothing here applies" for a person with no deductions. It is a valid path.
- The seven gate keys are added to `ManualAnswers` and `ANSWER_KEYS` so a resume remembers them.
  `answers.ts` does not send them to the engine.
- The engine's caps and the 80G per-PAN cash rule do not change.

### 8.6 Other income

Replace the two boxes with the kinds the form has:
- Savings-account interest
- Fixed-deposit / other interest
- Dividend
- Family pension
- Interest on an income-tax refund
- Any other taxable income

Only the filled kinds become rows. Each kind maps to the nature the engine already has: SAV, IFD,
DIV, FAP, TAX, or OTH. The scalar the engine taxes and the schedule rows it writes come from the
same answers, as they do today.

**Winnings are not offered.** A lottery or game-show figure has no schedule in this version; the
facts stop already refuses it. Mapping it to OTH would tax it at slab rates, which is wrong. No
winnings box appears in the interview.

### 8.7 Tests

- The facts order is business, house, shares, loss; the sentences read naturally.
- A self-occupied home with no loan adds no House step.
- Stops default to none; choosing some reveals the list; a stop still blocks the filing.
- Likely ITR-1 hides the declaration date and employer address/nature; the broker-with-ITR-1
  mismatch keeps them visible.
- Savings shows only the chosen groups, owns the personal NPS field, and the 80DDB group has its
  three fields; the existing cap tests stay green.
- Other income writes one row per kind with the right nature; no winnings field exists; a winnings
  figure still reaches the facts stop.

---

## 9. Slice 5 — the shell and the wide form

### 9.1 Left panel

Desktop keeps a 17rem panel:

```
ITRBridge                       Saved · theme
◔ 50%   2 of 4 ready
YOU
  ✓ Start
  ✓ About you
INCOME
  ● What you earned        1/2
      Salary                ✓
      Other income          ●
DEDUCTIONS
  ○ What you can save      0/2
SUMMARY
  ○ Your tax
  ○ Old or new
  ○ Fix these
  ○ Your file
```

- The panel replaces the horizontal tab bar on desktop.
- It uses the existing `journeyPlan` states and readiness count: done points out of open points. The
  "2 of 4" in the sketch is that stage's count, not a fixed four. The ring is decorative; the text is
  the truth.
- It keeps a text equivalent of the position ("Chapter x of 4, step y of 8") for screen readers.
  The old `JourneyLine` component stays for the legacy chrome test; the app stops rendering it.
- The current point opens to show its sections. Locked points are muted and explain themselves when
  clicked.
- Below 64rem the panel becomes the current "Step x of 8" sheet. The phone header stays.
- The landing page is untouched; it remains the visual reference.

### 9.2 Wide main area

- Main width up to 56rem of form, inside the remaining screen.
- Field grid: money, number, date and short choices two to a row; long text and row blocks full
  width.
- Group headings for every long section, not only details.
- Row blocks (TDS, house, shares, banks, employers) are cards with a one-line summary and a grid of
  fields, not one tall column.
- The section strip stays at the top of each part.

### 9.3 Answers and messages

- A section card in the menu shows a one-line answer summary ("Acme Systems · ₹12,00,000", "2 bank
  accounts") instead of only "Open".
- The review shows what the person entered, with the source and an edit link, before or beside the
  computed ledger.
- Fix and File messages use plain words and link to the section and field. Engine paths like
  `employers[0]` are never shown. A mapping table turns the known paths into sentences; an unknown
  path is shown with "We could not place this one" and the original text kept in a disclosure.
- The repeated "Required" word becomes a quiet required mark; "Optional" is shown only where it
  helps. The mark keeps the accessible name "Required", and optional fields keep `aria-required`
  false. The test in `test/ui/scenes/section/index.test.tsx` (the Required/Optional case) is updated
  to the accessible label; it checks the same fact, so the UI spec's no-test-change rule holds.
- The "estimate appears after your first check" strip no longer sits on every screen; the estimate
  appears in the panel/summary bar when there is a result.

### 9.4 Tests

- The panel shows all eight points, done ticks and the current point; it opens the current point's
  sections.
- The phone sheet keeps the same states and the progress count.
- A section uses more than 700 px at 1440 and does not clip at 1024 or 390.
- The menu card summary updates after an edit.
- A fix message with `employers[0]` renders as a sentence with a working link; an unknown path keeps
  its text.
- The existing 8-point, state, stop, paused and summary tests stay green.

---

## 10. What does not change

- `data/cbdt/` schemas, `scripts/`, `test/golden/`, the oracle.
- Tax rates, slabs, rebate, interest, 234-I, 80G/80D caps, regime rules.
- `src/sections/*` tax computation. The slices feed it values it already accepts. The orchestrator's
  `manualCertificate` input is widened to accept a list; the tax calculation is not touched.
- The hard stop, pause and remove rules; the saved-work resume.
- The landing page.
- The no-server, no-login, IndexedDB-only rule.

## 11. Risks

1. **One answer set is a real change.** The orchestrator currently refuses raw Form 16 plus a manual
   certificate. The slice must prove there is no double count after seeding, with a test that
   compiles the same facts both ways.
2. **The manual certificate must carry more than the screen shows today.** The HRA and section-10
   items are the delicate part. The test compares the manual and papers paths for the same facts.
3. **The likely-form helper can hide a field too early.** It is conservative: `unsure` keeps the
   field, and the helper reads the documents too. The broker-with-facts-ITR-1 test pins the case.
4. **A refund-bank Must fix can surprise a person late.** The copy must say why and link straight to
   the bank block.
5. **Old saved records.** The converter reads the old flat salary and bank keys as one row, and the
   screen maps them too. No record is rewritten on open.
6. **The broker seed is the highest-risk part.** A share row that lacks ISIN, segment, STT or the
   31 Jan 2018 FMV can produce a different gain from the broker path. The row grows those fields;
   a row that cannot be represented stays a loud proposal. This is its own plan after the Form 16
   and prefill seeds.

## 12. Acceptance

1. A manual salary return with TDS and TAN writes the employer TDS row; the tax due reflects the
   credit. A positive TDS without TAN cannot continue.
2. HRA, professional tax, basic salary and entertainment allowance change the old-regime result as
   the engine expects; employer NPS gets 14% for a government employer and 10% otherwise; no salary
   field is dead.
3. A refund with no bank cannot reach the file; a payable return can.
4. Two employers, two banks and two challans compile as two rows each; the first bank is the refund
   account.
5. A Form 16, prefill or broker file fills the visible fields; editing one changes the result; no
   field is typed twice. The broker row keeps ISIN, segment, STT and the 31 Jan 2018 FMV.
6. A self-occupied home with no loan adds no House step; the facts answers read as sentences.
7. Savings shows only the chosen groups, owns personal NPS and asks 80DDB; other income asks the six
   kinds, offers no winnings box, and a winnings figure still reaches the stop.
8. The left panel shows done and pending; the form uses the width; fix messages are sentences with
   links.
9. `npx vitest run`, `npx tsc --noEmit` and the browser journey pass at 1440, 1024 and 390.

## 13. Open decisions for the founder

1. **Aadhaar.** Not in this pass. Add it to Your details now, or leave it to the portal?
2. **HRA split.** Basic and DA are asked as one combined amount; the schedule writes the combined
   amount as basic salary with DA zero. Acceptable, or split them into two fields?
3. **Savings groups.** The list above is 80C/80CCD(1)/80CCD(1B), 80TTA/TTB, 80D, 80DDB, 80E,
   80DD/80U, 80G. Any group missing or should any be merged?
4. **Other-income kinds.** The six kinds above are the ones the engine can place; winnings are a
   stop, not a box. Any kind missing?
