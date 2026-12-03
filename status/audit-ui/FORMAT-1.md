# Format-1 — identity, IDs, dates, bank, contact and address (U002)

Read-only audit of every filing field in this scope, against the AY 2026-27
schemas in `data/cbdt/`. No source, test, data or config file was edited and
nothing was committed. The only new files are this report and the probe scripts
under `status/audit-ui/scratch/`.

Pages covered: start, resume, facts (the live "questions" group), details,
the unused questions scene, the 10-IEA answer, the automatic return-file
section, Aadhaar, refund use, and the automatic identity facts.

The schema patterns in these CBDT files are **not anchored** (JSON Schema
`pattern` matches a substring). I tested values through ajv exactly as
`src/core/validateSchemaL1.ts` runs it, instead of reading the patterns by eye.
That is why a few "obvious" defects are not reported: ajv accepts
`john+itr@gmail.com` and a 5-digit integer PIN.

## Schema evidence (commands and output)

Command (from the repo root):

```
node status/audit-ui/scratch/f1-evidence.cjs
```

Output:

```
## identity limits
PAN pattern            [A-Z]{5}[0-9]{4}[A-Z]
DOB pattern            ([12]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))
DOB description        Date of Birth of the Assessee format YYYY-MM-DD; maximum date allowed 2026-03-31
FirstName maxLength    25
MiddleName maxLength   25
SurName maxLength      75
Email maxLength        125
Email pattern          ([\.a-zA-Z0-9_\-])+@([a-zA-Z0-9_\-])+(([a-zA-Z0-9_\-])*\.([a-zA-Z0-9_\-])+)+
MobileNo               {"type":"integer","pattern":"[1-9]{1}[0-9]{9}|[1-9]{1}[0-9]{4,9}"}
PinCode                {"type":"integer","pattern":"[1-9]{1}[0-9]{5}"}
ResidenceNo maxLength  50
Locality maxLength     50
City maxLength         50
Address.required       ["ResidenceNo","LocalityOrArea","CityOrTownOrDistrict","StateCode","CountryCode","CountryCodeMobile","MobileNo","EmailAddress"]
FatherName maxLength   125
Place maxLength        50
ReceiptNo pattern      [0-9]{15}
OrigRetFiledDate       ([12]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))
BankName maxLength     125
BankAccountNo maxLen   20
BankAccountNo pattern  [a-zA-Z0-9]([/-]?(((\d*[1-9]\d*)*[a-zA-Z/-])|(\d*[1-9]\d*[a-zA-Z]*))+)*[0-9]*
IFSC pattern           [A-Z]{4}[0][A-Z0-9]{6}
Bank required          ["IFSCCode","BankName","BankAccountNo","AccountType","UseForRefund"]

## per-form enums
ITR-1 | Capacity ["S","R"] | AccountType ["SB","CA","CC","OD","NRO","OTH"] | 10-IEA "absent" | ReturnFileSec [11,12,13,14,16,17,18,20]
ITR-2 | Capacity ["S","R","K","A"] | AccountType ["SB","CA","CC","OD","NRO","CGAS","OTH"] | 10-IEA "absent" | ReturnFileSec [11,12,13,14,16,17,18,19,20]
ITR-3 | Capacity ["S","R","K","A"] | AccountType ["SB","CA","CC","OD","NRO","CGAS","OTH"] | 10-IEA ["Y","N"] | ReturnFileSec [11,12,13,14,16,17,18,19,20,21]
ITR-4 | Capacity ["S","R","K","P"] | AccountType ["SB","CA","CC","OD","NRO","OTH"] | 10-IEA ["Y","N","NA"] | ReturnFileSec [11,12,13,14,16,17,18,20]
ITR-1 Verification.required ["Declaration","Capacity","Place"]
ITR-2 Verification.required ["Declaration","Capacity"]
ITR-3 Verification.required ["Declaration","Capacity","Date","Place"]
ITR-4 Verification.required ["Declaration","Capacity","Place"]
ITR-1 AadhaarCardNo {"pattern":"[0-9]{12}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | required? false
ITR-2 AadhaarCardNo {"pattern":"[0-9]{12}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | required? false
ITR-3 AadhaarCardNo {"pattern":"[0-9]{12}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | required? false
ITR-4 AadhaarCardNo {"pattern":"[0-9]{12}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | required? false

## Address values through the real schema (ajv)
baseline                                             PASS
email 130 chars                                      FAIL [".EmailAddress should NOT be longer than 125 characters"]
email john+itr@gmail.com                             PASS
mobile 1234567890 (int)                              PASS
mobile 0123456789 (string)                           FAIL [".MobileNo should be integer"]
mobile missing                                       FAIL [" should have required property 'MobileNo'"]
pin 12345 (int, 5 digits)                            PASS
pin 012345 (string)                                  FAIL [".PinCode should be integer",".PinCode should match pattern \"[1-9]{1}[0-9]{5}\""]
pin missing                                          PASS
ResidenceNo 51 chars                                 FAIL [".ResidenceNo should NOT be longer than 50 characters"]
LocalityOrArea 51 chars                              FAIL [".LocalityOrArea should NOT be longer than 50 characters"]
CityOrTownOrDistrict 51 chars                        FAIL [".CityOrTownOrDistrict should NOT be longer than 50 characters"]
DOB 2026-03-31                                       PASS
DOB 2026-06-01                                       PASS
DOB 2027-01-01                                       PASS

## UI regex vs writer regex
pin     012345       UI pass | writer FAIL
pin     411001       UI pass | writer pass
mobile  0123456789   UI pass | writer FAIL
mobile  9876543210   UI pass | writer pass
```

