# A — Identity and About you

Scope: read-only audit of the identity path — start, resume, About you (facts), details (identity and bank), the identity section, return-type/form selection, the declaration questions and verification facts — against the four AY 2026-27 schemas. Files read are cited in the table and findings; the main ones are `AGENTS.md`, `status/tasks/U001.md`, `Docs/ITRBridge-architecture.md` §5–§6, `status/audit-ui/brief-A.md`, `data/ui/facts.en.json`, `data/ui/sections/details.en.json`, `data/ui/sections/business.en.json`, `data/ui/copy.en.json`, `data/ui/states.en.json`, `src/ui/scenes/start/`, `resume/`, `facts/`, `questions/`, `section/`, `src/ui/session/answers.ts`, `facts.ts`, `form.ts`, `journey.ts`, `record.ts`, `src/sections/identity/`, `src/core/orchestrator.ts`, `src/core/summaries.ts`, `src/core/L2.ts`, `src/modules/engine/gates.ts`, `src/modules/types/index.ts`, `src/modules/parsers/prefill.ts`, and `data/cbdt/ITR-{1,2,3,4}_2026_*.json`.

## Field table

### Start and resume

| Page | UI key / label | UI spec `file:line` | Saved answer key (`answers.ts:line`) | Mapping `file:line` | Writer `file:line` | ITR JSON path(s), form(s) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| Start | none — two doors only | `src/ui/scenes/start/index.tsx:24-33` | none | none | none | none | not applicable | no filing field is asked | not applicable | — |
| Resume | none — saved-work summary only | `src/ui/scenes/resume/index.tsx:37-142` | none | none | none | none | not applicable | no filing field is asked | not applicable | — |

### About you — questions (facts)

| Page | UI key / label | UI spec `file:line` | Saved answer key (`answers.ts:line`) | Mapping `file:line` | Writer `file:line` | ITR JSON path(s), form(s) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| Facts: income | `business` / `facts.income` ("What do you earn from?") | `data/ui/facts.en.json:3`; `src/ui/scenes/facts/index.tsx:405-431` | `FilingFacts.business` / `professional` — `src/ui/session/record.ts:104-105` (not `answers.ts`) | `src/ui/scenes/_runner.tsx:869-887` saves the facts; `src/ui/session/journey.ts:226` uses them to open screens | none (form choice only: `src/modules/engine/gates.ts:163-168`) | none directly; changes `Form_ITRx` name via `selectForm` | required to finish the facts group | yes/no/Not sure; business/professional split | compliant | — |
| Facts: house | `house` / `facts.house` | `data/ui/facts.en.json:4`; `src/ui/scenes/facts/index.tsx:466-536` | `FilingFacts.house` — `record.ts:107`; `answers.ts:335` (`houseProperties`) | `src/ui/scenes/_runner.tsx:874-878`; `src/ui/session/answers.ts:1390` | none (form choice only: `src/modules/engine/gates.ts:139` (`hpCount`)) | none directly; selects ITR-2 when more than two | required count | 0 / 1 / 2 / more or a number 3–50 | compliant | — |
| Facts: shares | `shares` / `facts.shares` | `data/ui/facts.en.json:5`; `src/ui/scenes/facts/index.tsx:434-465` | `FilingFacts.shares` — `record.ts:108` | `src/ui/session/form.ts:42` (likely form only); `src/ui/session/journey.ts:226,368` | none | none directly; the real form uses the entered CG rows | required answer | yes/no/Not sure; opens the shares screen | compliant (prompt only; the final form uses the rows) | — |
| Facts: carried loss | `carriedLoss` / `facts.loss` | `data/ui/facts.en.json:6`; `src/ui/scenes/facts/index.tsx:434-465` | `FilingFacts.carriedLoss` — `record.ts:109` | `src/ui/session/form.ts:39`; `src/ui/session/journey.ts:226` | none | none directly; the loss rows drive the form | required answer | yes/no/Not sure | compliant (prompt only) | — |
| Facts: stops | `residence`, `crypto`, `lottery`, `farm`, `huf`, `foreign`, `debtFund` | `data/ui/facts.en.json:24-32`; `src/ui/scenes/facts/index.tsx:541-625` | `FilingFacts.stops` — `record.ts:110-114` | `src/ui/session/facts.ts:13-19` (`factsStop`); `src/ui/scenes/facts/index.tsx:303` | none (refusal) | none | conditional refusal list | any ticked box refuses the filing | compliant, except the RNOR wording in finding A7 | — |

### About you — details (identity and bank)

