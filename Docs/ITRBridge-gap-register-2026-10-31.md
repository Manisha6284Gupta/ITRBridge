# ITRBridge gap register — 2026-10-31

This is an evidence document, not law. It sits beside `Docs/ITRBridge-deferred.md` and does not
replace it: a gap that already has a D-number keeps that number and is referenced here, never
renumbered. Where this document and the code disagree, the code wins and this document gets fixed.

Precedence order is unchanged: blueprint → architecture → wedge and pricing → execution plan →
`Research/`. Nothing here amends any of them.

Nothing in the product was changed while collecting this. Every item names the check that produced
it, so anyone can repeat it.

**Review status: reviewed once, 2026-10-31.** An independent reviewer checked every item against the
code. It found one wrong headline claim (E1), one wrong mechanism (R2), and two of its own corrections
were wrong (recorded in §0.2). Every item below has been re-checked by the author since, and the
evidence quoted is the output observed, not a restatement. Where an item is still unverified it says
so.

The project rule is that amendments need a reviewer to have opined **and** the points verified against
sources. This document is now past the first half of that rule; E6 is held back from the second half
until its statutory citation is found.

---

## 0. Corrections, including two the reviewer got wrong

This document was reviewed by an independent reviewer on 2026-10-31. The review was correct on most
items and wrong on three. Both are recorded here, because a register that silently absorbs a review
is no better than one that was never reviewed.

### 0.1 My own earlier errors

| Earlier claim | What is actually true |
|---|---|
| "A brought-forward loss crashes with `Cannot read properties of undefined (reading 'reduce')`." | **My test input was the wrong shape.** `LossFrag` has `cylaBuckets`, `bfla`, `cfl`; I passed `cyl` and `bf`. Given a correct shape it does not crash. Not a product bug. |
| "A prefill with interest always breaks the build." | It refuses for a different reason than I said, and there is **no double count** (see R2). |
| "ITR-3 cannot be produced by any input." | **Wrong.** It compiles. See corrected E1. |
| "A loss-making let-out property does not compile." | **Wrong.** It compiles, but it **overstates the deduction by ₹1,00,000**. See E6, which the reviewer also got wrong. |

### 0.2 Where the reviewer was wrong — and where I was

| Item | Verdict |
|---|---|
| "E6 is an input error, not a defect" | **The reviewer was right and I was wrong.** I claimed the engine under-capped a let-out property's interest by ₹1,00,000. The Act says the opposite: s.24(b)'s ₹2,00,000 cap applies only to property under **s.23(2)**, which is self-occupied. A let-out property's interest is **uncapped**. The engine is correct on all three caps. E6 is withdrawn; the four verified cases are recorded in §6. |
| "E3's figures should be 9362 / 199900" | **I was right here.** The reviewer measured a ₹2,00,000 gain; I measured ₹3,00,000. Re-run at ₹3,00,000 gives `TaxAtSpecialRates: 21875` and `IncChargeTaxSplRate111A112: 300000`. Re-run at ₹2,00,000 gives **9375**, not the reviewer's 9362. E3 stands as written. |
| "R2's double count — replace it" | **The reviewer was right.** No double count happens. R2 is rewritten with their evidence plus mine. |

**What E6 cost:** I wrote a false statement about the tax engine, put it at the top of the engine section as the most serious item, and defended it against a reviewer who had the right answer. Two separate checks were missing: comparing the written figure against the **statute** rather than only against the engine, and reading the proviso's opening words ("in respect of property referred to in sub-section (2) of section 23") instead of assuming the cap was general.

The replacement item, E6 below, was found by running the check I should have run the first time: **what happens to a let-out loss that is too large to be set off this year.**

The reviewer was right on: E1, E3's presence (figures aside), R2's mechanism, S3's field count, S4's house-property question, S6's wording, R6's narrowness, C6's narrowness, A2, A3, A4, A5 and A6. All are incorporated below.

---

## 1. How each claim was checked

| Check | Method |
|---|---|
| Engine behaviour per form | Ran the real `compilePipeline` with the real `ALL_PLUGINS` against hand-built inputs for each case. Money is paise. `today` pinned to `2026-07-01` |
| Whether a schedule is written | Read the compiled form object (`result.forms.old.json.ITR[...]`) for the schedule key |
| Whether the file is valid | Read `runs.L1` (Ajv against `data/cbdt/` schemas) and `runs.L2` (cross-schedule rules) from the same result |
| Whether the written figure is *right* | Compared the figure written into the file against what `src/core/` computes for the same input. **This check found E6.** It was missing from the first draft |
| What a schema requires | Read `data/cbdt/*.json` directly with node, never from memory |
| What documents give | Read the mappers: `src/modules/parsers/prefill.ts`, `ais.ts`, `form16.ts`, `broker.ts`; read `data/prefill-map.json` |
| What the screens do | Read `src/ui/scenes/**` and `src/ui/session/**`; drove `/app` in a real browser |
| What the page claims | Read `data/ui/copy.en.json` and `data/ui/pricing.en.json` against the code |

Baseline when the register was written: `npx vitest run` was **1119 passed, 1 failed**, the failure
being S12 below. **Corrected 2026-11-01:** that failure is fixed and committed, so the suite is
**1120 passed, 0 failed** and `tsc --noEmit` is clean. The baseline is recorded twice on purpose: the
evidence in this document was gathered against the earlier one.

---

## 2. Engine gaps (E)

These change whether the downloaded file is correct or usable at all.

### E1 — The engine can build ITR-3; the screens cannot reach it

**Checked by:** compiling four inputs through the real engine.

| Input | Result |
|---|---|
| 44AD ₹20 lakh turnover / ₹1.6 lakh profit **+ one equity 111A row** | **ITR-3, L1 true, L2 true.** `PARTA_PL` and `ITR3ScheduleBP` both written |
| 44AD **+ salary above ₹50 lakh** | **ITR-3, L1 true, L2 true** |
| 44AD **+ three house properties** | **ITR-3, L1 true, L2 true** |
| Salary only, from the app's own question set | ITR-1 |