Two more checks:

```
node status/audit-ui/scratch/f1-probe4.cjs
```

```
UI states: 38 schema enum: 38
schema codes missing from the UI: []
UI codes not in the schema: []
duplicate UI codes: []
code 99 in the UI is named: {"code":"99","name":"Foreign"}
```

`data/ui/states.en.json` therefore matches `StateCode` exactly; the only issue
is the "Foreign" name with country 91, which is U001 A9.

```
node status/audit-ui/scratch/f1-template.cjs
```

```
ITR-1 PinCode=9 MobileNo=1 EmailAddress=1 ResidenceNo=2 LocalityOrArea=2 CityOrTownOrDistrict=9 AadhaarCardNo=1 ReceiptNo=1 OrigRetFiledDate=1 UseForRefund=1 AccountType=1 CountryCodeMobile=1
ITR-2 PinCode=17 MobileNo=1 EmailAddress=1 ResidenceNo=3 LocalityOrArea=3 CityOrTownOrDistrict=14 AadhaarCardNo=1 ReceiptNo=1 OrigRetFiledDate=1 UseForRefund=1 AccountType=1 CountryCodeMobile=1
ITR-3 PinCode=20 MobileNo=1 EmailAddress=1 ResidenceNo=4 LocalityOrArea=4 CityOrTownOrDistrict=16 AadhaarCardNo=1 ReceiptNo=1 OrigRetFiledDate=1 UseForRefund=1 AccountType=1 CountryCodeMobile=1
ITR-4 PinCode=8 MobileNo=1 EmailAddress=1 ResidenceNo=2 LocalityOrArea=2 CityOrTownOrDistrict=8 AadhaarCardNo=1 ReceiptNo=1 OrigRetFiledDate=1 UseForRefund=1 AccountType=1 CountryCodeMobile=1
```

All the identity paths are in the utility key map; a missing PIN passes L3
because L3 only checks the values that exist, not the values that should.

## Page-by-page tables

### start

The page has no field with a format. It has two door buttons
(`src/ui/scenes/start/index.tsx:101-153`) and, on the landing page, a form
picker (`src/ui/scenes/_landingPage/FormPicker.tsx:26`). The door is stored as
`'papers' | 'empty' | null` (`src/ui/session/store.ts:36`, written at
`src/ui/scenes/_runner.tsx:1062,1067`); the picker returns one of the four form
names (`src/ui/scenes/_landingPage/data.ts:117-156`) and writes no filing
answer. Nothing on this page reaches the return.

### resume

No editable field and no filing field. `src/ui/scenes/resume/index.tsx:37-142`
shows counts, a progress bar, three row states and a "start new" confirm. The
only stored values are session counts, not schema values.

### facts (the live "questions" group)

The old `Questions` scene is not mounted; the live "questions" view renders
`Facts` (`src/ui/scenes/_runner.tsx:859-899,954-971`).

