# C — Business, deductions, taxes paid and regime

Scope: the business, savings (deductions), paid (TDS/TCS/advance/self-assessment), regimeCompare and taxes pages, checked against the AY 2026-27 ITR-1/2/3/4 schemas in `data/cbdt/`. Files read: `data/ui/sections/business.en.json`, `savings.en.json`, `paid.en.json`, `data/ui/business-natures.en.json`, `data/ui/copy.en.json`, `src/ui/session/answers.ts`, `src/ui/scenes/regimeCompare/`, `src/ui/scenes/downloadGuide/`, `src/ui/scenes/section/`, `src/ui/session/chapters/{savings,paid,tax}.ts`, `src/sections/{businessPresumptive,businessBooks,deductions,tdsTcs,taxes,identity}/`, `src/core/deductions.ts`, `src/core/summaries.ts`, `src/core/orchestrator.ts`, `src/modules/engine/constants.ts`, `src/modules/engine/interest.ts`, the four schemas, and the tests named below.

Legend for the field table: `B` = `data/ui/sections/business.en.json`; `S` = `data/ui/sections/savings.en.json`; `P` = `data/ui/sections/paid.en.json`; `A` = `src/ui/session/answers.ts`; `D` = `src/sections/deductions/index.ts`; `T` = `src/sections/tdsTcs/index.ts`; `X` = `src/sections/taxes/index.ts`; `BP` = `src/sections/businessPresumptive/index.ts`; `I` = `src/sections/identity/index.ts`; `C` = `src/core/deductions.ts`; `E` = `src/modules/engine/compute.ts`; `K` = `src/modules/engine/constants.ts`; `R` = `src/sections/deductions/rules.ts`.

## Field table