**My first draft of this document said ITR-3 was unreachable. That was wrong**, and the reviewer
caught it. Every input I had tried hit a different wall — the 44AD turnover cap, the profit floor,
the intraday refusal — and I read those refusals as "ITR-3 cannot be built". They are plugin-level
refusals that happen *before* the form is chosen (see E8), not evidence about ITR-3.

What is true is narrower and still matters: **ITR-3 cannot be reached from the app's screens**,
because nothing asks about business income or share sales (S4). The engine side already exists.

**Effect on the price:** ITR-3 at ₹249 is not describing a return the engine cannot build. It
describes one the *app* cannot yet ask for. That is a smaller problem and a much cheaper one.

---

### E2 — Schedule AL is never written, and the checks do not notice

**Checked by:** compiling an ITR-2 with total income about ₹60 lakh and reading the compiled JSON.

- Result: `FORM ITR-2`, `L1 true`, `L2 true`, **`ScheduleAL` absent**.
- The ITR-2 root's keys were exactly `CreationInfo, Form_ITR2, PartA_GEN1, ScheduleS, ScheduleCYLA,
  ScheduleBFLA, PartB-TI, PartB_TTI, Verification`.
- `data/cbdt/ITR-2_2026_Main_V1.2.json` gives `ScheduleAL` with `additionalProperties: false` and two
  required fields, `MovableAsset` and `LiabilityInRelatAssets`.

**Why both checks pass — this is the structural part (A4):** `ScheduleAL` **is** a property of the
ITR-2 root, but it is **not in the root `required` list**. `pruneUnused` drops it, and because it is
optional in the schema, `L1` has nothing to complain about. The same is true of `ScheduleSI` (E3).
No plugin lists either in a `schemaRef`, so the registry cannot write them either.

Schedule AL is required for a filer above ₹50 lakh of total income. **The government utility is
expected to reject this file.** That expectation has not been tested — the AY-2026 key-trees are
missing (D46) — but the schedule's absence is certain.

**The dangerous part is not the missing schedule. It is that both internal checks report "passed".**

---

### E3 — `ScheduleSI` is never written, so special-rate income has no table

**Checked by:** the same ITR-2 run, with two different gains.

| 112A gain | `ScheduleSI` | `PartB-TI.IncChargeTaxSplRate111A112` | `PartB_TTI...TaxPayableOnTI.TaxAtSpecialRates` |
|---|---|---|---|
| ₹3,00,000 | **absent** | 300000 | 21875 |
| ₹2,00,000 | **absent** | 200000 | 9375 |

`L1 true, L2 true` in both. The rupee tax is right; the schedule that shows *which section* the gain
was taxed under is missing, and the reason `L1` never complains is the same structural gap as E2:
`ScheduleSI` is optional in the ITR-2 root.

**Unverified:** whether the utility rejects a file without it. Blocked by D46. Recorded so it is not
forgotten, not as a proven rejection.

---

### E4 — Crypto and lottery income are silently dropped

**Checked by:** compiling an ITR-1 with `manual.specialPlus.vda = 10000000` paise (₹1 lakh), then
again with `winnings`, and reading the compiled JSON.

- Both runs: `FORM ITR-1`, `L1 true`, `L2 true`, and **no trace of the amount anywhere in the file**.
- The only warning mentioning either is the generic s.234C note.
- Cause: `flattenIncome(manualForSources, 'manual', values, false)` at `src/core/orchestrator.ts:521`.
  Only broker rows and prefill contribute `specialPlus`. A caller passing VDA or winnings through
  `manual` has the value thrown away.
- The form-choice rules do check `specialPlus.vda` and `.winnings` — but they read the *resolved*
  income, which is zero because the value was never flattened. So the rule that should push this
  filer off ITR-1 never sees the amount.

**This breaks the red-line that nothing is silently dropped**, and it is the only item in this
document that does. A person with crypto income gets a clean ITR-1 that does not mention it, with
both checks green.

**Note:** the correct behaviour is a loud refusal, not support — crypto has no schedule writer in v1.

---

### E5 — A carried-forward loss alone is ignored

**Checked by:** compiling a salary-only return with
`loss: { cylaBuckets: [], bfla: [], cfl: [{ head: 'LTCG12_5Per', fromAY: '2025-26', amount: 5000000 }] }`.

- Result: `FORM ITR-1`, `L1 true`, `L2 true`, `ScheduleCYLA` absent, `ScheduleCFL` absent.
- `lossTotals()` (`src/core/orchestrator.ts:383`) reduces over `loss.bfla` only. A loss that exists
  only in `cfl` contributes zero to both `bflLoss` and `capitalLossBf`, so the form-choice rules
  never see it and ITR-1 is chosen.

**The official rule:** ITR-1 exclusion (o) forbids any filer with *"any brought forward loss or loss
to be carried forward under any head of income"*. So the correct answer here is ITR-2, not ITR-1.
ITR-1 has no `ScheduleCFL` at all, so the loss cannot be recorded on the form the engine chose.

A person with a loss carried forward cannot file ITR-1. They get one anyway, silently.

---

### E6 — A let-out loss too large to set off still produces ITR-1, so the carry-forward is lost

**Checked by:** four let-out cases run through the real engine, and a direct call to `selectForm`.

| Case | Row `IncomeOfHP` | HP head total | Unabsorbed (must carry) | Form chosen |
|---|---|---|---|---|
| Loss ₹1,32,000 | −132000 | −132000 | 0 | ITR-1 |
| Loss ₹2,00,000 | −200000 | −200000 | 0 | ITR-1 |
| Loss ₹2,10,000 | −210000 | −200000 | **₹10,000** | **ITR-1** |
| Loss ₹3,32,000 | −332000 | −200000 | **₹1,32,000** | **ITR-1** |

`ScheduleCFL` is absent in every case. And calling `selectForm` directly on those numbers returns
`{"form":"ITR-1","reasons":["no disqualifiers"]}` — the gate does **not** see the unabsorbed loss.

**The official rule.** The Income Tax Department's ITR-1 eligibility list, exclusion (o), states that
ITR-1 cannot be used by a person who *"has any brought forward loss or loss to be carried forward
under any head of income"*. The same exclusion appears for ITR-4. Sources:
`incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/ITR1-FAQ` and
`incometax.gov.in/iec/foportal/help/individual/return-applicable-1`.

The statutory backing is s.71(3A): a house-property loss may be set off against other heads only up
to ₹2,00,000 in the year, and the balance is carried forward for eight years under s.71B.

**Why this is a real loss to a real person:** the ₹1,32,000 above is a deduction they are entitled to
in later years. An ITR-1 has **no `ScheduleCFL` at all** — confirmed from
`data/cbdt/ITR-1_2026_Main_V1.1.json`, which has no such property — so the carry-forward cannot be
recorded on that form even in principle. Filing the ITR-1 the engine chose **silently forfeits the
loss**, and both internal checks pass.

**Where the defect sits:** two places.
1. `selectForm` in `src/modules/engine/gates.ts` checks `capitalLossBf` and `bflLoss` (brought-forward
   amounts) but never the **current-year** unabsorbed house-property loss, so no disqualifier fires.
2. `lossTotals()` in `src/core/orchestrator.ts` reads `loss.bfla` only, so a loss supplied through
   `cfl` contributes nothing — this is the same mechanism as E5, seen from the other side.

**Related:** E5 (a carried-forward loss supplied by the caller is ignored) and R7 (house-property
income needs two inputs, which is why the row and the head total can diverge unnoticed).

**Verified correct, and must not regress** — recorded in §6 so a future change does not "fix" them:
the s.24(b) self-occupied caps (₹2,00,000 purchase, ₹30,000 repair) and the uncapped let-out interest.

### E7 — ITR-2 and ITR-3 need employer detail that Form 16 does not print

**Checked by:** removing each field in turn and reading `L2`.

Every removal gives `L2 false` with the same message: *"Salary: the salary total is non-zero but no
employer row is present - confirm the employer address/nature."* With all four fields present,
`L1 true, L2 true`.

The salary writer (`src/sections/salary/index.ts:167-177`) needs `perquisites17_2`, `profits17_3`,
`employerAddress` and `natureOfEmployment` to write a Schedule S row. The first two are printed on a
Form 16 Part B; the last two are not — the code's own comment says nature "is not reliably printed".
So an ITR-2 filer **must** be asked for employer address and nature.

This is a screen requirement disguised as an engine detail.

---

### E8 — Presumptive business refuses below the statutory floor instead of moving to ITR-3

**Checked by:** 44AD with profit ₹1,000 on turnover ₹20 lakh.

Result: `44AD profit 1000 rupees is below the statutory floor (8% of cash + 6% of other receipts).`
thrown by `businessPresumptive`'s `assertFormLimits`, before `selectForm` runs. Calling `selectForm`
directly on the same numbers returns `{ form: 'ITR-3', reasons: ['business head'] }`.

So the gate would correctly say ITR-3 and the plugin refuses first. For v1 that is the right
outcome (the app cannot ask for a real business profit — D17), but the screen must say plainly that
this case is out of scope rather than passing on the engine's refusal.

---

### Gaps that already have D-numbers — referenced, not renumbered

| Number | What it is | State |
|---|---|---|
| **D46** | AY-2026 utility key-trees are not on disk; `TEMPLATES` still uses AY-2024 | OPEN — blocks any claim of utility conformance, and blocks confirming E2/E3 against the real utility |
| **D28** | ITR-1 other-sources gross vs net, and `OthersGross` | OPEN — blocked by D46 |
| **D29** | Rupee rounding and utility field units | OPEN — blocked by D46 |
| **D17** | Actual business profit unsupported | OPEN — v1 refusal kept by founder decision |
| **D1** | 234-I window and amounts have no Act/CBDT citation | PARTIAL — no screen may show a final payable/refund figure while this stands |
| **D8** | Browser PDF parse not checked with a real Form 16 | PARTIAL |
| **D47** | `/app` first-load weight ungated | OPEN |
| **D48** | Manual path never asks for a mobile | OPEN |
| **D26** | AIS has no real masked sample | OPEN — limits how far the AIS reader can be trusted |

---

## 3. Document reader gaps (R)

The flow the founder set out is: one document at a time, each parsed and kept, then the form decided
from what was collected. These are the gaps between that flow and the code.

### R1 — Three of the six documents cannot do anything

| Document | Reader exists? | Connected to the app? |
|---|---|---|
| Form 16 PDF | Yes — `parseForm16` | Yes |
| Portal prefill JSON | Yes — `mapPrefill` | Yes |
| Broker workbook | Yes — `brokerRowsFromWorkbook` | Yes |
| **AIS** (PDF / CSV / JSON) | **Yes** — `parseAisPdf`, `aisFromCsv`, `aisFromJson` | **No** — nothing in `src/ui/` calls it |
| **Form 26AS** | **No reader at all** | No |
| **80C / 80D proofs** | **No reader at all** | No |

AIS is the cheapest win: the reader already exists, it classifies savings / fixed deposit / dividend
/ family pension, and it deliberately skips TDS rows.

**Founder decision 2026-10-31: build both the 26AS reader and the 80C/80D reader.** Recorded here so
the choice is not revisited.

### R2 — Prefill income is refused, and rows alone never reach the engine

**Checked by:** compiling the sample prefill (dividend ₹8,000, interest ₹17,000) with and without
`otherSources` rows.

| Input | Result |
|---|---|
| Prefill carrying income, no rows | Refused: *"Other-sources income is present but no detail rows were supplied"* |
| Prefill with the income keys stripped | **Passes** as ITR-1 — `IncomeOthSrc: 0`, `TotalIncome: 963000` |
| Rows only, no prefill, no scalars | Refused: `TotalIncome ... 117500000 does not tie to the engine's 115000000` |
| Prefill carrying income **+ rows equal to it** | **Passes** — `IncomeOthSrc: 25000`, `TotalIncome: 988000` |