| Field (UI key / label) | Saved answer | Expected format | Format source | Current guard | Test | Status | Severity | Concrete bad input → smallest fix |
|---|---|---|---|---|---|---|---|---|
| `business` / "What do you earn from?" | `FilingFacts.business`, `professional` — `src/ui/session/record.ts:104-105` | one of business / professional / both / none, stored as two booleans; `'unsure'` is a separate saved state | `data/ui/facts.en.json:8-13`; `src/ui/scenes/facts/index.tsx:405-431` | fixed radio list, so no other value can be chosen | `test/ui/scenes/facts/index.test.tsx:174-189` | ok | — | none |
| `house` / "How many homes…" | `FilingFacts.house` — `record.ts:107`, copied to `answers.houseProperties` (`src/ui/scenes/_runner.tsx:874-878`) | 0, 1, 2, or "more" (3 or more) | `data/ui/facts.en.json:14-19`; `src/ui/scenes/facts/index.tsx:466-536` | fixed choice; `min={3} max={50}` on the count input | `test/ui/scenes/facts/index.test.tsx:253-285` | ok | — | none for the choice |
| house count / "Number of houses" | `FilingFacts.house` → `answers.houseProperties` (`src/ui/session/answers.ts:335`) | 3 to 50 | the input's `min={3} max={50}` — `src/ui/scenes/facts/index.tsx:515-516` | `src/ui/scenes/facts/index.tsx:519-525` checks only `< 3` | `test/ui/scenes/facts/index.test.tsx:271-284` (types 5 only) | too loose | medium | `999` → 999 property cards → see F1-4 |
| `shares` / "Did you sell shares…" | `FilingFacts.shares` — `record.ts:108` | yes / no / unsure | `data/ui/facts.en.json:5`; `src/ui/scenes/facts/index.tsx:434-465` | fixed three-button list | `test/ui/scenes/facts/index.test.tsx:295-305` | ok | — | none |
| `carriedLoss` / "…loss carried forward…" | `FilingFacts.carriedLoss` — `record.ts:109` | yes / no / unsure | `data/ui/facts.en.json:6`; `src/ui/scenes/facts/index.tsx:434-465` | fixed three-button list | `test/ui/scenes/facts/index.test.tsx:459` | ok | — | none |
| stops: `residence`, `crypto`, `lottery`, `farm`, `huf`, `foreign`, `debtFund` | `FilingFacts.stops` — `record.ts:110-114` | the seven ids, each ticked or not; "None of the above" clears the list | `data/ui/facts.en.json:24-32`; `src/ui/scenes/facts/index.tsx:125-133,541-625` | `STOP_IDS` matches the saved ids; any tick refuses (`src/ui/session/facts.ts:13-19`) | `test/ui/scenes/facts/index.test.tsx:465-479` | ok (the missing stops are U001 A2/A3/F10) | — | none |

### details

Saved answers, mapping and writer: `src/ui/session/answers.ts:760-853`
(`manualIdentity`, `revisedReturn`, `verification`) and
`src/sections/identity/index.ts:39-143`. The screen's format rule is one
function, `formatMessage`, at `src/ui/scenes/section/index.tsx:293-313`; it
checks `maxLength` first (only when the spec sets one), then the `format`, then
nothing else. Choice fields are skipped by `formatProblem`
(`src/ui/scenes/section/index.tsx:520`), so no choice is enum-checked on the
screen. L2 has no address, bank or PIN rule; its only identity rule checks that
the declaration block is complete (`src/core/L2.ts:91-127`).