| Page | UI key / label | UI spec `file:line` | Saved answer key (`answers.ts:line`) | Mapping `file:line` | Writer `file:line` | ITR JSON path(s), form(s) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| Details: PAN | `pan` / "PAN" | `data/ui/sections/details.en.json:7`; card `src/ui/scenes/section/index.tsx:55-63` | `answers.ts:181` | `answers.ts:776` | `src/sections/identity/index.ts:84` | `PersonalInfo.PAN` (ITR-1/4); `PartA_GEN1.PersonalInfo.PAN` (ITR-2/3) | required | typed, uppercased and pattern-checked on blur (`section/index.tsx:307,643-645`) | compliant | — |
| Details: return type | `revised` / "Is this a revised return?" | `details.en.json:8-19` | `answers.ts:206` | `answers.ts:833-844` | `src/sections/identity/index.ts:68-72` | `FilingStatus.ReturnFileSec`, `ReceiptNo`, `OrigRetFiledDate` (root on ITR-1/4; `PartA_GEN1.FilingStatus` on ITR-2/3) | conditional: required yes/no; revised fields required when yes | yes/no; writes section 17 and the original facts | compliant (D1 source review still open) | — |
| Details: original ack | `originalAckNumber` / "Acknowledgement number of the original return" | `details.en.json:20-27` | `answers.ts:207` | `answers.ts:834-843` | `src/sections/identity/index.ts:69-70` | `FilingStatus.ReceiptNo` (same four forms) | conditional on revised = yes | collected; 15 digits checked at compile (`answers.ts:630,834`), not on the screen | compliant (loud compile error) | — |
| Details: original date | `originalFiledDate` / "Date the original return was filed" | `details.en.json:28-35` | `answers.ts:208` | `answers.ts:840-843` | `src/sections/identity/index.ts:71` | `FilingStatus.OrigRetFiledDate` | conditional on revised = yes | collected ISO date; checked in `orchestrator.ts:753-766` | compliant | — |
| Details: first name | `firstName` / "First name" | `details.en.json:36` | `answers.ts:182` | `answers.ts:778-783` | `src/sections/identity/index.ts:78` | `AssesseeName.FirstName` | optional in the schema (only surname is required); app requires it | typed; 25-character limit | compliant | — |
| Details: middle name | `middleName` / "Middle name" | `details.en.json:37` | `answers.ts:183` | `answers.ts:781` | `src/sections/identity/index.ts:80` | `AssesseeName.MiddleName` | optional | typed only when present | compliant | — |
| Details: last name | `lastName` / "Last name" | `details.en.json:38` | `answers.ts:184` | `answers.ts:782` | `src/sections/identity/index.ts:82` | `AssesseeName.SurNameOrOrgName` | required | typed; 75-character limit | compliant | — |
| Details: DOB | `dob` / "Date of birth" | `details.en.json:39`; `section/index.tsx:354-433` | `answers.ts:185` | `answers.ts:777` | `src/sections/identity/index.ts:85` | `PersonalInfo.DOB` | required; ISO date; schema description caps it at 2026-03-31 | accepted as a real, non-future date; a later DOB is refused by the age check at compile (`src/core/age.ts:7`; `src/core/orchestrator.ts:700-703`) | compliant (loud compile refusal) | — |
| Details: email | `email` / "Email address" | `details.en.json:40` | `answers.ts:187` | `answers.ts:785` | `src/sections/identity/index.ts:106` | `Address.EmailAddress` | required; pattern and maxLength 125 | format checked; no 125-character limit on the screen | wrong format (low) — A10 | low |
| Details: mobile | `mobile` / "Mobile number" | `details.en.json:41` | `answers.ts:188` | `answers.ts:786` | `src/sections/identity/index.ts:107-118` | `Address.MobileNo` (integer) and `Address.CountryCodeMobile` | required | 10 digits on the screen; stripped leading 91; written as integer | compliant | — |
| Details: house/flat | `residenceNo` / "House or flat number" | `details.en.json:42` | `answers.ts:189` | `answers.ts:788` | `src/sections/identity/index.ts:94-99` | `Address.ResidenceNo` | required | typed | compliant | — |
| Details: locality | `localityOrArea` / "Locality or area" | `details.en.json:43` | `answers.ts:190` | `answers.ts:789` | `src/sections/identity/index.ts:94-99` | `Address.LocalityOrArea` | required | typed | compliant | — |
| Details: city | `cityOrTownOrDistrict` / "City, town or district" | `details.en.json:44` | `answers.ts:191` | `answers.ts:790-792` | `src/sections/identity/index.ts:94-99` | `Address.CityOrTownOrDistrict` | required | typed | compliant | — |
| Details: state | `state` / "State" | `details.en.json:45-52`; `data/ui/states.en.json:39` | `answers.ts:193` | `answers.ts:793`; `answers.ts:797` sets country 91 | `src/sections/identity/index.ts:94-105` | `Address.StateCode` and `Address.CountryCode` | required | name→code from the state list; country fixed to 91 | wrong format (low) — A9 | low |
| Details: PIN | `pinCode` / "PIN code" | `details.en.json:53` | `answers.ts:194` | `answers.ts:794` | `src/sections/identity/index.ts:100-104` | `Address.PinCode` (integer) | required; 6 digits, first non-zero | typed; converted to integer; refused with a leftover if not 6 digits | compliant | — |
| Details: bank name | `bankRows.bankName` / "Bank name" | `details.en.json:54-80` (row 55; field 62) | `answers.ts:172` (`BankRowAnswer.bankName`) | `answers.ts:804-828` | `src/sections/identity/index.ts:132-138` | `Refund.BankAccountDtls.AddtnlBankDetails[].BankName` (ITR-1/4 root `Refund`; ITR-2/3 `PartB_TTI.Refund`) | required per `BankDetailType` | typed; 125-character limit; uppercase on blur | compliant | — |
| Details: account number | `bankRows.accountNumber` / "Account number" | `details.en.json:63` | `answers.ts:173` | `answers.ts:815-828` | `src/sections/identity/index.ts:135` | `...AddtnlBankDetails[].BankAccountNo` | required; CBDT pattern and maxLength 20 | pattern-checked; confirmation required after a change (`answers.ts:813-815`) | compliant | — |
| Details: IFSC | `bankRows.ifsc` / "IFSC" | `details.en.json:64` | `answers.ts:174` | `answers.ts:825` | `src/sections/identity/index.ts:133` | `...AddtnlBankDetails[].IFSCCode` | required; pattern `[A-Z]{4}0[A-Z0-9]{6}` | format-checked; uppercased | compliant | — |
| Details: account type | `bankRows.accountType` / "Account type" | `details.en.json:65-78` | `answers.ts:175` | `answers.ts:826` | `src/sections/identity/index.ts:136` | `...AddtnlBankDetails[].AccountType` | required; ITR-1/4 enum SB/CA/CC/OD/NRO/OTH; ITR-2/3 also CGAS | choice; only the six shared values, so CGAS cannot be selected | missing CGAS on ITR-2/3 — A11 | low |
| Details: account confirmation | `accountConfirmed` (no visible key) | not in the spec; `src/ui/scenes/section/index.tsx:207-211,780-820` | `answers.ts:177` | `answers.ts:813-815` | no JSON path | none | conditional: after the number changes | the person retypes the number; compile refuses `false` | compliant | — |
| Details: refund use | first bank row is marked "Refund" | `src/ui/scenes/section/index.tsx:756-765`; no spec field | none (derived: `answers.ts:827` `useForRefund: index === 0`) | `answers.ts:822-828` | `src/sections/identity/index.ts:137` | `...AddtnlBankDetails[].UseForRefund` | required; enum true/false | first row = true, later rows = false; the badge shows it | compliant (no separate choice; the row order decides) | — |
| Details: father's name | `fatherName` / "Father's name" | `details.en.json:81` | `answers.ts:202` | `answers.ts:846-853` | `src/core/orchestrator.ts:895` | `Verification.Declaration.FatherName` | required; maxLength 125 | typed; no 125-character limit on the screen | wrong format (low) — A10 | low |
| Details: capacity | `capacity` / "Capacity" | `details.en.json:82-95`; also `src/ui/scenes/questions/contract.ts:60-71` (unmounted) | `answers.ts:203` | `answers.ts:849` | `src/core/orchestrator.ts:897` | `Verification.Capacity` | required; enum differs by form | all five values offered on every form | wrong format — A4 | high |
| Details: place | `place` / "Place of declaration" | `details.en.json:96` | `answers.ts:204` | `answers.ts:850` | `src/core/orchestrator.ts:898` | `Verification.Place` | required on ITR-1/3/4; optional on ITR-2; maxLength 50 | typed; app requires it on all forms; no 50-character limit | wrong format (low) — A10 | low |
| Details: declaration date | `declarationDate` / "Date of declaration" | `details.en.json:97-104` | `answers.ts:210` | `answers.ts:851` | `src/core/orchestrator.ts:900` | `Verification.Date` | required on ITR-3; optional on ITR-2; absent on ITR-1/4 | optional field shown only for ITR-3; ITR-3 uses today when empty | compliant (explicit help says today) | — |
| Business screen: 10-IEA | `tenIea` / "Did you file Form 10-IEA to stay in the old regime?" | `data/ui/sections/business.en.json:47-57` | `answers.ts:211` | `answers.ts:855-857` | `src/sections/identity/index.ts:56-63` | `FilingStatus.Form10IEAEarlierAYOldRegime` (ITR-3/4) | required on ITR-4; optional on ITR-3 | Y/N/NA; writes only the earlier-AY field | missing (current-year flags) — A5 | high |

### Questions scene and automatic identity facts

| Page | UI key / label | UI spec `file:line` | Saved answer key (`answers.ts:line`) | Mapping `file:line` | Writer `file:line` | ITR JSON path(s), form(s) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| Questions (declaration facts) | whole scene | `src/ui/scenes/questions/index.tsx:13`; fields `src/ui/scenes/questions/contract.ts:23-72` | superseded combined form (identity, salary, other income and `tenIea`) | no import of `scenes/questions` anywhere in `src/`; the live “questions” group renders `Facts` (`src/ui/scenes/_runner.tsx:859-899`) | none | none | not applicable | scene is not mounted; the declaration facts are on details | not applicable (dead scene) | — |
| Automatic: form name | none | none | none | `src/modules/engine/gates.ts:64-170` | `src/sections/identity/index.ts:42` (`Form_ITRx`) | `Form_ITRx` | required on all four | correct form name/year/version | compliant | — |
| Automatic: creation info | none | none | none | `src/core/orchestrator.ts:857` (creation date) | `src/sections/identity/index.ts:43` | `CreationInfo` | required | static valid defaults; date overwritten | compliant (orchestrator-owned) | — |
| Automatic: residence | none | none | none | no UI/prefill producer | `src/sections/identity/index.ts:51` | `FilingStatus.ResidentialStatus` (ITR-2/3) | required; RES/NRI/NOR | hardcoded `RES`; the facts stop is the only guard, and its label covers only non-residents | wrong format (RNOR label) — A7 | low |
| Automatic: seventh proviso | none | none | none | no UI/prefill producer | `src/sections/identity/index.ts:52` | `FilingStatus.SeventhProvisio139` (ITR-2/3) | required on ITR-2/3 | hardcoded `N` | written-not-asked — A2 | high |
| Automatic: unlisted shares | none | none | none | no UI/prefill producer | skeleton default; never written | `FilingStatus.HeldUnlistedEqShrPrYrFlg` (ITR-2/3) | required on ITR-2/3 | always `N` | missing — A3 | high |
| Automatic: representative | none | none | `answers.ts:203` is the capacity answer | `answers.ts:849`; no `AsseseeRepFlg` mapping | `src/core/orchestrator.ts:897` writes only Capacity | `FilingStatus.AsseseeRepFlg`, `FilingStatus.AssesseeRep` (ITR-1/4) | required flag on ITR-1/4; representative block when used | always `N`, no block, even when capacity is R | written-not-asked — A6 | medium |
| Automatic: second address | none | none | none | no UI/prefill producer | skeleton default; never written | `PersonalInfo.SecondaryAdd` | required on all four | always `N` | written-not-asked — A8 | low |
| Automatic: refund due / tax paid | none | none | none | `src/core/summaries.ts:566,648` | core summaries | `Refund.RefundDue`, `TaxPaid` (ITR-1/4); `PartB_TTI.Refund.RefundDue`, `PartB_TTI.TaxPaid` (ITR-2/3) | required | computed from the return | compliant | — |

