# UI-to-ITR JSON compliance audit — AY 2026-27

Read-only audit of every filing page in the app, field by field, against the
AY 2026-27 ITR-1/2/3/4 schemas in `data/cbdt/`. Four workers covered identity,
income, deductions/taxes and review/export; the orchestrator re-checked every
finding below against the cited UI spec, answer mapping, writer and schema.
No source file, test, data file or config was edited; nothing was committed.

Assumed use: one person, local browser, IndexedDB only, no server and no portal
credentials. Compliance is judged for the form the engine selected, not for all
four forms at once.

Sources of truth: `data/cbdt/ITR-{1,2,3,4}_2026_Main_*.json`,
`data/cbdt/templates/uploaditr{1..4}_2026.json`, the architecture write matrix,
`data/ui/sections/*.en.json`, `answers.ts`, the section writers and the deferred
register. Full evidence for each finding is in the four worker files:
`A-identity.md`, `B-income.md`, `C-deductions-taxes.md`, `D-review-export.md`.

## What the app does

The app reads papers (Form 16, prefill, broker, AIS, 26AS, deduction proofs,
bank interest, Form 12BB), asks the remaining facts, compiles both regimes,
runs L1 (schema), L2 (block rules) and L3 (utility key map), and lets the person
download one schema-valid JSON for the selected form. It never submits.

## Page coverage

start, resume, facts, details, questions, documents, extraction, dropHero,
docGuides, section pages (salary, house, other, shares, losses, business,
savings, paid), regimeCompare, review, fixThese, manualReview, downloadGuide and
the export/seal step. The engine can select ITR-1, ITR-2, ITR-3 or ITR-4; the
audit checked each field against the form that carries it.

## Per-page compliance matrix

| Page | Status | Main findings |
|---|---|---|
| start | partial | intake works; reader warnings are dropped (F23); a paper with no reader is transparently a typing fallback |
| resume | compliant | no filing field is asked |
| facts | partial | seventh-proviso, director, unlisted-share and 194N questions are missing (F10); RNOR wording (F25) |
| details | partial | capacity list and representative flag (F11, F12); second address (F25) |
| questions | not applicable | the scene is not mounted; the live details screen carries the same facts |
| documents | not compliant | batch drop keeps only the last paper (F6); batch classifier refuses real PDFs (F7); one-file-at-a-time path works |
| extraction | not applicable | unreachable; the runner says the old drop/guide screens are out of the flow |
| dropHero | not applicable | unreachable |
| docGuides | not applicable | unreachable |
| salary | not compliant | employer category hidden on ITR-1 (F4); employer address hidden when the guess becomes ITR-2 (F5); composition optional (F18) |
| house | compliant for the asked fields | deemed let-out is not offered; recorded as not checked |
| other | compliant | all six natures map to `ScheduleOS`/`OthersInc` |
| shares | not compliant | dates, quantity, values and 31-Jan-2018 FMV are optional or missing; only NSE equity can be typed (F3) |
| losses | partial | carry-forward is written, brought-forward set-off is not (F13) |
| business | partial | blank cash selects the higher cap (F17); ITR-3 Form 10-IEA "NA" is invalid (F15) |
| savings | not compliant | 80DD/80U/80DDB tiers (F2); 80D flags/tiers (F14); missing 80EE/EEA/EEB/80GGC/80GGA (F16); 80TTA/TTB source (F19); personal NPS (F20) |
| paid | not compliant | TDS/TCS year type/value (F1); 12 of 59 section codes (F24) |
| regimeCompare | partial | a saved old-regime choice survives the belated lock (F25) |
| review | partial | no unresolved warning or failed check is shown (F21); seals survive edits (F22) |
| fixThese | partial | source alerts appear as bare JSON paths (F8); a raw capacity failure has no Fix button (F12) |
| manualReview | compliant | every refusal reason is shown; answers export is labelled as answers, not as the return |
| downloadGuide / export / seal | compliant for covered cases | the file name, form and AY are right; subject to the upstream findings |

## Findings

### Must fix

