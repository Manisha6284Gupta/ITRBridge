# FORMAT-2 — money, units, enums, section codes, paid/business/losses

Read-only audit of every money, unit, enum, section-code, date and range field on the salary, house, other, shares, losses, business, savings, paid, regimeCompare and review/export pages, against the AY 2026-27 ITR-1/2/3/4 schemas in `data/cbdt/`. No source, test, data or config file was edited; nothing was committed. This file is the only report; the small probe scripts it cites are under `status/audit-ui/scratch/`.

The method: read the page spec in `data/ui/sections/*.en.json`, the answer mapping in `src/ui/session/answers.ts`, the writer in `src/sections/*`, the screen check in `src/ui/scenes/section/index.tsx` and the test in `test/`; then check the expected bound against the real schema with a `node` command. The commands and their outputs are in “Schema checks run”. Every cited schema path was printed from the schema file, never written from memory.

The short answer: the money unit is handled correctly across this scope. Every screen amount is stored in whole paise, the writer converts with `toRupees` (nearest rupee, halves away from zero), and no field was found that writes rupees where the schema wants paise or the reverse. The new defects are format gaps: four medium (a challan outside the year, a mistyped BSR/serial, an over-long 80E account, a sale dated before its purchase) and six low (long 80G text and a leading-zero PIN, long employer/deductor names, a long business name, too few TDS/TCS years, a house address that is too short for ITR-2/3, and a long UDID). No new blocking defect was found; the blocking items in this scope are the U001 findings and are listed as duplicates, not counted again.

## How to read this file

- `paise` means 1/100 of a rupee. The screens keep integer paise; the JSON is in whole rupees.
- L1 is the schema check; L2 is the business-rule check; L3 is the utility key-map check.
- `blocking` = the file cannot be downloaded until it is fixed. `high` = the return is wrong or a real claim is lost. `medium` = a valid-looking input is refused late or a wrong value is written. `low` = a rare input fails late, or a valid input is refused.
- “DUPLICATE of U001 …” means the defect is already in `status/audit-ui/REPORT.md` (or its worker files); it is not counted as a new finding. The new format evidence is added, as the brief asks.
- The page tables use these short names: `salary.en.json` = `data/ui/sections/salary.en.json`, `answers.ts` = `src/ui/session/answers.ts`, `section/index.tsx` = `src/ui/scenes/section/index.tsx`, `salary/index.ts` = `src/sections/salary/index.ts`, and so on. The full path is obvious from the folder.
- Every `kind: money` field shares the same screen parser (`MoneyFig/format.ts:13-19`; test `test/ui/components/MoneyFig/format.test.tsx:30-41`: negative, blank and more than two decimals are refused) and the same rupee conversion (`money.ts:37-44`; test `test/modules/money/money.test.ts:182-195`). The per-row Test column cites only the field-specific test; “shared money test” means those two.

## Page 1 — Salary

| UI key / label | Answer path (answers.ts) | Expected format (source) | Current check | Test | Status | Sev | Input that passes wrongly / fails wrongly | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `salaryRows[].employerName` — Employer | `:143`; map `:896` | text, 1–125 chars; ITR-2/3 `ScheduleS.Salaries.NameOfEmployer` maxLength 125; ITR-1/4 TDS name maxLength 125 | `salary.en.json:14` required, no maxLength; `section/index.tsx:295-297` checks only a set maxLength | none for length | too loose → **P-6** | low | 126-character legal employer name from a Form 16 → L1 `should NOT be longer than 125` | add `"maxLength": 125` |
| `salaryRows[].grossSalary` — Gross salary | `:145`; map `:899` | integer rupees, ≥ 0, ≤ 99999999999999 (`ScheduleS.Salaries.Salarys.GrossSalary`, ITR-1/4 `GrossSalary`) | `salary.en.json:16-21` required money; screen parser + `toRupees` | shared money test; `test/sections/salary/index.test.ts:84-101` | ok | — | — | — |
| `salaryRows[].tds` — Tax deducted by this employer | `:146`; map `:901` | integer rupees, ≥ 0; `ScheduleTDS1…TotalTDSSal` / ITR-1/4 `TotalTDSSal` | `salary.en.json:22` required money; `salary/index.ts:143-161` skips a zero row | `test/sections/salary/index.test.ts:194-203` | ok | — | — | — |
| `salaryRows[].employerTan` — Employer TAN | `:144`; map `:900` | 10 chars, real area prefix (ITR-1/4 `EmployerOrDeductorOrCollectDetl.TAN`; ITR-2/3 `ScheduleTDS1…TAN`) | `salary.en.json:24-29` format `tan`; `section/index.tsx:311` uses `/^[A-Z]{4}\d{5}[A-Z]$/` — shape only | `test/ui/scenes/section/index.test.tsx:675-688` (shape) | DUPLICATE of U001 C13 | medium | `ABCD12345E` passes the screen; the salary writer writes it; L1 pattern fails | use the shared `TAN` regex from `patterns.ts:8` |
| `salaryRows[].salary17_1` — Salary before benefits | `:147`; map `:902` | integer rupees, ≥ 0; ITR-2/3 `ScheduleS.Salaries.Salarys.Salary` required | `salary.en.json:30` optional; writer skips the row when blank (`salary/index.ts:167-174`) | `test/sections/salary/index.test.ts` (rows) | DUPLICATE of U001 F18 | medium | blank on ITR-2 → no `ScheduleS.Salaries` row, L2 blocks with the address sentence | require the three parts on ITR-2/3 |
| `salaryRows[].basicSalary` — Basic salary | `:148`; map `:903` | integer rupees, ≥ 0; no schedule field; drives the s.16(ii) cap | `salary.en.json:31` money; `form16Set.ts:147-160` | `test/core/form16Set.test.ts` (cap) | ok | — | — | — |
| `salaryRows[].perquisites17_2` — Benefits and perquisites | `:149`; map `:904` | integer rupees, ≥ 0; `ScheduleS.Salaries.Salarys.ValueOfPerquisites` required on ITR-2/3 | `salary.en.json:32` optional; writer skips the row (`salary/index.ts:167-174`) | `test/sections/salary/index.test.ts` (rows) | DUPLICATE of U001 F18 | medium | blank on ITR-2 → no employer row | require on ITR-2/3 |
| `salaryRows[].profits17_3` — Profit in lieu of salary | `:150`; map `:905` | integer rupees, ≥ 0; `ScheduleS.Salaries.Salarys.ProfitsinLieuOfSalary` required on ITR-2/3 | `salary.en.json:33` optional; same skip | same | DUPLICATE of U001 F18 | medium | blank on ITR-2 → no employer row | require on ITR-2/3 |
| `salaryRows[].exemptions` — Section 10 exemptions other than HRA | `:151`; map `:884` | integer rupees, ≥ 0; `ScheduleS.AllwncExtentExemptUs10` / ITR-1/4 `TotalAllwncExemptUs10` | `salary.en.json:34` money; `salary/index.ts:205,222`; details leftover if codes are missing | `test/sections/salary/index.test.ts` (section 10) | ok | — | — | — |
| `salaryRows[].retirementExemptions` — Of that, retirement exemptions | `:152`; map `:885,928-930` | integer rupees, ≥ 0; part of the section-10 total | `salary.en.json:35-40` money; `answers.ts:886-888` refuses more than the total | `test/sections/salary/index.test.ts` | ok | — | — | — |
| `salaryRows[].professionalTax` — Professional tax | `:153`; map `:920` | integer rupees, 0–5000 (`ProfessionalTaxUs16iii`, all forms) | `salary.en.json:41` money, no cap; `salary/index.ts:210,227` writes it raw | none | DUPLICATE of U001 B9 | low | ₹6,000 typo → L1 `should be <= 5000` | add a ₹5,000 page check |
| `salaryRows[].entertainmentAllowance` — Entertainment allowance | `:154`; map `:921-923` | integer rupees, 0–5000 (`EntertainmntalwncUs16ii` / `EntertainmentAlw16ii`) | `salary.en.json:42` money; core caps at ₹5,000 or 20% of basic (`form16Set.ts:133-166`) | `test/core/form16Set.test.ts` | ok | — | — | — |
| `salaryRows[].employerNps` — Employer NPS (80CCD(2)) | `:155`; map `:924` | integer rupees, ≥ 0; capped at 10%/14% of basic+DA | `salary.en.json:43` money; `core/deductions.ts:185-214` caps | `test/core/deductions.test.ts` | ok (the refusal path is F4) | — | — | — |
| `salaryRows[].employerAddress` — Employer address | `:156`; map `:906-916` | text, 1–200 chars; `AddressDetail.AddrDetail` required on ITR-2/3 | `salary.en.json:44-50` required, no maxLength; hidden on an ITR-1 guess | `test/sections/salary/index.test.ts` (address) | DUPLICATE of U001 F5 + B9 | blocking / low | hidden on ITR-1 that becomes ITR-2 → L2 blocks; 220 chars → L1 length | show on ITR-1 when needed; add `maxLength: 200` |
| `salaryRows[].employerCity` — Employer city | `:157`; map `:911-913` | text, 1–50 chars; `AddressDetail.CityOrTownOrDistrict` required on ITR-2/3 | `salary.en.json:51-57` required, no maxLength; hidden on ITR-1 guess | same | DUPLICATE of U001 F5 + B9 | blocking / low | as above; 51 chars → L1 length | show on ITR-1; add `maxLength: 50` |
| `salaryRows[].employerState` — Employer state | `:158`; map `:913` | one of the 37 state codes (`AddressDetail.StateCode` enum) | `salary.en.json:58-65` choice from `states`; hidden on ITR-1 guess | none | DUPLICATE of U001 F5 | blocking | hidden on ITR-1→2; no state in the row | show on ITR-1 when needed |
| `salaryRows[].natureOfEmployment` — Nature of employment | `:159`; map `:917-919` | one of CGOV, SGOV, PSU, PE, PESG, PEPS, PEO, OTH (`ScheduleS.Salaries.NatureOfEmployment`, 8 values) | `salary.en.json:66-82` choice, `appliesTo` ITR-2/3/4 only; `answers.ts:1030-1043` needs it for NPS | `test/ui/scenes/section/salary.test.tsx:53` | DUPLICATE of U001 F4 | blocking | ITR-1 + employer NPS → “cannot mix government and private” refusal; CGOV s.16(ii) allowance lost | show the field on ITR-1 |
| `hraReceived` — Did you receive HRA | `:238`; map `:865` | yes/no gate; drives `ScheduleEA10_13A` / `ScheduleS.Section10_13A` | `salary.en.json:86-94` choice | `test/sections/salary/index.test.ts` (HRA) | ok | — | — | — |
| `hraActual` — HRA received | `:239`; map `:868` | integer rupees, ≥ 0; `ActlHRARecv` required when the gate is yes | `salary.en.json:95-101` money, `requiredWhen` yes | `test/sections/salary/index.test.ts` | ok | — | — | — |
| `hraRent` — Rent paid | `:240`; map `:869` | integer rupees, ≥ 0; `ActlRentPaid` required when the gate is yes | `salary.en.json:102-108` money, `requiredWhen` yes | same | ok | — | — | — |
| `hraPlace` — Metro or non-metro | `:241`; map `:867` | one of `1`/`2` (`Placeofwork` enum) | `salary.en.json:109-119` choice, `requiredWhen` yes | same | ok | — | — | — |
| `hraCommission` — Commission | `:242`; map `:872` | integer rupees, ≥ 0; part of the 17(1) base | `salary.en.json:120-125` money | `core/hra.ts` test | ok | — | — | — |
| `basicPlusDa` — Basic plus DA | `:256`; map `:870,1017-1024` | integer rupees, ≥ 0; base for HRA and 80CCD | `salary.en.json:126-131` money, `requiredWhen` HRA yes; also needed for employer NPS | `test/ui/session/answers.test.ts` (NPS) | ok (NPS condition is F20) | — | — | — |