## Findings

### A1 — A belated original return declares s.139(1) (`ReturnFileSec` 11) while charging the s.234F late fee — blocking

- Page and field: no screen field; `FilingStatus.ReturnFileSec` is automatic.
- UI spec: none.
- Saved answer: none; `src/ui/session/answers.ts:760-1393` has no filing-section answer.
- Mapping: `src/sections/identity/index.ts:68-72` writes 17 only when `ctx.revisedReturn` is present.
- Writer: `src/core/orchestrator.ts:856` writes the due date; no writer sets 11 or 12 for an original return.
- ITR JSON path and form: `FilingStatus.ReturnFileSec` on ITR-1 and ITR-4; `PartA_GEN1.FilingStatus.ReturnFileSec` on ITR-2 and ITR-3. Schema: `data/cbdt/ITR-1_2026_Main_V1.1.json:318` (FilingStatus definition; required list at `:448-453`, `ReturnFileSec` at `:449`) and the node command in the checks section below: default 11, enum `11/12/13/14/16/17/18/20` (ITR-2/3 also allow 19).
- Requirement: required. 11 = 139(1) on or before the due date; 12 = 139(4) after the due date.
- Current behaviour: the skeleton's default 11 survives. `filedLate` (`src/core/orchestrator.ts:773-776`) charges 234F and forces the new regime, but the written return still says 11. Today (29 Nov 2026) every due date on the four forms has passed, so every return filed now takes this path.
- Concrete failing case: a salaried ITR-1 filed on 2026-09-15 (after the 31-Jul due date). The probe prints `reason belated_locked`, `LateFilingFee234F: 5000` and `FilingStatus: {"ReturnFileSec":11,...}`. The existing e2e test `test/core/e2e.test.ts:543-555` proves the 234F is charged but does not assert the section.
- Status: wrong format. Severity: blocking.
- Smallest fix: after `filing.ItrFilingDueDate = dueDate` at `src/core/orchestrator.ts:856`, add `if (!revision && filedLate) filing.ReturnFileSec = 12;`. The revised path keeps 17. Add `expect(itr1.FilingStatus.ReturnFileSec).toBe(12)` to the belated case at `test/core/e2e.test.ts:543-555` so the fix ships with its test.

### A2 — `SeventhProvisio139` is hardcoded `N` on ITR-2/3 and never asked — high

- Page and field: no screen field; `FilingStatus.SeventhProvisio139` is automatic.
- UI spec: none. `data/ui/sections/details.en.json` and `data/ui/facts.en.json` have no seventh-proviso question.
- Saved answer: `ManualAnswers` has no key (`src/ui/session/answers.ts:180-336`). `IdentityFrag.seventhProvisio139` exists at `src/modules/types/index.ts:548`, but `buildManualInputs` (`answers.ts:775-857`) never sets it and the prefill map (`src/modules/parsers/prefill.ts:64-78`) has no target for it.
- Mapping: none.
- Writer: `src/sections/identity/index.ts:50-53` sets `'N'` for ITR-2/3; `:90-92` can overwrite it but nothing supplies the fragment.
- ITR JSON path and form: `PartA_GEN1.FilingStatus.SeventhProvisio139` on ITR-2/3. Schema: ITR-2 property at `data/cbdt/ITR-2_2026_Main_V1.2.json:657`, required list `:940-947` (field at `:943`); ITR-3 property at `...:831`, required list `...:1192-1200` (field at `:1195`); the node command below shows the field is in both required lists and is a Y/N value.
- Requirement: required on ITR-2/3 (optional on ITR-1/4).
- Current behaviour: always `N`.
- Concrete failing case: a person who deposited ₹1.2 crore cash, spent ₹3 lakh on foreign travel or paid ₹1.5 lakh electricity in the year. The return says the seventh proviso does not apply; there is no question and no warning.
- Status: written-not-asked. Severity: high.
- Smallest fix: add the three seventh-proviso facts to the refusal list in `data/ui/facts.en.json` (and `STOP_IDS`/`STOP_SENTENCES` in `src/ui/scenes/facts/index.tsx:125-133` and `src/ui/session/facts.ts:22-30`), so an affected person is refused instead of filing a false `N`. If the amounts are to be filed, ask the questions and write `SeventhProvisio139='Y'` plus `AmtSeventhProvisio139ii`/`iii` instead.

### A3 — Directorship, unlisted shares and s.194N are never asked, so `disqualifiers` is always empty and `HeldUnlistedEqShrPrYrFlg` is always `N` — high

- Page and field: the “special situations” list on the facts page has no director, unlisted-share or 194N item.
- UI spec: `data/ui/facts.en.json:24-32` (only residence, crypto, lottery, farm, huf, foreign, debtFund); rendered at `src/ui/scenes/facts/index.tsx:541-625`.
- Saved answer: `FilingFacts.stops` (`src/ui/session/record.ts:110-114`) has no such ids; `ManualAnswers` (`src/ui/session/answers.ts:180-336`) has no `disqualifiers` key.
- Mapping: `src/ui/scenes/_runner.tsx:869-887` saves only the facts; `src/ui/session/answers.ts:760-1393` never sets `inputs.disqualifiers`.
- Writer: `src/core/orchestrator.ts:718-735` passes `inputs.disqualifiers` to `selectForm`; it is always `undefined`. The only consumer is `src/modules/engine/gates.ts:31-32,144`; a non-empty list pushes `manualDisqualifier` and selects ITR-2 at `gates.ts:169`. `HeldUnlistedEqShrPrYrFlg` is never written by `src/sections/identity/index.ts`; the skeleton default is `N` (probe below).
- ITR JSON path and form: `PartA_GEN1.FilingStatus.HeldUnlistedEqShrPrYrFlg` on ITR-2/3. Schema: ITR-2 property at `data/cbdt/ITR-2_2026_Main_V1.2.json:884`, required list `:940-947` (field at `:945`); ITR-3 property at `...:1061`, required list `...:1192-1200` (field at `:1197`); the node command below confirms the field and its Y/N enum.
- Requirement: ITR-2/3 require the flag. A director, an unlisted-share holder and a 194N case are ITR-1/4 disqualifiers per `gates.ts:31-32`.
- Current behaviour: `disqualifiers` stays empty; ITR-1/4 can be selected. On ITR-2/3 the required unlisted flag is `N`.
- Concrete failing case: a salaried person who is a director of a private company but has no extra income. All facts are answered; `selectForm` returns ITR-1 with no disqualifier. For a person with unlisted shares and a capital-gains row, the form is ITR-2 but `HeldUnlistedEqShrPrYrFlg` is `N`.
- Status: missing. Severity: high.
- Smallest fix: add three yes/no answers (director, unlisted shares, 194N) to `FilingFacts` and the facts page; add them to `ManualAnswers`, set `inputs.disqualifiers` in `buildManualInputs`, and write `HeldUnlistedEqShrPrYrFlg` (and `CompDirectorPrvYrFlg`) in `src/sections/identity/index.ts`. The engine already turns the list into ITR-2.

### A4 — The Capacity list offers values the selected form rejects — high