**F1 — Paid TDS/TCS year is written with the wrong type and an invalid 2025 value (blocking).**
Page: paid, `tdsRows[].year` / `tcsRows[].year` (`data/ui/sections/paid.en.json:46-57,79-90`).
Mapping: `answers.ts:1340,1374` slices the display year to `"2025"`/`"2024"`.
Writer: `src/sections/tdsTcs/index.ts:63-70,85-94,109-120,142-166` writes it on
ITR-1/2/3/4. Schema: ITR-2/3 `definitions.DeductedYr` is an **integer** enum
2024..2008; ITR-4 is the **string** enum 2024..2008; only ITR-1 allows 2025.
A manual ITR-2/3/4 TDS or TCS row with the default `2025-26` fails L1
(`ITR.ITR2.ScheduleTDS2...DeductedYr: should be integer`); choosing 2024-25
still fails on ITR-2/3 because the writer emits a string. Concrete check:
ITR-2, one 94A bank-interest TDS row, default year → L1 false.
Smallest fix: omit the field for the current year on ITR-2/3/4, write a number
only for 2024 or earlier on ITR-2/3, and a string only for 2024 or earlier on
ITR-4; add L1 tests for each form.

**F2 — The tax math ignores the 80DD/80U/80DDB tier amounts (blocking).**
Page: savings (`data/ui/sections/savings.en.json:134-262`). Mapping:
`answers.ts:1073-1114` passes the typed amount and the detail. Writer:
`src/core/deductions.ts:283-293` caps the typed amount at ₹1,25,000 (80DD/80U)
or ₹1,00,000 (80DDB) and never reads `section80DD.nature`,
`section80U.nature` or `section80DDB.usrType`. The schedule writer uses the tier
(`src/sections/deductions/index.ts:220-268`), so the aggregate and the schedule
disagree. A normal-disability filer who types ₹1,25,000 gets a ₹1,25,000
deduction while the schedule says ₹75,000 — ₹50,000 too much, no L2 rule catches
it. A normal 80DDB patient with a ₹1,00,000 bill is blocked by L2 after the
schedule is capped to ₹40,000. Smallest fix: derive the allowed amount from the
detail tier and use the fixed statutory amount, with the typed figure as a
cross-check; require the tier answers when the gate is yes.

**F3 — The shares row is optional where the writer needs it, and has no FMV or asset-kind question (blocking).**
Page: shares (`data/ui/sections/shares.en.json:14-22`); only the name is
required. Mapping: `answers.ts:995-1012` turns a blank buy/sell value into 0 and
copies dates/qty only when typed. Writer: `classifyCG.ts:77-88,126-132` requires
both dates and the 31-Jan-2018 FMV for a pre-2018 112A row;
`capGains/index.ts:95` requires a quantity for every 112A row. A blank “Amount
bought” becomes a ₹0 cost with no warning (tax overstated); a pre-2018 purchase
cannot supply the FMV the writer demands; a blank date or quantity stops the
whole return on the manual-review screen. The page also has no “listed equity /
unlisted shares” choice, so only NSE-listed names resolve. Smallest fix: make
`buyDate`, `sellDate`, `buyValue` and `sellValue` required (and `qty` on the
112A forms, ITR-2/3), add the per-share FMV (shown only for a purchase on or
before 31 Jan 2018), and add the listed/unlisted choice.

**F4 — ITR-1 hides the employer category, so employer NPS is refused and the s.16(ii) allowance is lost (blocking).**
Page: salary, `salaryRows[].natureOfEmployment`
(`data/ui/sections/salary.en.json:66-82`); `appliesTo` excludes ITR-1. Mapping:
`answers.ts:1025-1045` throws “cannot mix government and private employer NPS”
when no row has a category; `form16Set.ts:141-145` writes no entertainment
allowance for a government employee. ITR-1 carries employer NPS (80CCD(2)) and
the s.16(ii) allowance, and its `EmployerCategory` accepts the same values.
Concrete case: ITR-1, ₹12,00,000 salary, ₹10,000 employer NPS, ₹6,00,000
basic+DA → the return is refused; a CGOV employee with ₹5,000 entertainment
allowance overpays ₹1,560. Smallest fix: show the field on ITR-1 when employer
NPS or an entertainment allowance is entered (or always), and let an unknown
category use the 10% cap with the existing warning.

**F5 — Employer address is hidden on an ITR-1 guess that becomes ITR-2, and L2 then blocks with no way to reveal it (blocking).**
Page: salary `employerAddress`/`employerCity`/`employerState`
(`data/ui/sections/salary.en.json:44-65`), `appliesTo` ITR-2/3/4.
`likelyForm` (`src/ui/session/form.ts:25-55`) returns ITR-1 for a truthful
facts set; `_runner.tsx:1182` passes that guess to `Section`, whose `applies()`
hides the fields. A current-year house-property loss above the s.71(3A) cap
makes `selectForm` choose ITR-2 (`src/modules/engine/gates.ts:136,169;
orchestrator.ts:730-733`), the salary writer skips the ScheduleS row
(`salary/index.ts:176-179`), and L2 fails with “confirm the employer
address/nature” (`rules.ts:50-62`) — fields the person cannot reveal. Concrete
case: ₹12,00,000 salary plus one let-out flat (rent ₹1,20,000, interest
₹4,50,000) → form ITR-2, `ScheduleS.Salaries` undefined, L2 false. Smallest
fix: show the fields whenever salary or a house property exists, or pass the
compiled form back after a manual-review stop.