Salary summary: 23 fields checked; 13 clean; 9 carry a U001 duplicate; 1 carries a new finding (P-6); 0 carry both.

## Page 2 — House property

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `house[].type` — Self-occupied or let out | `answers.ts:29`; map `:734` | one of self_occupied/let_out; `PropertyDetails.ifLetOut` S/L/D | `house.en.json:13-22` choice required | `test/ui/scenes/section/house.test.tsx:60-90` | ok | — | — | — |
| `house[].rent` — Rent received | `:30`; map `:745` | integer rupees, ≥ 0; `AnnualLetableValue` | `house.en.json:23-29` money required when let_out | `test/core/houseProperty.test.ts` | ok | — | — | — |
| `house[].municipalTaxes` — Municipal taxes | `:31`; map `:746` | integer rupees, ≥ 0; `LocalTaxes` | `house.en.json:30-35` money; core warns when above rent (`houseProperty.ts:158-160`) | `test/core/houseProperty.test.ts` | ok | — | — | — |
| `house[].interestPaid` — Interest paid | `:32`; map `:747` | integer rupees, ≥ 0; `IntOnBorwCap`; 2L/30k cap applies to the deduction | `house.en.json:36` money; `core/houseProperty.ts:197-232` applies the cap; writer uses the allowed amount | `test/core/houseProperty.test.ts` (cap) | ok | — | — | — |
| `house[].loanPurpose` — Buying/building | `:35`; map `:748-750` | buy/other; required for a self-occupied loan with interest | `house.en.json:37-46` choice; `houseValidation.ts:122-132` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `house[].addrDetail` — Address | `:36`; map `:736` | text, 1–200 chars on ITR-2/3; 1–50 on ITR-1/4 (`AddressDetailWithZipCode.AddrDetail`) | `house.en.json:47` maxLength 50; `houseValidation.ts:51` refuses above 50 on every form | `test/ui/session/houseValidation.test.ts:56` | too strict → **P-9** | low | 60-character address on ITR-2/3: schema allows 200, the app refuses | pass the form into `houseProblem`; 200 on ITR-2/3 |
| `house[].city` — City | `:37`; map `:737` | text, 1–50 chars; `CityOrTownOrDistrict` | `house.en.json:48` maxLength 50; `houseValidation.ts:53` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `house[].state` — State | `:38`; map `:738` | one of 37 state codes (`StateCode` enum) | `house.en.json:49-55` choice from `states`; `houseValidation.ts:54` | none | ok | — | — | — |
| `house[].share` — Your share (%) | `:39`; map `:692,742` | number 0–100, at most 2 decimals, `multipleOf 0.01` (`AsseseeShareProperty`) | `house.en.json:56` number decimal; `houseValidation.ts:59-62` | `test/ui/session/houseValidation.test.ts:41-45` | ok | — | — | — |
| `houseCoOwners[].property` — Property number | `:44`; map `:664` | integer 1..property count; not a schema field | `house.en.json:67` choice; `houseValidation.ts:30-35` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseCoOwners[].name` — Co-owner name | `:45`; map `:674` | text, 1–125 chars (`CoOwners.NameCoOwner` maxLength 125) | `house.en.json:68` maxLength 125; `houseValidation.ts:68-69` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseCoOwners[].pan` — Co-owner PAN | `:46`; map `:678-684` | optional; `[A-Z]{5}[0-9]{4}[A-Z]` (`PAN_CoOwner`) | `house.en.json:69` format pan; `houseValidation.ts:74-77` uppercases and checks | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseCoOwners[].share` — Co-owner share (%) | `:47`; map `:675,686` | number 0–100, 2 decimals, total 100 (`PercentShareProperty` multipleOf 0.01) | `house.en.json:70` number required; `houseValidation.ts:70-72,85-88` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseLoans[].property` — Property number | `:52`; map `:665` | integer 1..count; not a schema field | `house.en.json:81` choice; `houseValidation.ts:36-41` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseLoans[].lenderType` — Bank/institution | `:53`; map `:716` | B/I (`Section24BDtls.LoanTknFrom` enum) | `house.en.json:82-91` choice required | `test/sections/houseProperty/index.test.ts` | ok | — | — | — |
| `houseLoans[].lenderName` — Lender name | `:54`; map `:717` | text, 1–125 chars (`BankOrInstnName`) | `house.en.json:92` maxLength 125; `houseValidation.ts:98-99` | `test/sections/houseProperty/index.test.ts` | ok | — | — | — |
| `houseLoans[].accountNo` — Loan account | `:55`; map `:718` | 1–20 chars, official pattern (`LoanAccNoOfBankOrInstnRefNo`) | `house.en.json:93` maxLength 20 + format bankAccount; `houseValidation.ts:100-103` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseLoans[].date` — Loan date | `:56`; map `:719` | real ISO date, `YYYY-MM-DD` pattern (`DateofLoan`) | `house.en.json:94` kind date; `section/index.tsx:298-301` rejects a future date | `test/sections/houseProperty/index.test.ts` | ok | — | — | — |
| `houseLoans[].totalLoan` — Total loan | `:57`; map `:720` | integer rupees, ≥ 0 (`TotalLoanAmt`) | `house.en.json:95` money required; `houseValidation.ts:110` | `test/sections/houseProperty/index.test.ts` | ok | — | — | — |
| `houseLoans[].outstanding` — Outstanding | `:58`; map `:721` | integer rupees, ≥ 0, not above total (`LoanOutstndngAmt`) | `house.en.json:96` money required; `houseValidation.ts:113` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |
| `houseLoans[].interest` — Interest this year | `:59`; map `:722` | integer rupees, ≥ 0 (`InterestUs24B`) | `house.en.json:97` money required; `houseValidation.ts:110` | `test/sections/houseProperty/index.test.ts` | ok | — | — | — |
| `houseLoans[].qualifiesFor2L` — Buying/building | `:60`; map `:723-725` | yes/no; sets the 2L/30k cap; not a JSON field | `house.en.json:98-106` choice; `houseValidation.ts:114-116` | `test/ui/session/houseValidation.test.ts` | ok | — | — | — |

House summary: 22 fields checked; 21 clean; 0 duplicates; 1 new (P-9); 0 both.

## Page 3 — Other income

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `otherRows[].kind` — Kind of income | `answers.ts:116`; map `:943-953,968` | one of savings/fd/dividend/familyPension/taxRefund/other; maps to SAV/IFD/DIV/FAP/TAX/OTH (`OthSrcNatureDesc` enum) | `other.en.json:15-28` choice required | `test/ui/scenes/section/other.test.tsx` | ok | — | — | — |
| `otherRows[].amount` — Amount | `:117`; map `:959,968` | integer rupees, ≥ 0 (`OthSrcOthAmount` / `ScheduleOS`) | `other.en.json:29` money required; shared money test; `assertMoney` | `test/sections/otherSources/index.test.ts` | ok | — | — | — |

Other summary: 2 fields; 2 clean.

## Page 4 — Shares

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `shareSales[].name` — Share or fund name | `answers.ts:65`; map `:980-993` | text; the name is looked up in the NSE list and replaced by the symbol; `ShareUnitName` maxLength 125 | `shares.en.json:15` required; `securities.ts:31-37`; an unknown name refuses | `test/ui/scenes/section/shares.test.tsx` | ok | — | — | — |
| `shareSales[].qty` — Quantity | `:66`; map `:1002` | text; positive number with ≤4 decimals for 112A (`NumSharesUnits` multipleOf 0.0001) | `shares.en.json:16` optional; blank → `"0"`; `classifyCG.ts:92-103` refuses a bad 112A qty | `test/modules/engine/classifyCG.test.ts` | DUPLICATE of U001 F3 | blocking | blank on a 112A row → `CG_QTY_INVALID`; the row is not written | require qty on ITR-2/3 112A rows |
| `shareSales[].buyDate` — Bought on | `:67`; map `:1011` | real ISO date; required to classify 111A vs 112A | `shares.en.json:17` optional; `classifyCG.ts:77-88` refuses a missing date | `test/modules/engine/classifyCG.test.ts:140-147` | DUPLICATE of U001 F3 + **P-4** | blocking / medium | blank → `CG_DATE_MISSING`; buy 2025-12-01, sell 2025-06-01 → no order check | require the date; reject sell < buy |
| `shareSales[].sellDate` — Sold on | `:68`; map `:1012` | real ISO date; also picks the Table F quarter | `shares.en.json:18` optional; `classifyCG.ts:77-88`; `capGains/index.ts:309-312` | same | DUPLICATE of U001 F3 + **P-4** | blocking / medium | same reversed pair is filed as 111A | require the date; reject sell < buy |
| `shareSales[].buyValue` — Amount bought | `:69`; map `:995,1003` | integer rupees, ≥ 0; cost is required for a correct gain | `shares.en.json:19` optional; blank → 0, no warning | `test/modules/engine/classifyCG.test.ts` | DUPLICATE of U001 F3 | blocking | blank on a ₹5,00,000 sale → ₹0 cost, tax overstated | require the amount |
| `shareSales[].sellValue` — Amount sold | `:70`; map `:996,1004` | integer rupees, ≥ 0; sale value required | `shares.en.json:20` optional; blank → 0, then a loss refusal | same | DUPLICATE of U001 F3 | blocking | blank → `CG_CURRENT_YEAR_LOSS_UNSUPPORTED` or a wrong refusal | require the amount |
| `shareSales[].charges` — Charges | `:71`; map `:997,1005` | integer rupees, ≥ 0; brokerage only | `shares.en.json:21` money; the whole amount is written as brokerage | `test/sections/capGains/index.test.ts` | ok for format; the STT meaning is U001 B10 | low | ₹700 (₹200 brokerage + ₹500 STT) is deducted in full | split STT; not a format defect here |
| `shareSales[].isin` — ISIN | `:73`; only a broker seed sets it | `IN[0-9A-Z]{10}` (`Schedule112A…ISINCode`); never typed | no UI field; `securities.ts` lookup fills it | `test/ui/session/answers.test.ts:479-480` | DUPLICATE of U001 F3 | high | a hand-typed unlisted sale has no ISIN and is refused | add the listed/unlisted choice and the ISIN fallback |
| `shareSales[].taxes` — Transfer taxes | `:77`; seed only | integer rupees, ≥ 0; deductible only when STT is split out | no UI field; typed charges have no STT split | `test/modules/engine/classifyCG.test.ts` | DUPLICATE of U001 F3/B10 | low | a typed row cannot carry the split | add the STT/charges split |
| `shareSales[].stt` — STT | `:78`; seed only | integer rupees, ≥ 0; not deductible | no UI field | same | DUPLICATE of U001 F3/B10 | low | typed STT goes into brokerage | add a separate STT field |
| `shareSales[].fmv31Jan2018` — 31-Jan-2018 FMV | `:80`; seed only | number, ≥ 0, 4 decimals (`FairMktValuePerShareunit`) | no UI field; `classifyCG.ts:126-156` refuses a pre-2018 row without it | `test/modules/engine/classifyCG.test.ts:71-108` | DUPLICATE of U001 F3 | blocking | a 2010 purchase cannot be entered at all | add the per-share FMV field |

