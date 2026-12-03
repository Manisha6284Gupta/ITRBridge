# U002 — Field format matrix (AY 2026-27)

This is the consolidated format audit. The exhaustive per-field row tables are in
`FORMAT-1.md` (identity, IDs, dates, bank, contact and address) and
`FORMAT-2.md` (money, units, enums, section codes, paid/business/losses). Every
field row in those two files is counted in the page matrix below; the findings
here are the defects that survive the orchestrator re-check and the U001 dedupe.

Sources of truth: the four `data/cbdt/ITR-*_2026_Main_*.json` schemas, the
official upload key maps, the `data/ui/sections/*.en.json` and
`data/ui/facts.en.json` specs, `src/modules/validation/patterns.ts`,
`src/ui/session/answers.ts`, the section renderer, and the tests named in the
worker files. Read-only: no source, test, data or config file was edited.

## Page matrix

Counts: Format-1 examined 46 live rows (12 facts, 25 details, 1 10-IEA, 1
return-file section, 7 automatic facts); the 28 rows in the dead Questions scene
are listed but not counted. Format-2 examined 129 rows. A field can appear in
both files only where the pages overlap; the overlap is named in the worker
files. `New` counts the findings, not the rows (one finding can cover several
fields).

| Page | Fields checked | Guarded / clean | U001 duplicate | New finding | Main new defect |
|---|---:|---:|---:|---:|---|
| start | 0 format fields (2 doors, 1 picker) | — | 0 | 0 | — |
| resume | 0 editable fields | — | 0 | 0 | — |
| facts (live questions) | 12 | 11 | 0 | 1 | house count 999 renders 999 cards (F1-4) |
| details | 25 | 14 | 6 | 4 | mobile leading zero, PIN leading zero, three address lengths, bank label (F1-1, F1-2, F1-3, F1-5) |
| questions (dead scene) | 28 | — | — | — | not mounted; no live guard |
| salary | 23 | 13 | 9 | 1 | long employer/deductor/collector names (P-6) |
| house | 22 | 21 | 0 | 1 | address max 50 on ITR-2/3 where the schema allows 200 (P-9) |
| other | 2 | 2 | 0 | 0 | — |
| shares | 11 | 2 | 9 | 1 | sale before purchase is taxed as short-term (P-4) |
| losses | 4 | 4 | 0 | 0 | — |
| business | 6 | 4 | 1 | 1 | trade name max 75 (P-7); 10-IEA is U001 F15 |
| savings | 37 | 14 | 15 | 3 | 80E account 20/pattern, 80G text/PIN bounds, UDID 18 (P-3, P-5, P-10) |
| paid | 19 | 5 | 8 | 4 | BSR/serial drops the credit; challan date before 2025-04-01; year list; long names (P-1, P-2, P-6, P-8) |
| regimeCompare | 2 | 1 | 1 | 0 | saved old choice is U001 C12 |
| review / export | 3 | 3 | 0 | 0 | — |
| 10-IEA, return-file, Aadhaar, automatic facts | 10 | 2 | 8 | 0 | all U001 or schema-optional |

Totals: 175 live field rows examined; 15 new findings (0 blocking, 0 high, 7
medium, 8 low); 52 U001 duplicate entries are kept separate and are not counted
again (43 Format-2 field rows plus 9 grouped Format-1 entries); the 28
dead-scene rows are not counted.

### Summary per page: checked, guarded, unguarded, wrong

A field can be both a U001 duplicate and a new gap (for example a shares date
field); the `Both` note under the second table explains the overlap.

| Page | Fields checked | Fully guarded | Unguarded — new | U001 duplicate | Wrong message |
|---|---:|---:|---:|---:|---:|
| start | 0 format fields | — | 0 | 0 | 0 |
| resume | 0 editable fields | — | 0 | 0 | 0 |
| facts | 12 | 11 | 1 | 0 | 0 |
| details | 25 | 14 | 5 | 6 | 1 |
| questions (dead scene) | 28 | — | — | — | — |
| salary | 23 | 13 | 1 | 9 | 0 |
| house | 22 | 21 | 1 | 0 | 0 |
| other | 2 | 2 | 0 | 0 | 0 |
| shares | 11 | 2 | 2 | 9 | 0 |
| losses | 4 | 4 | 0 | 0 | 0 |
| business | 6 | 4 | 1 | 1 | 0 |
| savings | 37 | 14 | 8 | 15 | 0 |
| paid | 19 | 5 | 10 | 8 | 0 |
| regimeCompare | 2 | 1 | 0 | 1 | 0 |
| review / export | 3 | 3 | 0 | 0 | 0 |
| 10-IEA, return-file, Aadhaar, automatic facts | 10 | 2 | 0 | 8 | 0 |