**F6 — A batch drop of two papers stores only the last one (high).**
Page: Documents → “Add several papers at once”
(`src/ui/scenes/documents/BatchDrop.tsx:58-78`). `_runner.tsx:1091` passes
`readAndSeed(kind, file, session)` with the session captured at render;
`commitSlot` (`docWorkspace.ts:49-75,166-175`) rebuilds the document set from
that stale session. In a two-file drop the second commit removes the first
paper and the answers it seeded. Concrete case: drop two broker workbooks; both
cards say ready, the record holds one broker slot, and the first broker’s trades
are silently absent. Smallest fix: read the live record at write time
(`getSession()` in `readAndSeed`) instead of the captured session.

**F7 — The batch classifier cannot place the repository’s real PDFs, so the “several papers at once” path refuses a Form 16, 26AS, 12BB or bank-interest PDF (high).**
Page: Documents → batch zone (`BatchDrop.tsx:93-105`). `classifyBatch.ts:29-32`
decodes raw bytes and matches headings (`:61-66`); a real PDF stores its text in
a compressed stream, so the header is the only readable part. The repo’s own
samples (`test/fixtures/form16/cleartax_sample.pdf`,
`traces_partb_sample.pdf`, `test/fixtures/documents/form12bb_blank.pdf`) all
come back `unknown` and are never read; the one-file-at-a-time path uses the
right reader. The AIS reader already shows the working pattern
(`documents.ts:251-260`: detect `%PDF`, use `readLines`). Smallest fix: in
`sniffKind`, decode a PDF with `readLines` and run the heading tests over the
text; the existing tests use plain text named `.pdf`, which is why they miss it.

**F8 — A cross-source mismatch is shown as a bare JSON path, with neither amount nor source (high).**
Page: Fix these → “Please check” (`src/ui/scenes/fixThese/index.tsx:64-73`).
`journey.ts:428-434` adds `result.alerts.map((alert) => alert.path)`; the alert
carries both values and sources, but `humanMessage` (`messages.ts:33-39`) leaves
a path such as `deductionsOld.80c` unchanged. The screen that shows both values
(`extraction`) is unreachable. D12 promises a visible alert with both values and
sources. Concrete case: a Form 16 80C claim of ₹1,50,000 and a typed ₹1,00,000 —
the return writes ₹1,00,000 and Fix these lists only `deductionsOld.80c`.
Smallest fix: turn each alert into a sentence using `SourceAlert.used/other` and
the existing source labels, keeping `alert.path` as the acknowledgement id.

**F9 — A belated original return declares s.139(1) (`ReturnFileSec` 11) while charging the s.234F late fee (high).**
`src/sections/identity/index.ts:68-72` writes 17 only for a revision; the
orchestrator sets `filedLate` and charges 234F (`orchestrator.ts:773-776`), but
no writer sets 12 for an original return. `FilingStatus.ReturnFileSec` is
required on all four forms. Concrete case: an ITR-1 filed on 2026-09-15 (after
31 Jul) shows `returnFileSec: 11` and `LateFilingFee234F: 5000`. Smallest fix:
after the due date is written, set `ReturnFileSec = 12` when not revised and
`filedLate`; the revised path keeps 17.

**F10 — Seventh proviso, directorship, unlisted shares and s.194N are never asked; the flags are defaulted (high).**
`data/ui/facts.en.json:24-32` lists seven stops and omits the seventh-proviso
cash/deposit/travel/electricity tests, directorship, unlisted shares and 194N.
`identity/index.ts:50-53` hardcodes `SeventhProvisio139 = 'N'` on ITR-2/3 and
never writes `HeldUnlistedEqShrPrYrFlg` (the skeleton default is `N`);
`orchestrator.ts:718-735` passes `inputs.disqualifiers`, which no UI code ever
sets. Concrete case: a director of a private company with no extra income files
ITR-1 with no disqualifier; a person holding unlisted shares files ITR-2 with
`HeldUnlistedEqShrPrYrFlg: N`. Smallest fix: add the stops/answers and write the
flags; a “yes” to a denied situation must refuse, not default.