| Field (UI key / label) | Saved answer (`answers.ts`) | Expected format | Format source | Current guard | Test | Status | Severity | Concrete bad input → smallest fix |
|---|---|---|---|---|---|---|---|---|
| `pan` / "PAN" | `181` | 10 chars, `[A-Z]{5}[0-9]{4}[A-Z]` | `PersonalInfo.PAN` (ITR-1/4), `PartA_GEN1.PersonalInfo.PAN` (ITR-2/3) | `section/index.tsx:307`; uppercased at `:643-645` | `test/ui/scenes/section/index.test.tsx:435-451` | ok | — | none |
| `revised` / "Return type" | `206` | "yes" or "no" | `data/ui/sections/details.en.json:8-19` (no schema field; drives `ReturnFileSec`) | fixed two-option list; required | `test/ui/scenes/section/details.test.tsx:843-852` | ok | — | the written section is U001 A1 / F9 |
| `originalAckNumber` / "Acknowledgement number of the original return" | `207` | exactly 15 digits | `FilingStatus.ReceiptNo`, pattern `[0-9]{15}` | screen: none; compile: `answers.ts:630` (unused), `:834`, `src/core/orchestrator.ts:748` | `test/ui/scenes/section/details.test.tsx:843-865`; `test/sections/identity/index.test.ts:188-192` | ok (late but loud) | — | `123` passes the screen and is refused at compile with a plain sentence |
| `originalFiledDate` / "Date the original return was filed" | `208` | real ISO date; not in the future; not after the filing date | `FilingStatus.OrigRetFiledDate`; `src/core/orchestrator.ts:753-761` | `section/index.tsx:298-300`; `orchestrator.ts:753-761` | `test/ui/scenes/section/details.test.tsx:843-852` | ok | — | none |
| `firstName` / "First name" | `182` | ≤ 25 chars, required by the app (optional in the schema) | `AssesseeName.FirstName.maxLength` 25 | `details.en.json:36`; `section/index.tsx:295-297` | `details.test.tsx:102`; `test/ui/session/sections.test.ts:130` | ok | — | none |
| `middleName` / "Middle name" | `183` | ≤ 25 | `AssesseeName.MiddleName.maxLength` 25 | `details.en.json:37`; `:295-297` | `details.test.tsx:103` | ok | — | none |
| `lastName` / "Last name" | `184` | ≤ 75, required | `AssesseeName.SurNameOrOrgName.maxLength` 75, minLength 1 | `details.en.json:38`; `:295-297` | `details.test.tsx:104` | ok | — | none |
| `dob` / "Date of birth" | `185` | ISO date, not after 2026-03-31 | `PersonalInfo.DOB` description; `src/core/age.ts:7` | screen: real date, not future (`section/index.tsx:298-300,329-345`); compile: `ageFromDob(dob, '2026-03-31')` at `orchestrator.ts:700-703` | `index.test.tsx:523-544` (future date) | ok (late refusal) | — | `2026-06-01` passes ajv and the screen, then compile refuses with a plain sentence |
| `email` / "Email address" | `187` | ≤ 125, schema email pattern | `Address.EmailAddress` | `section/index.tsx:304-306` checks the shape; no maxLength | `index.test.tsx:435-451` | too loose | low | 130-char email → DUPLICATE of U001 A10 |
| `mobile` / "Mobile number" | `188` | 10 digits, first digit 1-9 | `Address.MobileNo` integer, 5-10 digits starting 1-9; writer `src/sections/identity/index.ts:109` | `section/index.tsx:303` | `index.test.tsx:420-433` | too loose | medium | `0123456789` → F1-1 |
| `residenceNo` / "House or flat number" | `189` | 1-50 chars | `Address.ResidenceNo.maxLength` 50 | required only (`section/index.tsx:487-494`); no maxLength | none | too loose | low | 51 chars → F1-3 |
| `localityOrArea` / "Locality or area" | `190` | 1-50 chars | `Address.LocalityOrArea.maxLength` 50 | required only; no maxLength | none | too loose | low | 51 chars → F1-3 |
| `cityOrTownOrDistrict` / "City, town or district" | `191` | 1-50 chars | `Address.CityOrTownOrDistrict.maxLength` 50 | required only; no maxLength | none | too loose | low | 51 chars → F1-3 |
| `state` / "State" | `193` | one of the 37 codes or 99 (Foreign) | `Address.StateCode` enum; `data/ui/states.en.json` matches it exactly | 38-option list; name→code at `src/ui/session/states.ts:16-20`, used at `answers.ts:793` | `details.test.tsx:689-691` | wrong format (duplicate) | low | "Foreign" writes state 99 with country 91 → DUPLICATE of U001 A9 |
| `pinCode` / "PIN code" | `194` | 6 digits, first digit 1-9 | `Address.PinCode` integer; writer `src/sections/identity/index.ts:102` | `section/index.tsx:308` | `index.test.tsx:523-544` | too loose | medium | `012345` → F1-2 |
| `bankRows[].bankName` / "Bank name" | `172` | 1-125 chars | `BankDetailType.BankName.maxLength` 125 | `details.en.json:62`; `answers.ts:819` | `details.test.tsx:555` | ok | — | none |
| `bankRows[].accountNumber` / "Account number" | `173` | ≤ 20, CBDT pattern, at least one non-zero digit | `BankDetailType.BankAccountNo` | `details.en.json:63`; `answers.ts:547-551,816-821`; confirmation `:813-815` | `details.test.tsx:556,705-735` | ok | — | none (a 1-char account passes the schema; the retype confirmation is the practical guard) |
| `bankRows[].accountType` / "Account type" | `175` | ITR-1/4: SB, CA, CC, OD, NRO, OTH. ITR-2/3 also allow CGAS | `BankDetailType.AccountType` | `details.en.json:65-78` offers six values on every form | none | too loose (duplicate) | low | CGAS cannot be chosen on ITR-2/3 → DUPLICATE of U001 A11 |
| `bankRows[].ifsc` / "IFSC" | `174` | `[A-Z]{4}0[A-Z0-9]{6}` | `BankDetailType.IFSCCode` | `section/index.tsx:309`; uppercased at `:643`; `details.en.json:64` | `index.test.tsx:523-544`; `details.test.tsx:557` | ok | — | none |
| `bankRows[].confirmAccountNumber` / "Confirm account number" | `177` (`accountConfirmed`) | same text as the account number | local rule, not a schema field | `section/index.tsx:802-833,822`; compile `answers.ts:813-815` | `details.test.tsx:711-715` | ok | — | none |
| `fatherName` / "Father's name" | `202` | 1-125 chars | `Verification.Declaration.FatherName.maxLength` 125 | required only; no maxLength | none | too loose (duplicate) | low | 126 chars → DUPLICATE of U001 A10 |
| `capacity` / "Capacity" | `203` | ITR-1 S/R; ITR-2/3 S/R/K/A; ITR-4 S/R/K/P | `Verification.Capacity` enum | five options on every form; choices are skipped by `formatProblem` (`section/index.tsx:520`) | none | wrong format (duplicate) | high | ITR-1 + K → DUPLICATE of U001 A4 / F12 |
| `place` / "Place of declaration" | `204` | 1-50 chars; required on ITR-1/3/4, optional on ITR-2 | `Verification.Place` | required on every form; no maxLength | none | too loose (duplicate) | low | 51 chars → DUPLICATE of U001 A10; the ITR-2 "required" is only stricter than the schema |
| `declarationDate` / "Date of declaration" | `210` | real ISO date; ITR-3 only; empty means today | `Verification.Date` (required on ITR-3) | `details.en.json:97-104` (`appliesTo` ITR-3); `orchestrator.ts:900` | `index.test.tsx:33-47`; `details.test.tsx:800-810` | ok | — | none |
| refund use (no visible field) | derived — `answers.ts:827` | `"true"` on the refund row, `"false"` on the rest | `BankDetailType.UseForRefund` | first row is always the refund row; badge at `section/index.tsx:756-765` | `details.test.tsx:717-729` | ok | — | row order decides; no way to pick another row (not a format defect) |