Shares summary: 11 fields; 2 clean; 9 carry a U001 duplicate; 2 carry a new finding (P-4, the two dates); 2 carry both.

## Page 5 — Losses

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `losses[].head` — Which income | `answers.ts:132`; map `:1272` | one of HP, STCG20Per, LTCG12_5Per, BusProfExclSpecProf (`CarryFwdLossDetail` columns) | `losses.en.json:14-25` choice required; `lossoffset` writes the right column; the engine refuses a business head on ITR-2 (`losses.ts:92-99`), which is correct because ITR-2 has no business | `test/sections/lossoffset/index.test.ts` | ok | — | — | — |
| `losses[].fromAy` — Which year | `:134`; map `:1273` | one of AY 2018-19 … 2025-26 (`LossCFFrom…` columns) | `losses.en.json:26-41` choice required; `lossoffset:218-236` | `test/sections/lossoffset/index.test.ts` | ok | — | — | — |
| `losses[].amount` — Amount to carry forward | `:136`; map `:1274` | integer rupees, > 0 (`CarryFwdLossDetail` column) | `losses.en.json:42` money required; `answers.ts:1263-1265` refuses ≤ 0 | `test/sections/lossoffset/index.test.ts` | ok for format; the set-off itself is U001 F13 | — | — | — |
| `losses[].filedOn` — Date filed | `:138`; map `:1275` | real ISO date (`DateOfFiling`) | `losses.en.json:43-49` kind date; `section/index.tsx:298-301` rejects a future date | `test/sections/lossoffset/index.test.ts` | ok | — | — | — |

Losses summary: 4 fields; 4 clean for format. The missing brought-forward set-off is U001 F13 and is not a format defect.

## Page 6 — Business (presumptive)

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `businessKind` — How income is declared | `answers.ts:318`; map `:1180-1185` | one of 44AD/44ADA/books; `books` refuses in plain words | `business.en.json:8-18` choice required | `test/ui/scenes/section/business.test.tsx` | ok | — | — | — |
| `businessName` — Trade name | `:320`; map `:1200-1203` | text, 1–75 chars (`NatOfBus44AD/ADA[].NameOfBusiness`, ITR-3 `TradeName1`) | `business.en.json:20-24` required, no maxLength; writer writes it raw | none for length | too loose → **P-7** | low | 76-character legal trade name → L1 `should NOT be longer than 75` | add `"maxLength": 75` |
| `businessNature` — Nature of business | `:321`; map `:1204-1213` | one of the official codes; the list is generated from the schemas | `business.en.json:25-31` choice; `businessNatures.ts`; every code marked for 44AD is in the 44AD enum, and every code marked for 44ADA is in the 44ADA enum (node check) | `test/ui/scenes/section/business.test.tsx:53` | ok | — | — | — |
| `businessTurnover` — Money received | `:322`; map `:1186-1190` | integer rupees, ≥ 0 (`GrsTotalTrnOver` / `GrsReceipt`) | `business.en.json:32-38` money required; `answers.ts:1227-1234` checks the 44AD/44ADA cap | `test/ui/scenes/section/business.test.tsx` | ok | — | — | — |
| `businessCash` — Received in cash | `:323`; map `:1191` | integer rupees, ≥ 0; blank is not “zero” for the cap | `business.en.json:39` optional; `?? 0` selects the higher cap | `test/sections/businessPresumptive/index.test.ts` | DUPLICATE of U001 F17 | high | ₹2.5Cr turnover, ₹50L cash, blank cash → ₹3Cr cap accepted | make `businessCash` required |
| `businessProfit` — Profit declared | `:324`; map `:1186-1190` | integer rupees, ≥ 0 (`TotPersumptiveInc44AD/ADA`) | `business.en.json:40-46` money required; `answers.ts:1216-1226` checks the 6%/8%/50% floor | `test/sections/businessPresumptive/index.test.ts` | ok | — | — | — |
| `tenIea` — Form 10-IEA answer | `:211`; map `:855-857` | Y/N on ITR-3 (NA is not allowed); Y/N/NA on ITR-4 | `business.en.json:47-57` required; `identity/index.ts:56-62` writes it | `test/ui/scenes/section/business.test.tsx` | skipped — Format-1 owns it; U001 F15 | high | ITR-3 “Not applicable” → `NA` fails L1 | omit NA on ITR-3 |

Business summary: 6 fields (tenIea skipped); 4 clean; 1 duplicate (F17); 1 new (P-7); 0 both.

## Page 7 — Savings (deductions)