**F11 — A representative filing is written as “no representative” (high).**
Details → Capacity = Representative (`data/ui/sections/details.en.json:82-95`);
`answers.ts:849` passes it to `Verification.Capacity`;
`orchestrator.ts:897` writes it. Nothing writes `FilingStatus.AsseseeRepFlg`
(the skeleton default is `N`) or the `AssesseeRep` block, although
`AsseseeRepFlg` is required on ITR-1/4 and `AssesseeRep` requires the
representative’s name, email and mobile. Concrete case: an ITR-1 filed for a
parent says `Capacity: R` and `AsseseeRepFlg: N`. Smallest fix: ask the
representative’s details and write both the flag and the block, or refuse R/A on
the forms that cannot carry them.

**F12 — The Capacity list offers values the selected form rejects (high).**
`details.en.json:82-95` offers S/R/K/A/P on every form. The schema enums are
ITR-1 S/R, ITR-2/3 S/R/K/A, ITR-4 S/R/K/P. L1 rejects the extra values and Fix
these shows a raw ajv sentence with no Fix button (`fixThese/contract.ts:10-26`
has no capacity mapping). Concrete case: ITR-1 + K → `L1 false
ITR.ITR1.Verification.Capacity: should be equal to one of the allowed values`.
Smallest fix: filter the options by the likely/compiled form and add one
`humanMessage`/`fixTarget` rule to send the person to Your details.

**F13 — A brought-forward loss is never set off; only the carry-forward is written (high).**
Losses page (`data/ui/sections/losses.en.json:42-49`) asks for the amount still
to carry forward. `answers.ts:1278` builds `{ cylaBuckets: [], bfla: [], cfl:
rows }`; `lossoffset/index.ts:198-218` writes `ScheduleBFLA` only from the empty
`bfla`; the engine applies set-off only from `bfla`
(`modules/engine/losses.ts:262-345`). Concrete case: a prior-year LTCG loss of
₹1,00,000 set against this year’s ₹2,00,000 LTCG is never set off; the app taxes
the full ₹2,00,000 and overpays about ₹9,750. Smallest fix: ask for the
brought-forward amount (not the remainder), build `bfla` rows, and let the
existing engine write both `ScheduleBFLA` and the remaining `ScheduleCFL`.

**F14 — A blank 80D senior flag halves the deduction, and ITR-2/3 write zero in the required tier fields (high).**
`answers.ts:1059-1066` maps a blank `savings80DSenior`/`savings80DParentsSenior`
to `N`, capping a 65-year-old’s ₹50,000 premium at ₹25,000. On ITR-2/3 the
schedule requires `SelfAndFamily`, `SelfAndFamilySeniorCitizen`, `Parents` and
`ParentsSeniorCitizen`; `answers.ts` never sets `selfFamilyEligible`/
`parentsEligible`, so the writer (`deductions/index.ts:82-92`) leaves the
skeleton’s zeros while `EligibleAmountOfDedn` claims ₹25,000. Concrete case:
ITR-2, self premium ₹25,000, no parents → `SelfAndFamily: 0`, aggregate ₹25,000.
Smallest fix: derive the self senior flag from the DOB, require the parents’
flag when a parents premium is entered, and write the tier-capped eligible
amounts into both fields.

**F15 — ITR-3 writes the Form 10-IEA answer “NA”, which ITR-3 does not allow (high).**
The business screen requires `tenIea` with Y/N/NA
(`data/ui/sections/business.en.json:47-57`); `answers.ts:855-857` passes it and
`identity/index.ts:56-62` writes it on ITR-3. The ITR-3 enum is Y/N only (ITR-4
allows NA). Concrete case: an ITR-3 presumptive filer chooses “Not applicable”
→ L1 fails on `PartA_GEN1.FilingStatus.Form10IEAEarlierAYOldRegime`. Smallest
fix: on ITR-3 write the field only for Y or N; omit it for NA.

**F16 — 80EE/80EEA/80EEB, 80GGC and 80GGA have no screen at all (high).**
The savings screen stops at donations (`savings.en.json:310-345`); there is no
answer key, mapping or screen for these five items
(`answers.ts:180-459`). The writer already supports them
(`deductions/index.ts:311-465`), and the engine supports them
(`core/deductions.ts:295-310`), so a person with an 80EEA loan or a political
donation cannot claim it and overpays. Smallest fix: add the five field groups
and their mappings; if they are deliberately out of scope, say so on the page
and record a D row — silence is not allowed.