### questions (the unused scene)

`src/ui/scenes/questions/index.tsx` is not imported anywhere in `src/`
(checked with `Select-String`); the live "questions" group is `Facts`. Its
`FIELDS` (`src/ui/scenes/questions/contract.ts:23-72`) would ask PAN, the three
names, DOB, email, mobile, the address, state, PIN, `tenIea`, father's name,
capacity and place with **no format check at all** (`onChange` only stores the
string, `index.tsx:29-53`), and its `tenIea`/capacity lists are the same
unfiltered five/three values. Because the scene is dead, this is not a live
defect; it would be one if the scene were mounted.

### 10-IEA (business page)

| Field (UI key / label) | Saved answer | Expected format | Format source | Current guard | Test | Status | Severity | Concrete bad input → smallest fix |
|---|---|---|---|---|---|---|---|---|
| `tenIea` / "Did you file Form 10-IEA to stay in the old regime?" | `answers.ts:211`; mapped at `:855-857`; written at `src/sections/identity/index.ts:56-63` | ITR-3: Y or N. ITR-4: Y, N or NA. ITR-1/2 have no such schema field. | `PartA_GEN1.FilingStatus.Form10IEAEarlierAYOldRegime` (ITR-3), `FilingStatus.Form10IEAEarlierAYOldRegime` (ITR-4) | fixed three-option list (`data/ui/sections/business.en.json:47-57`), required; no per-form filter | none | too loose (duplicate) | high | ITR-3 + "Not applicable" → L1 rejects the value → DUPLICATE of U001 F15 |

### return-file section (`ReturnFileSec`)

`ReturnFileSec` is not a visible field. The writer is
`src/sections/identity/index.ts:68-72`: it writes **17** (139(5), revised) only
when `ctx.revisedReturn` is present, and writes nothing otherwise, so the
skeleton's default **11** survives. `src/core/orchestrator.ts:856` writes the
due date but not the section. The schema is an integer enum:

- ITR-1 and ITR-4: 11, 12, 13, 14, 16, 17, 18, 20.
- ITR-2: the same plus 19.
- ITR-3: the same plus 19 and 21.

The values the writer emits (11 and 17) are inside every enum, so this is not
an invalid-value defect; it is the semantic defect U001 A1 (= REPORT F9)
already records: a belated original return says 11 while 234F is charged.
**DUPLICATE** — the new evidence here is only the per-form enum above.

### Aadhaar