| Page | UI key / label | UI spec | Saved answer (A) | Mapping (A) | Writer | ITR JSON path (form) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| business | `businessKind` / how income is declared | B:8-18 | A:318 | A:1180-1244 | BP:102-166 | `ScheduleBP.PersumptiveInc44AD/ADA` (4), `PARTA_PL.PersumptiveInc44AD/ADA` + `ITR3ScheduleBP` (3) | required | 44AD/44ADA write; `books` refuses in plain words (D17) | known cut | — |
| business | `businessName` / trade name | B:20-24 | A:320 | A:1200-1203 | BP:127-142 | `NatOfBus44AD/ADA[].NameOfBusiness` (4), `PARTA_PL.NatOfBus...` + `PartA_GEN2.NatOfBus.NatureOfBusiness[].TradeName1` (3) | conditional: 44AD/44ADA | writes | compliant | — |
| business | `businessNature` / nature code list | B:25-31 | A:321 | A:1204-1213 | BP:127-142 | `CodeAD`/`CodeADA` (4), `Code` (3) | conditional: 44AD/44ADA | writes; list generated from the schemas | compliant | — |
| business | `businessTurnover` / money received | B:32-38 | A:322 | A:1186-1190 | BP:69,88 | `GrsTotalTrnOver`, `GrsTrnOverOrReceipt`, `GrsReceipt` | required | writes | compliant | — |
| business | `businessCash` / received in cash | B:39 | A:323 | A:1191 | BP:71,90 | `GrsTotalTrnOverInCash`, `GrsTotalTrnOverInCash44ADA` | optional (blank means 0) | blank silently becomes 0 and changes the 44AD/44ADA cap/floor | missing | high |
| business | `businessProfit` / profit declared | B:40-46 | A:324 | A:1186-1190 | BP:73,92 | `TotPersumptiveInc44AD/ADA` | required | writes | compliant | — |
| business | `tenIea` / Form 10-IEA answer | B:47-57 | A:211 | A:855-857 | I:56-62 | `FilingStatus.Form10IEAEarlierAYOldRegime` (4), `PartA_GEN1.FilingStatus...` (3) | required in UI; ITR-4 required, ITR-3 optional | ITR-3 "NA" is written although ITR-3 allows only Y/N | wrong format | high |
| salary (80CCD(2)) | `employerNps` / employer NPS | `salary.en.json:43` | A:248 | A:1025-1045 | C:185-214; E:434-451 | `Section80CCDEmployer` (1/4 in the income block, 2/3 in `ScheduleVIA`); `PersonalInfo.EmployerCategory` required, `NA` allowed | optional claim; cap 14%/10% of basic+DA | ITR-1 refuses when the hidden nature answer is absent | missing | high |
| savings | 7 gates (`savingsHasInvestments`, `savingsHasInterest`, `savingsHas80D`, `savingsHas80DDB`, `savingsHas80E`, `savingsHasDisability`, `savingsHasDonations`) | S:7-70 | A:279-285 | A:415-421 | — | none (screen gates only) | not applicable | stored for resume, never sent to the engine | not applicable | — |
| savings | `savings80C` / 80C | S:71-78 | A:275 | A:1047-1048 | D:20,544-550 | `UsrDeductUndChapVIA.Section80C` + `DeductUndChapVIA.Section80C` (1/4 in the income block, 2/3 in `ScheduleVIA`) | optional | aggregate writes; no itemized `Schedule80C` rows are asked | compliant | — |
| savings | `savings80Ccd1b` / 80CCD(1B) | S:79-85 | A:276 | A:1049-1050 | D:21 | `Section80CCD1B` | optional | writes | compliant | — |
| savings | `savingsInterest` / 80TTA or 80TTB | S:86-93 | A:277 | A:1051-1052 | C:338-350 | `Section80TTA` or `Section80TTB` | optional; 80TTA savings interest only, 80TTB deposits at 60+ | one amount field; source is not asked | missing | medium |
| savings | `nps` / 80CCD(1) | S:94-100 | A:255 | A:1017-1024,1046 | C:144-172,228-245 | `Section80CCDEmployeeOrSE` | optional; cap 10% basic+DA, or 20% GTI with no salary | refuses when basic+DA is absent even with no salary | missing | medium |
| savings | `savings80D` / self-family premium | S:101-107 | A:291 | A:1056-1071 | D:70-101 | `Section80D` + `Schedule80D.Sec80DSelfFamSrCtznHealth` | optional | writes the aggregate; ITR-2/3 tier fields are left 0 (finding 7) | missing | medium |
| savings | `savings80DSenior` / self-family senior flag | S:108-117 | A:292 | A:1059,1065 | D:73 | `SeniorCitizenFlag` + tier fields | conditional; sets the ₹25,000/₹50,000 cap | blank defaults to `N` | missing | high |
| savings | `savings80DParents` / parents premium | S:118-123 | A:293 | A:1056-1071 | D:70-101 | `Section80D` + `Schedule80D` | optional | writes the aggregate; ITR-2/3 tier fields are left 0 (finding 7) | missing | medium |
| savings | `savings80DParentsSenior` / parents senior flag | S:124-133 | A:294 | A:1060,1066 | D:74 | `ParentsSeniorCitizenFlag` + tier fields | conditional | blank defaults to `N` | missing | high |
| savings | `savings80DdbUserType` / who was treated | S:134-145 | A:287 | A:1073-1085 | D:255-268 | `UsrDeductUndChapVIA.Section80DDBUsrType` | conditional: gate yes | writes | compliant | — |
| savings | `savings80DdbDisease` / specified disease | S:146-168 | A:288 | A:1073-1085 | D:263 | `NameOfSpecDisease80DDB` | conditional: gate yes | writes | compliant | — |
| savings | `savings80DdbAmount` / treatment amount | S:169-175 | A:289 | A:1073-1086 | D:264-265 | `Usr...Section80DDB`, `Deduct...Section80DDB` | conditional: gate yes; cap ₹40,000/₹1,00,000 | engine allows up to ₹1,00,000 for a normal patient | missing | blocking |
| savings | `savings80DD` / dependent disability amount | S:176-182 | A:296 | A:1088-1089 | D:220-237; `compute.ts:489-503` | `Section80DD` + `Schedule80DD.DeductionAmount` | optional; fixed ₹75,000/₹1,25,000 by severity | typed amount, not the severity tier, drives the tax and the schedule | missing | high |
| savings | `savings80DDSeverity` / severity | S:183-192 | A:297 | A:1091-1097 | D:222-227 | `Schedule80DD.NatureOfDisability` | conditional: needed for the schedule | not required; a missing answer leaves the schedule unwritten | missing | high |
| savings | `savings80DDType` / disability type | S:193-202 | A:298 | A:1092-1097 | D:225 | `Schedule80DD.TypeOfDisability` | conditional | not required | missing | medium |
| savings | `savings80DDRelation` / dependent relation | S:203-218 | A:299 | A:1093-1098 | D:226 | `Schedule80DD.DependentType` | conditional | not required | missing | medium |
| savings | `savings80DDPan` / dependent PAN | S:219-224 | A:300 | A:1099 | D:228 | `Schedule80DD.DependentPan` | optional; uppercase PAN | no `format` on the field; typed case is written as-is | wrong format | low |
| savings | `savings80DDUdid` / UDID | S:225-230 | A:301 | A:1100 | D:231 | `Schedule80DD.UDIDNum` | optional | writes | compliant | — |
| savings | `savings80U` / own disability amount | S:231-236 | A:303 | A:1105-1106 | D:239-253; `compute.ts:489-503` | `Section80U` + `Schedule80U.DeductionAmount` | optional; fixed ₹75,000/₹1,25,000 | typed amount, not the severity tier, drives the tax and the schedule | missing | high |
| savings | `savings80USeverity` / severity | S:237-246 | A:304 | A:1107-1112 | D:241-244 | `Schedule80U.NatureOfDisability` | conditional | not required | missing | high |
| savings | `savings80UType` / disability type | S:247-256 | A:305 | A:1108-1112 | D:244 | `Schedule80U.TypeOfDisability` | conditional | not required | missing | medium |
| savings | `savings80UUdid` / UDID | S:257-262 | A:306 | A:1111 | D:247 | `Schedule80U.UDIDNum` | optional | writes | compliant | — |
| savings | `savings80E` / education-loan interest | S:263-269 | A:308 | A:1116-1117 | D:106-132 | `Section80E` + `Schedule80E.TotalInterest80E` | optional | writes the aggregate; the loan row is written only when all five detail fields exist | compliant | — |
| savings | `savings80EType` / lender type | S:270-279 | A:314 | A:1127 | D:115 | `Schedule80E...LoanTknFrom` | conditional | defaults to B if unanswered | compliant | — |
| savings | `savings80ELender` / lender name | S:280-285 | A:309 | A:1119-1128 | D:116 | `BankOrInstnName` | conditional | writes when all detail fields exist | compliant | — |
| savings | `savings80EAccount` / loan account | S:286-291 | A:310 | A:1120-1129 | D:117 | `LoanAccNoOfBankOrInstnRefNo` | conditional | writes when all detail fields exist | compliant | — |
| savings | `savings80EDate` / loan date | S:292-297 | A:311 | A:1121-1130 | D:118 | `DateofLoan` | conditional | writes when all detail fields exist | compliant | — |
| savings | `savings80ETotal` / total loan | S:298-303 | A:312 | A:1122-1131 | D:119 | `TotalLoanAmt` | conditional | writes when all detail fields exist | compliant | — |
| savings | `savings80EOutstanding` / outstanding | S:304-309 | A:313 | A:1123-1132 | D:120 | `LoanOutstndngAmt` | conditional | writes when all detail fields exist | compliant | — |
| savings | `donations` + row fields (donee, PAN, address, category, cash/other) | S:310-345 | A:316 | A:1139-1178 | D:134-218 | `Schedule80G` groups and totals | optional | writes the 100/50 groups and the cash cap | compliant | — |
| savings | not asked: 80EE, 80EEA, 80EEB, 80GGC, 80GGA | absent — `S:1-347` ends at `donations`; no keys in `A:180-336` | none | none | D:311-465 | `Schedule80EE`, `Schedule80EEA`, `Schedule80EEB`, `Schedule80GGC`, `Schedule80GGA` (80GGA not on 4) | optional old-regime claims; 80GGA not ITR-4 | no screen route; the Form 16 seed warns (`seed.ts:91-98,262-267`) | missing | medium |
| paid | `tdsRows[].deductorName` | P:15 | A:98 | A:1312-1328 | T:52,74-95 | `EmployerOrDeductorOrCollectDetl...Name` (1) / no field (4/2/3) | required in UI | dropped on ITR-2/3/4 | asked-not-written | low |
| paid | `tdsRows[].deductorTan` | P:16-23 | A:99 | A:1312 | T:51,75,99 | `TAN` / `TANOfDeductor` | required | writes if the schema prefix matches; screen check is broader | wrong format | medium |
| paid | `tdsRows[].section` | P:24-43 | A:107 | A:1312 | T:53,77,100 | `TDSSection` | required; form enum | 12 of 59/60 codes offered | missing | medium |
| paid | `tdsRows[].grossAmount` | P:44 | A:108 | A:1312 | T:59,84,108 | `AmtForTaxDeduct` (1) / `GrossAmount` (4/2/3) | required | writes | compliant | — |
| paid | `tdsRows[].tdsAmount` | P:45 | A:109 | A:1312 | T:60,81,105 | `TotTDSOnAmtPaid` / `TDSDeducted` / `TaxDeductedOwnHands` | required | writes | compliant | — |
| paid | `tdsRows[].year` | P:46-57 | A:110-111 | A:1340 | T:67,87,113 | `DeductedYr` (1 string 2025..; 2/3 integer 2024..2008; 4 string 2024..2008) | required in UI; optional in the form for 2/3/4 | always writes a string; 2025 is invalid on 2/3/4 | wrong format | blocking |
| paid | `tcsRows[].collectorName` | P:68 | A:122 | A:1353 | T:135,157-167 | `EmployerOrDeductorOrCollectDetl...Name` (1/4) / no field (2/3) | required in UI | dropped on ITR-2/3 | asked-not-written | low |
| paid | `tcsRows[].collectorTan` | P:69-76 | A:123 | A:1353 | T:131 | `TAN` / `TANOfDeductor` / `EmployerOrDeductorOrCollectTAN` | required | writes if the schema prefix matches | wrong format | medium |
| paid | `tcsRows[].grossAmount` | P:77 | A:124 | A:1353 | T:144,150-155,158-166 | `AmtTaxCollected` (1) / no field (4/2/3) | required in UI | dropped on ITR-2/3/4 | asked-not-written | low |
| paid | `tcsRows[].tcsAmount` | P:78 | A:125 | A:1353 | T:146,152,163 | `TotalTCS` / `Amtfrom26AS` / `TCSAmtCollOwnHand` | required | writes | compliant | — |
| paid | `tcsRows[].year` | P:79-90 | A:126-127 | A:1374 | T:138,161 | `CollectedYr` (1) / `DeductedYr` (2/3) / no field (4) | required in UI | ITR-2/3 writes the wrong type; ITR-4 drops it | wrong format | blocking |
| paid | `advanceRows[].{amount,bsrCode,serial,date}` | P:93-105 | A:257 | A:1305 | X:19-71 | `TaxPayments.TaxPayment[]` (1) / `ScheduleIT.TaxPayment[]` (2/3/4) | required when a row is added | writes | compliant | — |
| paid | `selfAssessmentRows[].{amount,bsrCode,serial,date}` | P:107-120 | A:258 | A:1306 | X:19-71 | same as advance | required when a row is added | writes | compliant | — |
| regimeCompare | old / new regime radio | `regimeCompare/index.tsx:190-202` | store `store.ts:41` | `regimeCompare/index.tsx:65,118-121` | download `downloadGuide/index.tsx:19,46-47` | `FilingStatus.OptOutNewTaxRegime` (1/2), `Form10IEAEarlierAYOldRegime` (3/4) | required choice; old is barred on a belated return | the chosen side is downloaded; a saved old choice survives the belated lock | wrong path | medium |
| taxes | `tax.beforeRebate` | `chapters/tax.ts:61-62` | — | — | `core/summaries.ts:541-543,577-582` | `TaxComputation` / `PartB_TTI.ComputationOfTaxLiability` | read-only | reads the written form | compliant | — |
| taxes | `tax.rebate` (87A) | `chapters/tax.ts:64-65` | — | — | `core/summaries.ts:504-507,542,587` | `Rebate87A` | read-only | reads the written form | compliant | — |
| taxes | `tax.cess` | `chapters/tax.ts:67-68` | — | — | `core/summaries.ts:544,594` | `EducationCess` | read-only | reads the written form | compliant | — |
| taxes | `tax.interest` (234A/B/C, 234F, 234I) | `chapters/tax.ts:70-77` | — | — | `core/summaries.ts:512-520,623-630` | `IntrstPay` / `TotalIntrstPay` | read-only | reads the written form; the 234-I fee/flag is D1 (see `tax.total`) | compliant | — |
| taxes | `tax.total` | `chapters/tax.ts:79-81` | — | — | `core/summaries.ts:555-556` | `TotTaxPlusIntrstPay` / `AggregateTaxInterestLiability` | read-only | reads the written form; carries `UNAUDITED_234I` (D1) | known cut | — |
| taxes | `tax.refundOrPayable` | `chapters/tax.ts:82-86` | — | — | `core/summaries.ts:565-566,647-648` | `TaxPaid.BalTaxPayable` / `Refund.RefundDue` | read-only | reads the written form | compliant | — |

## Findings

### 1. Paid TDS/TCS year is written with the wrong type and an invalid 2025 value