**F17 — Blank business cash silently becomes zero and selects the higher 44AD/44ADA cap (high).**
`business.en.json:39` leaves `businessCash` optional; `answers.ts:1191` reads a
blank as 0; `businessPresumptive/index.ts:14,27-32` then uses the ₹3Cr/₹75L cap
and the 6% floor. The statutory ₹2Cr/₹50L cap applies when cash exceeds 5% of
turnover. Concrete case: ₹2,50,00,000 turnover, ₹50,00,000 cash, ₹16,00,000
profit — with cash entered the return is outside 44AD; with a blank cash answer
it is accepted on the higher cap. Smallest fix: make `businessCash` required
(zero is a real answer) and keep the existing above-turnover refusal.

### Should fix

**F18 — Salary composition is optional on the page but required in every ITR-2/3 employer row (medium).**
`salary.en.json:30-33` leaves `salary17_1`, `perquisites17_2` and
`profits17_3` optional; `salary/index.ts:167-174` skips the employer row when
any is undefined, and `rules.ts:50-62` then blocks with a sentence about the
employer address. Concrete case: ITR-2, employer + gross ₹12,00,000 + TDS
₹40,000 and nothing else → no `ScheduleS.Salaries` row. Smallest fix: require
the three fields on ITR-2/3 and name the composition in the L2 sentence.

**F19 — One interest field mixes 80TTA and 80TTB (medium).**
The gate asks only about a savings account (`savings.en.json:17-25,86-93`);
`answers.ts:1051-1052` writes one amount, and the engine splits by age
(`core/deductions.ts:338-350`). A non-senior can put FD interest into 80TTA (not
allowed); a senior with only FD interest answers “no” and loses 80TTB.
Smallest fix: ask savings-account and deposit interest separately and map them
to 80TTA/80TTB.

**F20 — Personal NPS (80CCD(1)) is refused for a filer with no salary (medium).**
`answers.ts:1020-1023` requires `basicPlusDa` whenever `nps` is present, but a
business filer cannot open the salary section, and the engine already supports
the 20%-of-GTI branch (`core/deductions.ts:144-172`). Concrete case: ITR-4
44ADA profit ₹10,00,000, NPS ₹50,000, no salary → refused. Smallest fix: require
`basicPlusDa` only when salary exists.

**F21 — The review page shows no unresolved warning and no failed check (medium).**
`ReviewProps` (`review/contract.ts:37-55`) has no issue list; the only consumer
of the compile’s warnings and L1/L2/L3 errors is `fixClassification`
(`journey.ts:415-435`), used by Fix these and the download screen. A committed
result with a refund-bank must-fix looks exactly like a clean one until the
person reaches Fix these. Smallest fix: pass the two counts (and at most three
sentences) into Review and render one line linking to Fix these.

**F22 — A sealed figure stays “confirmed” after the person changes it (medium).**
`_runner.tsx:1242-1247` (and the facts/details paths) reset `reviewed` and
`downloaded` but not `sealedRows`; `vm.ts:107-113` keeps a row sealed. After
editing salary and recompiling, the gross-salary row still says “Confirmed” and
the journey shows the tax step as done. Smallest fix: add `sealedRows: []` to
the answer-change patches.

**F23 — A paper uploaded from the Start screen loses every warning its reader produced (medium).**
`Start.take` (`start/index.tsx:61-79`) keeps only a count or refusal reasons and
then `onRead` navigates away (`_runner.tsx:1066-1068`); `readAndSeed` returns
the reader warnings (`_runner.tsx:113-117`) but they are never shown or stored.
Concrete case: the prefill sample produces three warnings (ignored address
lines, combined interest, unknown key) and the person sees none. Smallest fix:
keep the receipt and render its warnings under the picked card before moving on.

**F24 — The paid TDS section list offers 12 of the 59/60 schema codes (medium).**
`paid.en.json:24-43` lists 12 codes; `data/tds-sections.json` has 59 (60 on
ITR-3). A person with 194Q, 194N, 194O, 194M or 194J(c) TDS cannot enter the
credit, so tax payable is overstated. Smallest fix: generate the options from
`data/tds-sections.json` for the likely form with a plain label per code, or at
minimum add the common missing ones and test every option against the enum.

### Nice to have