Not asked anywhere. `PersonalInfo.AadhaarCardNo` is a 12-digit pattern and is
**not required on any of the four forms** (the node output above prints
`required? false` for all four). The app does not need to ask it. Not a finding.
The e-verification step that normally needs it is outside the JSON (the
download guide sends the person to the government utility).

### Automatic identity facts

| Field | Expected | Format source | Writer | Status | Severity |
|---|---|---|---|---|---|
| `PersonalInfo.Status` | "I" or "H" | `ITR-2/3` `Status` enum | `identity/index.ts:47-49` writes "I" for ITR-2/3/4 | ok | — |
| `FilingStatus.ResidentialStatus` | RES, NRI or NOR | `ITR-2/3` enum | hardcoded "RES" at `identity/index.ts:51` | wrong value for an RNOR → DUPLICATE of U001 A7 | low |
| `FilingStatus.SeventhProvisio139` | Y or N | `ITR-2/3` pattern | hardcoded "N" at `:52` | written-not-asked → DUPLICATE of U001 A2 / F10 | high |
| `FilingStatus.HeldUnlistedEqShrPrYrFlg` | Y or N | `ITR-2/3` required | never written; skeleton "N" | missing → DUPLICATE of U001 A3 / F10 | high |
| `PersonalInfo.SecondaryAdd` | Y or N | all four, required | never written; skeleton "N" | written-not-asked → DUPLICATE of U001 A8 | low |
| `FilingStatus.AsseseeRepFlg` | Y or N | ITR-1/4 required | never written; skeleton "N" | written-not-asked → DUPLICATE of U001 A6 / F11 | medium |
| `FilingStatus.ItrFilingDueDate` | ITR-1/2 `2026-07-31`; ITR-4 `2026-08-31`; ITR-3 one of `2026-08-31`/`2026-10-31`/`2026-11-30` | per-form pattern/enum | `orchestrator.ts:856` with `DUE_DATE` (`:83-89`) | ok | — |

## Summary per page

| Page | Fields checked | Fully guarded | Too loose — new | Too loose or wrong — duplicate of U001 | Wrong message |
|---|---|---|---|---|---|
| start | 0 format fields (2 doors + 1 picker) | — | 0 | 0 | 0 |
| resume | 0 (no editable field) | — | 0 | 0 | 0 |
| facts (live "questions") | 12 | 11 | 1 (house count) | 0 | 0 |
| questions (dead scene) | 28 (not mounted) | 0 | 0 live | 0 | 0 |
| details | 25 | 14 | 5 (mobile, PIN, 3 address lines) | 6 (email, state, father, capacity, place, account type) | 1 (the PIN message) |
| business (10-IEA) | 1 | 0 | 0 | 1 | 0 |
| return-file section | 1 | 0 | 0 | 1 | 0 |
| Aadhaar | 1 | 0 (not asked; schema optional) | 0 | 0 | 0 |
| automatic identity facts | 7 | 2 (Status, due date; return-file is counted above) | 0 | 5 | 0 |

"Too loose — new" means a format hole that changes a filed value or blocks a
return and is **not** in U001. "Duplicate" rows are not counted again.

## Findings

### Must fix

**None new in this scope.** Every blocking or high defect this audit touched is
already in U001:

- U001 A1 (= REPORT F9): a belated original return writes `ReturnFileSec` 11.
- U001 A4 (= REPORT F12): the capacity list offers values the selected form rejects.
- U001 A6 (= REPORT F11): a representative is written as "no representative".
- U001 F15: ITR-3 writes the 10-IEA answer "NA".
- U001 A2/A3/F10: the seventh-proviso, directorship, unlisted-share and 194N facts are never asked.

### Should fix

#### F1-1 — A 10-digit mobile with a leading zero passes the screen, is thrown away by the writer, and the return then fails the schema check on a required field (medium)

- Page and field: details, `mobile` / "Mobile number".
- Saved answer and mapping: `src/ui/session/answers.ts:188`, `:786`; writer `src/sections/identity/index.ts:107-114`.
- Expected: `Address.MobileNo` is an integer; the writer accepts `[1-9]\d{4,9}`, the schema says `[1-9]{1}[0-9]{9}` or `[1-9]{1}[0-9]{4,9}`. `MobileNo` is in `Address.required`.
- Current guard: `src/ui/scenes/section/index.tsx:303` uses `/^\d{10}$/`, which accepts a leading zero.
- Test: `test/ui/scenes/section/index.test.tsx:420-433` covers a short number; no leading-zero test.
- Concrete input: `0123456789`. The screen accepts it. `buildManualInputs` passes it as a string. The writer refuses it (`identity/index.ts:109`) and pushes `mobile "0123456789" is not a valid mobile number - not written`, so `MobileNo` is missing. L1 then fails with `ITR.ITR1.PersonalInfo.Address: should have required property 'MobileNo'` (schema probe above: `mobile missing` FAIL). The person sees a raw path on Fix these, not the phone field.
- Status: too loose. Severity: medium.
- Smallest fix: change the check to `/^[1-9]\d{9}$/` and make `section.badMobile` say the number does not start with 0.