- Page and field: details “Capacity”; five options are shown on every form.
- UI spec: `data/ui/sections/details.en.json:82-95` (S, R, K, A, P). The unmounted questions scene has the same five at `src/ui/scenes/questions/contract.ts:60-71`.
- Saved answer: `answers.ts:203`; mapping `answers.ts:849`; writer `src/core/orchestrator.ts:897`.
- ITR JSON path and form: `Verification.Capacity` on all four forms. Schema: the node command below shows ITR-1 `S/R`, ITR-2/3 `S/R/K/A`, ITR-4 `S/R/K/P`.
- Requirement: required, with a per-form enum.
- Current behaviour: the screen accepts all five values for every form. L1 rejects the values outside the form's enum.
- Concrete failing case: probe output below. ITR-1 with K → `L1 false`, `ITR.ITR1.Verification.Capacity: should be equal to one of the allowed values`. ITR-2 with P → the same error on `ITR.ITR2`. ITR-4 with A → the same error on `ITR.ITR4`. The file is blocked at fixThese with a technical message; `fixTarget` (`src/ui/scenes/fixThese/contract.ts:10-26`) has no capacity mapping.
- Status: wrong format. Severity: high.
- Smallest fix: restrict the v1 capacity list to `S`, adding `R` only once the representative fields in A6 exist; `K`, `A` and `P` are not supported by the rest of the identity path (Karta/P/Authorised signatory). If they are to stay, validate against the final form after `selectForm` — not `aboutForm`/`likelyForm`, which can be ITR-3 while the final form is ITR-4 (`src/ui/session/form.ts:38`; `src/modules/engine/gates.ts:163-165`). The per-form map at `src/core/L2.ts:84-89` can then be used as the check, not only in the message.

### A5 — ITR-3/4 old-regime returns carry no current-year Form 10-IEA declaration — high

- Page and field: `tenIea` on the business screen (“Did you file Form 10-IEA to stay in the old regime?”); no current-year declaration field on any screen.
- UI spec: `data/ui/sections/business.en.json:47-57`.
- Saved answer: `answers.ts:211`; mapping `answers.ts:855-857` (`regimeAnswer.form10IeaEarlierAYOldRegime`).
- Writer: `src/sections/identity/index.ts:56-63` writes only `Form10IEAEarlierAYOldRegime`. It never writes `OptOldRegimeCurrAY` (ITR-3) or `F10IEACurrAYOldRegime`/date/ack (ITR-3/4).
- ITR JSON path and form: ITR-3 `PartA_GEN1.FilingStatus.OptOldRegimeCurrAY` (`data/cbdt/ITR-3_2026_Main_V1.1.json:823`), `F10IEACurrAYOldRegime` (`:804`), `F10IEADateCurrAYOldTax` (`:812`), `F10IEAAckNoCurrAYOldTax` (`:817`); ITR-4 `FilingStatus.F10IEACurrAYOldRegime` (`data/cbdt/ITR-4_2026_Main_V1.1.json:417`), date (`:425`), ack (`:430`). The utility templates map all seven paths (`data/cbdt/templates/uploaditr3_2026.json` and `uploaditr4_2026.json`; the template grep is in the checks section).
- Requirement: ITR-3/4 have no `OptOutNewTaxRegime`; the current-year old-regime choice is declared through these fields. `Form10IEAEarlierAYOldRegime` is about an earlier AY only (D23 covers that answer, not the current-year flags).
- Current behaviour: `OptOldRegimeCurrAY`/`F10IEACurrAYOldRegime` stay at the skeleton `N` and are pruned, so an old-regime ITR-3/4 JSON has no current-year old-regime declaration at all. The `probeD` run below prints an old-regime ITR-3 FilingStatus with `Form10IEAEarlierAYOldRegime` but no `OptOldRegimeCurrAY`.
- Concrete failing case: an ITR-3 filer with business income and 80C deductions chooses the old regime. The JSON carries old-regime deductions and old-regime tax but no `OptOldRegimeCurrAY='Y'`; the utility cannot see that the old regime was chosen and may treat the return as new-regime, disallowing the deductions.
- Status: missing. Severity: high.
- Smallest safe fix: refuse the old side for ITR-3/4 until the Form 10-IEA acknowledgement/date are asked (both sides are built at `src/core/orchestrator.ts:955-956`). The full fix is to set `OptOldRegimeCurrAY`/`F10IEACurrAYOldRegime` from `ctx.regime` and ask the Form 10-IEA date/ack, then write `F10IEADateCurrAYOldTax`/`F10IEAAckNoCurrAYOldTax` (or the new-regime equivalents).

### A6 — A representative filing is written as “no representative” — medium

- Page and field: details “Capacity” = Representative (R).
- UI spec: `data/ui/sections/details.en.json:90`.
- Saved answer: `answers.ts:203`; mapping `answers.ts:849`; writer `src/core/orchestrator.ts:897` writes Capacity only.
- ITR JSON path and form: `FilingStatus.AsseseeRepFlg` and `FilingStatus.AssesseeRep` on ITR-1/4 (the flag is optional on ITR-2/3). Schema: `AsseseeRepFlg` is required on ITR-1/4 (`data/cbdt/ITR-1_2026_Main_V1.1.json:448-453`, flag at `:451`); `AssesseeRep` requires `RepName`, `RepEmailID`, `CountryCodeRepMobileNo`, `RepMobileNo` (`:479`).
- Requirement: `AsseseeRepFlg` is required on ITR-1/4; the representative block is the only place the representative's details can go. `A` is “Authorised Signatory”, a different capacity (`data/cbdt/ITR-2_2026_Main_V1.2.json:2637`), not the assessee representative.
- Current behaviour: `AsseseeRepFlg` is never written; the skeleton default `N` survives. No representative block is filled. The probe with capacity R passes L1 and L2 and writes `"AsseseeRepFlg":"N"`.
- Concrete failing case: a person filing for a parent (capacity R) on ITR-1. The return says there is no representative while the declaration says the person is a representative.
- Status: written-not-asked. Severity: medium.
- Smallest fix: when capacity is R, ask the representative's name, email and mobile and write `AsseseeRepFlg='Y'` plus the four `AssesseeRep` fields. Do not use this block for A; remove A from the v1 list (A4) or collect the authorised signatory's details separately. The schema block and the required list are already in `data/cbdt/ITR-1_2026_Main_V1.1.json:448-453,479`.

### A7 — An RNOR can skip the residence stop and be filed as resident — low

- Page and field: facts “special situations” → the residence checkbox.
- UI spec: `data/ui/facts.en.json:25`; copy `data/ui/copy.en.json:108` (“I was not a resident of India for this year”) against the helper at `data/ui/copy.en.json:120` (“NRI or RNOR status based on days spent in India”).
- Saved answer: `FilingFacts.stops` — `src/ui/session/record.ts:110-114`; refusal `src/ui/session/facts.ts:13-19`; rendered at `src/ui/scenes/facts/index.tsx:565-591`.
- Mapping/writer: `src/sections/identity/index.ts:51` hardcodes `ResidentialStatus='RES'` for ITR-2/3; `:87-89` can overwrite it, but no UI or prefill supplies `residentialStatus`.
- ITR JSON path and form: `PartA_GEN1.FilingStatus.ResidentialStatus` on ITR-2/3. Schema: the node command below lists it as required with `RES/NRI/NOR`.
- Requirement: resident-only (D36); the stop should catch both non-residents and RNORs.
- Current behaviour: RES is always written. The stop's label is false for an RNOR (a resident but not ordinarily resident), so an RNOR can skip it.
- Concrete failing case: a person who returned to India after several years abroad and is RNOR for the year. They read “I was not a resident of India” as false and leave it unticked; the return says RES.
- Status: wrong format. Severity: low.
- Smallest fix: change the label at `data/ui/copy.en.json:108` to “I was a non-resident, or a resident but not ordinarily resident (RNOR), for this year”. The existing stop then refuses both categories; D36 is the known resident-only limit, not a missing residency field.

### A8 — `SecondaryAdd` is asserted `N` with no question — low

- Page and field: none; `PersonalInfo.SecondaryAdd` is automatic.
- UI spec: none.
- Saved answer/mapping: none.
- Writer: none; the skeleton default `N` survives (probe below).
- ITR JSON path and form: `PersonalInfo.SecondaryAdd` on all four. Schema: the node command below lists it as required with enum Y/N.
- Requirement: required.
- Current behaviour: always `N`.
- Concrete failing case: a person with a second address (a flat in another city) files with the declaration that there is no second address. No warning is shown.
- Status: written-not-asked. Severity: low.
- Smallest fix: add a `secondAddress` stop to `data/ui/facts.en.json` (and `STOP_IDS`/`STOP_SENTENCES` in `src/ui/scenes/facts/index.tsx:125-133` and `src/ui/session/facts.ts:22-30`), so a person with a second address is refused instead of filing a silent `N`. Collecting `AlternateAddress` is a later feature, not the smallest fix.