**F25 — Smaller screen, copy and test gaps (low).**
Grouped because each is small and independent; details are in the worker files:
the RNOR wording lets a resident-but-not-ordinarily-resident person skip the
residence stop (A6); `SecondaryAdd` is asserted `N` with no question (A7);
“Foreign” is offered as a state while the country is fixed to 91 (A8); email,
father’s name, place, employer address and city have no schema length guard
(A9, B9); DOB is not capped at 2026-03-31 (A10); ITR-4 asks for employer
address/city/state that it never writes (B8); a saved old-regime choice survives
the belated lock (C12); the TAN check ignores the real area-code prefix (C13);
some required paid fields have no destination on some forms (C14); the dependent
PAN has no format check (C15); the Playwright journey’s seal step targets the
unused `.seal-button`, so Review → Download has no passing browser guard (D10).

## Known cuts (not counted as findings)

| D | What remains |
|---|---|
| D1 | 234-I revised-return fee: the facts are collected, but the reviewer pass on the source is still pending; the flag is not a new bug here |
| D4 / D5 | only AY 2026-27 is supported; no other-year card or notice |
| D7 | slab-rate capital gains (`stcg_slab`) have no oracle golden; the writer refuses them |
| D8 | the browser PDF-worker check is still open; F7 is a classifier defect that fails before pdf.js is used |
| D17 | actual F&O/intraday business profit is refused by decision |
| D25 | the HRA worksheet is a cross-check only; Form 16’s 10(13A) figure stays authoritative |
| D26 | no masked AIS/bank/FD/home-loan samples yet; those readers are unproven |
| D29 | the JSON has not been round-tripped through the 2026 filing utility |
| D55 | the three `/app` visual baselines still show the old journey |

Also out of scope by decision: Schedule AL above ₹50 lakh (the pipeline refuses
before building), NRIs/RNORs, and `ScheduleSI`/`ScheduleVDA` v1 cuts.

## Top 5 to fix first

1. **F1 — paid TDS/TCS year.** Any manual ITR-2/3/4 credit can fail L1 today.
2. **F3 — shares row.** Blank values silently become zero cost; pre-2018 and
   unlisted sales cannot be entered.
3. **F2 — 80DD/80U/80DDB tiers.** The tax can be too low, and a normal 80DDB
   claim can be blocked.
4. **F6 + F7 — batch drop.** The “several papers at once” path loses papers or
   cannot read a real PDF.
5. **F9 + F10 + F11 — identity declarations.** A belated return, a
   representative, a director or an unlisted-share holder can be filed with a
   false declaration.

## Verdict

**Not ready for a real filing.** The pipeline emits schema-valid JSON for the
covered representative cases and the single-file document path works, but
several ordinary fact patterns either cannot be entered or are silently
misstated; fix the Must-fix list before any pilot.

## Tests and checks run

- Orchestrator: `npx vitest run test/core/e2e.test.ts` — 26 passed.
- Worker A: identity/UI tests 104 passed; e2e + answers 58 passed.
- Worker B: writers + pipeline 110 passed; section screens 153 passed.
- Worker C: tdsTcs/deductions/taxes/e2e 78 passed; businessPresumptive/
  identity/answers 56 passed.
- Worker D: core e2e 26 passed; review/fixThese/documents/etc. 164 passed.
- Schema probes by node against `data/cbdt/` (all four forms) for every cited
  path; Ajv checks for the ITR-2/3/4 `DeductedYr`, ITR-3 Form 10-IEA and the
  80D/80DD/80U/DDB required fields.
- No `.codegraph/` index exists in the repo, so no codegraph check was possible.

## Not checked

- The rendered review, Fix these, manual-review and download pages in a real
  browser. Loading them needs a full filing in IndexedDB; the real browser
  record was not overwritten and no second server was started.
- `test/e2e-ui/*`: the Playwright config starts its own build/preview server on
  port 4328; the audit did not start it. The visual baselines are D55.
- The 2026 filing utility import (D29); every JSON result is schema/L2/L3
  checked, not imported.
- The browser PDF worker (D8); the Node/pdf.js path is tested, the browser path
  is not.
- Other years (D4/D5) and real masked samples (D26).
- Every 80C/80E detail path, the 80G 10%-AGI rule and the 80DD/80U Form 10-IA
  utility rules; the worker C file records these as not re-audited.
- ITR-3/4 per-row rendering in the browser; the chapter tests and compiles are
  the evidence.
- No source, test, data or config file was edited; nothing was committed,
  pushed or stashed.