Shares has 2 fields that are both new and U001-duplicated, paid has 4; that is
why those two rows add to more than the field count. The "wrong message" count
is the PIN message (F1-2); the bank label (F1-5) is a separate copy defect and is
listed with the new findings.

## New findings

| ID | Page / field | Expected | Current guard | Status | Severity |
|---|---|---|---|---|---|
| P-2 | paid, `advanceRows`/`selfAssessmentRows` BSR and serial | BSR 7 chars `[0-9]{3}[0-9A-Z]{4}`; serial 1–5 digits | none on the screen; the writer drops the row | too loose | medium |
| P-4 | shares, `buyDate` / `sellDate` | both real dates; sell not before buy | dates only checked for presence and shape | too loose | medium |
| F1-1 | details, `mobile` | integer `[1-9]` + 9 digits (or 5–9 after the first) | screen `/^\d{10}$/`; writer `[1-9]\d{4,9}` | too loose | medium |
| F1-2 | details, `pinCode` | integer `[1-9][0-9]{5}` | screen `/^\d{6}$/`; writer `[1-9]\d{5}` | too loose / wrong message | medium |
| P-1 | paid, challan `date` | on or after 2025-04-01, before filing | screen only rejects a future date; writer only `isRealDate` | too loose | medium |
| P-3 | savings 80E, loan account / lender | account 1–20 with the official pattern; lender 1–125 | none | too loose | medium |
| F1-4 | facts, “Number of houses” | 3–50 | handler rejects only < 3; `max=50` is a browser hint | too loose | medium |
| F1-3 | details, three address lines | 1–50 each | none | too loose | low |
| F1-5 | details, bank card label | the bank is required by the refund block | label says “optional”; screen blocks | wrong message | low |
| P-5 | savings 80G, donee name/address/city/PIN | 125 / 200 / 50 / 100000–999999 | no max; `/^\d{6}$/` accepts a leading zero | too loose | low |
| P-6 | salary/paid, long employer/deductor/collector names | 1–125 | none | too loose | low |
| P-7 | business, trade name | 1–75 | none | too loose | low |
| P-8 | paid, TDS/TCS year list | 2025..2008 on ITR-1; 2024..2008 on ITR-2/3/4 | only 4 options | too strict | low |
| P-9 | house, address | 1–50 on ITR-1/4; 1–200 on ITR-2/3 | 50 on every form | too strict | low |
| P-10 | savings 80DD/80U, UDID | 1–18 | none | too loose | low |

## Findings grouped

### Must fix

**No new must-fix finding in U002.** The format audit found no new blocking or
high defect. The must-fix findings in this scope are still the U001 ones:
F1 (paid TDS/TCS year), F2 (80DD/80U/80DDB tiers), F3 (shares row/FMV),
F4 (ITR-1 employer category), F5 (hidden employer address), F13 (brought-forward
loss), F17 (blank business cash). They are listed in the duplicates table and
are not counted again.

### Should fix

**P-2 — A mistyped BSR code or challan serial drops the whole tax credit (medium).**
Page: paid, `advanceRows[].bsrCode`/`serial` and `selfAssessmentRows[].bsrCode`/`serial`
(`data/ui/sections/paid.en.json:102-103,116-117`: text, no `format`, no
`maxLength`). Answer/mapping: `answers.ts:257-258,1287-1293` checks only that the
values are present. Writer: `src/sections/taxes/index.ts:35-42` rejects a bad BSR
or serial and drops the row; `:32-34` only names a missing value. Expected:
`TaxPayment.BSRCode` = `[0-9]{3}[0-9A-Z]{4}`; `TaxPayment.SrlNoOfChaln` = 1–5
digits, integer ≤ 99999 (`src/modules/validation/patterns.ts:6-7`). Concrete:
BSR `123456` or serial `123456` passes the screen; the writer drops the row; a
₹50,000 advance-tax credit is missing and the tax payable is overstated. The
person sees only a late compile warning. Status: too loose. Smallest fix: add
`format: 'bsr'` and `format: 'challan'` to `src/ui/session/sections.ts:45-46`
and to `formatMessage` (`section/index.tsx:302-312`), using the existing
`BSR_CODE`/`CHALLAN_SERIAL`; add a screen test.