The seven opening choices (`savingsHasInvestments`, `savingsHasInterest`, `savingsHas80D`, `savingsHas80DDB`, `savingsHas80E`, `savingsHasDisability`, `savingsHasDonations`) are stored for resume and never sent to the engine (`answers.ts:278-285`); they are not filing fields. They are `ok` / not applicable and are counted as one row.

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| the seven gates | `:278-285` | yes/no; no schema field | `savings.en.json:7-70` choice | `test/ui/scenes/section/savings-details.test.tsx:12-51` | ok (not applicable) | — | — | — |
| `savings80C` — 80C | `:275`; map `:1047-1048` | integer rupees, ≥ 0; engine caps at ₹1,50,000 (`Section80C`) | `savings.en.json:71-78` money; `core/deductions.ts` cap | `test/core/deductions.test.ts` | ok | — | — | — |
| `savings80Ccd1b` — 80CCD(1B) | `:276`; map `:1049-1050` | integer rupees, ≥ 0; engine caps at ₹50,000 (`Section80CCD1B`) | `savings.en.json:79-85` money; core cap | same | ok | — | — | — |
| `savingsInterest` — 80TTA/TTB | `:277`; map `:1051-1052` | integer rupees, ≥ 0; one source only | `savings.en.json:86-93` money; the engine splits by age | `test/core/deductions.test.ts` | DUPLICATE of U001 F19 | medium | FD interest typed as 80TTA for a non-senior; a senior with only FD interest loses 80TTB | ask the two sources separately |
| `nps` — 80CCD(1) | `:255`; map `:1017-1024,1046` | integer rupees, ≥ 0; cap 10% basic+DA or 20% GTI | `savings.en.json:94-100` money; `answers.ts:1020-1023` demands basicPlusDa even with no salary | `test/ui/session/answers.test.ts` | DUPLICATE of U001 F20 | medium | business-only filer with NPS → refused | require basicPlusDa only when salary exists |
| `savings80D` — Self/family premium | `:291`; map `:1056-1071` | integer rupees, ≥ 0; cap ₹25,000 / ₹50,000 (`Section80D` + `Schedule80D`) | `savings.en.json:101-107` money; `answers.ts:1059-1061` caps | `test/core/deductions.test.ts` | DUPLICATE of U001 F14 | high | blank senior flag on a 65-year-old → ₹25,000 instead of ₹50,000 | derive the flag from DOB |
| `savings80DSenior` — Self senior flag | `:292`; map `:1059,1065` | Y/N (`SeniorCitizenFlag`; the schema also allows S = not claiming self/family) | `savings.en.json:108-117` choice, not required; `?? 'N'` | `test/core/deductions.test.ts` | DUPLICATE of U001 F14 | high | blank → N; a parents-only claim cannot write S | derive from DOB; use S when no self premium |
| `savings80DParents` — Parents premium | `:293`; map `:1056-1071` | integer rupees, ≥ 0; cap ₹25,000 / ₹50,000 | `savings.en.json:118-123` money; cap | same | DUPLICATE of U001 F14 | high | blank senior flag on a 65-year-old parent → ₹25,000 | require the parents flag when a premium is entered |
| `savings80DParentsSenior` — Parents senior flag | `:294`; map `:1060,1066` | Y/N (`ParentsSeniorCitizenFlag`; the schema also allows P = not claiming parents) | `savings.en.json:124-133` choice, not required; `?? 'N'` | same | DUPLICATE of U001 F14 | high | blank → N; a self-only claim cannot write P | require; use P when no parents premium |
| `savings80DdbUserType` — Who was treated | `:287`; map `:1073-1085` | one of 1/2 (`Section80DDBUsrType` enum) | `savings.en.json:134-145` choice, required when the gate is yes | `test/ui/scenes/section/savings-details.test.tsx:33-51` | ok | — | — | — |
| `savings80DdbDisease` — Specified disease | `:288`; map `:1073-1085` | one of a..n (`NameOfSpecDisease80DDB` enum) | `savings.en.json:146-168` choice, required when the gate is yes | same | ok | — | — | — |
| `savings80DdbAmount` — Treatment amount | `:289`; map `:1073-1086` | integer rupees, ≥ 0; allowed ₹40,000 normal / ₹1,00,000 senior (`Section80DDB`) | `savings.en.json:169-175` money required; the tax math ignores the tier | `test/core/deductions.test.ts` | DUPLICATE of U001 F2 | blocking | normal patient ₹1,00,000 → total mismatch / L2 block | derive the tier amount before the engine |
| `savings80DD` — Dependent disability | `:296`; map `:1088-1089` | integer rupees; fixed ₹75,000 / ₹1,25,000 by severity (`Schedule80DD.DeductionAmount`) | `savings.en.json:176-182` money; the typed amount drives the tax | `test/core/deductions.test.ts` | DUPLICATE of U001 F2 | high | normal disability typed ₹1,25,000 → ₹50,000 too much | use the severity tier |
| `savings80DDSeverity` — Severity | `:297`; map `:1091-1097` | one of 1/2 (`NatureOfDisability` enum) | `savings.en.json:183-192` choice, not required | `test/sections/deductions/index.test.ts` | DUPLICATE of U001 F2 | high | blank → schedule not written | require when 80DD is claimed |
| `savings80DDType` — Disability type | `:298`; map `:1092-1097` | one of 1/2 (`TypeOfDisability` enum) | `savings.en.json:193-202` choice, not required | same | DUPLICATE of U001 F2 | medium | blank → schedule not written | require when 80DD is claimed |
| `savings80DDRelation` — Relation | `:299`; map `:1093-1098` | one of 1..8 (`DependentType` enum) | `savings.en.json:203-218` choice, not required | same | DUPLICATE of U001 F2 | medium | blank → schedule not written | require when 80DD is claimed |
| `savings80DDPan` — Dependent PAN | `:300`; map `:1099` | optional; `[A-Z]{5}[0-9]{4}[A-Z]` (`DependentPan`) | `savings.en.json:219-224` text, no format; not uppercased | `test/sections/deductions/index.test.ts` | DUPLICATE of U001 C15 | low | `abcde1234f` → L1 pattern | add `"format": "pan"` |
| `savings80DDUdid` — UDID | `:301`; map `:1100` | optional text, maxLength 18 (`UDIDNum`) | `savings.en.json:225-230` text, no maxLength | none | too loose → **P-10** | low | 19-digit UDID → L1 `should NOT be longer than 18` | add `"maxLength": 18` |
| `savings80U` — Own disability | `:303`; map `:1105-1106` | integer rupees; fixed ₹75,000 / ₹1,25,000 by severity (`Section80U`) | `savings.en.json:231-236` money; typed amount drives the tax | `test/core/deductions.test.ts` | DUPLICATE of U001 F2 | high | normal disability typed ₹1,25,000 → too much | use the severity tier |
| `savings80USeverity` — Severity | `:304`; map `:1107-1112` | one of 1/2 (`NatureOfDisability` enum) | `savings.en.json:237-246` choice, not required | `test/sections/deductions/index.test.ts` | DUPLICATE of U001 F2 | high | blank → schedule not written | require when 80U is claimed |
| `savings80UType` — Disability type | `:305`; map `:1108-1112` | one of 1/2 (`TypeOfDisability` enum) | `savings.en.json:247-256` choice, not required | same | DUPLICATE of U001 F2 | medium | blank → schedule not written | require when 80U is claimed |
| `savings80UUdid` — UDID | `:306`; map `:1111` | optional text, maxLength 18 (`UDIDNum`) | `savings.en.json:257-262` text, no maxLength | none | too loose → **P-10** | low | 19-digit UDID → L1 length | add `"maxLength": 18` |
| `savings80E` — Education-loan interest | `:308`; map `:1116-1117` | integer rupees, ≥ 0 (`Section80E`, `Schedule80E.TotalInterest80E`) | `savings.en.json:263-269` money; the writer writes the aggregate | `test/sections/deductions/index.test.ts:137-196` | ok | — | — | — |
| `savings80EType` — Lender type | `:314`; map `:1127` | B/I (`LoanTknFrom` enum) | `savings.en.json:270-279` choice; defaults to B when blank | same | ok (default noted) | — | — | — |
| `savings80ELender` — Lender name | `:309`; map `:1119-1128` | text, 1–125 chars (`BankOrInstnName`) | `savings.en.json:280-285` text, no maxLength; writer writes raw | none | too loose → **P-3** | medium | 126-character lender name → L1 length | add `"maxLength": 125` |
| `savings80EAccount` — Loan account | `:310`; map `:1120-1129` | 1–20 chars, official pattern (`LoanAccNoOfBankOrInstnRefNo`) | `savings.en.json:286-291` text, no format/maxLength; writer writes raw | `test/sections/deductions/index.test.ts:137-196` (short `EDU123` only) | too loose → **P-3** | medium | 24-character account → L1 `should NOT be longer than 20` | add `"maxLength": 20`, `"format": "bankAccount"` |
| `savings80EDate` — Loan date | `:311`; map `:1121-1130` | real ISO date (`DateofLoan`) | `savings.en.json:292-297` kind date; future date refused | `test/sections/deductions/index.test.ts` | ok | — | — | — |
| `savings80ETotal` — Total loan | `:312`; map `:1122-1131` | integer rupees, ≥ 0 (`TotalLoanAmt`) | `savings.en.json:298-303` money | same | ok | — | — | — |
| `savings80EOutstanding` — Outstanding | `:313`; map `:1123-1132` | integer rupees, ≥ 0 (`LoanOutstndngAmt`) | `savings.en.json:304-309` money | same | ok | — | — | — |
| `donations[].doneeName` — Donee name | `:316`; map `:1144-1173` | text, 1–125 chars (`DoneeWithPanName`) | `savings.en.json:318` required, no maxLength | none | too loose → **P-5** | low | 126-character trust name → L1 length | add `"maxLength": 125` |
| `donations[].doneePan` — Donee PAN | `:316`; map `:1163` | `[A-Z]{5}[0-9]{4}[A-Z]` (`DoneePAN`) | `savings.en.json:319` format pan required; `section/index.tsx:643-645` uppercases | `test/ui/scenes/section/index.test.tsx` (PAN) | ok | — | — | — |
| `donations[].addrDetail` — Donee address | `:316`; map `:1165` | text, 1–200 chars (`AddressDetail80G.AddrDetail`) | `savings.en.json:320` required, no maxLength | none | too loose → **P-5** | low | 201-character address → L1 length | add `"maxLength": 200` |
| `donations[].city` — Donee city | `:316`; map `:1166` | text, 1–50 chars (`CityOrTownOrDistrict`) | `savings.en.json:321` required, no maxLength | none | too loose → **P-5** | low | 51-character city → L1 length | add `"maxLength": 50` |
| `donations[].state` — Donee state | `:316`; map `:1167` | one of 37 state codes (`StateCode`) | `savings.en.json:322-328` choice from `states`; `stateCode` lookup | none | ok | — | — | — |
| `donations[].pinCode` — Donee PIN | `:316`; map `:1158-1160,1168` | integer 100000–999999 (`AddressDetail80G.PinCode` min 100000) | `savings.en.json:329` text, no format; `answers.ts:1158` checks six digits only | none | too loose → **P-5** | low | `012345` passes six digits → `Number` 12345 → L1 `should be >= 100000` | use `/^[1-9]\d{5}$/` |
| `donations[].category` — Category | `:316`; map `:1170` | one of 100 / 50_no_appr / 100_appr / 50_appr; maps to the four `Schedule80G` groups | `savings.en.json:330-341` choice required; writer groups | `test/sections/deductions/index.test.ts` | ok | — | — | — |
| `donations[].cash` — Cash | `:316`; map `:1171` | integer rupees, ≥ 0 (`DonationAmtCash`); eligible only up to ₹2,000 per donee PAN | `savings.en.json:342` money; `core/deductions.ts:128-140` caps | `test/core/deductions.test.ts` | ok | — | — | — |
| `donations[].other` — Other mode | `:316`; map `:1172` | integer rupees, ≥ 0 (`DonationAmtOtherMode`) | `savings.en.json:343` money | same | ok | — | — | — |

Savings summary: 37 filing fields plus the seven gates; 14 clean; 15 carry a U001 duplicate; 8 carry a new finding (P-3, P-5, P-10); 0 both.