#### F1-2 — A 6-digit PIN with a leading zero passes the screen, is thrown away by the writer, and the return goes out without a PIN (medium)

- Page and field: details, `pinCode` / "PIN code".
- Saved answer and mapping: `answers.ts:194`, `:794`; writer `src/sections/identity/index.ts:100-104`.
- Expected: `Address.PinCode` is an integer with pattern `[1-9][0-9]{5}`. `PinCode` is **not** in `Address.required`, so the schema and L3 do not notice a missing PIN (probe: `pin missing` PASS).
- Current guard: `src/ui/scenes/section/index.tsx:308` uses `/^\d{6}$/`, which accepts a leading zero.
- Test: `test/ui/scenes/section/index.test.tsx:523-544` covers `123`; no leading-zero test.
- Concrete input: `012345`. The screen accepts it. The writer refuses it and does not write `PinCode`; the only notice is the leftover `address.pinCode "012345" is not a 6-digit PIN - not written` on Fix these. The filed address has no PIN and every schema/utility check in the app stays green.
- Status: too loose, and the writer's sentence is wrong for this input (it is six digits). Severity: medium.
- Smallest fix: change the check to `/^[1-9]\d{5}$/` and change `section.badPin` to say a PIN does not start with 0. Do not add `required` to the schema field; the schema is the truth.

#### F1-4 — The "more than two homes" count accepts any number above 50, and the house screen then builds that many property cards (medium)

- Page and field: facts (the live "questions" group), the "Number of houses" box.
- Saved answer: `FilingFacts.house` — `src/ui/session/record.ts:107`, copied to `answers.houseProperties` at `src/ui/scenes/_runner.tsx:874-878`; the engine reads it at `answers.ts:1390`.
- Expected: the box itself declares `min={3} max={50}` (`src/ui/scenes/facts/index.tsx:515-516`).
- Current guard: `src/ui/scenes/facts/index.tsx:519-525` only rejects a value that is not finite or is below 3.
- Test: `test/ui/scenes/facts/index.test.tsx:271-284` types 5; there is no upper-bound test.
- Concrete input: choose "More than two", type `999`, press "Use this number". `house` becomes 999; the house section sets `propertyCount` from `houseProperties` (`src/ui/scenes/section/index.tsx:857-862`) and renders 999 full property cards (each with address, rent, loan and co-owner inputs), and `selectForm` receives `hpCount: 999`. The page becomes unusable.
- Status: too loose. Severity: medium.
- Smallest fix: reject or clamp above 50 in the same handler, for example `if (!Number.isFinite(value) || value < 3 || value > 50) return;`.

### Nice to have

#### F1-3 — Three address lines accept more than the schema's 50 characters (low)