- Page / field: paid — `tdsRows[].year` (`q.tdsYear`) and `tcsRows[].year` (`q.tcsYear`).
- UI spec: `data/ui/sections/paid.en.json:46-57` and `:79-90` (first option `2025-26`, then `2024-25` … `2022-23`).
- Saved answer: `src/ui/session/answers.ts:110-111` (`year?: string`), `src/ui/session/answers.ts:126-127`, `:1312`, `:1351`; mapping `:1340` `deductedYear: year.slice(0, 4)` and `:1374` `collectedYear: year.slice(0, 4)`. Both always produce a string, e.g. `"2025"`. The 26AS seed has the same problem: `src/ui/session/seed.ts:691` copies the parser's `year` into `tdsRows`, and `src/modules/parsers/statement26as.ts:76-91` sets that to the **assessment year** (`"2026-27"`), which slices to `"2026"`; the TCS seed at `src/ui/session/seed.ts:472` writes `FILING_FY` (`"2025-26"`), which slices to `"2025"`.
- Mapping file and line: `src/ui/session/answers.ts:1330-1342` (TDS credit row), `:1367-1376` (TCS credit row).
- Writer file and line: `src/sections/tdsTcs/index.ts:63-70` (ITR-1 TDS), `:85-94` (ITR-4 TDS), `:109-120` (ITR-2/3 TDS), `:142-148` (ITR-1 TCS), `:158-166` (ITR-2/3 TCS).
- ITR JSON path and form:
  - ITR-1: `TDSonOthThanSal.DeductedYr` — string enum `2025..2008`; `ScheduleTCS.TCS[].CollectedYr` — string enum `2025..2008`.
  - ITR-2/3: `ScheduleTDS2.TDSOthThanSalaryDtls[].DeductedYr` and `ScheduleTCS.TCS[].DeductedYr` — both use `definitions.DeductedYr`, which is **integer** with enum `2024..2008`.
  - ITR-4: `TDSonOthThanSalDtls.DeductedYr` — **string** enum `2024..2008`; there is no year field on the ITR-4 TCS row.
  - Proof: node check 1 prints the three `DeductedYr` enums, `ITR-2 TCS year {"$ref":"#/definitions/DeductedYr"}` (the shared integer definition), and `ITR-4 TCS props ["EmployerOrDeductorOrCollectDetl","Amtfrom26AS","TotalTCS","AmtTCSClaimedThisYear"]` (no year). Node check 2 compiles the real definitions with Ajv and returns `ITR-2 string 2024 => false | type`, `ITR-2 number 2024 => true`, `ITR-2 string 2025 => false | type; enum`, `ITR-4 2024 => true`, `ITR-4 2025 => false | enum`.
- Requirement: `DeductedYr` is optional on ITR-2/3 TDS/TCS and ITR-4 TDS; where it is written it must be an integer 2024 or earlier on ITR-2/3 and the string `"2024"` or earlier on ITR-4. A current-year (2025-26) credit must not write it.
- Current behaviour: every manual TDS/TCS row carries a year because the screen marks it required, and `answers.ts` always slices it. On ITR-2/3 the writer writes a string (`"2025"` or `"2024"`), which fails both the integer type and (for 2025) the enum. On ITR-4 the writer writes `"2025"`, which fails the enum. ITR-1 is correct.
- Status: wrong format. Severity: blocking.
- Concrete case: an ITR-2 filer enters one bank-interest TDS row under 94A and selects the first year option, `2025-26`. The chosen side's L1 fails on `ScheduleTDS2...DeductedYr` and the download is blocked. Selecting `2024-25` still fails because `"2024"` is a string where the schema wants the integer `2024`. A 26AS import is worse: the parser's assessment year `2026-27` becomes `"2026"`, which is not in any form's `DeductedYr` enum. The existing tests pin the wrong value: `test/sections/tdsTcs/index.test.ts:88`, `:105`, `:194`, `:230`; the end-to-end test only covers ITR-1 (`test/core/e2e.test.ts:266-301`).
- Smallest fix: in `src/sections/tdsTcs/index.ts`, for ITR-2/3 write `DeductedYr: Number(row.deductedYear)` only when the year is 2024 or earlier; for ITR-4 write the string only when it is 2024 or earlier; for ITR-1 keep the current string. Map the 26AS assessment year to the financial year (or omit it for a current-year credit) before it reaches the writer. Add L1 tests for ITR-2/3/4 with 2025-26 and 2024-25.

### 2. The tax math ignores the 80DD/80U/80DDB tier amounts

- Page / fields: savings — `savings80DD` (`q.savings80DD`), `savings80DDSeverity`, `savings80DDType`, `savings80DDRelation`; `savings80U`, `savings80USeverity`, `savings80UType`; `savings80DdbUserType`, `savings80DdbDisease`, `savings80DdbAmount`.
- UI spec: `data/ui/sections/savings.en.json:134-175` (80DDB) and `:176-262` (80DD/80U).
- Saved answer: `src/ui/session/answers.ts:287-306`; mapping `:1073-1086` (80DDB raw amount), `:1088-1103` (80DD), `:1105-1114` (80U).
- Mapping file and line: same lines; the detail is only built when the severity/type/relation answers exist (`:1091-1101`, `:1107-1112`).
- Tax engine and writer: `src/modules/engine/compute.ts:489-503` caps `80dd`/`80u`/`80ddb` at the **statutory maxima** (`CAP_80DD`, `CAP_80U`, `CAP_80DDB`), not at the tier; `src/sections/deductions/index.ts:220-253` writes the schedule from `nature`, and `:255-268` writes the 80DDB block amount from `usrType`; the mismatches are only warnings at `:232-234` and `:266-268`.
- ITR JSON path and form: `DeductUndChapVIA.Section80DD/Section80U/Section80DDB` (all four forms; on ITR-1/4 inside `ITR1_IncomeDeductions`/`IncomeDeductions`, on ITR-2/3 inside `ScheduleVIA`), plus `Schedule80DD.DeductionAmount`, `Schedule80U.DeductionAmount`, and `UsrDeductUndChapVIA.Section80DDBUsrType`/`NameOfSpecDisease80DDB`/`Section80DDB`.
- Schema proof: node check 3 prints `80DD ["NatureOfDisability","TypeOfDisability","DeductionAmount","DependentType"]` and `80U ["NatureOfDisability","DeductionAmount","TypeOfDisability"]`; the statutory maxima and tiers are in `src/modules/engine/constants.ts:96-99` and `:106-110`.
- Requirement: 80DD/80U are fixed ₹75,000 (normal) or ₹1,25,000 (severe) according to the user's severity; 80DDB is ₹40,000 (normal) or ₹1,00,000 (senior) according to `usrType`. The tax engine and the written form must use that tier.
- Current behaviour:
  - `src/core/deductions.ts:283-293` (the form writer) sets `allowed.Section80DD = Math.min(typed, 12_500_000)`, `allowed.Section80U = Math.min(typed, 12_500_000)`, `allowed.Section80DDB = Math.min(typed, 10_000_000)`; the detail tier is never read.
  - The **tax engine** does the same at `src/modules/engine/compute.ts:489-503`: it reads `income.deductionsOld['80dd']`/`['80u']`/`['80ddb']` (the typed amount) and caps at the statutory maximum. So the tax itself is wrong, not only the written block.
  - 80DD/80U: a normal-disability filer who types ₹1,25,000 gets an allowed ₹1,25,000 while the schedule says ₹75,000; the difference is ₹50,000 and no rule compares the two, so the return is valid and the tax is too low. The reverse (severe, ₹75,000) is an under-claim. The writer's leftovers `src/sections/deductions/index.ts:232-234` and `:248-250` only warn.
  - 80DDB: a normal patient who types ₹1,00,000 gets `allowed` ₹1,00,000 from `compute.ts:489-503`; `writeFields` writes that into `DeductUndChapVIA.Section80DDB` (`src/sections/deductions/index.ts:26`), then `writeDetails` overwrites the same field with `min(amount, cap)` = ₹40,000 (`:265`). `TotalChapVIADeductions` remains ₹1,00,000. The L2 rule `R:101-103` sums the sections and gets ₹40,000, so it fails with a technical sentence. The `deductions.tier-amounts` rule `R:150-160` **passes** in this case because the writer has already overwritten `Section80DDB` to ₹40,000; only the total check fails. The normal patient with a ₹1,00,000 treatment bill cannot file the legitimate ₹40,000 claim.
  - If the severity/type/relation answers are blank, the detail is absent, the schedule is not written, and the typed amount still reaches the engine and the aggregate; the fields are not required on the screen.
- Status: missing (the tier cap is missing from the tax math). Severity: blocking (the 80DDB total mismatch; the 80DD/80U cases are wrong tax but still download).
- Concrete case: 30% slab, normal dependent disability, typed ₹1,25,000 → tax about ₹15,000 too low (₹15,600 with 4% cess); normal patient, ₹1,00,000 80DDB treatment → L2 `deductions.caps-and-total` blocks.
- Smallest fix: set `deductionsOld['80dd']`/`['80u']`/`['80ddb']` from the confirmed detail tier before the engine runs (in `src/ui/session/answers.ts` at the point the detail is built, or in the orchestrator when it assembles `manual`), so `compute.ts:489-503` receives the tier amount; for 80DD/80U the claim itself should be the tier amount, not the typed figure. Alternatively make `compute.ts` read the detail fragment and use `DEDUCTION_TIERS`. Make `savings80DDSeverity`/`savings80DDType`/`savings80DDRelation` and `savings80USeverity`/`savings80UType` required when the disability gate is yes. Add tests with mismatched typed amounts, including the 80DDB normal case.

### 3. A blank 80D senior flag silently halves the deduction