## Page 8 — Paid (TDS, TCS, advance and self-assessment)

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| `tdsRows[].deductorName` — Deductor name | `answers.ts:98`; map `:1336` | text, 1–125 chars on ITR-1; no field on ITR-2/3/4 | `paid.en.json:15` required, no maxLength; writer writes on ITR-1 only | `test/ui/scenes/section/paid.test.tsx:30-48` | **P-6** + DUPLICATE of U001 C14 | low | 126-character name on ITR-1 → L1 length; on ITR-2/3 the name is dropped | add `maxLength: 125`; warn when no destination |
| `tdsRows[].deductorTan` — Deductor TAN | `:99`; map `:1336` | 10 chars, real area prefix (`TAN`/`TANOfDeductor`) | `paid.en.json:16-23` format tan; `section/index.tsx:311` shape only; writer uses the real `TAN` | `test/ui/scenes/section/index.test.tsx:675-688`; `test/sections/tdsTcs/index.test.ts:145-155` | DUPLICATE of U001 C13 | medium | `ABCD12345E` passes the screen; the paid writer drops the row | use the shared `TAN` regex |
| `tdsRows[].section` — TDS section | `:107`; map `:1339` | one of 59/60 codes per form (`TDSSection` enum) | `paid.en.json:24-43` 12 options; writer checks the full enum | `test/ui/scenes/section/paid.test.tsx:44-47` | DUPLICATE of U001 F24 | medium | 94Q/94N/94O/94M cannot be chosen; the credit is lost | generate the options from the schema |
| `tdsRows[].grossAmount` — Gross amount | `:108`; map `:1337` | integer rupees, ≥ 0 (`AmtForTaxDeduct` / `GrossAmount`) | `paid.en.json:44` money required; shared money test | `test/sections/tdsTcs/index.test.ts` | ok | — | — | — |
| `tdsRows[].tdsAmount` — Tax deducted | `:109`; map `:1338` | integer rupees, ≥ 0 (`TotTDSOnAmtPaid` / `TDSDeducted` / `TaxDeductedOwnHands`) | `paid.en.json:45` money required | same | ok | — | — | — |
| `tdsRows[].year` — Year | `:110-111`; map `:1340` | ITR-1 string 2025..2008; ITR-2/3 integer 2024..2008; ITR-4 string 2024..2008 (`DeductedYr`) | `paid.en.json:46-57` 4 options; `answers.ts` always writes `year.slice(0,4)` | `test/sections/tdsTcs/index.test.ts:88,105,194,230` | DUPLICATE of U001 F1 + **P-8** | blocking / low | 2025-26 on ITR-2 → L1 type/enum; 2021-22 has no option | write an integer only for ≤2024 on 2/3; add the missing years |
| `tcsRows[].collectorName` — Collector name | `:122`; map `:1371` | text, 1–125 chars on ITR-1/4; no field on ITR-2/3 | `paid.en.json:68` required, no maxLength; writer writes on ITR-1/4 | `test/ui/scenes/section/paid.test.tsx:50-64` | **P-6** + DUPLICATE of U001 C14 | low | 126-character name on ITR-1/4 → L1 length; on ITR-2/3 it is dropped | add `maxLength: 125`; warn when no destination |
| `tcsRows[].collectorTan` — Collector TAN | `:123`; map `:1353` | 10 chars, real area prefix (`TAN`/`TANOfDeductor`/`EmployerOrDeductorOrCollectTAN`) | `paid.en.json:69-76` format tan; writer uses the real `TAN` | same TAN tests | DUPLICATE of U001 C13 | medium | `ABCD12345E` passes the screen; the row is dropped | use the shared `TAN` regex |
| `tcsRows[].grossAmount` — TCS gross | `:124`; map `:1353` | integer rupees, ≥ 0 (`AmtTaxCollected`) on ITR-1; no field on ITR-2/3/4 | `paid.en.json:77` money required; writer drops it on 2/3/4 | `test/ui/scenes/section/paid.test.tsx` | DUPLICATE of U001 C14 | low | the gross disappears on ITR-2/3/4 | warn when no destination |
| `tcsRows[].tcsAmount` — Tax collected | `:125`; map `:1353` | integer rupees, ≥ 0 (`TotalTCS` / `Amtfrom26AS` / `TCSCurrFYDtls`) | `paid.en.json:78` money required | `test/sections/tdsTcs/index.test.ts` | ok | — | — | — |
| `tcsRows[].year` — Year | `:126-127`; map `:1374` | ITR-1 string 2025..2008 (`CollectedYr`); ITR-2/3 integer 2024..2008; no field on ITR-4 | `paid.en.json:79-90` 4 options; writer writes a string on 2/3 and no year on 4 | `test/sections/tdsTcs/index.test.ts` | DUPLICATE of U001 F1 + C14 + **P-8** | blocking / low | 2025-26 on ITR-2 → L1 type/enum; ITR-4 drops it; 2021-22 has no option | same fix as TDS; add years |
| `advanceRows[].amount` — Advance tax | `:257`; map `:1283-1307` | integer rupees, ≥ 0 (`TaxPayment.Amt`) | `paid.en.json:101` money; `rowRequired` when a row exists | `test/sections/taxes/index.test.ts:72-93` | ok | — | — | — |
| `advanceRows[].bsrCode` — BSR code | `:257`; map `:1287-1293` | 7 chars, `[0-9]{3}[0-9A-Z]{4}` (`TaxPayment.BSRCode`) | `paid.en.json:102` text, no format; writer rejects a bad code and drops the row (`taxes/index.ts:35-42`) | `test/modules/validation/patterns.test.ts:12-15`; `test/sections/taxes/index.test.ts:128-140` | too loose → **P-2** | medium | `123456` (6 chars) or `0001ab2` (lower case) → the ₹50,000 credit is dropped; only a late leftover | add a `bsr` format using `BSR_CODE` |
| `advanceRows[].serial` — Challan serial | `:257`; map `:1287-1293` | 1–5 digits; integer ≤ 99999 (`SrlNoOfChaln`) | `paid.en.json:103` text, no format; writer rejects and drops | `test/modules/validation/patterns.test.ts:14-15` | too loose → **P-2** | medium | `123456` → the credit is dropped | add a `challan` format using `CHALLAN_SERIAL` |
| `advanceRows[].date` — Payment date | `:257`; map `:1287-1293` | real date, on or after 2025-04-01, before filing (`TaxPayment.DateDep` description) | `paid.en.json:104` kind date; `section/index.tsx:298-301` rejects only a future date; writer checks only a real date | `test/sections/taxes/index.test.ts:115-126` (impossible date only) | too loose → **P-1** | medium | `2024-03-15` → UI/writer/L1 all accept and the JSON writes it | reject a date before 2025-04-01 |
| `selfAssessmentRows[].amount` — Self-assessment tax | `:258`; map `:1283-1307` | integer rupees, ≥ 0 (`TaxPayment.Amt`) | `paid.en.json:115` money; `rowRequired` | `test/sections/taxes/index.test.ts:72-93` | ok | — | — | — |
| `selfAssessmentRows[].bsrCode` — BSR code | `:258`; map `:1287-1293` | same as advance (`TaxPayment.BSRCode`) | `paid.en.json:116` text, no format; writer drops a bad row | same as advance | too loose → **P-2** | medium | `123456` → the credit is dropped | add the `bsr` format |
| `selfAssessmentRows[].serial` — Challan serial | `:258`; map `:1287-1293` | 1–5 digits (`SrlNoOfChaln`) | `paid.en.json:117` text, no format | same | too loose → **P-2** | medium | `123456` → the credit is dropped | add the `challan` format |
| `selfAssessmentRows[].date` — Payment date | `:258`; map `:1287-1293` | on or after 2025-04-01 (`TaxPayment.DateDep` description) | `paid.en.json:118` kind date; writer checks only a real date | same | too loose → **P-1** | medium | `2024-03-15` is written | reject a date before 2025-04-01 |

Paid summary: 19 fields; 5 clean; 8 carry a U001 duplicate; 10 carry a new finding (P-1, P-2, P-6, P-8); 4 carry both.

## Page 9 — Regime comparison

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| old/new radio — “Pick this regime” | `store.ts:41` `chosenRegime`; `regimeCompare/index.tsx:65,118-121` | one of old/new; the chosen side is the file that downloads (`downloadGuide/index.tsx:19,46-47`) | `regimeCompare/index.tsx:115-121` disables old when `belated_locked`, but does not clear a saved old choice | `test/ui/scenes/regimeCompare/index.test.tsx` | DUPLICATE of U001 C12 | medium | saved old choice + a later belated lock → old file still downloads | clear or block the saved choice |
| the 7 figures (gross, salary, VI-A, taxable, slab, cess/interest, total) | read from the written JSON (`regimeCompare/index.tsx:15-58`) | read-only; paise, formatted by `MoneyFig` | `readComparison` reads the file; not recomputed | `test/ui/scenes/regimeCompare/index.test.tsx` | ok (read-only) | — | — | — |

Regime summary: 2 rows; 1 clean; 1 duplicate; 0 new.

## Page 10 — Review and export

| UI key / label | Answer path | Expected format (source) | Current check | Test | Status | Sev | Wrong input | Smallest fix |
|---|---|---|---|---|---|---|---|---|
| file name | derived in `downloadGuide/contract.ts:19-29` (`${form}-AY2026-27.json`) | form name + AY; no field | `side.form` from the written file | `test/ui/scenes/downloadGuide/index.test.tsx` | ok (read-only) | — | — | — |
| size and SHA-256 | `downloadGuide/index.tsx:207-219` | derived from the same text; no field | computed after the text is fixed | `test/ui/scenes/downloadGuide/index.test.tsx` | ok (read-only) | — | — | — |
| the 5 review figures and chapter rows | `ledger.ts:19-68`; `chapters/*` | read from the written JSON; paise | not recomputed | `test/ui/session/ledger.test.ts` | ok (read-only) | — | — | — |

Review/export summary: 3 rows; 3 clean; no input field in this area.

## Summary per page

“Fields” counts the rows above. “Clean” has no defect. “U001 duplicate” has at least one U001 defect. “New” has at least one new finding. “Both” has a duplicate and a new finding, so the columns do not add without it.

| Page | Fields | Clean | U001 duplicate | New | Both | New finding IDs |
|---|---:|---:|---:|---:|---:|---|
| Salary | 23 | 13 | 9 | 1 | 0 | P-6 |
| House | 22 | 21 | 0 | 1 | 0 | P-9 |
| Other | 2 | 2 | 0 | 0 | 0 | — |
| Shares | 11 | 2 | 9 | 2 | 2 | P-4 |
| Losses | 4 | 4 | 0 | 0 | 0 | — |
| Business | 6 | 4 | 1 | 1 | 0 | P-7 |
| Savings | 37 | 14 | 15 | 8 | 0 | P-3, P-5, P-10 |
| Paid | 19 | 5 | 8 | 10 | 4 | P-1, P-2, P-6, P-8 |
| RegimeCompare | 2 | 1 | 1 | 0 | 0 | — |
| Review/export | 3 | 3 | 0 | 0 | 0 | — |
| **Total** | **129** | **69** | **43** | **23** | **6** | **10 findings** |

Finding count by severity (new only): 0 blocking, 0 high, 4 medium (P-1 … P-4), 6 low (P-5 … P-10). The 43 duplicate fields are not counted; they are U001’s.

The brief asks for a guarded / unguarded / wrong summary. The same rows, folded into those three words (a field with a new gap and a U001 defect appears in both columns, so the note below the table explains the overlaps):

| Page | Fields checked | Guarded | Unguarded | Wrong |
|---|---:|---:|---:|---:|
| Salary | 23 | 13 | 1 | 9 |
| House | 22 | 21 | 0 | 1 |
| Other | 2 | 2 | 0 | 0 |
| Shares | 11 | 2 | 2 | 9 |
| Losses | 4 | 4 | 0 | 0 |
| Business | 6 | 4 | 1 | 1 |
| Savings | 37 | 14 | 8 | 15 |
| Paid | 19 | 5 | 8 | 8 |
| RegimeCompare | 2 | 1 | 0 | 1 |
| Review/export | 3 | 3 | 0 | 0 |
| **Total** | **129** | **69** | **20** | **44** |

“Guarded” means a check exists and matches the schema. “Unguarded” means a new gap where the screen has no check before L1, except that the two paid name fields and the two share dates are also counted in “Wrong” because they carry a U001 defect as well (4 overlaps, so 69 + 20 + 44 − 4 = 129). “Wrong” means a check exists but is too loose, too strict, or is a U001 duplicate.

## Findings

### Must fix

No new must-fix finding. The must-fix items in this scope are the U001 duplicates: F1 (TDS/TCS year), F2 (80DD/80U/80DDB tiers), F3 (shares row), F4 (employer category on ITR-1), F5 (employer address hidden), F13 (brought-forward loss), F17 (blank business cash). They are still open; this file adds format evidence only and does not count them again. F16 (80EE/80EEA/80EEB/80GGC/80GGA have no screen) is also out of this file’s field list.