**There is no double count.** My first draft said the passing case counted the head twice. It does
not: ₹25,000 is dividend plus interest counted **once**. The reviewer was right to reject that.

**The real defect is different and worse for the flow:** a row set on its own is invisible to the
engine. The head is counted only from the scalar (`manual.otherIncome` / `manual.dividend`, or the
prefill's mapped scalar). The tie check is the only thing that catches a mismatch, and its message
names `TotalIncome`, not other sources.

**Why this matters for the document loop:** the flow wants to read a document, show what it found,
and let the person confirm it. If the loop stores rows in `Fragments.otherSources` and nothing else,
**the rows never reach the tax maths** — the pass in the last row above only works because the
prefill also supplied the scalar. The confirm step must update the scalar alongside the rows.

**Related (A3):** the typed path offers `otherIncome` and `dividend` as questions. Both go into
`manual`, neither builds an `otherSources` fragment, and both therefore refuse:
`manual.otherIncome = 5000` → *"Other-sources income is present but no detail rows were supplied"*.
Same for `dividend`. **Two fields on the live screen make the whole filing refuse.** This is F2 in the
2026-10-29 register, which my first draft omitted.

### R3 — The prefill's bank account is thrown away

**Checked by:** a prefill carrying a bank account (name, number, IFSC), compiled, then reading
`Refund.BankAccountDtls`.

Result: `{}` — empty. The mapper extracts the bank row, `identityFromUse` passes it through, and the
identity writer refuses it because `accountType` is missing (`leftovers`: *"accountType missing - bank
not written"*). Nothing ever asks for the account type.

**Effect:** even a person whose own prefill file contains their bank account gets a refund block with
nowhere to pay. This is F3 in the 2026-10-29 findings, still open, and now with a specific cause.

### R4 — Only one Form 16 is read

**Checked by:** reading `classifyFiles` in `src/ui/session/runFiling.ts`.

The first PDF becomes `inputs.form16`; every later PDF is skipped with a warning. A person with two
employers cannot supply both. `Form16Summary[]` and `aggregateForm16` already support several
certificates, so this is a reader limit, not an engine limit.

### R5 — Nothing stores a parsed document's result between documents

**Checked by:** reading `src/ui/session/runFiling.ts` and `src/ui/session/store.ts`.

`runFiling` takes a whole file list and compiles once. There is no step that parses one document,
stores its fragment, and returns for the next. `Fragments` already has a named slot for every one of
these (`form16[]`, `otherSources`, `broker[]`, `taxPayments`, `tdsTcs`, `deductions`, `loss`), so the
storage shape exists — the loop does not.

### R6 — A valid PDF that is not a Form 16 is not shown to fail clearly

**Checked by:** reading `src/modules/parsers/form16.ts` and `test/modules/parsers/form16.test.ts`.

A file is treated as a Form 16 because it is a PDF. The parser does throw typed `NormalizeError`s with
clear text (for example *"Form 16: the employer name label was not found."*), so the mechanism exists.

What is missing is the test: the only type-level test is *"rejects a buffer that is not a PDF"*. There
is **no test where a valid PDF that is not a Form 16** is shown to fail with a clear message. The flow
needs that, because it is the sentence the person will see when they drop the wrong file.

### R7 — House-property income must be supplied twice, in two shapes (A1)

**Checked by:** compiling a let-out property with and without the `manual.houseProperty` scalar.

- The `houseProperty` fragment supplies the row the plugin writes.
- `manual.houseProperty` and `manual.housePropertyNew` supply the number the **engine** taxes on.
- They are not derived from one another. Supplying the fragment alone refuses
  (`House-property income is present but no property rows were supplied` / a totals tie error);
  supplying the scalar alone refuses for the missing rows.
- When they disagree, the only error is
  `ITR-1.TotalIncome: s.288A-rounded X paise does not tie to the engine's Y paise` — it names
  `TotalIncome`, never house property.

**This is the mechanism that hid E6.** One number, two sources, no derivation, and an error message
that points somewhere else.

### R8 — The manual path writes `MobileNo: 0`, and L1 accepts it (A2)

**Checked by:** compiling the manual identity with no mobile supplied, then reading the schema.

- The written `Address` contains `"MobileNo": 0` and `"CountryCodeMobile": 91`.
- `data/cbdt/ITR-1_2026_Main_V1.1.json` requires `MobileNo` in `Address` and types it
  `integer` with pattern `[1-9]{1}[0-9]{9}|[1-9]{1}[0-9]{4,9}`.
- L1 passes. Whether that is because Ajv draft-04 does not apply `pattern` to integers, or because of
  the schema compilation mode, was not established — but the outcome is certain: **a zero passes a
  pattern that forbids a leading zero.**

**D48's wording understates this.** It says the identity section "writes them as placeholders the
schema currently accepts". A literal `0` is not a placeholder that matches intent; it is a value the
schema's own pattern should reject at the utility. This must be settled before relying on D48 as
"acceptable".

---

### R9 — Two of the four supported brokers cannot be read at all

**Checked by:** running `brokerRowsFromWorkbook` against the four real fixtures in
`test/fixtures/broker/`.

| Broker | File | Result |
|---|---|---|
| Zerodha | `zerodha_pnl.xlsx` | 12 rows read |
| Groww | `groww_pnl.xlsx` | 10 rows read |
| **Upstox** | `upstox_pnl.xlsx` | **Throws: *"Profile upstox has no symbol column in this file."*** |
| **Angel One** | `angel_pnl.xlsx` | **Throws: *"Profile angel has no symbol column in this file."*** |

**Cause.** Upstox and Angel One are declared with `shape: 'broker_statement'`, meaning the trade table
is one block inside a multi-sheet statement and does not start at row 1. The Upstox header sits at
**row 19**, after a summary block. `brokerRowsFromWorkbook`
(`src/core/orchestrator.ts`) calls `tableFromWorkbook` and reads **the first table of the first
sheet**, then `normalizeBroker`. It never walks the `statement` blocks the profile declares, so it
finds the summary block instead of the trades.

**Both files carry everything the return needs** — Upstox has `Scrip Name | ISIN | Qty | Buy Date |
Buy Amt | Sell Date | Sell Amt | Total PL`; Angel One has `ISIN | Scrip Name | Qty | Buy Date | Sell
Date | Buy Value | Sell Value | STT | Charges`.

**Effect:** the two brokers whose exports are most complete are the two that fail. A person using
Upstox or Angel One cannot file a capital-gains return at all today.

---

### R10 — The two brokers that do read carry neither ISIN nor purchase date

**Checked by:** the same four fixtures, counting fields on the parsed rows.

| Broker | Rows | Rows with ISIN | Rows with both dates |
|---|---|---|---|
| Zerodha | 12 | **0** | **0** |
| Groww | 10 | **0** | **0** |

Their P&L sheets are summary sheets: `Symbol | Segment | Quantity | Buy Value | Sell Value |
Brokerage | Taxes and Charges | Realised P&L` (Zerodha) and `Stock Name | Transaction Type | Trade
Date | Quantity | Buy Value | Sell Value | Charges | P&L` (Groww). Neither has the purchase date or
the ISIN.

**Why that blocks the return:** without a buy date the engine cannot decide short-term against
long-term and refuses with *"buy and sell dates are required to decide 111A vs 112A"*. Without an
ISIN on ITR-2, see R11.

**Design consequence:** the "Your shares" screen must ask for the **capital-gains / tax P&L report**,
not the plain P&L, and say why: *"This file does not carry the purchase date or the ISIN, so it cannot
become the share schedule. Download the capital-gains report from your broker instead."* The screen
must also allow the missing cells to be filled, because not every broker offers a fuller export.

---

### R11 — ITR-2 requires an ISIN in the share schedule; ITR-1 does not

**Checked by:** compiling the same 112A gain through both forms, and reading
`data/cbdt/ITR-2_2026_Main_V1.2.json`.

| Form | ISIN present | Result |
|---|---|---|
| ITR-1 (gain ₹50,000) | no | **Passes.** `LTCG112A` is an aggregate: `TotSaleCnsdrn 60000`, `TotCstAcqisn 10000`, `LongCap112A 50000` |
| ITR-2 (gain ₹2,00,000) | no | **Refused:** *"capGains: INFY ISIN is missing - the schedule row cannot be written."* |
| ITR-2 (forced by salary above ₹50L, small gain) | no | **Refused**, same message |

The requirement is the government's, not our choice. `Schedule112A115ADType` in the ITR-2 schema
lists `ISINCode` and `ShareUnitName` in its `required` array. `ShareOnOrBefore` is also required,
which is what makes the pre/post 31-Jan-2018 split mandatory.

**Founder decision 2026-10-31: ship an ISIN table. Never ask the person for a code.**

- A bundled ISIN-to-name table lets a Zerodha or Groww row be matched by the share name it prints, so
  the return can carry the code the schedule demands without the person ever seeing one.
- **The table's source, licence, size and update path are not settled.** They are to be researched as
  part of implementation, and the spec records this as an open dependency rather than a solved one.
- A name that is not in the table is a **loud** case: the row is held with the ISIN marked missing and
  the screen says so plainly. It is never guessed, and never silently dropped.

**Related:** R9 and R10 are what generate rows without an ISIN. Fixing R9 gives Upstox and Angel One
rows that already carry it.

---

### Verified correct — cross-broker merging (do not regress)

**Checked by:** compiling two lots of the same ISIN through both forms, and pooling two real broker
workbooks in one batch.

| Test | Result |
|---|---|
| Two lots, same ISIN, both long-term | **One row**: qty 150, sale ₹30,000, cost ₹19,000, gain ₹11,000 |
| The same on ITR-2, gain above ₹1.25 lakh | **One `Schedule112A` row** with the merged figures |
| Pre-2018 lot with per-share FMV + post-2018 lot (ITR-1) | Sale ₹30,000, cost ₹24,000, gain ₹6,000 — grandfathering `max(actual, min(FMV, sale))` correct |
| Zerodha + Groww workbooks in one batch | **Both pooled**: 2 rows from two files |

`group112A` in `src/sections/capGains/index.ts` groups by **ISIN plus whether the lot was held on or
before 31-Jan-2018**, which is exactly the form's rule: one row per ISIN and acquisition period. Where
the same ISIN appears with two different share names it refuses with `CG_ISIN_NAME_CONFLICT` — also
correct.

**This is the behaviour the founder asked for** ("multiple brokers, same shares merged"), and it
already works. It must not be broken while R9 and R10 are fixed.

---

## 4. Screen gaps (S)

### S1 — The first screen asks a question and ignores the answer

**Checked by:** driving `/app` in a browser. Both buttons and the dropzone are on screen at once;
clicking "I have my papers" changes nothing visible. This is F10 in the 2026-10-29 register.

### S2 — Nothing resumes, and the page says it does

**Checked by:** typing a PAN and first name, confirming both are in IndexedDB, reloading the page.

- Before reload: `{ pan: 'ABCPE1234F', firstName: 'Ravi' }` stored.
- After reload: back to the start screen, no PAN box, **no notice**.

`loadSession()` exists in `src/ui/session/store.ts` and is called from nowhere except a test.

### S3 — The typed path is one page of 22 fields plus a 3-field declaration block

**Checked by:** reading `FIELDS` in `src/ui/scenes/questions/contract.ts` and driving the screen.

25 `FIELDS` in total: **22 on the main page**, plus `fatherName`, `capacity` and `place` in a
declaration fieldset. No grouping, no required marks (0 fields carry a required flag), no help text.
Money and whole-number fields are validated on entry and show a message, so "no checking at all"
would be too strong — but identity, address and date fields accept any text. This is F7, F8, F9 and
F11 in the 2026-10-29 register, all still open.

### S4 — The app cannot ask two of the three facts that decide the form

**Checked by:** reading `FIELDS`.

| Fact | Needed for | Asked anywhere? |
|---|---|---|
| Business or professional income | ITR-3 vs ITR-4 vs ITR-1/2 | **No** |
| Sold shares / mutual funds this year | Capital-gains head | **No** |

The house-property count **is** asked (`q.houseProperties`, wired to `inputs.hpCount`; three
properties really does produce ITR-2 with *"more than two house properties"*). The Form 10-IEA answer
**is** asked (`q.tenIea`). My first draft listed the house count as missing; it is not.

Without the two missing facts the app can only reach ITR-1, and ITR-2 only by dropping a broker
workbook. This is F1.

**Founder decision 2026-10-31:** ask these as simple yes/no questions on the papers page, before the
document loop, so the form can be decided from facts as well as documents.

### S5 — No bank account, and no question for one

**Checked by:** reading `FIELDS` in `src/ui/scenes/questions/contract.ts` — no bank fields.

The return cannot be paid without one. The prefill can supply it (R3) but is not asked for it.

### S6 — No PIN code

**Checked by:** reading `FIELDS` — no PIN field.

The identity writer simply never writes `PinCode` when none is supplied, and nothing reports that it
is missing. The written address therefore has no PIN at all while `L1` passes. This is F5.

### S7 — No mobile number

**Checked by:** reading `FIELDS` — no mobile field.

The written address gets `MobileNo: 0`. This is D48; see **R8** for why the placeholder is worse than
D48's wording suggests.

### S8 — The review screen shows one chapter

**Checked by:** reading `toReviewLedger` in `src/ui/session/ledger.ts`.

Only `taxes` is built. Salary, house property, other income, capital gains and deductions have no
readers, so the screen the person is meant to verify against their papers is nearly empty. The
project's own notes say this is absent, not deferred.

### S9 — The step strip overflows and names steps badly

**Checked by:** the browser — a horizontal scrollbar appears under the strip at 1425 px, and the
labels are "Your papers · The ledger · The gaps · Which regime · Your file · Needs your eyes".

### S10 — The person is never told which return they are filing

**Checked by:** reading the runner. The form is computed (`session.result.forms[regime].form`) and
used in `Review`'s `data-form`, but never shown as a sentence anywhere.

### S11 — Jargon

**Checked by:** reading `data/ui/copy.en.json`. "The ledger", "the gaps", "seal", "the journey",
"needs your eyes", "the papers". The 2026-10-29 register already lists plain replacements.

### S12 — The landing CSS gate fails on the uncommitted work

**Checked by:** `npx vitest run` — 1 failed.

`test/ui/theme/app-css.test.ts` "does not let a dynamic class name bypass the gate" names
`src/ui/scenes/_landingPage/ScreenSection.tsx`. My own uncommitted landing change. Not a product
defect; the uncommitted work cannot be merged until it is fixed.

**Fixed 2026-11-01, commit `5744f9b`.** The section built its class name with a ternary, which the
gate correctly refuses because a computed class can go unstyled without anyone noticing. It now
returns one literal class name per variant, the way every other scene in the codebase does. Suite
**1120 passed, 0 failed**. This item is closed; it stays here only so the batch 0 list still adds up.

---

## 5. Claim gaps (C)

Every row is a sentence or a price on the landing page that is not true of the **code as it stands
today**. They are not all the same kind of problem, and treating them the same was a mistake in the
first draft of this document. There are two kinds:

**Kind 1 — wrong about behaviour the product already claims to do.** The storage works; the reading
back does not. These are defects, and they are fixed in code.

**Kind 2 — describes a feature that is being built.** The sentence is a specification of the product
being made, not a lie to a customer, **as long as the page is not live.** `pricing.en.json` carries
`unlocked: false`, nothing is charged, and the pilot gate is closed by D46 and D1. These items are
**launch conditions**: the page may not go live until each is true in code. None of them is fixed by
deleting the sentence, and the founder has directed that the readers be built.

| # | Where | The claim | State today | Kind | How it is satisfied |
|---|---|---|---|---|---|
| **C1** | `land.screen.6.line` | "a closed tab picks up where you left off" | **False.** Nothing loads the saved session (S2) | 1 | Fix in code, Batch 0 |
| **C2** | `land.screen.6.detail.3` | "closing the tab loses nothing and reopening the page picks up where you stopped" | **False**, same cause | 1 | Fix in code, Batch 0 |
| **C3** | 26AS guide step 5 | "Drop the PDF here. If a line cannot be read, the app asks you for that figure" | **No reader exists** (R1) | 2 | Build the reader, Batch 4 |
| **C4** | 80C/80D guide step 4 | "Drop them here… the app takes the figure either way" | **No reader exists** (R1) | 2 | Build the reader, Batch 5 |
| **C5** | `pricing.en.json` — ITR-3 at ₹249 | A return the product makes | **Done.** The business, share-sale and carried-loss screens reach an ITR-3, and the declaration date is asked; a compiled ITR-3 with business income and a share sale is a test (`309ce35`). The business name and nature-of-business code stay a utility step, with the writer's warning | 2 | **DONE — Batch 8, `309ce35`** |
| **C6** | `pricing.en.json` — ITR-4 at ₹99 | A return the product makes | The app asks the Form 10-IEA answer and the house count, but **cannot ask the business and turnover facts** (S4) | 2 | Batch 1 asks the facts, Batch 3 asks the rest |
| **C7** | AIS guide step 5 and the AIS row | "Confirm the figures you agree with in the app" | Reader exists, **not connected** (R1) | 2 | Connect it, Batch 2 |
| **C8** | `drop.hint` | "Form 16 PDF, the portal's prefill file, or your broker's file" | True today — but it lists only the three that work, while the papers table lists six | 2 | Becomes fully true when Batches 4 and 5 land |
| **C9** | `land.faq.a2` | Tells readers to bring Form 26AS and investment proofs | Both have no reader (R1) | 2 | True when Batches 4 and 5 land |

**What this section does not do:** it does not ask for any of these sentences to be removed. The
landing page describes the product being built; the rows stay, and the launch gate is that each row
becomes true.

**Claims that are true and must stay true:**

- "Nothing leaves this device" — no outbound request; covered by an existing browser test.
- "No login and no sign-up" — true.
- "0 bytes uploaded" — true.
- `land.screen.6.detail.2` ("the page makes no request to any other server") — true.
- "No card. No account." — true.
- `pricing.en.json` has `unlocked: false`, so nothing is charged yet.

---

## 6. What works and must not break

1. **The house-property caps are correct — verified against the Act, do not "fix" them.** Measured on
   the real engine:

   | Case | `IncomeOfHP` written | Basis |
   |---|---|---|
   | Self-occupied, ₹3,00,000 interest, purchase/construction | **−2,00,000** | s.24(b) second proviso — ₹2,00,000 cap, applies to s.23(2) property only |
   | Self-occupied, ₹60,000 interest, repair/pre-1999/over-5-years | **−30,000** | s.24(b) first proviso — ₹30,000 cap |
   | Let-out, rent ₹2,40,000, interest ₹3,00,000 | **−1,32,000** | Interest **uncapped** on a let-out property (70% of rent = ₹1,68,000, less ₹3,00,000) |
   | Let-out, rent ₹2,40,000, interest ₹5,00,000 | row **−3,32,000**, head total **−2,00,000** | s.71(3A) set-off cap ₹2,00,000; the balance is meant to carry forward (see E6) |

   Source for the caps: `incometaxindia.gov.in/w/section-24`, whose first proviso opens *"in respect of
   property referred to in sub-section (2) of section 23"* — the self-occupied provision. **I recorded
   this as a defect once and was wrong.** It is in this section so it is not "corrected" later.

2. **ITR-1 is genuinely complete** for a filer with no loss carried forward: salary, house property,
   other sources, 112A up to ₹1.25 lakh, deductions 80C/80D/80DD/80U/80E/80EE/80EEA/80EEB/80G/80GGA/80GGC,
   TDS/TCS, advance and self-assessment tax — all `L1 true`, `L2 true`.
3. **ITR-3 works in the engine.** `44AD + one capital-gains row`, `44AD + salary above ₹50 lakh` and
   `44AD + three properties` all compile as ITR-3 with both checks green. Only the screens are
   missing.
4. **ITR-4 works** when the business facts and the 10-IEA answer are supplied.
5. **The form is chosen by the engine, not by the user.** `selectForm` in
   `src/modules/engine/gates.ts` already implements the ₹50 lakh cap, the 44AD/44ADA turnover caps and
   floors, the two-property limit, and the crypto and winnings exclusions. The screens only need to
   feed it.
6. **Every shared section already serves all four forms.** Nine of the eleven writers serve all four,
   and only the schedule names differ. One set of screens is the right answer, not four.
7. **Nothing leaves the device**, verified by a test that watches requests.
8. **The numbers on the review screen come from the written file**, not recomputed for display.
9. **Loud refusal** is the existing habit: `PipelineError` with reasons. E4, E5 and E6 are the places
   where it fails to happen.

---

## 7. Implementation order

Batches are chosen so that each one leaves the product honest at the end of it, and so that no batch
depends on a later one to avoid a lie. One batch needs its own approval, and one item inside it at a
time.

### Batch 0 — make the two behaviour promises true (no engine work)

Fixes **C1, C2, S2, S12**. This batch exists because these are claims about behaviour the product
already has, and it does not have them. Nothing here touches a landing-page row.

- **Load the saved session on startup**, so a reload really does resume (**C1, C2, S2**). The storage
  and `loadSession()` already exist; only the call is missing.
- Restore the view the person was on when they left, not just their answers.
- ~~Fix the CSS-class failure in `ScreenSection.tsx` (**S12**).~~ **Done 2026-11-01, `5744f9b`.** The
  batch now has two items, not three.

**No copy is removed in this batch.** The 26AS, AIS and 80C/80D rows and their guides stay exactly as
they are; they become true in Batches 2, 4 and 5, and they are launch conditions until then (see §5).

### Batch 1 — the document loop, using only the three readers that work

Fixes **S1, S2, S4, R5, R4, R9, R10, R11**.

- Replace the first screen with one question, and show only the match (**S1**).
- Ask the form facts as yes/no questions on that same page — business, house, shares, and a loss
  carried forward (**S4**).
- Parse one document at a time, keep each result in its `Fragments` slot, offer skip, and show a
  plain message when a document cannot be read (**R5, R6**).
- Allow more than one Form 16 (**R4**).
- **Walk the statement blocks a broker profile declares**, so Upstox and Angel One stop throwing
  (**R9**). Both fixtures already carry ISIN and both dates, so this single fix turns them into the
  best two readers of the four.
- Ask for the **capital-gains / tax P&L** report, not the plain P&L, and allow the missing ISIN and
  dates to be filled on screen (**R10**).
- **Ship an ISIN table** and match on the share name, so no code is ever asked for; hold a name that
  is not found loudly rather than guessing (**R11**). The dataset's source, licence and update path
  are researched here and are an open dependency of this batch, not a settled one.
- Decide the form with `selectForm` from the facts plus the documents, and **say it on screen**
  (**S10**).
- Carry the parsed results into the first typed section, so the loop has a destination.

Documents offered in this batch: Form 16, prefill, broker. Nothing else, because nothing else has a
reader yet.

**S2 (resume) stays in Batch 0** because it is a false claim today; it is repeated here only because
the loop makes resuming matter.

### Batch 2 — connect the AIS and confirm prefill income

Fixes **R1 (AIS), R2, R3, C7**.

- Call `parseAisPdf` / `aisFromCsv` / `aisFromJson` from the document loop (**R1**).
- Show prefill interest and dividend as "found in your prefill — is this right?", and use them only
  when confirmed, which removes the double count (**R2**).
- Write the prefill's bank account once the account type is known, and ask for the type on the same
  screen. Without this a refund has nowhere to go (**R3**).
- AIS needs a real masked sample before it can be trusted (**D26**).

### Batch 3 — the typed sections, with checks

Fixes **S3, S5, S6, S7, E7, E8, and the second half of C6**.

- One section per screen, named in plain words, in the order the department's own ITR-1 uses:
  Your details → Your salary → Your house → Your other income → Your shares → Your savings → Tax
  already paid → Check and compare → Your file.
- Checking next to each field, required marks, help text (**S3**).
- Add bank account with account type (**S5**), PIN (**S6**) and mobile (**S7**).
- Ask employer address and nature of employment on ITR-2/3 (**E7**).
- When a business answer falls outside the presumptive limits, say in plain words that the case is
  out of scope for now, rather than passing on the engine's refusal (**E8**).

### Batch 4 — the 26AS reader

Fixes **C3**, closes half of **R1**.

A 26AS is a fixed layout from one source, so this is the easier of the two new readers. It also gives
the cross-check the flow wants: tax already paid, read from the department's own statement.

### Batch 5 — the 80C / 80D proof reader

Fixes **C4**, closes the other half of **R1**.

The hard one: every insurer's receipt looks different, so it will fail often. It must fail loudly and
fall back to typing the amount, which is the behaviour the copy already promises.

### Batch 6 — the engine defects that produce a wrong or rejected file

Fixes **E2, E3, E4, E5, E6, R7**.

Ordered by harm:

1. **E4** — stop dropping crypto and winnings; refuse loudly instead.
2. **E6 and E5 together** — the gate must see the current-year unabsorbed house-property loss and any
   carried-forward loss, so a loss that cannot be recorded on ITR-1 pushes the filer to ITR-2. Both
   come from the same root: `lossTotals()` reads `bfla` only and `selectForm` never looks at the
   unabsorbed current-year figure. Fix once, in shared code, and test both entries.
3. **E2** — write Schedule AL above ₹50 lakh, or refuse loudly until it is written.
4. **E3** — write `ScheduleSI`, or prove the utility accepts its absence.

E2 and E3 cannot be *confirmed* against the utility until D46 is closed. E5 and E6 can be fixed and
tested today with no blocker.

### Batch 7 — the full review screen

Fixes **S8, S9, S11, R8**.

Per-form readers for salary, house property, other income, capital gains and deductions, so the
person can check every figure against their paper (**S8**). This is the screen the whole flow exists
to reach, and it is nearly empty today.

Also settle **R8**: the manual path writes `MobileNo: 0` and L1 accepts it. Either ask for the mobile
(scheduled with S7 in Batch 3) and stop writing a zero, or prove the zero is safe — and if it is not,
this is a second item that produces a file the utility could reject.

Alongside it, the two wording items that every screen touches: the step strip stops overflowing and
its labels become plain words (**S9**), and the jargon list from the 2026-10-29 register is cleared
(**S11**). They are here rather than earlier because Batch 3 changes most of these screens anyway,
and rewriting wording twice is wasted work.

### Batch 8 — the ITR-3 screens

Fixes **C5**, and closes the second half of **S4**.

**Not an engine item.** The engine builds ITR-3 today (corrected E1); what is missing is the screens
that ask about business income, turnover, presumptive section and capital gains, and the questions
ITR-3 needs for its declaration date.

Smaller than the first draft of this plan assumed, because no new engine maths is required for the
presumptive case. A **real** business profit (books, P&L) is still out of scope under D17 and needs
its own plan.

Until this batch is done, either the ITR-3 price comes off the page or the page says plainly that
ITR-3 is not available from the app yet.

---

## 7a. Every item, and where it is handled

Nothing found in this document is unassigned. This table exists so a reader can check that.

| Item | Batch |
|---|---|
| E1 ITR-3 unreachable **from the screens** | 8 (engine already works) |
| E2 Schedule AL missing | 6 |
| E3 ScheduleSI missing | 6 |
| E4 Crypto and winnings dropped | 6 |
| E5 Carried-forward loss ignored | 6 (with E6) |
| E6 Let-out loss above the ₹2L set-off cap still files ITR-1, losing the carry-forward | 6 (with E5) |
| E7 Employer detail needed on ITR-2/3 | 3 |
| E8 Presumptive refusal wording | 3 |
| R1 AIS not connected; 26AS and proofs have no reader | 2 (AIS), 4 (26AS), 5 (proofs) |
| R2 Prefill income refused; rows alone never reach the engine | 2 |
| R3 Prefill bank account dropped | 2 |
| R4 Only one Form 16 | 1 |
| R5 No per-document loop | 1 |
| R6 Valid non-Form-16 PDF not tested | 1 |
| R7 House property needed twice, in two shapes | 6 (with E6) |
| R8 MobileNo written as 0 and L1 accepts it | 3 (ask for mobile) + 7 (stop writing zero) |
| R9 Upstox and Angel One cannot be read at all | 1 (statement blocks) |
| R10 Zerodha and Groww carry no ISIN and no dates | 1 (ask for the tax P&L; allow the cells to be filled) |
| R11 ITR-2 needs an ISIN; ship an ISIN table | 1 (lookup), research in implementation |
| S1 Question ignored on the first screen | 1 |
| S2 Nothing resumes | 0 |
| S3 22 fields plus a declaration block, ungrouped | 3 |
| S4 Business and share-sale facts never asked | 1 |
| S5 No bank account | 3 |
| S6 No PIN | 3 |
| S7 No mobile | 3 |
| S8 Review shows one chapter | 7 |
| S9 Step strip overflows | 7 |
| S10 Form never shown | 1 |
| S11 Jargon | 7 — **closed 2026-11-05, `a024830`** |
| S12 CSS gate failure on uncommitted work | 0 — **closed 2026-11-01, `5744f9b`** |
| C1 "Closed tab picks up" false | 0 |
| C2 Detail wording false | 0 |
| C3 26AS drop promise | 4 (reader built; copy unchanged) |
| C4 80C/80D drop promise | 5 (reader built; copy unchanged) |
| C5 ITR-3 price | 8 (engine works; screens needed) |
| C6 ITR-4 price | 1 (form facts) + 3 (full sections) |
| C7 AIS claim | 2 |
| C8 Drop hint lists only three | 1 (then 4 and 5 make it complete) |
| C9 FAQ names 26AS and proofs | 4 and 5 |

---

## 8. What this register does not cover

- Whether the AY-2026 government utility accepts any of these files. That is D46, and it blocks
  confirmation of E2, E3, D28 and D29.
- Any item for a second assessment year (D4, D5).
- NRI, HUF, audit cases and crypto support. All refused by design in v1.
- The already-recorded UI findings L3, L4, L7, L16–L19 in
  `Docs/ITRBridge-ui-findings-2026-10-29.md`. They remain tracked there.