- Page / fields: savings — `savings80DSenior` (`q.savings80DSenior`), `savings80DParentsSenior` (`q.savings80DParentsSenior`).
- UI spec: `data/ui/sections/savings.en.json:108-133`; labels `data/ui/copy.en.json:798-802`.
- Saved answer: `src/ui/session/answers.ts:292-294`; mapping `:1059-1066`.
- Mapping file and line: `src/ui/session/answers.ts:1059` (`selfCap = senior === 'Y' ? 5_000_000 : 2_500_000`), `:1060` (parents), `:1065-1066` (`?? 'N'`).
- Writer file and line: `src/sections/deductions/index.ts:73-74` (`SeniorCitizenFlag`, `ParentsSeniorCitizenFlag`); the cap calculation is `src/core/deductions.ts:255-264`.
- ITR JSON path and form: `Schedule80D.Sec80DSelfFamSrCtznHealth.SeniorCitizenFlag` and `ParentsSeniorCitizenFlag` (ITR-1/4); the same flags plus `SelfAndFamilySeniorCitizen`/`ParentsSeniorCitizen` on ITR-2/3; `DeductUndChapVIA.Section80D`.
- Schema proof: node check 4 prints the required list (`SeniorCitizenFlag`, `ParentsSeniorCitizenFlag`, `EligibleAmountOfDedn` for ITR-1; the five tier fields for ITR-2); `SeniorCitizenFlag`/`ParentsSeniorCitizenFlag` are Y/N enums.
- Requirement: the flag is conditional on the insured person's age; it sets the ₹25,000 (normal) or ₹50,000 (senior) cap. The person's own age is known from the DOB; the parents' age is a user fact.
- Current behaviour: the flags are visible but not required. `answers.ts:1065-1066` writes `'N'` when the answer is blank, so a 65-year-old who enters ₹50,000 self premium and skips the question gets a ₹25,000 cap. The same applies to the parents' premium.
- Status: missing (the real answer is missing and replaced by a default). Severity: high.
- Concrete case: 30% slab, age 65, self health premium ₹50,000, senior question blank → `Section80D` ₹25,000 instead of ₹50,000; tax about ₹7,500 too high (₹7,800 with 4% cess). The app already derives the age from the DOB (`src/core/orchestrator.ts:700`), so this default contradicts a fact it holds.
- Smallest fix: when `savings80DSenior` is blank, derive it from the person's age (`age >= 60`); make `savings80DParentsSenior` required when `savings80DParents` is above zero. Add a test with a senior DOB and a blank flag.

### 4. ITR-1 with employer NPS is refused because the employer category is never asked