### Should fix

Most important new finding: **P-2** (a mistyped BSR code or challan serial drops the whole tax credit). Next: **P-4** (a share sale dated before its purchase can tax a long-term gain as short-term).

#### P-1 — A challan paid before 1 April 2025 is accepted and written (medium)

- Page and UI key: paid — `advanceRows[].date` and `selfAssessmentRows[].date` (“Payment date”).
- UI spec: `data/ui/sections/paid.en.json:104` and `:118` (kind `date`).
- Saved answer: `src/ui/session/answers.ts:257-258` (`ChallanAnswer.date`), mapped at `:1283-1303`.
- Writer: `src/sections/taxes/index.ts:43-46` checks only `isRealDate`; `:54` writes `DateDep`.
- Expected format: a real `YYYY-MM-DD` date on or after 2025-04-01, before filing. Source: `TaxPayment.DateDep` description in all four schemas; the `pattern` only checks the shape. Node output: `ITR-1 ... "description":"Date of deposit should be on or after 2025-04-01  in YYYY-MM-DD format"`, `ITR-2 ... "description":"Date in YYYY-MM-DD format  on or after 2025-04-01"`.
- Current check: the screen date field rejects only a future date (`src/ui/scenes/section/index.tsx:298-301`); the writer checks only a real calendar date.
- Test: `test/sections/taxes/index.test.ts:115-126` proves an impossible date is refused; no test for the lower bound.
- Status: too loose. Severity: medium.
- Concrete input: an advance-tax row of ₹50,000 dated `2024-03-15`. The screen accepts it (not in the future), the writer accepts it (`isRealDate` true), and L1 returns true (Ajv check in “Schema checks run”: `date 2024-03-15 => true`). The JSON carries a previous-year challan.
- Smallest fix: in `answers.ts` `payment()`, refuse `row.date < '2025-04-01'` with a plain sentence; add one test. One line.
- Why it matters: the schema check cannot catch it and the utility will likely reject a previous-year challan; the person gets no screen error.

#### P-2 — A mistyped BSR code or challan serial drops the whole tax credit (medium)

- Page and UI key: paid — `advanceRows[].bsrCode`/`serial` and `selfAssessmentRows[].bsrCode`/`serial`.
- UI spec: `data/ui/sections/paid.en.json:102-103` and `:116-117` (text, no `format`, no `maxLength`).
- Saved answer: `answers.ts:257-258`; mapping `:1287-1293` checks only that the four values are present.
- Writer: `src/sections/taxes/index.ts:35-42` rejects a bad BSR or serial and drops the row; `:32-34` only names the missing value.
- Expected format: BSR = 7 characters, `[0-9]{3}[0-9A-Z]{4}`; serial = 1–5 digits, integer ≤ 99999. Source: `TaxPayment.BSRCode` and `.SrlNoOfChaln`; the shared patterns are `src/modules/validation/patterns.ts:6-7`.
- Current check: none on the screen; the writer’s late leftover is the only check.
- Test: `test/modules/validation/patterns.test.ts:12-15` proves the shared patterns; `test/sections/taxes/index.test.ts:128-140` proves a missing BSR is a leftover. No screen test.
- Status: too loose. Severity: medium.
- Concrete input: BSR `123456` (6 characters) or `0001ab2` (lower case), or serial `123456` (6 digits). The page accepts; the writer drops the payment row; a ₹50,000 advance-tax credit is missing and the tax payable is overstated. Node output: `BSR 123456 => false`, `BSR 0001ab2 lower => false`, `serial 123456 => false`.
- Smallest fix: add `format: 'bsr'` and `format: 'challan'` to the section format list (`sections.ts:45-46`) and to `formatMessage` (`section/index.tsx:302-312`) using the existing `BSR_CODE`/`CHALLAN_SERIAL`; add a screen test. Four small edits plus data.
- Why it matters: a single mistyped character removes a real credit; the person sees only a late compile warning.

#### P-3 — The 80E education-loan account has no length or pattern check (medium)

- Page and UI key: savings → 80E — `savings80EAccount` (“Loan account”) and `savings80ELender` (“Lender name”).
- UI spec: `data/ui/sections/savings.en.json:286-291` and `:280-285` (text, no `format`, no `maxLength`).
- Saved answer: `answers.ts:309-310`; mapped at `:1116-1136`.
- Writer: `src/sections/deductions/index.ts:114-122` writes `LoanAccNoOfBankOrInstnRefNo` and `BankOrInstnName` exactly as typed.
- Expected format: account 1–20 characters, official pattern; lender 1–125 characters. Source: `Schedule80E.Schedule80EDtls[].LoanAccNoOfBankOrInstnRefNo` maxLength 20 + pattern; `.BankOrInstnName` maxLength 125. Node output in “Schema checks run”.
- Current check: none. The house-loan account has `format: bankAccount` and max 20 (`house.en.json:93`), but 80E does not.
- Test: `test/sections/deductions/index.test.ts:137-196` writes `EDU123`; no long or malformed account test.
- Status: too loose. Severity: medium.
- Concrete input: account `HDFC00012345678901234` (24 characters). The screen accepts it; the writer writes it raw; L1 fails with `should NOT be longer than 20 characters`, so the download is blocked until the person shortens it. A 126-character lender name fails the same way. Node output: `80E account 24 chars => false`, `80E account 20 chars => true`.
- Smallest fix: add `"maxLength": 20, "format": "bankAccount"` to `savings80EAccount` and `"maxLength": 125` to `savings80ELender`; add one screen test.
- Why it matters: the person gets a raw schema error at the end instead of a field message; the house loan already shows the correct pattern.

#### P-4 — A share sale dated before its purchase is filed as a short-term gain (medium)

- Page and UI key: shares — `buyDate` (“Bought on”) and `sellDate` (“Sold on”).
- UI spec: `data/ui/sections/shares.en.json:17-18`.
- Saved answer: `answers.ts:67-68`; mapped at `:1011-1012`.
- Writer: `src/modules/engine/classifyCG.ts:77-88` checks both dates exist and are real; `:190-193` decides 111A/112A only from “sell later than buy + 12 months”; `src/sections/capGains/index.ts:309-312` puts the sale in a Table F quarter from the sell date.
- Expected format: both real dates, and the sell date must not be before the buy date. The schema has no cross-field date rule: `Schedule112A115ADType` has no date field at all (node output: `date-like properties: none`, `has if/then...: false`), so L1 cannot catch it.
- Current check: none for order; the date fields only reject a future date (`section/index.tsx:298-301`).
- Test: `test/modules/engine/classifyCG.test.ts:140-147` proves missing and impossible dates are refused; no test for the order.
- Status: too loose. Severity: medium.
- Concrete input: buy `2025-12-01`, sell `2025-06-01` (the two dates are swapped), sale ₹5,00,000, cost ₹2,00,000. Both dates are in the year, so the Table F quarter exists; the row is classified 111A and a ₹3,00,000 short-term gain is written at 20%. If the real buy date was `2024-12-01`, the row is 112A and the gain is taxed at 12.5% instead.
- Smallest fix: in `classifyCG.requireDates`, throw `CG_DATE_ORDER` when `sell.getTime() < buy.getTime()`; add one test. This also protects broker rows.
- Why it matters: the return is schema-valid but carries an impossible sale and can tax a long-term gain as short-term.

### Nice to have

#### P-5 — 80G donee text and PIN have no bounds (low)

- Page and UI key: savings → donations — `doneeName`, `addrDetail`, `city`, `pinCode`.
- UI spec: `data/ui/sections/savings.en.json:318-329`.
- Saved answer: `answers.ts:316`; mapping `:1144-1173`; writer `src/sections/deductions/index.ts:159-174`.
- Expected format: name 1–125, address 1–200, city 1–50, PIN 100000–999999. Source: `DoneeWithPanName`, `AddressDetail80G.AddrDetail`, `.CityOrTownOrDistrict`, `.PinCode` (min 100000).
- Current check: `answers.ts:1158` checks `/^\d{6}$/` only; the three text fields have no `maxLength`.
- Test: `test/sections/deductions/index.test.ts:137-196` uses short valid values; `test/ui/scenes/section/savings-details.test.tsx:12-51` does not reach the donation row.
- Status: too loose. Severity: low.
- Concrete input: a 126-character trust name, a 201-character address, a 51-character city, or PIN `012345`. All pass the screen. The PIN becomes `12345` and L1 fails `should be >= 100000`; the long texts fail their `maxLength`. Node output: `80G name 126 => false`, `80G address 201 => false`, `80G city 51 => false`, `80G PIN 012345 int => false`.
- Smallest fix: add `"maxLength": 125/200/50` to the three fields; change `answers.ts:1158` to `/^[1-9]\d{5}$/` (and optionally add `"format": "pin"`); add one test.
- Why it matters: a trust name or a leading-zero PIN is a realistic typo; the person sees a raw L1 error only at the end.

#### P-6 — A long employer, deductor or collector name fails L1 with no field error (low)

- Page and UI key: salary `salaryRows[].employerName`; paid `tdsRows[].deductorName`, `tcsRows[].collectorName`.
- UI spec: `salary.en.json:14`, `paid.en.json:15`, `:68` (all required, no `maxLength`).
- Saved answer: `answers.ts:143,98,122`; mapping `:896,1336,1371`; writers `salary/index.ts:156,187` (ITR-1/4 TDS row and ITR-2/3 `NameOfEmployer`), `tdsTcs/index.ts:64,143,151`.
- Expected format: text, 1–125 characters (`Salaries.NameOfEmployer`, `EmployerOrDeductorOrCollectDetl.EmployerOrDeductorOrCollecterName`).
- Current check: none.
- Test: `test/ui/scenes/section/salary.test.tsx:53` and `test/ui/scenes/section/paid.test.tsx:30-64` check the fields exist; no length test.
- Status: too loose. Severity: low.
- Concrete input: a 126-character legal employer name from a Form 16 on ITR-2/3 (or on ITR-1/4 when TDS is above zero), a 126-character deductor name on ITR-1, or a 126-character collector name on ITR-1/4. The screen accepts; the writer writes; L1 fails `should NOT be longer than 125`. Node output: `employer name 126 => false`, `deductor name 126 => false`.
- Smallest fix: add `"maxLength": 125` to the three spec fields.
- Why it matters: a long legal name is plausible on a Form 16; the error arrives only at the end and names a JSON path, not the field.

#### P-7 — A long business trade name fails L1 (low)