**P-4 — A share sale dated before its purchase is filed as a short-term gain (medium).**
Page: shares, `buyDate`/`sellDate` (`data/ui/sections/shares.en.json:17-18`).
Answer/mapping: `answers.ts:67-68,1011-1012`. Writer:
`src/modules/engine/classifyCG.ts:77-88` checks presence and shape only; `:190-193`
decides 111A/112A from “sell later than buy + 12 months”. The schema has no date
field in `Schedule112A115ADType` and no cross-field rule, so L1 cannot catch it.
Concrete: buy `2025-12-01`, sell `2025-06-01` (swapped), sale ₹5,00,000, cost
₹2,00,000 → a ₹3,00,000 short-term gain at 20%; the real purchase was
`2024-12-01`, so the correct treatment is 112A at 12.5%. Status: too loose.
Smallest fix: in `classifyCG.requireDates`, throw `CG_DATE_ORDER` when the sell
date is before the buy date; add one test. This also protects broker rows.

**F1-1 — A 10-digit mobile with a leading zero passes the screen and is then thrown away (medium).**
Page: details, `mobile` (`data/ui/sections/details.en.json:41`; `format: mobile`).
Answer/mapping: `answers.ts:188,786`; writer `src/sections/identity/index.ts:107-114`.
Expected: `Address.MobileNo` is an integer `[1-9][0-9]{9}` or `[1-9][0-9]{4,9}`,
and `MobileNo` is required. Current guard: `section/index.tsx:303` uses
`/^\d{10}$/`, which accepts a leading zero. Concrete: `0123456789` passes the
screen; `buildManualInputs` passes the string; the writer refuses it and pushes
`mobile “0123456789” is not a valid mobile number - not written`; L1 then fails
`PersonalInfo.Address: should have required property 'MobileNo'`, shown as a raw
path. Status: too loose. Smallest fix: `/^[1-9]\d{9}$/`, and make
`section.badMobile` say the number does not start with 0.

**F1-2 — A 6-digit PIN with a leading zero passes the screen and the return goes out without a PIN (medium).**
Page: details, `pinCode` (`data/ui/sections/details.en.json:53`; `format: pin`).
Answer/mapping: `answers.ts:194,794`; writer `src/sections/identity/index.ts:100-104`.
Expected: `Address.PinCode` is an integer `[1-9][0-9]{5}`. `PinCode` is not in
`Address.required`, so L1 does not notice a missing PIN. Current guard:
`section/index.tsx:308` uses `/^\d{6}$/`. Concrete: `012345` passes; the writer
refuses it (“not a 6-digit PIN”, which is the wrong sentence: it is six digits)
and writes no PIN; the only notice is a leftover. Status: too loose / wrong
message. Smallest fix: `/^[1-9]\d{5}$/` and a message that says a PIN does not
start with 0. Do not make the schema field required; the schema is the truth.

**P-1 — A challan paid before 1 April 2025 is accepted and written (medium).**
Page: paid, `advanceRows[].date` / `selfAssessmentRows[].date`
(`data/ui/sections/paid.en.json:104,118`). Answer/mapping:
`answers.ts:257-258,1283-1303`. Writer: `src/sections/taxes/index.ts:43-46`
checks only `isRealDate`; `:54` writes `DateDep`. Expected: a real
`YYYY-MM-DD` date on or after 2025-04-01, before filing (the `DateDep` description
in all four schemas; the `pattern` only checks the shape). Current: the screen
rejects only a future date (`section/index.tsx:298-301`); the writer checks only
a real calendar date. Concrete: an advance-tax row of ₹50,000 dated
`2024-03-15` passes the screen and the writer and L1; the JSON carries a
previous-year challan. Status: too loose. Smallest fix: in `answers.ts`
`payment()`, refuse `row.date < '2025-04-01'` with a plain sentence; add one test.