- Page / field: salary — `employerNps` (`q.employerNps`); the missing companion is `natureOfEmployment`. This is the 80CCD(2) deduction part of the shared salary screen; the salary page itself belongs to area B.
- UI spec: `data/ui/sections/salary.en.json:43` (employer NPS is shown on every form); `:66-71` (`natureOfEmployment` is shown only for ITR-2/3/4).
- Saved answer: `src/ui/session/answers.ts:248` (`employerNps`), `:230` (`natureOfEmployment`); mapping `:1025-1045`.
- Mapping file and line: `src/ui/session/answers.ts:1025-1045`.
- Writer file and line: `src/core/deductions.ts:185-214` (the form's 80CCD(2) cap and warning); the tax engine has the same cap and warning at `src/modules/engine/compute.ts:434-451`.
- ITR JSON path and form: `ITR1_IncomeDeductions.DeductUndChapVIA.Section80CCDEmployer` (ITR-1); `PersonalInfo.EmployerCategory` is **required** by the schema and accepts `NA` (node check 9 prints both). The orchestrator writes `NA` when no category is known (`src/core/orchestrator.ts:870-875`).
- Requirement: employer NPS is allowed on ITR-1; the cap is 14% of basic+DA for CGOV/SGOV and 10% for others; an unknown category can use 10% with a loud warning.
- Current behaviour: `npsRows` are salary rows with `employerNps > 0`. `government` is true only when every row is CGOV/SGOV; `privateSector` is true only when every row has a non-government `natureOfEmployment`. With ITR-1 the field is hidden, so both are false and `answers.ts:1039-1043` throws "This version cannot mix government and private employer NPS in one return". The engine's warning path (`compute.ts:442-444`) is unreachable.
- Status: missing. Severity: high.
- Concrete case: ITR-1, salary ₹10,00,000, employer NPS ₹60,000, basic+DA ₹6,00,000. The engine would allow 10% of ₹6,00,000 = ₹60,000 with the "category unknown" warning and write `EmployerCategory: NA`; the app refuses the whole return.
- Smallest fix: throw only when the rows contain both a known government and a known private category; when no row has a category, leave `manual.employerNpsGovernment` undefined and let `normalizeDeductions` and `compute.ts:434-451` apply the 10% cap and warning. Alternatively show `natureOfEmployment` on ITR-1 too; `NA` is already a valid `EmployerCategory`, but a real answer would avoid the warning.

### 5. ITR-3 writes the Form 10-IEA answer "NA", which ITR-3 does not allow

- Page / field: business — `tenIea` (`q.tenIea`).
- UI spec: `data/ui/sections/business.en.json:47-57` (required; options `Y`, `N`, `NA`); label `data/ui/copy.en.json:881-884`.
- Saved answer: `src/ui/session/answers.ts:211`; mapping `:855-857`.
- Mapping file and line: `src/ui/session/answers.ts:855-857`.
- Writer file and line: `src/sections/identity/index.ts:56-62`.
- ITR JSON path and form: `PartA_GEN1.FilingStatus.Form10IEAEarlierAYOldRegime` (ITR-3); `FilingStatus.Form10IEAEarlierAYOldRegime` (ITR-4).
- Schema proof: node check 5 compiles the real ITR-3 property with Ajv: `ITR-3 IEA Y => true`, `ITR-3 IEA NA => false | enum: should be equal to one of the allowed values`; the same check prints the ITR-4 enum `["Y","N","NA"]`.
- Requirement: the field is optional on ITR-3 (only Y/N if written) and required on ITR-4 (Y/N/NA).
- Current behaviour: the same `regimeAnswer` is passed to both forms; `identity/index.ts` writes `"NA"` on ITR-3, which fails the enum. The business screen marks the question required, so a person who has never opted for the old regime naturally chooses "Not applicable" and cannot file.
- Status: wrong format. Severity: high.
- Concrete case: ITR-3, presumptive business, choose the third option "Not applicable" → `"NA"` in the ITR-3 JSON; L1 fails and the download is blocked.
- Smallest fix: in `src/sections/identity/index.ts`, write the field on ITR-3 only when the value is `Y` or `N`; when it is `NA`, omit the optional field. Add an L1 test for ITR-3 with each answer.

### 6. 80EE/80EEA/80EEB, 80GGC and 80GGA have no screen at all

- Page / fields: savings — none. The screen stops at `donations` (`data/ui/sections/savings.en.json:310-345`); it has no 80EE/80EEA/80EEB loan rows, no 80GGC political-donation row, and no 80GGA research-donation row.
- UI spec: `data/ui/sections/savings.en.json:1-347`; the answer contract `src/ui/session/answers.ts:180-336` and the key list `:343-459` contain no `80ee`, `80eea`, `80eeb`, `80ggc` or `80gga` key.
- Saved answer: none (no key exists).
- Mapping file and line: none.
- Writer file and line: the writer already supports them: `src/sections/deductions/index.ts:311-358` (80EE/80EEA/80EEB loan rows), `:360-408` (80GGC), `:410-465` (80GGA); the engine supports them at `src/core/deductions.ts:295-310`.
- Existing admission of the gap: `src/ui/session/seed.ts:91-98` names these keys as "no field" deductions (`80ee`, `80eea`, `80eeb`, `80gga`, `80ggc`), and `:262-267` warns that a Form 16 carrying one cannot be entered. That warning confirms the gap; it does not provide a route.
- ITR JSON path and form: `Schedule80EE`, `Schedule80EEA` (`PropStmpDtyVal` + `Schedule80EEADtls`), `Schedule80EEB` (`VehicleRegNo`), `Schedule80GGC` (party name/PAN, cash never eligible), `Schedule80GGA` (donee/PAN/address/clause; absent on ITR-4); `DeductUndChapVIA.Section80EE/80EEA/80EEB/80GGC/80GGA`.
- Schema proof: node check 6 prints the required keys: `Schedule80EE ["Schedule80EEDtls","TotalInterest80EE"]`, `Schedule80EEA ["PropStmpDtyVal","Schedule80EEADtls","TotalInterest80EEA"]`, `Schedule80EEB ["Schedule80EEBDtls","TotalInterest80EEB"]`; `Schedule80GGC` and `Schedule80GGA` are present in the schema root for ITR-1/2/3, and `Schedule80GGC` is also in ITR-4. The architecture §5 table only lists `Schedule80GGA`; the schema root is the proof here.
- Requirement: old-regime deductions. 80EE has a loan window and ₹35 lakh loan cap, 80EEA a stamp-value cap and no 80EE in the same year, 80EEB EV-loan rows with `VehicleRegNo`; 80GGC needs the political party's name and PAN and never allows cash; 80GGA is not on ITR-4 and excludes cash in v1 (D34).
- Current behaviour: the writer's branches cannot be reached from the manual screen, so a person with these facts cannot claim them; the manual page does not say they are missing (the Form 16 seed does). The engine and schedules are already built (D33), so this is a UI gap, not a missing rule.
- Status: missing. Severity: medium.
- Concrete case: a first-time home buyer with an 80EEA loan sanctioned in 2020 and ₹1,50,000 interest sees no question on Savings; the return claims nothing and overpays tax. A person who donates to a political party by bank transfer cannot claim 80GGC.
- Smallest fix: add the five field groups to `savings.en.json` and their mappings to `answers.ts` (the writer and constants already exist). If they are deliberately out of scope, say so on the page and add a D-row; leaving them out of the manual page without a sentence is not allowed.

### 7. ITR-2/3 write zero in the required 80D tier fields

- Page / fields: savings — `savings80D` (`q.savings80D`), `savings80DParents` (`q.savings80DParents`), with the senior flags in finding 3.
- UI spec: `data/ui/sections/savings.en.json:101-133`.
- Saved answer: `src/ui/session/answers.ts:291-294`; mapping `:1056-1071`.
- Mapping file and line: `src/ui/session/answers.ts:1064-1070` sets `selfFamilyPremium`/`parentsPremium` and `eligibleAmount`, but never `selfFamilyEligible`/`parentsEligible`.
- Writer file and line: `src/sections/deductions/index.ts:82-83` writes `SelfAndFamily`/`SelfAndFamilySeniorCitizen` only when `d.selfFamilyEligible` is defined; `:91-92` does the same for `Parents`/`ParentsSeniorCitizen`; `:76` always writes `EligibleAmountOfDedn`.
- ITR JSON path and form: `Schedule80D.Sec80DSelfFamSrCtznHealth.SelfAndFamily`, `SelfAndFamilySeniorCitizen`, `Parents`, `ParentsSeniorCitizen`, `EligibleAmountOfDedn` (ITR-2/3).
- Schema proof: node check 4 prints the ITR-2 required list: `["SelfAndFamily","SelfAndFamilySeniorCitizen","Parents","ParentsSeniorCitizen","EligibleAmountOfDedn"]`. The ITR-1 list is only flags + eligible, which is why ITR-1/4 are not affected.
- Requirement: the four tier fields are required on ITR-2/3 and must carry the tier-capped eligible amounts; `EligibleAmountOfDedn` is their total.
- Current behaviour: a self premium of ₹25,000 with senior `N` writes `HealthInsPremSlfFam: 25000` and `EligibleAmountOfDedn: 25000`, but `SelfAndFamily` stays 0 (the skeleton default). The same happens for parents. L1 passes because the skeleton supplies the key with 0; the schedule is internally wrong. The L2 rule `R:219-241` checks caps only, so nothing catches it.
- Status: missing. Severity: medium.
- Concrete case: ITR-2, self health premium ₹25,000, no parents, senior N → the filed schedule says `SelfAndFamily: 0` while the aggregate claims ₹25,000.
- Smallest fix: in `src/ui/session/answers.ts:1064-1070`, set `selfFamilyEligible: Math.min(d80, selfCap)` and `parentsEligible: Math.min(d80Parents, parentsCap)` (the same values already computed for `eligible80D`). Add an ITR-2 test that asserts both fields.

### 8. Blank business cash silently becomes zero and changes the 44AD/44ADA cap

- Page / field: business — `businessCash` (`q.businessCash`).
- UI spec: `data/ui/sections/business.en.json:39` (no `required`).
- Saved answer: `src/ui/session/answers.ts:323`; mapping `:1191` `const cash = answers.businessCash ?? 0`.
- Mapping file and line: `src/ui/session/answers.ts:1191-1234` (cap and floor checks), `src/sections/businessPresumptive/index.ts:14` (`cashShareOk`), `:27-32` (6%/8% split).
- ITR JSON path and form: `ScheduleBP.PersumptiveInc44AD.GrsTotalTrnOverInCash` / `GrsTotalTrnOverInCash44ADA` (ITR-4); `PARTA_PL.PersumptiveInc44AD.GrsTotalTrnOverInCash` (ITR-3); the value drives `TotPersumptiveInc44AD/ADA`. Node check 10 prints the ITR-4 required totals and the optional cash field.
- Constants: `src/modules/engine/constants.ts:219-227` (₹3Cr/₹2Cr and ₹75L/₹50L caps; 8%/6%/50% floors), `:233` (`CASH_SHARE_MAX_BP = 500`, i.e. 5%).
- Requirement: the cash share is a statutory fact. 44AD's ₹3Cr cap and 6%/8% floor apply only when cash receipts are at most 5% of turnover; otherwise the ₹2Cr cap applies. 44ADA's ₹75L cap has the same condition.
- Current behaviour: the field is optional and a blank answer is treated as zero cash, which selects the higher ₹3Cr/₹75L cap and the lower 6% floor. The person is not warned that the blank was read as zero.
- Status: missing. Severity: high.
- Concrete case: turnover ₹2,50,00,000, cash receipts ₹50,00,000 (20%), profit ₹16,00,000. With the cash answer the 44AD cap is ₹2Cr, so the return is outside 44AD and must be refused; with a blank cash answer the app uses the ₹3Cr cap and the 6% floor (₹15,00,000), accepts the return, and files a presumptive return that is over the eligible turnover.
- Smallest fix: make `businessCash` required (`"required": true` in `business.en.json:39`; zero is a real answer) and keep the existing refusal when it is above turnover. Add a test with 20% cash and a ₹2.5Cr turnover.

### 9. One interest field mixes 80TTA and 80TTB

- Page / fields: savings — `savingsHasInterest` (`q.savingsHasInterest`) and `savingsInterest` (`q.savingsInterest`).
- UI spec: `data/ui/sections/savings.en.json:17-25` (gate asks only about a savings account) and `:86-93`; copy `data/ui/copy.en.json:789` ("Did you earn interest in a savings account?"), `:791` ("Interest deduction (80TTA or 80TTB)"), `:871` ("The most allowed is ₹10,000, or ₹50,000 from age 60.").
- Saved answer: `src/ui/session/answers.ts:277` and `:280`; mapping `:1051-1052` writes the single amount to `deductionsOld['80tta_ttb']`.
- Mapping file and line: `src/ui/session/answers.ts:1051-1052`; the age split is `src/core/deductions.ts:338-350` (`age >= 60` → 80TTB, else 80TTA).
- ITR JSON path and form: `Section80TTA` (savings interest, ₹10,000 cap) or `Section80TTB` (deposits, ₹50,000, age 60+) in `DeductUndChapVIA` / `UsrDeductUndChapVIA`; ITR-1/4 in the income block, ITR-2/3 in `ScheduleVIA`. Node check 9 prints both ITR-1 field names.
- Requirement: the two sections have different sources and different age conditions; the engine cannot tell a savings-account interest from a fixed-deposit interest.
- Current behaviour: the gate asks only about a savings account. A non-senior with both savings-account and fixed-deposit interest can enter the combined amount and the engine puts all of it in 80TTA, which is not allowed. A senior with only fixed-deposit interest answers "no" to the gate and loses the 80TTB deduction entirely.
- Status: missing (the source question is missing). Severity: medium.
- Concrete case: non-senior with ₹4,000 savings-account interest and ₹6,000 fixed-deposit interest enters ₹10,000 in the single field → ₹10,000 80TTA, but only the ₹4,000 savings part is eligible; senior, ₹50,000 fixed-deposit interest and no savings interest → gate "no", no 80TTB, ₹50,000 deduction lost.
- Smallest fix: ask the two sources separately (savings-account interest and deposit interest) and map the first to 80TTA and the second to 80TTB. The engine already has the age split; the screen only needs the source. Add tests for both cases.

### 10. Personal NPS (80CCD(1)) is refused for a filer with no salary

- Page / field: savings — `nps` (`q.nps`, "Your NPS contribution (80CCD(1))").
- UI spec: `data/ui/sections/savings.en.json:94-100`.
- Saved answer: `src/ui/session/answers.ts:255`; mapping `:1017-1024`.
- Mapping file and line: `src/ui/session/answers.ts:1020-1023` throws when `nps` is present and `basicPlusDa` is undefined; `:1024` sets `manual.basicPlusDa`.
- Writer file and line: `src/core/deductions.ts:144-172` (`ccd1Cap` supports 20% of GTI when `income.salary` is zero) and `:228-245` (the 80CCD(1) allowed amount).
- ITR JSON path and form: `DeductUndChapVIA.Section80CCDEmployeeOrSE` (all forms; ITR-1/4 in the income block, ITR-2/3 in `ScheduleVIA`). Node check 9 prints the ITR-1 field.
- Requirement: the 80CCD(1) cap is 10% of basic+DA for a salaried person and 20% of gross total income for a person with no salary; basic+DA is only needed for the first case.
- Current behaviour: the check is unconditional. A business filer has the salary section locked (`src/ui/session/journey.ts:357-361` returns `locked` when `facts.business === true` and `professional !== true`), so they cannot fill `basicPlusDa`; the NPS answer stops the return even though the engine has the 20% GTI branch.
- Status: missing. Severity: medium.
- Concrete case: ITR-4, 44ADA profit ₹10,00,000, NPS ₹50,000, no salary → "NPS answered without basicPlusDa: the engine needs the base to cap it" and no return; the engine would allow up to 20% of GTI (₹2,00,000) and the full ₹50,000.
- Smallest fix: require `basicPlusDa` only when the return has salary (`salaryRows.length > 0` or `income.salary > 0`); otherwise leave it absent and let `ccd1Cap` take the 20% GTI branch. Add a test with a business-only return and NPS.

### 11. The paid TDS section list offers 12 of 59/60 schema codes

- Page / field: paid — `tdsRows[].section` (`q.tdsSection`).
- UI spec: `data/ui/sections/paid.en.json:24-43` (12 options: 94A, 194, 193, 4-IB, 4-IA, 94C, 94J-B, 94J-A, 4H, 94D, 94B, 4IA).
- Saved answer: `src/ui/session/answers.ts:107`; mapping `:1312`, `:1339`.
- Mapping file and line: `src/ui/session/answers.ts:1330-1342` passes `tdsSection: section`.
- Writer file and line: `src/sections/tdsTcs/index.ts:53-57` (ITR-1), `:77-80` (ITR-4), `:101-104` (ITR-2/3) validate against the form enum; `src/modules/validation/tdsSections.ts:5-13` loads the full list from `data/tds-sections.json`.
- ITR JSON path and form: `TDSonOthThanSal[].TDSSection` (ITR-1), `TDSonOthThanSalDtls[].TDSSection` (ITR-4), `ScheduleTDS2.TDSOthThanSalaryDtls[].TDSSection` (ITR-2/3).
- Schema proof: node check 7 prints `UI options 12 schema 59` and the 47 missing codes (`92A,92B,92C,192A,94BA,4BB,4DA,94E,4EE,4F,4G,94IB,94IC,94K,4LA,...`); `data/tds-sections.json` has 59 for ITR-2, 60 for ITR-3 and 59 for ITR-1/4 (the enum includes `94T` only on ITR-3).
- Requirement: the section must be one of the form's `TDSSection` values; the screen does not have to offer every code, but a code it omits cannot be entered by hand.
- Current behaviour: a person with TDS under the form code `94Q` (s.194Q, purchase of goods), `94N` (s.194N, cash withdrawal), `94O` (s.194O, e-commerce) or `94M` (s.194M) has no option. The only way to record the credit is the prefill/26AS path, not the paid screen.
- Status: missing. Severity: medium.
- Concrete case: a buyer with `94Q` TDS on a purchase cannot add the row; the TDS credit is omitted and the tax payable is overstated.
- Smallest fix: generate the options from `data/tds-sections.json` for the likely form and add a plain label for each code; at minimum add the common missing sections (`94Q`, `94N`, `94O`, `94M`). Add a screen test that every option is in the form enum (the current test does not).

### 12. A saved old-regime choice survives the belated-return lock

- Page / field: regimeCompare — old/new radio (`regime.pick`).
- UI spec: `src/ui/scenes/regimeCompare/index.tsx:190-202` (radios), `:115-121` (`locked`, `selected`, `confirm`), `:65` (`picked` initialised from `session.chosenRegime`).
- Saved answer: `src/ui/session/store.ts:41` (`chosenRegime`), `:79` (initial null), `:210` (persisted); mapping `src/ui/scenes/regimeCompare/index.tsx:118-121` saves it.
- Mapping file and line: `src/ui/scenes/regimeCompare/index.tsx:118-121`; the download reads it at `src/ui/scenes/downloadGuide/index.tsx:19,46-47`; the runner allows the download screen at `src/ui/scenes/_runner.tsx:306`.
- Writer file and line: `src/core/orchestrator.ts:772-776` recomputes both regimes with `filedLate: true`; `src/sections/identity/index.ts:55` writes `OptOutNewTaxRegime` from the side's regime.
- ITR JSON path and form: `FilingStatus.OptOutNewTaxRegime` (ITR-1/2) and the old-regime `TaxComputation`/`TaxPaid` values on the downloaded side; ITR-3/4 use `Form10IEAEarlierAYOldRegime` but the same choice.
- Requirement: s.115BAC(6) bars a belated return from opting out of the new regime. The regime page disables the old card when `recommended.reasonCode === 'belated_locked'`, but the saved choice must also be cleared or blocked at download.
- Current behaviour: `selected` becomes null when the saved/picked regime is old and the result is locked, so the confirm button is disabled; however `session.chosenRegime` is not cleared. `downloadGuide` reads `session.chosenRegime` directly and `fixClassification` (`src/ui/session/journey.ts:415-435`) only looks at the chosen side's run results. If the old side still passes L1/L2, the download link is shown and the file is the old-regime JSON with `OptOutNewTaxRegime: Y`.
- Status: wrong path (the download path bypasses the lock). Severity: medium.
- Concrete case: a person chooses the old regime, then edits a revised-return original filing date to a date after the due date. The next compile sets `belated_locked` and disables the old card, but the saved old choice remains and the old side downloads.
- Smallest fix: when `locked` and the saved or picked regime is old, clear `chosenRegime` (save `null`) or add a `mustFix` in `fixClassification` for the belated lock. Add a test for a belated result with a saved old choice.

### 13. The TAN format check is broader than the schema

- Page / fields: salary — `salaryRows[].employerTan` (`q.employerTan`); paid — `tdsRows[].deductorTan` (`q.deductorTan`), `tcsRows[].collectorTan` (`q.collectorTan`).
- UI spec: `src/ui/scenes/section/index.tsx:311` uses `/^[A-Z]{4}\d{5}[A-Z]$/`; `data/ui/sections/salary.en.json:23-29`; `data/ui/sections/paid.en.json:16-23,69-76`.
- Saved answer: `src/ui/session/answers.ts:99` (TAN), `:123` (collector TAN), `:144` (employer TAN); the salary mapping is `:876-936`.
- Mapping file and line: `src/ui/session/answers.ts:876-936` (salary certificate), `:1310-1343` (TDS), `:1349-1376` (TCS).
- Writer file and line: `src/sections/salary/index.ts:153-160` writes `entry.employerTan` without a pattern check; `src/sections/tdsTcs/index.ts:21-29` uses `TAN` from `src/modules/validation/patterns.ts:8` and drops a bad row.
- ITR JSON path and form: `TDSonSalaries.TDSonSalary[].EmployerOrDeductorOrCollectDetl.TAN` (ITR-1/4), `ScheduleTDS1.TDSonSalary[].EmployerOrDeductorOrCollectDetl.TAN` (ITR-2/3), `TDSonOthThanSals...TAN`/`TANOfDeductor`, `ScheduleTCS...TAN`.
- Schema proof: `data/validation-patterns.json:2` is the exact prefix whitelist (`HYD[A-Z]...SHL[A-Z]`), and `src/modules/validation/patterns.ts:8` builds `TAN` from it; `data/cbdt/ITR-1_2026_Main_V1.1.json` uses that pattern on `EmployerOrDeductorOrCollectDetl.TAN`.
- Requirement: a TAN must start with a real area code. The screen check only looks at the shape.
- Current behaviour: a TAN such as `ABCD12345E` passes the screen. The salary writer writes it, so L1 fails with a technical pattern error. The paid writer drops the row and pushes "is not a valid TAN"; the credit is missing from the return.
- Status: wrong format. Severity: medium.
- Concrete case: ITR-1, employer TAN `ABCD12345E` → L1 pattern error; paid TDS row with the same TAN → row dropped, credit lost, balance overstated.
- Smallest fix: use the shared `TAN` regex in `src/ui/scenes/section/index.tsx:311` and validate `employerTan` in `src/sections/salary/index.ts` with the same pattern. Add a screen test with a non-existent area code.

### 14. Some required paid fields have no destination on some forms

- Page / fields: paid — `tdsRows[].deductorName`, `tcsRows[].collectorName`, `tcsRows[].grossAmount`, `tcsRows[].year`.
- UI spec: `data/ui/sections/paid.en.json:15` (deductor name), `:68` (collector name), `:77` (TCS gross), `:79-90` (TCS year).
- Saved answer: `src/ui/session/answers.ts:98-99`, `:121-127`; mapping `:1314-1328` and `:1353-1365` require name, gross and year before a row is accepted.
- Mapping file and line: `src/ui/session/answers.ts:1310-1343` (TDS), `:1349-1376` (TCS).
- Writer file and line: `src/sections/tdsTcs/index.ts:85-95` (ITR-4 TDS has no name), `:109-120` (ITR-2/3 TDS has no name), `:149-155` (ITR-4 TCS has no gross or year), `:158-166` (ITR-2/3 TCS has no name or gross).
- ITR JSON path and form: `TDSonOthThanSalDtls` (ITR-4) and `ScheduleTDS2.TDSOthThanSalaryDtls` (ITR-2/3) have no deductor-name field; `ScheduleTCS.TCS` (ITR-2/3/4) has no gross field; the ITR-4 TCS row has no year field.
- Schema proof: node check 6 prints the ITR-4 TDS required `["TANOfDeductor","TDSClaimed","TDSCreditCarriedFwd","TDSSection"]` and the TCS row required `["EmployerOrDeductorOrCollectDetl","Amtfrom26AS","TotalTCS","AmtTCSClaimedThisYear"]`; neither carries a name, gross or (ITR-4) year. The ITR-2/3 TDS row likewise has TAN but no name.
- Requirement: these fields are not in the form; the screen should not make the person believe they are recorded.
- Current behaviour: the screen requires them and `answers.ts` refuses without them, then the writer drops them without a leftover. On ITR-2/3 the deductor/collector name is lost; on ITR-4 the TCS gross and year are lost. The row still goes through, so nothing tells the person.
- Status: asked-not-written. Severity: low.
- Concrete case: ITR-4, TCS row with gross ₹5,00,000 and year 2025-26 → the JSON has only the ₹1,250 tax; the gross and year disappear, and no warning names them.
- Smallest fix: add a leftover in `src/sections/tdsTcs/index.ts` when a field has no destination on that form, or stop requiring it in `answers.ts` for the forms that cannot carry it. A writer warning is the smaller change because the screen does not know the form before compile.

### 15. The dependent PAN has no format check

- Page / field: savings — `savings80DDPan` (`q.dependentPan`).
- UI spec: `data/ui/sections/savings.en.json:219-224` (text, no `format`).
- Saved answer: `src/ui/session/answers.ts:300`; mapping `:1099`.
- Mapping file and line: `src/ui/session/answers.ts:1088-1101`.
- Writer file and line: `src/sections/deductions/index.ts:228` writes `dd.dependentPan` as given.
- ITR JSON path and form: `Schedule80DD.DependentPan` (ITR-1/2/3/4).
- Schema proof: node check 8 prints `{"pattern":"[A-Z]{5}[0-9]{4}[A-Z]",...}` for `Schedule80DD.DependentPan`.
- Requirement: optional; when present it must be the uppercase PAN shape.
- Current behaviour: the field has no `format`, so the section renderer does not uppercase it (only `pan`/`tan`/`ifsc` fields are uppercased at `src/ui/scenes/section/index.tsx:643`) and `answers.ts` writes the raw text. A lowercase `abcde1234f` reaches L1 and fails.
- Status: wrong format. Severity: low.
- Concrete case: dependent PAN typed `abcde1234f` → L1 pattern error.
- Smallest fix: add `"format": "pan"` to `data/ui/sections/savings.en.json:219-224` (the renderer then uppercases and checks it) and/or uppercase in `answers.ts:1099`.

## Known cuts

- **D1** — 234-I revised-return fee and the unaudited flag. The `tax.total` row carries `UNAUDITED_234I` (`src/ui/session/chapters/tax.ts:2,80`); the revised-return facts are collected (`src/ui/session/answers.ts:205-208,833-844`), but a reviewer pass is still pending. Not a new bug.
- **D17** — actual F&O/intraday business profit is unsupported. The business screen's `books` option refuses in plain words (`src/ui/session/answers.ts:1181-1184`) and `businessBooks` only writes turnover (`src/sections/businessBooks/index.ts:42-47`). Not a new bug.
- **D29** — filing rupee rounding / utility field units are not verified against the 2026 utility. The written rows are rounded by `toRupees`; the schema units are verified, the utility comparison is not. Not a new bug.

## Tests and schema checks run

Representative validation (real form data through the deduction/tax writers):

```
npx vitest run test/sections/tdsTcs/index.test.ts test/sections/deductions test/sections/taxes test/core/e2e.test.ts
Test Files  5 passed (5)
     Tests  78 passed (78)
```

```
npx vitest run test/sections/businessPresumptive test/sections/identity/index.test.ts test/ui/session/answers.test.ts
Test Files  3 passed (3)
     Tests  56 passed (56)
```

The tests pass because they pin the current objects; they do not run L1 on the ITR-2/3/4 TDS/TCS rows (the e2e TDS test is ITR-1 only, `test/core/e2e.test.ts:266-301`). The wrong `DeductedYr` values are asserted at `test/sections/tdsTcs/index.test.ts:88,105,194,230`.

Schema and data checks (run from the repo root; the schema checks use `data/cbdt/`, the TDS section-list check uses `data/tds-sections.json` and `data/ui/sections/paid.en.json`):

1. `DeductedYr` types and enums:

```
node -e "const i1=require('./data/cbdt/ITR-1_2026_Main_V1.1.json').definitions; const i2=require('./data/cbdt/ITR-2_2026_Main_V1.2.json').definitions; const i3=require('./data/cbdt/ITR-3_2026_Main_V1.1.json').definitions; const i4=require('./data/cbdt/ITR-4_2026_Main_V1.1.json').definitions; console.log('ITR-1 TDS', JSON.stringify(i1.TDSonOthThanSal.properties.DeductedYr.enum)); console.log('ITR-2/3 shared', JSON.stringify(i2.DeductedYr.enum), JSON.stringify(i3.DeductedYr.enum)); console.log('ITR-4 TDS', JSON.stringify(i4.TDSonOthThanSalDtls.properties.DeductedYr.enum)); console.log('ITR-2 TCS year', JSON.stringify(i2.ScheduleTCS.properties.TCS.items.properties.DeductedYr)); console.log('ITR-4 TCS props', JSON.stringify(Object.keys(i4.ScheduleTCS.properties.TCS.items.properties)));"
ITR-1 TDS ["2025","2024","2023","2022","2021","2020","2019","2018","2017","2016","2015","2014","2013","2012","2011","2010","2009","2008"]
ITR-2/3 shared [2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011,2010,2009,2008] [2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011,2010,2009,2008]
ITR-4 TDS ["2024","2023","2022","2021","2020","2019","2018","2017","2016","2015","2014","2013","2012","2011","2010","2009","2008"]
ITR-2 TCS year {"$ref":"#/definitions/DeductedYr"}
ITR-4 TCS props ["EmployerOrDeductorOrCollectDetl","Amtfrom26AS","TotalTCS","AmtTCSClaimedThisYear"]
```

2. Ajv validation of the real ITR-2/ITR-4 TDS row and the ITR-3 Form 10-IEA value:

```
node -e "const Ajv=require('ajv'); const draft04=require('ajv/lib/refs/json-schema-draft-04.json'); const ajv=new Ajv({schemaId:'id',meta:false,allErrors:true}); ajv.addMetaSchema(draft04); const val=(v,d)=>{const ok=v(d); return ok?'true':('false | '+v.errors.map(e=>e.keyword+': '+e.message).join('; '));}; const s2=require('./data/cbdt/ITR-2_2026_Main_V1.2.json'); const v2=ajv.compile({definitions:s2.definitions,...s2.definitions.ScheduleTDS2.properties.TDSOthThanSalaryDtls.items}); const r2={TDSCreditName:'S',TANOfDeductor:'MUMA12345B',TDSSection:'94A',TaxDeductCreditDtls:{TaxClaimedOwnHands:2000},AmtCarriedFwd:0}; console.log('ITR-2 string 2024 =>',val(v2,{...r2,DeductedYr:'2024'})); console.log('ITR-2 number 2024 =>',val(v2,{...r2,DeductedYr:2024})); console.log('ITR-2 string 2025 =>',val(v2,{...r2,DeductedYr:'2025'})); const s4=require('./data/cbdt/ITR-4_2026_Main_V1.1.json'); const v4=ajv.compile({definitions:s4.definitions,...s4.definitions.TDSonOthThanSalDtls}); const r4={TANOfDeductor:'MUMA12345B',TDSSection:'94A',TDSClaimed:2000,TDSCreditCarriedFwd:0}; console.log('ITR-4 2024 =>',val(v4,{...r4,DeductedYr:'2024'})); console.log('ITR-4 2025 =>',val(v4,{...r4,DeductedYr:'2025'})); const s3=require('./data/cbdt/ITR-3_2026_Main_V1.1.json'); const v3=ajv.compile({definitions:s3.definitions,...s3.definitions.FilingStatus.properties.Form10IEAEarlierAYOldRegime}); console.log('ITR-3 IEA Y =>',val(v3,'Y')); console.log('ITR-3 IEA NA =>',val(v3,'NA'));"
ITR-2 string 2024 => false | type: should be integer; enum: should be equal to one of the allowed values
ITR-2 number 2024 => true
ITR-2 string 2025 => false | type: should be integer; enum: should be equal to one of the allowed values
ITR-4 2024 => true
ITR-4 2025 => false | enum: should be equal to one of the allowed values
ITR-3 IEA Y => true
ITR-3 IEA NA => false | enum: should be equal to one of the allowed values
```

The `meta-schema not available` warning printed by Ajv with `meta:false` is not a validation result; the same setup is used by `src/core/validateSchemaL1.ts:19-24`.

3. 80DD/80U schedule requirements:

```
node -e "const d=require('./data/cbdt/ITR-2_2026_Main_V1.2.json').definitions; console.log('80DD', JSON.stringify(d.Schedule80DD.required)); console.log('80U', JSON.stringify(d.Schedule80U.required));"
80DD ["NatureOfDisability","TypeOfDisability","DeductionAmount","DependentType"]
80U ["NatureOfDisability","DeductionAmount","TypeOfDisability"]
```

4. 80D required tier fields, ITR-1 vs ITR-2:

```
node -e "const d2=require('./data/cbdt/ITR-2_2026_Main_V1.2.json').definitions; const d1=require('./data/cbdt/ITR-1_2026_Main_V1.1.json').definitions; console.log('ITR-2 80D', JSON.stringify(d2.Schedule80D.properties.Sec80DSelfFamSrCtznHealth.required)); console.log('ITR-1 80D', JSON.stringify(d1.Schedule80D.properties.Sec80DSelfFamSrCtznHealth.required));"
ITR-2 80D ["SelfAndFamily","SelfAndFamilySeniorCitizen","Parents","ParentsSeniorCitizen","EligibleAmountOfDedn"]
ITR-1 80D ["SeniorCitizenFlag","ParentsSeniorCitizenFlag","EligibleAmountOfDedn"]
```

5. ITR-3 Form 10-IEA enum:

```
node -e "for (const f of ['ITR-3_2026_Main_V1.1','ITR-4_2026_Main_V1.1']) { const d=require('./data/cbdt/'+f+'.json').definitions.FilingStatus.properties.Form10IEAEarlierAYOldRegime; console.log(f, JSON.stringify(d.enum)); }"
ITR-3_2026_Main_V1.1 ["Y","N"]
ITR-4_2026_Main_V1.1 ["Y","N","NA"]
```

```
node -e "const Ajv=require('ajv'); const draft04=require('ajv/lib/refs/json-schema-draft-04.json'); const ajv=new Ajv({schemaId:'id',meta:false,allErrors:true}); ajv.addMetaSchema(draft04); const val=(v,d)=>{const ok=v(d); return ok?'true':('false | '+v.errors.map(e=>e.keyword+': '+e.message).join('; '));}; const s3=require('./data/cbdt/ITR-3_2026_Main_V1.1.json'); const v3=ajv.compile({definitions:s3.definitions,...s3.definitions.FilingStatus.properties.Form10IEAEarlierAYOldRegime}); console.log('ITR-3 IEA Y =>',val(v3,'Y')); console.log('ITR-3 IEA NA =>',val(v3,'NA'));"
ITR-3 IEA Y => true
ITR-3 IEA NA => false | enum: should be equal to one of the allowed values
```

6. 80EE/80EEA/80EEB required keys:

```
node -e "const d=require('./data/cbdt/ITR-2_2026_Main_V1.2.json').definitions; console.log('80EE', JSON.stringify(d.Schedule80EE.required)); console.log('80EEA', JSON.stringify(d.Schedule80EEA.required)); console.log('80EEB', JSON.stringify(d.Schedule80EEB.required));"
80EE ["Schedule80EEDtls","TotalInterest80EE"]
80EEA ["PropStmpDtyVal","Schedule80EEADtls","TotalInterest80EEA"]
80EEB ["Schedule80EEBDtls","TotalInterest80EEB"]
```

7. TDS section options vs the form enum:

```
node -e "const ui=require('./data/ui/sections/paid.en.json').fields[0].fields.find(f=>f.id==='section').options.map(o=>o.value); const full=require('./data/tds-sections.json')['ITR-2']; console.log('UI options',ui.length,'schema',full.length); console.log('missing',full.filter(v=>!ui.includes(v)).join(','));"
UI options 12 schema 59
missing 92A,92B,92C,192A,94BA,4BB,4DA,94E,4EE,4F,4G,94IB,94IC,94K,4LA,4LB,4LC1,4LC2,4LC3,4BA1,4BA2,LBA1,LBA2,LBA3,LBB,94R,94S,94B-P,94R-P,94S-P,LBC,4LD,94M,94N,94N-F,94N-C,94N-FT,94O,94P,94Q,195,96A,96B,96C,96D,96DA,94BA-P
```

8. Dependent PAN pattern:

```
node -e "const d=require('./data/cbdt/ITR-2_2026_Main_V1.2.json').definitions; console.log(JSON.stringify(d.Schedule80DD.properties.DependentPan));"
{"pattern":"[A-Z]{5}[0-9]{4}[A-Z]","allOf":[{"$ref":"#/definitions/nonEmptyString"}]}
```

9. ITR-1 employer category, 80CCD(2), 80TTA/80TTB and 80CCD(1) paths:

```
node -e "const d=require('./data/cbdt/ITR-1_2026_Main_V1.1.json').definitions; console.log('EmployerCategory', JSON.stringify(d.PersonalInfo.properties.EmployerCategory)); console.log('80CCDEmployer', JSON.stringify(d.DeductUndChapVIAType.properties.Section80CCDEmployer)); console.log('80TTA/TTB', JSON.stringify(Object.keys(d.UsrDeductUndChapVIAType.properties).filter(k=>/80TTA|80TTB/.test(k)))); console.log('80CCD1', JSON.stringify(d.UsrDeductUndChapVIAType.properties.Section80CCDEmployeeOrSE));"
EmployerCategory {"type":"string","description":"... NA:Not Applicable","enum":["CGOV","SGOV","PSU","PE","PESG","PEPS","PEO","OTH","NA"]}
80CCDEmployer {"type":"integer","maximum":99999999999999,"minimum":0,"exclusiveMinimum":false}
80TTA/TTB ["Section80TTA","Section80TTB"]
80CCD1 {"type":"integer","description":"For Employee/SelfEmployed","maximum":99999999999999,"minimum":0,"exclusiveMinimum":false}
```

10. ITR-4 44AD cash field:

```
node -e "const d=require('./data/cbdt/ITR-4_2026_Main_V1.1.json').definitions; const b=d.ScheduleBP.properties.PersumptiveInc44AD; const ref=Object.values(b)[0]; const def=d[ref.split('/').pop()]; console.log('44AD required', JSON.stringify(def.required)); console.log('44AD cash', JSON.stringify(def.properties.GrsTotalTrnOverInCash));"
44AD required ["TotPersumptiveInc44AD","GrsTotalTrnOver"]
44AD cash {"type":"integer","maximum":30000000,"minimum":0,"exclusiveMinimum":false,"default":0}
```

## Reviewer pass

A read-only reviewer subagent (`ses_dd8216d55ffemrsF4t1peFHzWO`) reviewed all 15 findings against the cited lines and the real schemas. Verdicts: 14 CONFIRMED and finding 2 WEAK EVIDENCE (the defect was real but the evidence cited the form writer, not the tax engine, and one rule claim was wrong). Finding 6 was marked SEVERITY TOO HIGH. The reviewer raised no false positives and no documented cut.

What was fixed after the review:
- Finding 2 now cites the tax engine (`src/modules/engine/compute.ts:489-503`), not only the form writer (`src/core/deductions.ts:283-293`). The wrong claim that `deductions.tier-amounts` fails was removed: the writer overwrites `Section80DDB` to the tier, so that rule passes; only `deductions.caps-and-total` (`R:101-103`) fails on the total. The fix now sets `deductionsOld['80dd'/'80u'/'80ddb']` before the engine (or makes the engine read the detail), and the writer leftovers at `D:232-234`/`:266-268` are cited.
- Finding 4 now says `PersonalInfo.EmployerCategory` is **required** (not optional), cites node check 9 instead of the wrong check 4, and is labelled as the 80CCD(2) part of the shared salary screen. A table row for it was added.
- Finding 5 now has a direct ITR-4 enum command; it no longer cites check 1.
- Finding 1 now includes the TCS row proof (`ITR-2 TCS year` uses the shared integer definition; ITR-4 TCS has no year) and says "selects the first option" instead of "default".
- Finding 11 now uses the form codes `94Q`/`94N`/`94O`/`94M`; the Act-section spellings `194Q` etc. are not in the schema enum.
- Finding 6 was lowered to medium; the architecture-table claim about `Schedule80GGC` was corrected, and a "not asked" table row was added.
- Finding 13 now says the bad TAN row is dropped with a leftover, not silently.
- The table's `tax.interest` row is compliant (D1 applies only to the 234-I fee/flag on `tax.total`); the 80DD/80U amount/severity/type/relation severities were aligned (the 80DDB total mismatch is the blocking case).
- The schema-check section now labels the mixed source of check 7 and gives the exact compact Ajv output for checks 2 and 5.

No source, test, data or config file was edited. No commit, push, reset, restore, clean or stash was run.

## Not checked

- The 2026 filing utility was not run (D29); all schema checks use `data/cbdt/` only. The utility's own cross-field validation rules are outside this audit.
- The browser-rendered pages were not opened (no dev server, per the brief). The field table is from the JSON specs and the renderer code.
- The 80C itemized `Schedule80C` rows are not asked; the schema allows an empty detail array, and the utility's handling of an aggregate-only 80C claim was not checked.
- The 80E loan detail is optional; when the five loan fields are blank, the schema allows an empty `Schedule80EDtls`, and the utility's handling was not checked.
- The 80DD/80U `Form10IAAckNum`/UDID conditional rules were not checked against the utility; the JSON schema marks them optional.
- The 80G 10%-AGI calculation and the 80DDB/80DD Form 10-IA utility rules (D32/D36 marked done) were not re-audited.
- The `regimeCompare` display arithmetic was read but not recomputed for every form; the audit focused on the regime actually written.
- The prefill/26AS path uses the same `TdsTcsFrag` writer, so finding 1 applies there too, but the prefill field-by-field mapping was not audited here.
- The tax-payment date range (on or after 2025-04-01, before filing) is described in `TaxPayment.DateDep` but not enforced; the JSON pattern accepts it and the utility behaviour was not checked, so no finding was raised.