### A9 — “Foreign” is offered as a state, but the country is hardcoded to 91 — low

- Page and field: details “State”.
- UI spec: `data/ui/sections/details.en.json:45-52`; the list includes `{ "code": "99", "name": "Foreign" }` at `data/ui/states.en.json:39`.
- Saved answer/mapping: `answers.ts:193`; `answers.ts:793` maps the name to code 99; `answers.ts:797` sets `countryCode: address.countryCode ?? '91'`; writer `src/sections/identity/index.ts:94-105`.
- ITR JSON path and form: `PersonalInfo.Address.StateCode` and `PersonalInfo.Address.CountryCode` on all four.
- Requirement: state code 99 is the foreign-state code; the country must then be the real country, not India. The schema does not cross-check the two fields; the utility's own cross-field rule was not tested.
- Current behaviour: selecting “Foreign” writes state 99 and country 91.
- Concrete failing case: a resident with a foreign residential address selects “Foreign”; the return says the address is in India while the state is the foreign code.
- Status: wrong format. Severity: low.
- Smallest fix: remove the “Foreign” option from the details address field (or refuse `answers.state === 'Foreign'` at `src/ui/session/answers.ts:793`) so v1 cannot write state 99 with country 91; if foreign addresses are to be supported, add a country question and write the chosen `CountryCode` instead of the fixed 91.

### A10 — Email, father's name and place have no schema length limit on the screen — low