**P-3 — The 80E education-loan account has no length or pattern check (medium).**
Page: savings → 80E, `savings80EAccount` / `savings80ELender`
(`data/ui/sections/savings.en.json:280-291`: text, no `format`, no `maxLength`).
Answer/mapping: `answers.ts:309-310,1116-1136`. Writer:
`src/sections/deductions/index.ts:114-122` writes both exactly as typed. Expected:
`Schedule80E.Schedule80EDtls[].LoanAccNoOfBankOrInstnRefNo` max 20 + official
pattern; `BankOrInstnName` max 125. Current: none; the house-loan account already
has `format: bankAccount` and max 20, but 80E does not. Concrete: account
`HDFC00012345678901234` (24 characters) is accepted, written raw, and L1 fails
`should NOT be longer than 20 characters`; a 126-character lender name fails the
same way. Status: too loose. Smallest fix: add
`"maxLength": 20, "format": "bankAccount"` to the account field and
`"maxLength": 125` to the lender; add a screen test.

**F1-4 — The “more than two homes” count accepts any number above 50 (medium).**
Page: facts, the “Number of houses” box (`src/ui/scenes/facts/index.tsx:512-525`).
Saved answer: `FilingFacts.house` (`record.ts:107`), copied to
`answers.houseProperties` (`_runner.tsx:874-878`), read at `answers.ts:1390`.
Expected: the box declares `min={3} max={50}` (`facts/index.tsx:515-516`).
Current: the handler rejects only a value that is not finite or below 3
(`:519-525`); 999 passes, the house section renders 999 property cards, and
`selectForm` receives `hpCount: 999`. Status: too loose. Smallest fix: add
`|| value > 50` to the handler (or clamp).

### Nice to have

**F1-3 — Three address lines accept more than the schema's 50 characters (low).**
Details, `residenceNo`/`localityOrArea`/`cityOrTownOrDistrict`
(`details.en.json:42-44`; `answers.ts:189-191,788-792`; writer
`identity/index.ts:94-99`). Each is max 50 and required. No length guard; a
51-character locality is accepted and L1 fails `LocalityOrArea should NOT be
longer than 50 characters`. Smallest fix: add `"maxLength": 50` to the three
fields.

**F1-5 — The bank card is called “optional” but the screen refuses to continue without it (low).**
Details, the bank group title `section.details.group.bank` = “Bank account
(optional)” (`copy.en.json:1048`, used at `section/index.tsx:91`). The refund
block requires `BankAccountDtls.AddtnlBankDetails` with `minItems 1`, and the
screen passes `bankRequired`; `section/index.tsx:195-205` blocks an empty list.
The label is wrong, not the rule. Smallest fix: change the label to “Bank
account” or “Refund bank account”.

**P-5 — 80G donee text and PIN have no bounds (low).**
Savings → donations, `doneeName`/`addrDetail`/`city`/`pinCode`
(`savings.en.json:318-329`; `answers.ts:316,1144-1173`; writer
`deductions/index.ts:159-174`). Expected: name 125, address 200, city 50, PIN
100000–999999. Current: `/^\d{6}$/` only; no max. Concrete: a 126-character
trust name, a 201-character address, a 51-character city, or PIN `012345`
(becomes 12345 and fails `>= 100000`). Smallest fix: add the three maxLengths and
change the PIN check to `/^[1-9]\d{5}$/`.

**P-6 — A long employer, deductor or collector name fails L1 with no field error (low).**
Salary `salaryRows[].employerName`, paid `tdsRows[].deductorName`,
`tcsRows[].collectorName` (`salary.en.json:14`, `paid.en.json:15,68`; no
`maxLength`). Expected 1–125. A 126-character legal name is accepted, written,
and L1 fails `should NOT be longer than 125`. Smallest fix: add
`"maxLength": 125` to the three fields.

**P-7 — A long business trade name fails L1 (low).**
Business `businessName` (`business.en.json:20-24`; `answers.ts:320,1200-1203`;
writer `businessPresumptive/index.ts:127-137`). Expected 1–75
(`NameOfBusiness`). A 76-character name fails L1. Smallest fix: add
`"maxLength": 75`.

**P-8 — The TDS/TCS year list offers 4 of the 18 allowed years (low, too strict).**
Paid `tdsRows[].year`/`tcsRows[].year` (`paid.en.json:46-57,79-90`). The schema
allows 2025..2008 on ITR-1 (18 values) and 2024..2008 on ITR-2/3/4 (17); the
screen offers 2025-26..2022-23. A TDS credit deducted in 2021-22 cannot be entered
truthfully. This is separate from U001 F1 (the wrong type and invalid 2025
value); it is the missing older options. Smallest fix: add the older options or
generate the list from the schema, keeping the F1 type fix.