- Page and UI key: business — `businessName` (“Trade name”).
- UI spec: `data/ui/sections/business.en.json:20-24` (required, no `maxLength`).
- Saved answer: `answers.ts:320`; mapping `:1200-1203`; writer `src/sections/businessPresumptive/index.ts:127-137`.
- Expected format: text, 1–75 characters (`NatOfBus44AD/ADA[].NameOfBusiness`; ITR-3 `PartA_GEN2…TradeName1`).
- Current check: none.
- Test: `test/ui/scenes/section/business.test.tsx:47-50` checks a missing name; no length test.
- Status: too loose. Severity: low.
- Concrete input: a 76-character trade name → L1 `should NOT be longer than 75` (node output `business name 76 => false`).
- Smallest fix: add `"maxLength": 75`.
- Why it matters: legal trade names can be long; the error is late and raw.

#### P-8 — The TDS/TCS year list offers 4 of the 18 allowed years (low, too strict)

- Page and UI key: paid — `tdsRows[].year`, `tcsRows[].year`.
- UI spec: `paid.en.json:46-57`, `:79-90` (2025-26, 2024-25, 2023-24, 2022-23).
- Saved answer: `answers.ts:110-111,126-127`; mapping `:1340,1374`.
- Expected format: ITR-1 string 2025..2008; ITR-2/3 integer 2024..2008; ITR-4 string 2024..2008 (`DeductedYr`); ITR-1 `CollectedYr` 2025..2008. Node output: UI `2025-26, 2024-25, 2023-24, 2022-23`; ITR-1 18 values 2025..2008; ITR-2/3/4 17 values 2024..2008.
- Current check: the option list itself; no other range check.
- Test: `test/ui/scenes/section/paid.test.tsx:30-64` checks the fields; no range test.
- Status: too strict. Severity: low.
- Concrete input: a TDS credit deducted in 2021-22. The schema allows `2021` (ITR-1/2/3/4); the screen has no option, so the person must choose a false later year or omit the credit. This is separate from F1, which is the wrong type and the invalid 2025 value on ITR-2/3/4.
- Smallest fix: add the missing 2021-22 … 2008-09 options (or generate the list from the schema); keep the F1 type fix.
- Why it matters: an older brought-forward credit cannot be entered truthfully.

#### P-9 — A house address over 50 characters is refused on ITR-2/3, where the schema allows 200 (low, too strict)

- Page and UI key: house — `house[].addrDetail` (“Address”).
- UI spec: `data/ui/sections/house.en.json:47` (`maxLength: 50`); `src/ui/session/houseValidation.ts:51` refuses above 50.
- Saved answer: `answers.ts:36`; mapping `:736`; writer `src/sections/houseProperty/index.ts:63-70`.
- Expected format: 1–50 on ITR-1/4, 1–200 on ITR-2/3 (`AddressDetailWithZipCode.AddrDetail`; node output ITR-1 50, ITR-2 200).
- Current check: 50 on every form.
- Test: `test/ui/session/houseValidation.test.ts:56` pins the 50-character message; no ITR-2 test.
- Status: too strict. Severity: low.
- Concrete input: a 60-character address (e.g., “Flat 12B, Sunrise Apartments, 45 MG Road, Indiranagar, Bengaluru”). The schema accepts it on ITR-2/3; the app refuses with “the address must be 50 characters or fewer”. On ITR-1/4 the refusal is correct.
- Smallest fix: pass the likely form into `houseProblem` and use 200 for ITR-2/3 and 50 for ITR-1/4; raise the spec `maxLength` to 200 and let the page check enforce 50 on ITR-1/4. Add a test for both forms.
- Why it matters: a normal address can be longer than 50 characters; the person must shorten a true address.

#### P-10 — A UDID longer than 18 characters fails L1 (low)

- Page and UI key: savings — `savings80DDUdid`, `savings80UUdid` (“UDID”).
- UI spec: `savings.en.json:225-230`, `:257-262` (text, no `maxLength`).
- Saved answer: `answers.ts:301,306`; mapping `:1100,1111`; writer `src/sections/deductions/index.ts:231,247`.
- Expected format: optional text, maxLength 18 (`Schedule80DD.UDIDNum`, `Schedule80U.UDIDNum`).
- Current check: none.
- Test: none.
- Status: too loose. Severity: low.
- Concrete input: a 19-digit UDID → L1 `should NOT be longer than 18` (node output `80DD UDID 19 => false`).
- Smallest fix: add `"maxLength": 18` to both spec fields.
- Why it matters: a mistyped 19-digit UDID blocks the whole file with a raw schema error.

## Duplicates confirmed (not counted)

| U001 ID | Fields in this scope | New format evidence added here |
|---|---|---|
| F1 | `tdsRows[].year`, `tcsRows[].year` | ITR-2/3 `DeductedYr` is integer 2024..2008; ITR-4 is string 2024..2008; ITR-1 is string 2025..2008. Ajv: ITR-2 string `"2024"` false (type), integer `2024` true; ITR-4 `"2025"` false (enum), `"2024"` true; ITR-1 `"2025"` true. |
| F2 | `savings80DdbAmount`, `savings80DD`, `savings80DDSeverity`, `savings80DDType`, `savings80DDRelation`, `savings80U`, `savings80USeverity`, `savings80UType` | `DeductUndChapVIA.Section80DDB` max 100000; `Schedule80DD/80U.DeductionAmount` is the tier field; the 80DDB `UsrDeductUndChapVIA.Section80DDB` has no max. The tier amounts are 75,000/1,25,000/40,000/1,00,000 (constants). |
| F3 | `shareSales[].qty`, `buyDate`, `sellDate`, `buyValue`, `sellValue`, `isin`, `taxes`, `stt`, `fmv31Jan2018` | `Schedule112A115ADType` requires `ISINCode`, `ShareOnOrBefore`, `FairMktValuePerShareunit`; the UI has no field for the last two or for the ISIN. The schema has no date fields in the row, so only the engine can enforce the order. |
| F4 | `salaryRows[].natureOfEmployment` | The field is `required` on ITR-2/3/4 and hidden on ITR-1 by `appliesTo`; the ITR-1 schema carries `EmployerCategory` with `NA` allowed. |
| F5 | `salaryRows[].employerAddress`, `employerCity`, `employerState` | `ScheduleS.Salaries.AddressDetail` requires all three on ITR-2/3; the fields are hidden on an ITR-1 guess. |
| F13 | `losses[].amount` / the BFLA block | `answers.ts:1278` sets `bfla: []`; only `ScheduleCFL` is written. The loss fields themselves are format-clean. |
| F14 | `savings80D`, `savings80DSenior`, `savings80DParents`, `savings80DParentsSenior` | `SeniorCitizenFlag` pattern Y/N/S, `ParentsSeniorCitizenFlag` pattern Y/N/P; ITR-2/3 `Schedule80D` requires `SelfAndFamily`, `SelfAndFamilySeniorCitizen`, `Parents`, `ParentsSeniorCitizen`, `EligibleAmountOfDedn`; the screen offers only Y/N and the mapping never sets the tier fields. |
| F17 | `businessCash` | `business.en.json:39` optional; `answers.ts:1191` uses `?? 0`; the cap/floor constants are in `constants.ts:219-233`. |
| F18 | `salaryRows[].salary17_1`, `perquisites17_2`, `profits17_3` | `Salaries.Salarys.required` includes `GrossSalary`, `Salary`, `ValueOfPerquisites`, `ProfitsinLieuOfSalary`, `IncomeNotified89A`, `IncomeNotifiedOther89A`; the three page fields are optional. |
| F19 | `savingsInterest` | `DeductUndChapVIA` has separate `Section80TTA` and `Section80TTB`; the page has one amount and the engine splits by age. |
| F20 | `nps` | `Section80CCDEmployeeOrSE`; the engine supports the 20%-of-GTI branch, but `answers.ts:1020-1023` demands `basicPlusDa` even with no salary. |
| F24 | `tdsRows[].section` | The UI has 12 options; the schema has 59 (ITR-1/2/4) or 60 (ITR-3) codes, and `data/tds-sections.json` matches the schema exactly (node output). |
| B9 | `salaryRows[].professionalTax`, `employerAddress`, `employerCity` | `ProfessionalTaxUs16iii` max 5000; `AddressDetail.AddrDetail` max 200; `.CityOrTownOrDistrict` max 50. |
| C12 | regime old/new choice | `regimeCompare/index.tsx:115-121` disables the old card but never clears `chosenRegime`; `downloadGuide` reads it directly. |
| C13 | `salaryRows[].employerTan`, `tdsRows[].deductorTan`, `tcsRows[].collectorTan` | The schema TAN pattern is the 36-prefix list; the shared `TAN` is exact; the screen uses the 4-letter shape only. |
| C14 | `tdsRows[].deductorName`, `tcsRows[].collectorName`, `tcsRows[].grossAmount`, `tcsRows[].year` | The ITR-2/3/4 TDS and TCS rows have no name; the TCS row has no gross; the ITR-4 TCS row has no year. |
| C15 | `savings80DDPan` | `Schedule80DD.DependentPan` pattern `[A-Z]{5}[0-9]{4}[A-Z]`; the field has no `format`, so a lower-case PAN is written as typed. |
| B10 | `shareSales[].charges` | The whole amount is written as `brokerage`; STT typed there is deducted. Not a format defect; not counted. |

## Schema checks run

All commands were run from the repository root; they read the real files and write nothing.

### 1. Every bound named above, with Ajv against the real definitions

```
node status/audit-ui/scratch/f2-ajv.mjs
```

Output:

```
-- DeductedYr --
ITR-2 string "2024" => false | [{"keyword":"type",...},{"keyword":"enum",...}]
ITR-2 integer 2024 => true
ITR-2 integer 2023 => true
ITR-2 string "2023" => false | [{"keyword":"type",...},{"keyword":"enum",...}]
ITR-4 string "2025" => false | [{"keyword":"enum",...}]
ITR-4 string "2024" => true
ITR-1 string "2025" => true
-- TaxPayment --
date 2024-03-15 => true
date 2025-04-01 => true
BSR 1234567 => true
BSR 123456 => false | [{"keyword":"pattern",...}]
BSR 0001ab2 lower => false | [{"keyword":"pattern",...}]
serial 123456 => false | [{"keyword":"maximum",...}]
-- TAN --
TAN ABCD12345E => false | [{"keyword":"pattern",...}]
TAN DELA12345E => true
-- 80E account --
80E account 24 chars => false | [{"keyword":"maxLength","params":{"limit":20},...}]
80E account 20 chars => true
80E account spaces => true
-- 80G --
80G PIN 012345 int => false | [{"keyword":"minimum","params":{"comparison":">=","limit":100000},...}]
80G PIN 123456 int => true
80G name 126 => false | [{"keyword":"maxLength","params":{"limit":125},...}]
80G name 125 => true
80G address 201 => false | [{"keyword":"maxLength","params":{"limit":200},...}]
80G address 200 => true
80G city 51 => false | [{"keyword":"maxLength","params":{"limit":50},...}]
-- business name --
business name 76 => false | [{"keyword":"maxLength","params":{"limit":75},...}]
business name 75 => true
-- employer / deductor name --
employer name 126 => false | [{"keyword":"maxLength","params":{"limit":125},...}]
employer name 125 => true
deductor name 126 => false | [{"keyword":"maxLength","params":{"limit":125},...}]
-- house address by form --
ITR-2 house address 60 => true
ITR-1 house address 60 => false | [{"keyword":"maxLength","params":{"limit":50},...}]
-- UDID --
80DD UDID 19 => false | [{"keyword":"maxLength","params":{"limit":18},...}]
80DD UDID 18 => true
```

The long `params`/`message` objects are shortened with `...` here; the script prints them in full. The important results are the booleans. The script uses the same Ajv draft-04 setup as `src/core/validateSchemaL1.ts:19-20`.

### 2. The exact schema shapes for the new findings

```
node status/audit-ui/scratch/f2-evidence.mjs
```

Output:

```
P-1 payment date: ITR-1 {"type":"string","description":"Date of deposit should be on or after 2025-04-01  in YYYY-MM-DD format","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
P-1 payment date: ITR-2 {"type":"string","description":"Date in YYYY-MM-DD format  on or after 2025-04-01","pattern":"([12]\\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))"}
P-2 BSR: {"pattern":"[0-9]{3}[0-9A-Z]{4}","allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-2 serial: {"type":"integer","maximum":99999,"minimum":0,"exclusiveMinimum":false}
P-3 80E account: {"maxLength":20,"minLength":1,"pattern":"[a-zA-Z0-9]([/-]?(((\\d*[1-9]\\d*)*[a-zA-Z/-])|(\\d*[1-9]\\d*[a-zA-Z]*))+)*[0-9]*","allOf":[{"$ref":"#/definitions/nonZeroString"}]}
P-3 80E lender: {"maxLength":125,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-5 80G name: {"maxLength":125,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-5 80G address: {"maxLength":200,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-5 80G city: {"maxLength":50,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-5 80G PIN: {"type":"integer","maximum":999999,"minimum":100000,"exclusiveMinimum":false,"pattern":"[1-9]{1}[0-9]{5}"}
P-6 employer name: {"description":"Name of the employer","maxLength":125,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-6 deductor name: {"maxLength":125,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-7 business name: {"maxLength":75,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-7 business name ITR-3: {"maxLength":75,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-9 house address ITR-1: {"maxLength":50,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-9 house address ITR-2: {"maxLength":200,"minLength":1,"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
P-10 80DD UDID: {"type":"string","maxLength":18}
P-10 80U UDID: {"type":"string","maxLength":18}
```

### 3. Paid section codes and year lists

```
node status/audit-ui/scratch/f2-tds.mjs
```

Output (the count and the set comparison):

```
UI options 12 94A, 194, 193, 4-IB, 4-IA, 94C, 94J-B, 94J-A, 4H, 94D, 94B, 4IA
### ITR-1 enums found 2
  .ITR.ITR1.TDSonOthThanSals.TDSonOthThanSal[].TDSSection (59)
    UI not in schema: none
    schema not in data/tds-sections: none
    data not in schema: none
### ITR-2 ... (59)
### ITR-3 ... (60)
### ITR-4 ... (59)
```

```
node status/audit-ui/scratch/f2-years.mjs
```

Output:

```
UI TDS years: 2025-26, 2024-25, 2023-24, 2022-23
UI TCS years: 2025-26, 2024-25, 2023-24, 2022-23
ITR-1 DeductedYr: undefined 2025,2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011,2010,2009,2008
ITR-2 DeductedYr: "integer" 2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011,2010,2009,2008
ITR-3 DeductedYr: "integer" 2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011,2010,2009,2008
ITR-4 DeductedYr: undefined 2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011,2010,2009,2008
```

The `undefined` type on ITR-1/4 is the schema’s `allOf` + enum shape; the values are strings, and Ajv confirms `"2025"` true on ITR-1 and `"2024"` true / `"2025"` false on ITR-4.

### 4. Business nature codes

```
node status/audit-ui/scratch/f2-natures2.mjs
```

Output:

```
### ITR-3
.ITR.ITR3.PartA_GEN2.NatOfBus.NatureOfBusiness[].Code enum 357
.ITR.ITR3.PARTA_PL.NatOfBus44AD[].CodeAD enum 315
  UI ad codes missing from this enum: 0 []
.ITR.ITR3.PARTA_PL.NatOfBus44ADA[].CodeADA enum 38
  UI ada codes missing from this enum: 0 []
### ITR-4
.ITR.ITR4.ScheduleBP.NatOfBus44AD[].CodeAD enum 315
  UI ad codes missing from this enum: 0 []
.ITR.ITR4.ScheduleBP.NatOfBus44ADA[].CodeADA enum 38
  UI ada codes missing from this enum: 0 []
```

Every code the data file marks for 44AD is in the 44AD enum, and every code it marks for 44ADA is in the 44ADA enum.

### 5. Shares: no date field and no cross-field rule

```
node status/audit-ui/scratch/f2-shares-order.mjs
```

Output:

```
Schedule112A115ADType keys: [ 'type', 'additionalProperties', 'properties', 'required' ]
has if/then/else/dependentSchemas/dependencies: false
date-like properties: none
ShareOnOrBefore: {"description":"BE - On or Before 31st January 2018; AE - After 31st January 2018","enum":["BE","AE"],"allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
```

So the schema cannot catch a sell-before-buy date; only the engine can.

### 6. The bounds for the fields marked `ok`

```
node status/audit-ui/scratch/f2-ok-bounds.mjs
```

Output:

```
house co-owner name max 125
house co-owner PAN pattern "[A-Z]{5}[0-9]{4}[A-Z]"
house loan lender max 125
house loan account max 20
employer name max 125
employer address max 200
employer city max 50
professional tax max 5000
entertainment allowance max 5000
nature of employment enum ["CGOV","SGOV","PSU","PE","PESG","PEPS","PEO","OTH"]
HRA place enum ["1","2"]
80D self senior flag pattern "Y|N|S"
80D parents senior flag pattern "Y|N|P"
80DDB user type enum ["1","2"]
80DDB disease enum ["a","b","c","d","e","f","g","h","i","j","k","l","m","n"]
80DD severity enum ["1","2"]
80DD type enum ["1","2"]
80DD relation enum ["1","2","3","4","5","6","7","8"]
80U severity enum ["1","2"]
80U type enum ["1","2"]
80E lender type enum ["B","I"]
80G donee PAN pattern "[A-Z]{5}[0-9]{4}[A-Z]"
80DD dependent PAN pattern "[A-Z]{5}[0-9]{4}[A-Z]"
salary gross max 99999999999999
tax payment amount max 99999999999999
CFL AY columns ["LossCFFromPrev8thYearFromAY","LossCFFromPrev7thYearFromAY","LossCFFromPrev6thYearFromAY","LossCFFromPrev5thYearFromAY","LossCFFromPrev4thYearFromAY","LossCFFromPrev3rdYearFromAY","LossCFFromPrev2ndYearFromAY","LossCFFromPrevYrToAY","TotalOfBFLossesEarlierYrs","AdjTotBFLossInBFLA","CurrentAYloss","TotalLossCFSummary"]
CFL loss head columns ["DateOfFiling","TotalSTCGPTILossCF","TotalLTCGPTILossCF","TotalHPPTLossCF","OthSrcLossRaceHorseCF"]
```

Two notes on that output:
- `SeniorCitizenFlag` and `ParentsSeniorCitizenFlag` also allow `S` and `P`; the screen offers only Y/N. That is part of U001 F14, not a separate count. The page rows note it.
- `CFL loss head columns` has `TotalSTCGPTILossCF`, `TotalLTCGPTILossCF`, `TotalHPPTLossCF` and `OthSrcLossRaceHorseCF`; the screen's four heads (HP, STCG20Per, LTCG12_5Per, BusProfExclSpecProf) match the four columns the writer uses. The loss fields are format-clean; the missing set-off is F13.

## Tests run

```
npx vitest run test/modules/validation/patterns.test.ts test/modules/engine/classifyCG.test.ts test/sections/taxes test/sections/deductions test/sections/salary test/sections/businessPresumptive test/ui/scenes/section
```

Result:

```
Test Files  21 passed (21)
Tests       247 passed (247)
```

These are the tests that cover the guards cited above. The whole suite was not run; this is a read-only audit and the brief did not ask for a full run. No test was changed.

## Verdict

**Verdict:** the money unit and whole-rupee rounding are sound in this scope; four medium and six low format gaps remain, and the in-scope blocking defects are the U001 duplicates, not new ones.

## Not checked

- `tenIea`: Format-1 owns it; U001 F15 covers the ITR-3 “NA” value. I did not audit it again.
- 80EE, 80EEA, 80EEB, 80GGC and 80GGA: no screen exists; U001 F16. They are not in this field table.
- The tax math behind 80DD/80U/80DDB, 80D and 80TTA/TTB: U001 F2/F14/F19. I checked only the field formats and units.
- The 10%-of-AGI limit for 80G and the ₹2,000 cash cap: the core and L2 handle them; I did not re-audit the arithmetic.
- The 2026 filing utility import (D29): the JSON is checked against the schema, not imported into the real utility.
- The rendered pages in a browser: the code and jsdom tests are the evidence; no browser record was overwritten.
- `schedule 24B`’s choice between actual interest and the allowed cap: the deduction uses the cap (`core/houseProperty.ts:197-232`) and the loan detail keeps the actual interest; I did not find a schema rule that forbids that, so it is marked `ok`, not a finding.
- State-code mapping and the main address PIN: Format-1.
- HRA worksheet arithmetic (D25), the Form 16/26AS/prefill readers, and the real Form 16 samples: other areas.
- The Playwright UI suite and the three visual baselines (D55).
- `ScheduleAL`, VDA, agricultural income and the other forms’ out-of-scope schedules.
- The `paid` TDS section labels: only the code list was checked (U001 F24).
- The review/export figures were read from the written JSON, not recomputed or seen in a browser.