- Page and field: details email, father's name, place.
- UI spec: `data/ui/sections/details.en.json:40` (email), `:81` (father's name), `:96` (place) — none has `maxLength`.
- Saved answer/mapping: `answers.ts:187,202,204`; `answers.ts:785,846-853`.
- Writer: `src/sections/identity/index.ts:106`; `src/core/orchestrator.ts:895,898`.
- ITR JSON path and form: `Address.EmailAddress` (maxLength 125), `Verification.Declaration.FatherName` (maxLength 125), `Verification.Place` (maxLength 50). Schema: the node command below prints the limits.
- Requirement: the schema limits are part of L1.
- Current behaviour: `formatMessage` (`src/ui/scenes/section/index.tsx:295-297`) checks `maxLength` only when the spec has it; these three do not, so an overlong value passes the screen and fails L1 later.
- Concrete failing case: a 130-character email or a 51-character place. The details screen accepts it; the compile fails with an ajv message rather than an inline field error.
- Status: wrong format. Severity: low.
- Smallest fix: add `"maxLength": 125` to email and father's name and `"maxLength": 50` to place in `data/ui/sections/details.en.json`.

### A11 — CGAS is a valid ITR-2/3 bank account type but the bank card cannot select it — low

- Page and field: details bank row “Account type”.
- UI spec: `data/ui/sections/details.en.json:65-78` (SB/CA/CC/OD/NRO/OTH).
- Saved answer: `answers.ts:175`, `:200` (`BankRowAnswer.accountType` union also stops at the six).
- Mapping: `answers.ts:826`; writer `src/sections/identity/index.ts:136` writes whatever type the answer holds.
- ITR JSON path and form: `Refund.BankAccountDtls.AddtnlBankDetails[].AccountType` (ITR-1/4) or `PartB_TTI.Refund.BankAccountDtls.AddtnlBankDetails[].AccountType` (ITR-2/3). Schema: ITR-1/4 have six values; ITR-2/3 add `CGAS` (`data/cbdt/ITR-2_2026_Main_V1.2.json:12559-12569`; ITR-3 `:21610-21620`); the bank-enum command below prints all four.
- Requirement: required; the value must be in the selected form's enum. CGAS is valid only on ITR-2/3.
- Current behaviour: a CGAS account can only be recorded as OTH. OTH is schema-valid but does not say the account is a Capital Gains Account Scheme account.
- Concrete failing case: a person who parked capital gains in a CGAS account and files ITR-2; the bank card has no CGAS choice, so the refund account is written as OTH.
- Status: missing. Severity: low.
- Smallest fix: add `CGAS` to the `accountType` union and the options, and in the identity writer refuse it (with a plain leftover) on ITR-1/4, whose schema has no CGAS. The final form is known only in the writer, so a form-specific UI filter based on `likelyForm` is not reliable (A4).

## Known cuts

| D | What remains (from `Docs/ITRBridge-deferred.md`) |
|---|---|
| D1 | PARTIAL: revised-return facts are now asked on details (`details.en.json:8-35`), but the register still needs its reviewer to read the source. Kept as a limit, not a finding. |
| D22 | DONE but still a limit: a prefill bank has no account type, so the identity writer refuses the bank with a leftover (`src/sections/identity/index.ts:124-127`) instead of defaulting one. |
| D36 | DONE but still a limit: resident-only engine and no residency input. The RNOR label is A7; a full residency input stays out of scope. |

## Tests and schema checks run

1. Existing identity/UI tests, run from the repo root:

```
npx vitest run test/sections/identity/index.test.ts test/ui/scenes/section/details.test.tsx test/ui/scenes/facts/index.test.tsx
```

Result: `Test Files 3 passed (3)`, `Tests 104 passed (104)`.

2. Existing pipeline/answer tests:

```
npx vitest run test/core/e2e.test.ts test/ui/session/answers.test.ts
```

Result: `Test Files 2 passed (2)`, `Tests 58 passed (58)`.

3. Representative write probe (scratch files in `C:\Users\Manisha\AppData\Local\Temp\opencode`, not in the repo): `probeA.ts` builds the manual answers, calls `buildManualInputs`, then `compilePipeline` with `ALL_PLUGINS`, and prints the final form, `FilingStatus`, `Verification`, and the L1/L2/L3 results.

```
npx esbuild C:\Users\Manisha\AppData\Local\Temp\opencode\probeA.ts --bundle --platform=node --format=cjs --outfile=C:\Users\Manisha\AppData\Local\Temp\opencode\probeA.cjs --log-level=error
node C:\Users\Manisha\AppData\Local\Temp\opencode\probeA.cjs
```

Condensed result:

```
ITR-1 on time | form ITR-1 | reason lower_total | L1 true L2 true L3 true
  FilingStatus: {"ReturnFileSec":11,"OptOutNewTaxRegime":"N","AsseseeRepFlg":"N","ItrFilingDueDate":"2026-07-31"}
ITR-1 belated (filed 2026-09-15) | form ITR-1 | reason belated_locked | L1 true L2 true L3 true
  FilingStatus: {"ReturnFileSec":11,...}
  LateFilingFee234F: 5000
ITR-1 capacity K | form ITR-1 | L1 false L2 true L3 true
  L1: ['ITR.ITR1.Verification.Capacity: should be equal to one of the allowed values']
ITR-1 representative R | form ITR-1 | L1 true L2 true L3 true
  FilingStatus: {"ReturnFileSec":11,"OptOutNewTaxRegime":"N","AsseseeRepFlg":"N","ItrFilingDueDate":"2026-07-31"}
ITR-2 (3 houses) capacity P | form ITR-2 | L1 false L2 false L3 true
  L1: ['ITR.ITR2.Verification.Capacity: should be equal to one of the allowed values']
  L2: ['ScheduleS: Salary: the salary total is non-zero but no employer row is present - confirm the employer address/nature.']
ITR-4 (44AD) capacity A | form ITR-4 | L1 false
  L1: ['ITR.ITR4.Verification.Capacity: should be equal to one of the allowed values']
```

The ITR-2 probe also printed an unrelated salary fixture warning (`L2 false`: no employer row in that scratch input); it is not an identity finding and is not relied on for A1–A11. The capacity L1 error is the line that matters.

4. Old-regime ITR-3 probe (same esbuild pattern; `probeD.ts` uses a 44AD ₹30 lakh business plus a small carried-forward business loss to force ITR-3 without crossing ₹50 lakh):

```
npx esbuild C:\Users\Manisha\AppData\Local\Temp\opencode\probeD.ts --bundle --platform=node --format=cjs --outfile=C:\Users\Manisha\AppData\Local\Temp\opencode\probeD.cjs --log-level=error
node C:\Users\Manisha\AppData\Local\Temp\opencode\probeD.cjs
```

Relevant result (the probe also printed unrelated L1/L2/L3 failures from the loss fixture; the FilingStatus line is the evidence for A5):

```
=== old | form ITR-3
  FilingStatus: {"ReturnFileSec":11,"IncFrmBusOrProf":"Y","Form10IEAEarlierAYOldRegime":"Y","SeventhProvisio139":"N","ResidentialStatus":"RES","HeldUnlistedEqShrPrYrFlg":"N","ForeignExchangeFlag":"N","FiiFpiFlag":"N","ItrFilingDueDate":"2026-08-31"}
```

`OptOldRegimeCurrAY` is absent from that FilingStatus even though this is the old side.

5. Bank account enum, all four forms (the check the first pass missed):

```
node -e "const fs=require('fs'); for (const f of ['ITR-1_2026_Main_V1.1.json','ITR-2_2026_Main_V1.2.json','ITR-3_2026_Main_V1.1.json','ITR-4_2026_Main_V1.1.json']) { const s=JSON.parse(fs.readFileSync('data/cbdt/'+f,'utf8')); console.log(f, 'AccountType:', JSON.stringify(s.definitions.BankDetailType.properties.AccountType.enum)); }"
```

```
ITR-1_2026_Main_V1.1.json AccountType: ["SB","CA","CC","OD","NRO","OTH"]
ITR-2_2026_Main_V1.2.json AccountType: ["SB","CA","CC","OD","NRO","CGAS","OTH"]
ITR-3_2026_Main_V1.1.json AccountType: ["SB","CA","CC","OD","NRO","CGAS","OTH"]
ITR-4_2026_Main_V1.1.json AccountType: ["SB","CA","CC","OD","NRO","OTH"]
```

6. Template map for the current-year Form 10-IEA fields (A5):

```
node -e "const fs=require('fs'); for (const n of [3,4]) { const t=JSON.parse(fs.readFileSync('data/cbdt/templates/uploaditr'+n+'_2026.json','utf8')); const hits=Object.entries(t).filter(([k,v])=>/F10IEACurrAY|F10IEADateCurrAY|F10IEAAckNoCurrAY|OptOldRegimeCurrAY/.test(String(v))); console.log('ITR-'+n, hits.length); for(const [k,v] of hits) console.log(' ',k,'=>',v); }"
```

```
ITR-3 7
  PartA_GEN1.FilingStatus.F10IEAAckNoCurrAYNewTax => ITR.ITR3.PartA_GEN1.FilingStatus.F10IEAAckNoCurrAYNewTax
  PartA_GEN1.FilingStatus.F10IEAAckNoCurrAYOldTax => ITR.ITR3.PartA_GEN1.FilingStatus.F10IEAAckNoCurrAYOldTax
  PartA_GEN1.FilingStatus.F10IEACurrAYNewRegime => ITR.ITR3.PartA_GEN1.FilingStatus.F10IEACurrAYNewRegime
  PartA_GEN1.FilingStatus.F10IEACurrAYOldRegime => ITR.ITR3.PartA_GEN1.FilingStatus.F10IEACurrAYOldRegime
  PartA_GEN1.FilingStatus.F10IEADateCurrAYNewTax => ITR.ITR3.PartA_GEN1.FilingStatus.F10IEADateCurrAYNewTax
  PartA_GEN1.FilingStatus.F10IEADateCurrAYOldTax => ITR.ITR3.PartA_GEN1.FilingStatus.F10IEADateCurrAYOldTax
  PartA_GEN1.FilingStatus.OptOldRegimeCurrAY => ITR.ITR3.PartA_GEN1.FilingStatus.OptOldRegimeCurrAY
ITR-4 6
  Personal_Information.FilingStatus.TaxRegimeDetails.F10IEAAckNoCurrAYNewTax => ITR.ITR4.FilingStatus.F10IEAAckNoCurrAYNewTax
  Personal_Information.FilingStatus.TaxRegimeDetails.F10IEAAckNoCurrAYOldTax => ITR.ITR4.FilingStatus.F10IEAAckNoCurrAYOldTax
  Personal_Information.FilingStatus.TaxRegimeDetails.F10IEACurrAYNewRegime => ITR.ITR4.FilingStatus.F10IEACurrAYNewRegime
  Personal_Information.FilingStatus.TaxRegimeDetails.F10IEACurrAYOldRegime => ITR.ITR4.FilingStatus.F10IEACurrAYOldRegime
  Personal_Information.FilingStatus.TaxRegimeDetails.F10IEADateCurrAYNewTax => ITR.ITR4.FilingStatus.F10IEADateCurrAYNewTax
  Personal_Information.FilingStatus.TaxRegimeDetails.F10IEADateCurrAYOldTax => ITR.ITR4.FilingStatus.F10IEADateCurrAYOldTax
```

7. Schema commands and outputs (all run against the real files in `data/cbdt/`):

```
node -e "const fs=require('fs'); for (const f of ['ITR-1_2026_Main_V1.1.json','ITR-2_2026_Main_V1.2.json','ITR-3_2026_Main_V1.1.json','ITR-4_2026_Main_V1.1.json']) { const s=JSON.parse(fs.readFileSync('data/cbdt/'+f,'utf8')); const pi=s.definitions.PersonalInfo; const fil=s.definitions.FilingStatus; const ver=s.definitions.Verification; console.log(f, '| PersonalInfo:', pi.required.join(','), '| FilingStatus:', fil.required.join(','), '| Capacity:', (ver.properties.Capacity.enum||[]).join('/')); }"
```

```
ITR-1_2026_Main_V1.1.json | PersonalInfo: AssesseeName,PAN,Address,SecondaryAdd,DOB,EmployerCategory | FilingStatus: ReturnFileSec,OptOutNewTaxRegime,AsseseeRepFlg,ItrFilingDueDate | Capacity: S/R
ITR-2_2026_Main_V1.2.json | PersonalInfo: AssesseeName,PAN,Address,SecondaryAdd,DOB,Status | FilingStatus: ReturnFileSec,OptOutNewTaxRegime,SeventhProvisio139,ResidentialStatus,HeldUnlistedEqShrPrYrFlg,FiiFpiFlag,ItrFilingDueDate | Capacity: S/R/K/A
ITR-3_2026_Main_V1.1.json | PersonalInfo: AssesseeName,PAN,Address,SecondaryAdd,DOB,Status | FilingStatus: ReturnFileSec,IncFrmBusOrProf,SeventhProvisio139,ResidentialStatus,HeldUnlistedEqShrPrYrFlg,ForeignExchangeFlag,FiiFpiFlag,ItrFilingDueDate | Capacity: S/R/K/A
ITR-4_2026_Main_V1.1.json | PersonalInfo: AssesseeName,PAN,Address,SecondaryAdd,DOB,EmployerCategory,Status | FilingStatus: ReturnFileSec,Form10IEAEarlierAYOldRegime,AsseseeRepFlg,ItrFilingDueDate | Capacity: S/R/K/P
```

```
node -e "const fs=require('fs'); const s=JSON.parse(fs.readFileSync('data/cbdt/ITR-2_2026_Main_V1.2.json','utf8')); console.log('ResidentialStatus:', JSON.stringify(s.definitions.FilingStatus.properties.ResidentialStatus));"
```

```
ResidentialStatus: {"enum":["RES","NRI","NOR"]}
```

```
node -e "const fs=require('fs'); const s=JSON.parse(fs.readFileSync('data/cbdt/ITR-1_2026_Main_V1.1.json','utf8')); console.log('Address required:', s.definitions.Address.required.join(',')); console.log('BankDetailType required:', s.definitions.BankDetailType.required.join(',')); console.log('IFSC pattern:', s.definitions.BankDetailType.properties.IFSCCode.pattern); console.log('MobileNo:', JSON.stringify(s.definitions.Address.properties.MobileNo)); console.log('SecondaryAdd:', JSON.stringify(s.definitions.PersonalInfo.properties.SecondaryAdd));"
```

```
Address required: ResidenceNo,LocalityOrArea,CityOrTownOrDistrict,StateCode,CountryCode,CountryCodeMobile,MobileNo,EmailAddress
BankDetailType required: IFSCCode,BankName,BankAccountNo,AccountType,UseForRefund
IFSC pattern: [A-Z]{4}[0][A-Z0-9]{6}
MobileNo: {"type":"integer","pattern":"[1-9]{1}[0-9]{9}|[1-9]{1}[0-9]{4,9}"}
SecondaryAdd: {"type":"string","description":"Y: Yes, N : No","enum":["Y","N"]}
```

```
node -e "const fs=require('fs'); const s=JSON.parse(fs.readFileSync('data/cbdt/ITR-1_2026_Main_V1.1.json','utf8')); const a=s.definitions.Address.properties; console.log('StateCode has 99:', a.StateCode.enum.includes('99')); console.log('CountryCode has 91:', a.CountryCode.enum.includes('91')); console.log('CountryCode has 1001:', a.CountryCode.enum.includes('1001'));"
```

```
StateCode has 99: true
CountryCode has 91: true
CountryCode has 1001: true
```

```
node -e "const fs=require('fs'); for (const f of ['ITR-1_2026_Main_V1.1.json','ITR-2_2026_Main_V1.2.json','ITR-3_2026_Main_V1.1.json','ITR-4_2026_Main_V1.1.json']) { const s=JSON.parse(fs.readFileSync('data/cbdt/'+f,'utf8')); const p=s.definitions.FilingStatus.properties; const req=s.definitions.FilingStatus.required; console.log(f, '| ReturnFileSec default:', p.ReturnFileSec.default, 'enum:', p.ReturnFileSec.enum.join('/'), '| Seventh required:', req.includes('SeventhProvisio139'), '| Seventh:', JSON.stringify(p.SeventhProvisio139), '| HeldUnlisted:', JSON.stringify(p.HeldUnlistedEqShrPrYrFlg), '| AsseseeRepFlg required:', req.includes('AsseseeRepFlg')); }"
```

```
ITR-1_2026_Main_V1.1.json | ReturnFileSec default: 11 enum: 11/12/13/14/16/17/18/20 | Seventh required: false | Seventh: {"pattern":"Y|N","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | HeldUnlisted: undefined | AsseseeRepFlg required: true
ITR-2_2026_Main_V1.2.json | ReturnFileSec default: 11 enum: 11/12/13/14/16/17/18/19/20 | Seventh required: true | Seventh: {"pattern":"Y|N","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | HeldUnlisted: {"description":"Y - Yes; N - No","enum":["Y","N"],"allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | AsseseeRepFlg required: false
ITR-3_2026_Main_V1.1.json | ReturnFileSec default: 11 enum: 11/12/13/14/16/17/18/19/20/21 | Seventh required: true | Seventh: {"pattern":"Y|N","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | HeldUnlisted: {"description":"Y - Yes; N - No","enum":["Y","N"],"allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | AsseseeRepFlg required: false
ITR-4_2026_Main_V1.1.json | ReturnFileSec default: 11 enum: 11/12/13/14/16/17/18/20 | Seventh required: false | Seventh: {"pattern":"Y|N","allOf":[{"$ref":"#/definitions/nonEmptyString"}]} | HeldUnlisted: undefined | AsseseeRepFlg required: true
```

```
node -e "const fs=require('fs'); const s=JSON.parse(fs.readFileSync('data/cbdt/ITR-1_2026_Main_V1.1.json','utf8')); console.log('AssesseeRep required:', s.definitions.AssesseeRep.required.join(',')); console.log('Refund required:', s.definitions.Refund.required.join(',')); console.log('BankAccountDtls required:', JSON.stringify(s.definitions.BankAccountDtls.required)); console.log('Verification required:', s.definitions.Verification.required.join(',')); console.log('CreationInfo required:', s.definitions.CreationInfo.required.join(',')); console.log('TaxReturnPreparer required:', s.definitions.TaxReturnPreparer.required.join(','));"
```

```
AssesseeRep required: RepName,RepEmailID,CountryCodeRepMobileNo,RepMobileNo
Refund required: RefundDue,BankAccountDtls
BankAccountDtls required: undefined
Verification required: Declaration,Capacity,Place
CreationInfo required: SWVersionNo,SWCreatedBy,JSONCreatedBy,JSONCreationDate,IntermediaryCity,Digest
TaxReturnPreparer required: IdentificationNoOfTRP,NameOfTRP
```

```
node -e "const fs=require('fs'); for (const f of ['ITR-1_2026_Main_V1.1.json','ITR-2_2026_Main_V1.2.json','ITR-3_2026_Main_V1.1.json','ITR-4_2026_Main_V1.1.json']) { const s=JSON.parse(fs.readFileSync('data/cbdt/'+f,'utf8')); console.log(f, 'DOB:', JSON.stringify(s.definitions.PersonalInfo.properties.DOB)); }"
```

```
ITR-1_2026_Main_V1.1.json DOB: {"description":"Date of Birth of the Assessee format YYYY-MM-DD; maximum date allowed 2026-03-31","type":"string","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
ITR-2_2026_Main_V1.2.json DOB: {"description":"Date of birth of Assessee - On or before 2026-03-31","type":"string","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
ITR-3_2026_Main_V1.1.json DOB: {"description":"Date of Birth of the Assessee format YYYY-MM-DD; maximum date allowed 2026-03-31","type":"string","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
ITR-4_2026_Main_V1.1.json DOB: {"description":"Date of Birth of the Assessee format YYYY-MM-DD; maximum date allowed 2026-03-31","type":"string","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
```

```
node -e "const fs=require('fs'); const s=JSON.parse(fs.readFileSync('data/cbdt/ITR-1_2026_Main_V1.1.json','utf8')); console.log('EmailAddress:', JSON.stringify(s.definitions.Address.properties.EmailAddress)); console.log('FatherName:', JSON.stringify(s.definitions.Verification.properties.Declaration.properties.FatherName)); console.log('Place:', JSON.stringify(s.definitions.Verification.properties.Place));"
```

```
EmailAddress: {"maxLength":125,"pattern":"([\\.a-zA-Z0-9_\\-])+@([a-zA-Z0-9_\\-])+(([a-zA-Z0-9_\\-])*\\.([a-zA-Z0-9_\\-])+)+","allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
FatherName: {"maxLength":125,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
Place: {"maxLength":50,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
```

```
node -e "const fs=require('fs'); const s3=JSON.parse(fs.readFileSync('data/cbdt/ITR-3_2026_Main_V1.1.json','utf8')); const s4=JSON.parse(fs.readFileSync('data/cbdt/ITR-4_2026_Main_V1.1.json','utf8')); console.log('ITR-3 OptOldRegimeCurrAY:', JSON.stringify(s3.definitions.FilingStatus.properties.OptOldRegimeCurrAY)); console.log('ITR-4 Form10IEAEarlierAYOldRegime:', JSON.stringify(s4.definitions.FilingStatus.properties.Form10IEAEarlierAYOldRegime)); console.log('ITR-4 has OptOut:', 'OptOutNewTaxRegime' in s4.definitions.FilingStatus.properties);"
```

```
ITR-3 OptOldRegimeCurrAY: {"type":"string","description":"Y: Yes, N : No","enum":["Y","N"]}
ITR-4 Form10IEAEarlierAYOldRegime: {"type":"string","description":"Y : Yes, N : No, NA : Not applicable","enum":["Y","N","NA"]}
ITR-4 has OptOut: false
```

### Probe source

`probeA.ts` as run (scratch; not committed). The imports use the absolute repo path so esbuild can bundle it from any working directory.

```ts
import { compilePipeline } from 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge/src/core/orchestrator';
import { ALL_PLUGINS } from 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge/src/forms/plugins';
import { buildManualInputs, type ManualAnswers } from 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge/src/ui/session/answers';

const base: ManualAnswers = {
  pan: 'ABCPE1234F',
  revised: 'no',
  firstName: 'Ravi',
  middleName: 'K',
  lastName: 'Sharma',
  dob: '1990-01-15',
  email: 'ravi@example.com',
  mobile: '9876543210',
  residenceNo: '12',
  localityOrArea: 'Kothrud',
  cityOrTownOrDistrict: 'Pune',
  state: 'Maharashtra',
  pinCode: '411038',
  bankRows: [{
    bankName: 'HDFC Bank',
    accountNumber: '1234567890',
    ifsc: 'HDFC0001234',
    accountType: 'SB',
    accountConfirmed: true,
  }],
  fatherName: 'Suresh Sharma',
  capacity: 'S',
  place: 'Pune',
  tenIea: 'N',
  employerName: 'Acme Systems Pvt Ltd',
  grossSalary: 120000000,
};

async function run(label: string, over: Partial<ManualAnswers>, today = '2026-07-01') {
  try {
    const inputs = buildManualInputs({ ...base, ...over }, today);
    const result = await compilePipeline(inputs, ALL_PLUGINS);
    const side = result.forms.new;
    const root = (side.json as any).ITR[side.form.replace('-', '')];
    const filing = root.PartA_GEN1?.FilingStatus ?? root.FilingStatus;
    const personal = root.PartA_GEN1?.PersonalInfo ?? root.PersonalInfo;
    const i234 = root.ITR1_TaxComputation?.IntrstPay ?? root.TaxComputation?.IntrstPay;
    console.log('\n===', label, '| form', side.form, '| reason', result.recommended.reasonCode, '| L1', side.runs.L1.pass, 'L2', side.runs.L2.pass, 'L3', side.runs.L3.pass);
    if (!side.runs.L1.pass) console.log('  L1:', side.runs.L1.errors.slice(0, 4));
    if (!side.runs.L2.pass) console.log('  L2:', side.runs.L2.errors.slice(0, 4));
    console.log('  FilingStatus:', JSON.stringify(filing));
    console.log('  PersonalInfo:', JSON.stringify({ Status: personal.Status, SecondaryAdd: personal.SecondaryAdd, EmployerCategory: personal.EmployerCategory }));
    console.log('  Verification:', JSON.stringify(root.Verification));
    console.log('  LateFilingFee234F:', i234?.LateFilingFee234F, '| TaxPaid:', JSON.stringify(root.TaxPaid ?? root.PartB_TTI?.TaxPaid)?.slice(0, 120));
  } catch (error: any) {
    console.log('\n===', label, '| THREW', error?.name, error?.message ?? error);
  }
}

(async () => {
  await run('ITR-1 on time', {});
  await run('ITR-1 belated (filed 2026-09-15)', {}, '2026-09-15');
  await run('ITR-1 capacity K', { capacity: 'K' });
  await run('ITR-1 representative R', { capacity: 'R' });
  await run('ITR-2 (3 houses) capacity P', { houseProperties: 3, capacity: 'P' });
  await run('ITR-2 representative R', { houseProperties: 3, capacity: 'R' });
  await run('ITR-4 (44AD) capacity A', {
    businessKind: '44AD', businessName: 'Prakash Traders', businessNature: '01001',
    businessTurnover: 3_000_000_000, businessProfit: 240_000_000, businessCash: 0,
    capacity: 'A',
  });
  await run('ITR-3 (44AD above cap) capacity P', {
    businessKind: '44AD', businessName: 'Prakash Traders', businessNature: '01001',
    businessTurnover: 40_000_000_000, businessProfit: 4_000_000_000, businessCash: 0,
    capacity: 'P',
  });
})();
```

The `probeD.ts` source is the same imports and helper; it calls `compilePipeline` directly with `manual.presumptive` (44AD, ₹30 lakh turnover, ₹2.4 lakh profit) and a `loss.cfl` row (head `BusProfExclSpecProf`, `fromAY: '2024-25'`, `amount: 1000`, `dateOfFiling: '2024-07-31'`) to force ITR-3, then prints `forms.old` and `forms.new` FilingStatus.

## Reviewer pass

A read-only reviewer subagent (general agent, no file edits) checked this file against `status/audit-ui/brief-A.md`, `status/tasks/U001.md`, the four schemas and the cited source. It raised 12 points; each was checked and fixed:

1. The DOB finding (old A10) was a false positive: `src/core/age.ts:7` plus `src/core/orchestrator.ts:700-703` refuse a DOB after 2026-03-31 at compile; it does not write age 0. It was dropped, and the DOB table row now records the loud compile refusal.
2. The A4 fix relied on `likelyForm`, which can be ITR-3 while the final form is ITR-4. The fix now says: restrict v1 to `S` (and `R` once A6 exists) or validate against the final selected form, never `aboutForm`.
3. The representative finding (old A5) mixed `R` with `A`. `A` is Authorised Signatory, not the AssesseeRep block. The finding now covers only `R`, sets `AsseseeRepFlg`/`AssesseeRep` for `R`, removes `A` from v1, and is medium.
4. D23 was wrongly used as a known cut for the current-year Form 10-IEA fields. The reviewer proved the schema and template paths; this is now finding A5 (high), and the D23 row is gone.
5. A1 is blocking: all four due dates (31-Jul/31-Aug 2026) have passed on 29 Nov 2026, so every current return takes the belated path. The heading/status are blocking, and the fix now includes the missing e2e assertion `ReturnFileSec === 12`.
6. The RNOR point is a copy defect, not a missing residency field. It is now A7, low, status wrong format; D36 stays the resident-only known cut.
7. `CGAS` was missing from the bank account type on ITR-2/3. Added as A11 (low) and added a per-form `AccountType` schema check.
8. D57 was stale and D31/D45 were done with no remaining identity limit. Known cuts now list only D1 (partial), D22 and D36 (done but still limits).
9. Table claims corrected: `Verification.Date` is optional on ITR-2 and absent on ITR-1/4; ITR-2/3 Refund/TaxPaid are under `PartB_TTI`; the questions scene is a superseded combined form, not “details plus tenIea”.
10. Schema pointers now point at the required lists: ITR-2 `940-947`, ITR-3 `1192-1200`, ITR-1 `448-453`; block starts are named as such.
11. A8 (`SecondaryAdd`) had two different fixes. It now proposes one: a `secondAddress` facts stop, using the existing `factsStop` pattern.
12. The probe was not durable. The `probeA.ts` source is pasted into this file, the ITR-2 line now includes its `L2 false` fixture warning, and the `probeD` old-ITR-3 run plus the bank/template checks were added.

No reviewer issue was left open. The reviewer found no problem with the factual core of A2, A3, A8, A9 and A10, or with the four schema path families. The identity/UI tests and the pipeline/answer tests were re-run after the edits (same 104 and 58 passing tests); only this Markdown file changed, so no source test needed to change.

## Not checked

- The live app was not opened in a browser; no dev server was started. The rendered behaviour is read from the scene code and the existing tests.
- The ITR-3 capacity P case was not compiled end-to-end: the manual business path refuses a turnover above the presumptive cap (`src/ui/session/answers.ts:1227-1234`), so only the schema enum proves P is invalid there. ITR-1 K, ITR-2 P and ITR-4 A were compiled and are in the probe output.
- The current-year Form 10-IEA flags (`OptOldRegimeCurrAY` on ITR-3, `F10IEACurrAYOldRegime`/date/ack on ITR-3/4) were not tested against the ITD utility; A5 records the gap and the utility template map is the proof that the fields are expected.
- The prefill bank path (D22) was read, not run with a real prefill file.
- CGAS (A11) was not tried in the utility; the schema enum and the utility template key are the proof. The bank card has no CGAS option, so the case cannot be produced from the live screen.
- Aadhaar was not checked against the portal: `PersonalInfo.AadhaarCardNo` is optional in all four schemas and the app does not ask for it. The utility may ask for it at e-filing time; that is outside the JSON-schema check.
- The “Foreign” state plus country 91 combination (A9) was not tested in the ITD utility; both values pass the JSON schema and are wrong only as facts.
- A DOB after 2026-03-31 is refused at compile by `src/core/age.ts:7` (the DOB finding was dropped as a false positive: it does not produce a return with age 0).
- The questions scene is dead; it was not rendered. Its fields are a superseded combined form (identity, salary and other income) and are not counted as a separate page.
- No portal credentials were used, nothing was submitted, and no source, test, data or config file was edited.