- Page and fields: details, `residenceNo` / "House or flat number", `localityOrArea` / "Locality or area", `cityOrTownOrDistrict` / "City, town or district".
- Saved answer and mapping: `answers.ts:189-191`, `:788-792`; writer `src/sections/identity/index.ts:94-99`.
- Expected: each is `maxLength: 50` and each is in `Address.required`.
- Current guard: none for length. `formatMessage` checks `maxLength` only when the spec sets it (`src/ui/scenes/section/index.tsx:295-297`), and `data/ui/sections/details.en.json:42-44` sets none.
- Test: none for these three. `test/ui/scenes/section/details.test.tsx:102-104` covers the name fields only.
- Concrete input: a 51-character locality. The screen accepts it; L1 fails with `.LocalityOrArea should NOT be longer than 50 characters` (probe above), shown as a raw path.
- Status: too loose. Severity: low. This is the same class as U001 A10 (which names email, father's name and place); the orchestrator may merge them, but these three fields are not named in A10.
- Smallest fix: add `"maxLength": 50` to the three fields in `data/ui/sections/details.en.json`.

#### F1-5 — The bank card is called "optional" but the screen refuses to continue without it (low)

- Page and field: details, the bank group title `section.details.group.bank` = "Bank account (optional)" (`data/ui/copy.en.json:1048`, used at `src/ui/scenes/section/index.tsx:91`).
- Saved answer: `bankRows` — `answers.ts:196`.
- Expected: at least one bank row. `Refund.BankAccountDtls.AddtnlBankDetails` has `minItems: 1`, and `Refund` is required, so the bank is mandatory. The screen passes `bankRequired` (`src/ui/scenes/_runner.tsx:858,946`).
- Current guard: `src/ui/scenes/section/index.tsx:195-205` returns `section.details.bankRequired` when the list is empty.
- Test: `test/ui/scenes/section/details.test.tsx:731-750` covers a partial row; no test for the empty list versus the label.
- Concrete input: no refund due, no bank row, press Save → the card says optional but the screen blocks with "Add at least one bank account before continuing."
- Status: wrong message. Severity: low.
- Smallest fix: change the label to "Bank account" (or "Refund bank account") and drop "(optional)".

## Duplicates of U001 (not counted again)

| U001 id | Field(s) | New format evidence only |
|---|---|---|
| A1 / F9 | `ReturnFileSec` | It is an integer enum per form (ITR-1/4 11,12,13,14,16,17,18,20; ITR-2 adds 19; ITR-3 adds 19 and 21). The writer only writes 17; 11 is the skeleton default. |
| A4 / F12 | `capacity` | The enums are ITR-1 S/R, ITR-2/3 S/R/K/A, ITR-4 S/R/K/P. The screen offers all five on every form, and `formatProblem` skips every choice field (`section/index.tsx:520`), so no enum check exists. |
| A6 / F11 | `AsseseeRepFlg`, `AssesseeRep` | ITR-1/4 require the flag; the block requires `RepName`, `RepEmailID`, `CountryCodeRepMobileNo`, `RepMobileNo`. Neither is written. |
| A9 / F25 | `state`, country | `StateCode` accepts 99 and `CountryCode` accepts 91; the app writes both together for "Foreign". The state list itself matches the schema exactly (38/38, no extra or missing code). |
| A10 / F25 | `email`, `fatherName`, `place` | 125, 125 and 50 characters. The screen sets no `maxLength`; L1 fails on a 130-character email (probe above). The email shape itself is fine: ajv accepts `john+itr@gmail.com` because the schema pattern is not anchored. |
| A11 | `bankRows[].accountType` | ITR-2/3 allow CGAS; ITR-1/4 do not. The saved union (`answers.ts:175`) and the six options stop at NRO/OTH, so a CGAS account can only be recorded as OTH. |
| A2 / A3 / F10 | the seven stops | `data/ui/facts.en.json:24-32` still names only seven stops (residence, crypto, lottery, farm, huf, foreign, debtFund); no seventh-proviso, director, unlisted-share or 194N item. |
| A8 / F25 | `SecondaryAdd` | Required Y/N on all four forms; never written, so the skeleton's "N" survives. |
| F15 | `tenIea` | ITR-3 only allows Y/N; ITR-4 allows Y/N/NA. The app offers all three on both. |

## Verdict

**Verdict:** The identity path is schema-correct for ordinary input; the five new defects are all low or medium and none blocks a normal filer; every blocking identity defect in this scope is already in U001.

## Not checked

- The real 2026 utility import (D29). A missing PIN, a CGAS account written as
  OTH, or an email with a `+` may still be refused by the utility; only the
  schema and the key map were checked.
- A full browser run of the four forms, and `test/e2e-ui/*` (the Playwright
  config starts its own server; the visual baselines are D55). The claims about
  the screens come from the React tests and the source, not from a live click.
- The dead `Questions` scene's fields. It is not imported anywhere; its 28
  fields would be unguarded if it were mounted.
- Whether the utility requires Aadhaar for e-verification. The JSON schema does
  not require it and the app does not ask it.
- Other assessment years (D4/D5) and Schedule AL.
- The residence facts (U001 A7) and the four missing stop questions
  (U001 A2/A3/F10) were read only to confirm they are unchanged; they are not
  re-audited here.
- The schema patterns are unanchored. I tested values through ajv, but I did
  not test every malformed string, only the ones named in the findings.

## Tests run

```
npx vitest run test/ui/scenes/section/index.test.tsx test/ui/scenes/section/details.test.tsx test/sections/identity/index.test.ts
```

Result:

```
 Test Files  3 passed (3)
      Tests  97 passed (97)
```

Plus the three node probes quoted at the top
(`f1-evidence.cjs`, `f1-probe4.cjs`, `f1-template.cjs`, all under
`status/audit-ui/scratch/`). `f1-probe.cjs` and `f1-probe2.cjs` hold the wider
sweep used to rule out the email `+`, the state list and the bank-account
pattern.