**P-9 — A house address over 50 characters is refused on ITR-2/3, where the schema allows 200 (low, too strict).**
House `house[].addrDetail` (`house.en.json:47` `maxLength: 50`;
`houseValidation.ts:51`). Expected 50 on ITR-1/4 and 200 on ITR-2/3
(`AddressDetailWithZipCode.AddrDetail`). A 60-character address is refused on
ITR-2/3 though the schema accepts it. Smallest fix: pass the likely form into
`houseProblem` and use 200 for ITR-2/3; raise the spec max and let the page
enforce 50 on ITR-1/4.

**P-10 — A UDID longer than 18 characters fails L1 (low).**
Savings `savings80DDUdid`/`savings80UUdid` (`savings.en.json:225-230,257-262`;
`answers.ts:301,306,1100,1111`; writer `deductions/index.ts:231,247`). Expected
max 18; no guard. A 19-digit UDID fails L1. Smallest fix: add
`"maxLength": 18` to both fields.

## U001 duplicates (still open, not counted again)

The full duplicate tables are in `FORMAT-1.md` (9 entries) and `FORMAT-2.md`
(43 field rows). The U001 findings that remain open and are **not** new here:
F1 (TDS/TCS year), F2 (80DD/80U/80DDB tiers), F3 (shares row), F4 (ITR-1
employer category), F5 (hidden employer address), F13 (brought-forward loss),
F14 (80D flags/tiers), F15 (ITR-3 10-IEA “NA”), F16 (80EE/80GGC/80GGA no screen),
F17 (blank business cash), F18 (salary composition), F19 (80TTA/TTB), F20 (NPS
no salary), F24 (paid section list), plus A1/A2/A3/A4/A6/A8/A9/A10/A11, B9/B10,
C12/C13/C14/C15. The new files add only format evidence to these; the fix list
is unchanged.

## Re-check notes

The orchestrator re-checked the retained claims against the schema and the code:
- `Address.required` includes `MobileNo`; `MobileNo` is an integer
  `[1-9]{1}[0-9]{9}|[1-9]{1}[0-9]{4,9}`; `PinCode` is `[1-9]{1}[0-9]{5}` and is
  not required (node output, this audit).
- `AddressDetailWithZipCode.AddrDetail` is max 50 on ITR-1 and max 200 on ITR-2
  (node output).
- `Schedule80E...LoanAccNoOfBankOrInstnRefNo` is max 20 with the official pattern
  (node output); `Schedule80DD.UDIDNum` is max 18.
- `facts/index.tsx:515-525` has `max={50}` but no upper-bound check; 999 is
  accepted.
- `classifyCG.requireDates` (`classifyCG.ts:77-88`) checks presence and shape
  only; no order check.
- `taxes/index.ts:35-46` checks BSR/serial/date shape; the screen has no BSR or
  serial format.
- The mobile/PIN screen checks are `/^\d{10}$/` and `/^\d{6}$/`
  (`section/index.tsx:303,308`).

The worker files' node commands and outputs are retained in `FORMAT-1.md` and
`FORMAT-2.md`. The orchestrator re-ran the representative tests:
`npx vitest run test/ui/scenes/section/index.test.tsx test/ui/scenes/section/details.test.tsx test/sections/identity/index.test.ts`
→ 3 files, 97 passed; and `npx vitest run test/sections test/modules test/core`
→ 66 files, 896 passed. (`FORMAT-2.md`'s own run was a narrower subset; the
896-test run is the orchestrator's re-check.)

## Verdict

**Verdict:** The format layer is mostly guarded: no new blocking or high defect
was found in U002. The two new medium defects that can change a filed amount are
the paid BSR/serial guard (a mistyped code silently drops a tax credit) and the
share date order (a swapped date can tax a long-term gain as short-term). The
U001 must-fix findings remain the real blockers.

## Not checked

- The real 2026 filing utility import (D29). A missing PIN, a CGAS account
  written as OTH, an unanchored schema pattern, or a previous-year challan may
  still be refused by the utility; only the schema and the key map were checked.
- A live browser run (the UX-1/UX-2 workers cover the behaviour; the format files
  use the React tests and the source).
- The dead `Questions` scene: it is not mounted; its 28 rows would be unguarded
  if it were.
- Other assessment years (D4/D5), Schedule AL, and whether the utility requires
  Aadhaar for e-verification.
- The exact utility handling of the unanchored CBDT `pattern`s (for example
  `john+itr@gmail.com` and a 5-digit integer PIN pass L1) was not checked.
