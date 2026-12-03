# B — Income pages

Read-only audit of salary, house property, other sources, shares and losses for AY 2026-27. Files read: `status/tasks/U001.md`, `status/audit-ui/brief-B.md`, `Docs/ITRBridge-architecture.md` §5–6, `Docs/ITRBridge-deferred.md`, `data/ui/sections/{salary,house,other,shares,losses}.en.json`, `data/ui/{facts,copy,states,securities}.en.json`, `src/ui/session/{answers,houseValidation,securities,sectionInsights,seed,facts,journey,sections}.ts`, `src/ui/scenes/section/index.tsx`, `src/sections/{salary,houseProperty,otherSources,capGains,lossoffset}/{index,rules}.ts`, `src/core/{summaries,houseProperty,otherSources,hra,form16Set,form16Income,skeleton,orchestrator}.ts`, `src/modules/engine/{classifyCG,losses,gates,compute,constants}.ts`, the four `data/cbdt/ITR-*_2026_Main_*.json` schemas, and the section tests.

## Field table

Page codes: SAL = salary (`data/ui/sections/salary.en.json`), HP = house (`house.en.json`), OS = other (`other.en.json`), SH = shares (`shares.en.json`), LOS = losses (`losses.en.json`). `ans` = `src/ui/session/answers.ts`; `sect` = `src/ui/scenes/section/index.tsx`; writers are `src/sections/<plugin>/index.ts`. Money is paise at rest and rupees in the JSON (`toRupees`); that is stated once here and not repeated.

| Page | UI key / label | UI spec | Answer key (ans line) | Mapping | Writer | ITR path(s), form(s) | Requirement | Current behaviour | Status | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| SAL | `salaryRows[].employerName` / Employer | salary.en.json:14 | `salaryRows[].employerName` (ans:143) | ans:880-881, 896 | salary:187; TDS name salary:156 | ITR-2/3 `ScheduleS.Salaries.NameOfEmployer` (required); ITR-1/4 `TDSonSalaries…EmployerOrDeductorOrCollecterName` (when a TDS row exists) | required | Written on 2/3; on 1/4 only through the TDS row (none when TDS is 0) | compliant | — |
| SAL | `grossSalary` / Gross salary | salary.en.json:16-21 | `salaryRows[].grossSalary` (ans:145) | ans:881, 899 | salary:191, 204; 218-219 | ITR-2/3 `ScheduleS.Salaries.Salarys.GrossSalary` + `TotalGrossSalary` (both required); ITR-1/4 `…IncomeDeductions.GrossSalary` (required) | required | Written, paise→rupees | compliant | — |
| SAL | `tds` / Tax deducted by this employer | salary.en.json:22 | `salaryRows[].tds` (ans:146) | ans:901 | salary:142-161, 213-214, 231-232 | `TDSonSalaries.TDSonSalary.TotalTDSSal` (required); ITR-2/3 `ScheduleTDS1…TotalTDSSal` (required) | required | Written; TDS 0 writes no row (array pruned, schema allows) | compliant | — |
| SAL | `employerTan` / Employer TAN | salary.en.json:24-29 | `salaryRows[].employerTan` (ans:144) | ans:877-879, 900 | salary:153-160, 199 | `TDSonSalaries…TAN` / `ScheduleTDS1…TAN` (required in the row); `ScheduleS.Salaries.TANofEmployer` (optional) | conditional: TDS > 0 | Screen blocks a blank TAN when TDS > 0 (sect:108-119, 311); plugin refuses the TDS row without it | compliant | — |
| SAL | `salary17_1` / Salary before benefits | salary.en.json:30 | `salaryRows[].salary17_1` (ans:147) | ans:902 | salary:192 | ITR-2/3 `ScheduleS.Salaries.Salarys.Salary` (required in every employer row) | required for ITR-2/3; page says optional | Written when typed; blank ⇒ the employer row is skipped (salary:169-174) and L2 blocks with an address/nature sentence (rules:50-62) | missing | medium |
| SAL | `basicSalary` / Basic salary | salary.en.json:31 | `salaryRows[].basicSalary` (ans:148) | ans:903 | core/form16Set:147-155 (s.16(ii) cap) | no schedule field; drives `EntertainmntalwncUs16ii` (ITR-2/3) / `EntertainmentAlw16ii` (ITR-1) | optional | Consumed by the cap | compliant | — |
| SAL | `perquisites17_2` / Benefits and perquisites | salary.en.json:32 | `salaryRows[].perquisites17_2` (ans:149) | ans:904 | salary:193 | ITR-2/3 `ScheduleS.Salaries.Salarys.ValueOfPerquisites` (required) | required for ITR-2/3; page says optional | Same as `salary17_1` | missing | medium |
| SAL | `profits17_3` / Profit in lieu of salary | salary.en.json:33 | `salaryRows[].profits17_3` (ans:150) | ans:905 | salary:194 | ITR-2/3 `ScheduleS.Salaries.Salarys.ProfitsinLieuOfSalary` (required) | required for ITR-2/3; page says optional | Same as `salary17_1` | missing | medium |
| SAL | `exemptions` / Section 10 exemptions other than HRA | salary.en.json:34 | `salaryRows[].exemptions` (ans:151) | ans:884 (exemptTotal) | salary:205, 212, 222, 230 | ITR-2/3 `ScheduleS.AllwncExtentExemptUs10` (required); ITR-1/4 `…AllwncExemptUs10.TotalAllwncExemptUs10` (required) | required when salary is present | Written; detail rows exist only when a document supplied codes, otherwise a loud leftover (salary:103-109) | compliant | — |
| SAL | `retirementExemptions` / Of that, retirement exemptions | salary.en.json:36-40 | `salaryRows[].retirementExemptions` (ans:152) | ans:885, 928-930 | salary:19-28, 81-83, 113-140 | `…AllwncExemptUs10Dtls.SalNatureDesc` enum (17 codes) + `SalOthAmount` | conditional: must not exceed the section-10 total (ans:886-888) | Written from the certificate's section-10 items; the parser emits five codes (`form16.ts:350-354`), all in the enum; `10(5)` and `10(13A)` are allowances, the retirement subset is `10(10)`, `10(10A)`, `10(10AA)` (`salary/index.ts:17`) | compliant | — |
| SAL | `professionalTax` / Professional tax | salary.en.json:41 | `salaryRows[].professionalTax` (ans:153) | ans:920 | salary:210, 227 | `ScheduleS.ProfessionalTaxUs16iii` / ITR-1 `ProfessionalTaxUs16iii` (required; max ₹5,000) | optional | Written in the old regime only; no screen cap, so a typo above ₹5,000 is caught by L1 at the end (finding 9) | missing | low |
| SAL | `entertainmentAllowance` / Entertainment allowance | salary.en.json:42 | `salaryRows[].entertainmentAllowance` (ans:154) | ans:921-923 | salary:209, 225-226 | `EntertainmntalwncUs16ii` (2/3) / `EntertainmentAlw16ii` (1) (required; max ₹5,000) | optional | Written; core allows only CGOV/SGOV/PSU, capped at ₹5,000 or 20% of basic (form16Set:133-166) | compliant | — |
| SAL | `employerNps` / Employer NPS (80CCD(2)) | salary.en.json:43 | `salaryRows[].employerNps` (ans:155) | ans:924 | core/form16Income:63 → engine 80CCD(2) (area C) | `DeductUndChapVIA…Section80CCD2` (core summaries) | optional | Consumed by the engine; requires basic+DA (ans:1026-1029) and the employer nature (finding 2) | compliant | — |
| SAL | `employerAddress` / Employer address | salary.en.json:44-50 | `salaryRows[].employerAddress` (ans:156) | ans:906-916 | salary:180-185 | ITR-2/3 `ScheduleS.Salaries.AddressDetail.AddrDetail` (required, max 200) | required for ITR-2/3 **and ITR-4** | Hidden on the ITR-1 guess that later becomes ITR-2 (finding 3); written on ITR-2/3; required but discarded on ITR-4 (finding 8) | missing | blocking |
| SAL | `employerCity` / Employer city | salary.en.json:51-57 | `salaryRows[].employerCity` (ans:157) | ans:911-913 | salary:182 | `…AddressDetail.CityOrTownOrDistrict` (required, max 50) | required for ITR-2/3 and ITR-4 | Same as the address (findings 3 and 8) | missing | blocking |
| SAL | `employerState` / Employer state | salary.en.json:58-65 | `salaryRows[].employerState` (ans:158) | ans:913 | salary:183 | `…AddressDetail.StateCode` (required, enum 38) | required for ITR-2/3 and ITR-4 | Same as the address (findings 3 and 8) | missing | blocking |
| SAL | `natureOfEmployment` / Nature of employment | salary.en.json:66-82 | `salaryRows[].natureOfEmployment` (ans:159) | ans:917-919 | salary:188 | `ScheduleS.Salaries.NatureOfEmployment` (required, enum 8) | required for ITR-2/3/4; needed on ITR-1/4 for s.16(ii) and 80CCD(2) | Hidden on ITR-1, so employer NPS refuses and the s.16(ii) allowance is lost (finding 2); written on 2/3 | missing | blocking |
| SAL | `hraReceived` / Did you receive HRA | salary.en.json:86-94 | `hraReceived` (ans:238) | ans:865 | salary:112-140 | ITR-1/4 `ScheduleEA10_13A`; ITR-2/3 `ScheduleS.Section10_13A` | optional gate | Written when "yes" | compliant | — |
| SAL | `hraActual` / HRA received | salary.en.json:95-101 | `hraActual` (ans:239) | ans:868 | salary:121 | `ActlHRARecv` (required) | conditional: hraReceived = yes | Written | compliant | — |
| SAL | `hraRent` / Rent paid | salary.en.json:102-108 | `hraRent` (ans:240) | ans:869 | salary:122 | `ActlRentPaid` (required) | conditional: hraReceived = yes | Written | compliant | — |
| SAL | `hraPlace` / Metro or non-metro | salary.en.json:109-119 | `hraPlace` (ans:241) | ans:867 | salary:120 | `Placeofwork` enum 1/2 (required) | conditional: hraReceived = yes | Written | compliant | — |
| SAL | `hraCommission` / Commission | salary.en.json:120-125 | `hraCommission` (ans:242) | ans:872 | salary:123 (via `salaryBase`) | `DtlsSalUsSec171` (required) | optional | Included in the 17(1) base with the Rule 2A warning (core/hra:40-44) | compliant | — |
| SAL | `basicPlusDa` / Basic plus DA | salary.en.json:126-131 | `basicPlusDa` (ans:256) | ans:870, 1017-1024 | salary:125 (`BasicSalary`), 123 (base) | `ScheduleEA10_13A.BasicSalary` (required on 1/4); `DtlsSalUsSec171` | conditional: hraReceived = yes; also needed when employerNps > 0 (ans:1026-1029) | Written; the NPS condition is only discovered at compile time | compliant | — |
| HP | `house[].type` / Self-occupied or let out | house.en.json:13-22 | `house[].type` (ans:29) | ans:734 | house:14-15, 78 | `PropertyDetails.ifLetOut` enum S/L/D (required) | required | Written S/L; "D" is never produced (see Not checked) | compliant | — |
| HP | `house[].rent` / Rent received | house.en.json:23-29 | `house[].rent` (ans:30) | ans:745 | house:39 | `Rentdetails.AnnualLetableValue` (required) | conditional: let_out | Written; a self-occupied rent is refused by core/houseProperty:146-151 | compliant | — |
| HP | `house[].municipalTaxes` / Municipal taxes | house.en.json:30-35 | `house[].municipalTaxes` (ans:31) | ans:746 | house:36, 41-42 | `LocalTaxes`, `TotalUnrealizedAndTax` | optional, let_out only | Blank → 0 (a real answer); self-occupied ignored with a warning | compliant | — |
| HP | `house[].interestPaid` / Interest paid | house.en.json:36 | `house[].interestPaid` (ans:32) | ans:747 | house:47 | `Rentdetails.IntOnBorwCap` (required) | optional; loan rows win when present | Written, share-scaled; loan-sum mismatch refused (ans:729-731) | compliant | — |
| HP | `house[].loanPurpose` / Was the loan for buying or building | house.en.json:37-46 | `house[].loanPurpose` (ans:35) | ans:748-750 | core/houseProperty:181-213 | effect on `IntOnBorwCap` only | conditional: self-occupied with interest > 0 | Enforced at Continue by houseValidation:122-132 | compliant | — |
| HP | `house[].addrDetail` / Address | house.en.json:47 | `house[].addrDetail` (ans:36) | ans:736 | house:65 | `AddressDetailWithZipCode.AddrDetail` (required, max 200) | required | Written; 50-char screen cap (houseValidation:51) | compliant | — |
| HP | `house[].city` / City | house.en.json:48 | `house[].city` (ans:37) | ans:737 | house:66 | `CityOrTownOrDistrict` (required, max 50) | required | Written | compliant | — |
| HP | `house[].state` / State | house.en.json:49-55 | `house[].state` (ans:38) | ans:738 | house:67 | `StateCode` (required, enum 38) | required | Name→code via the schema list (states.ts:16-20) | compliant | — |
| HP | `house[].share` / Your share (%) | house.en.json:56 | `house[].share` (ans:39) | ans:692, 742 | house:77 | `AsseseeShareProperty` (number 0-100, multipleOf 0.01) | optional (defaults 100) | Written; rent/tax/interest scaled by share (core/houseProperty:135-142) | compliant | — |
| HP | `houseCoOwners[].property` / Property number | house.en.json:67 | `houseCoOwners[].property` (ans:44) | ans:664, 652-654 | — | not in the JSON | required | Used to group rows; out-of-range refused | compliant | — |
| HP | `houseCoOwners[].name` / Co-owner name | house.en.json:68 | `houseCoOwners[].name` (ans:45) | ans:674 | house:84 | `CoOwners.NameCoOwner` (required) | required | Written | compliant | — |
| HP | `houseCoOwners[].pan` / Co-owner PAN (optional) | house.en.json:69 | `houseCoOwners[].pan` (ans:46) | ans:678-684 | house:85 | `CoOwners.PAN_CoOwner` (optional, pattern) | optional | Written uppercased after the PAN check (houseValidation:74-77) | compliant | — |
| HP | `houseCoOwners[].share` / Co-owner share (%) | house.en.json:70 | `houseCoOwners[].share` (ans:47) | ans:675, 686 | house:86 | `CoOwners.PercentShareProperty` (required) | required; shares total 100 | Written | compliant | — |
| HP | `houseLoans[].property` / Property number | house.en.json:81 | `houseLoans[].property` (ans:52) | ans:665 | — | not in the JSON | required | Grouping; out-of-range refused | compliant | — |
| HP | `houseLoans[].lenderType` / Bank or institution | house.en.json:82-91 | `houseLoans[].lenderType` (ans:53) | ans:716 | house:18 | `Section24BDtls.LoanTknFrom` enum B/I (required) | required | Written | compliant | — |
| HP | `houseLoans[].lenderName` / Lender name | house.en.json:92 | `houseLoans[].lenderName` (ans:54) | ans:717 | house:19 | `BankOrInstnName` (required, max 125) | required | Written | compliant | — |
| HP | `houseLoans[].accountNo` / Loan account number | house.en.json:93 | `houseLoans[].accountNo` (ans:55) | ans:718 | house:20 | `LoanAccNoOfBankOrInstnRefNo` (required, pattern, max 20) | required | Written; same pattern as the schema (houseValidation:18-20) | compliant | — |
| HP | `houseLoans[].date` / Loan date | house.en.json:94 | `houseLoans[].date` (ans:56) | ans:719 | house:21 | `DateofLoan` (required, ISO) | required | Written ISO by the date field | compliant | — |
| HP | `houseLoans[].totalLoan` / Total loan | house.en.json:95 | `houseLoans[].totalLoan` (ans:57) | ans:720 | house:22 | `TotalLoanAmt` (required) | required | Written | compliant | — |
| HP | `houseLoans[].outstanding` / Outstanding | house.en.json:96 | `houseLoans[].outstanding` (ans:58) | ans:721 | house:23 | `LoanOutstndngAmt` (required) | required; may not exceed the total | Written (houseValidation:113) | compliant | — |
| HP | `houseLoans[].interest` / Interest paid this year | house.en.json:97 | `houseLoans[].interest` (ans:59) | ans:722 | house:24 | `InterestUs24B` (required) | required | Written, share-scaled (core/houseProperty:139-142) | compliant | — |
| HP | `houseLoans[].qualifiesFor2L` / Was this loan for buying or building | house.en.json:98-106 | `houseLoans[].qualifiesFor2L` (ans:60) | ans:723-725 | core/houseProperty:181-213 | no JSON field; sets the ₹2L/₹30k cap | conditional: self-occupied loan with interest | Enforced at Continue (houseValidation:114-116) | compliant | — |
| OS | `otherRows[].kind` / Kind of income | other.en.json:15-28 | `otherRows[].kind` (ans:116) | ans:943-953, 968 | otherSources:46-64, 71-82 | ITR-1/4 `OthersInc.OthersIncDtlsOthSrc.OthSrcNatureDesc` enum(10); ITR-2/3 `ScheduleOS` fields | required (rowRequired) | Written; the six codes map to SAV/IFD/DIV/FAP/TAX/OTH | compliant | — |
| OS | `otherRows[].amount` / Amount | other.en.json:29 | `otherRows[].amount` (ans:117) | ans:959, 968 | otherSources:49-64, 69-74 | `OthSrcOthAmount` / `ScheduleOS.IncOthThanOwnRaceHorse…` | required | Written; negative/NaN refused by `assertMoney` | compliant | — |
| SH | `shareSales[].name` / Share or fund name | shares.en.json:15 | `shareSales[].name` (ans:65) | ans:980-993 | capGains:266-269 | `Schedule112A…ShareUnitName` (required); ISIN lookup | required | Written; an unknown name refuses by name (answers:987-993) | compliant | — |
| SH | `shareSales[].qty` / Quantity | shares.en.json:16 | `shareSales[].qty` (ans:66) | ans:1002 | capGains:43-55, 95 | `Schedule112A…NumSharesUnits` (number; needed for the 112A math; 111A has no unit field) | optional | Blank → `"0"`; a 112A row refuses (`CG_QTY_INVALID`), a 111A row ignores it | missing | blocking |
| SH | `shareSales[].buyDate` / Bought on | shares.en.json:17 | `shareSales[].buyDate` (ans:67) | ans:1011 | classifyCG:77-88 | 111A/112A test, `Schedule112A…ShareOnOrBefore`, the pre-2018 guard | required by the writer for every row | Blank → `CG_DATE_MISSING` and the whole return stops on the manual-review screen | missing | blocking |
| SH | `shareSales[].sellDate` / Sold on | shares.en.json:18 | `shareSales[].sellDate` (ans:68) | ans:1012 | classifyCG:77-88; capGains:57-63 | Table F quarter, classification | required by the writer for every row | Same refusal | missing | blocking |
| SH | `shareSales[].buyValue` / Amount bought | shares.en.json:19 | `shareSales[].buyValue` (ans:69) | ans:995, 1003 | classifyCG:107 | `Schedule112A.CostAcqWithoutIndx` / `DeductSec48.AquisitCost`, `CostAcqWithoutIndx112A` | required for a correct gain | Blank → **₹0 cost, silently** | missing | blocking |
| SH | `shareSales[].sellValue` / Amount sold | shares.en.json:20 | `shareSales[].sellValue` (ans:70) | ans:996, 1004 | classifyCG:106 | `Schedule112A.TotSaleValue` / `FullConsideration` | required | Blank → 0, which then refuses as a current-year loss | missing | blocking |
| SH | `shareSales[].charges` / Charges | shares.en.json:21 | `shareSales[].charges` (ans:71) | ans:997, 1005 | classifyCG:108, 168 | `ExpExclCnctTransfer` / `DeductSec48.ExpOnTrans` | optional | Blank → 0; the whole typed amount is written as brokerage, so STT typed here is wrongly deducted (finding 10) | missing | low |
| LOS | `losses[].head` / Which income is the loss from | losses.en.json:14-25 | `losses[].head` (ans:132) | ans:1272 | losses:211; lossoffset:222-229 | `ScheduleCFL.<AY>.CarryFwdLossDetail.*` | required | Written; ITR-2 rejects a business head (losses:92-99), and the screen requires a business answer first (ans:1266-1270) | compliant | — |
| LOS | `losses[].fromAy` / Which year was the loss made in | losses.en.json:26-41 | `losses[].fromAy` (ans:134) | ans:1273 | losses:218-236; constants:157-180 | `LossCFFrom…` column for AY 2018-19 … AY 2025-26 | required | Written into the right AY column for ITR-2 and ITR-3 (verified against the schema descriptions) | compliant | — |
| LOS | `losses[].amount` / Amount still to carry forward | losses.en.json:42 | `losses[].amount` (ans:136) | ans:1274 | lossoffset:226 | `CarryFwdLossDetail.<head>` column total | required; > 0 | Written | compliant | — |
| LOS | `losses[].filedOn` / Date that year's return was filed | losses.en.json:43-49 | `losses[].filedOn` (ans:138) | ans:1275 | losses:227; lossoffset:224 | `CarryFwdLossDetail.DateOfFiling` (required) | required | Written; real ISO date checked | compliant | — |

## Findings

### 1. Shares: the row is optional where the writer needs it; a blank "Amount bought" silently becomes ₹0 cost — blocking

- **Page / field:** Shares, `shareSales[].buyValue` ("Amount bought"), with `qty`, `buyDate`, `sellDate`, `sellValue`.
- **UI spec:** `data/ui/sections/shares.en.json:16-20` — no `required`, only `name` is required (`:15`).
- **Saved answer:** `ShareSaleAnswer.buyValue?` `answers.ts:69`; a blank money box stores `undefined` (`section/index.tsx:650-661`), and the field setter is `section/index.tsx:1405-1410`.
- **Mapping:** `answers.ts:995` `const buy = row.buyValue ?? 0;` then `:1003` `buy_value: rupees(buy)`.
- **Writer:** `src/modules/engine/classifyCG.ts:107` reads `buy_value`; `:155` cost = `max(actualCost, …)`; `src/sections/capGains/index.ts:28` `net = sale - cost - expenses`.
- **ITR path:** ITR-2/3 `ScheduleCGFor23.ShortTermCapGainFor23.EquityMFonSTT[*].EquityMFonSTTDtls.DeductSec48.AquisitCost` and `Schedule112A.Schedule112ADtls.AcquisitionCost`, `CostAcqWithoutIndx`; ITR-1/4 `LTCG112A.TotCstAcqisn`. Probe: `ITR-2 Schedule112A.Schedule112ADtls.NumSharesUnits -> OK number optional`, `ITR-1 LTCG112A.TotCstAcqisn -> OK integer required`.
- **Requirement:** the cost is required for a correct gain; the schema cannot detect a zero cost.
- **Current behaviour:** blank → 0, no warning, no leftover. The same row without a buy/sell date refuses loudly (`classifyCG.ts:77-83`, `CG_DATE_MISSING`), and without `qty` on a 112A row refuses (`capGains:43-55`, `CG_QTY_INVALID`), so the row has both silent and loud failure modes.
- **Status:** missing.
- **Severity:** blocking.
- **Failing case:** a person bought 10 Infosys shares for ₹2,00,000, sells them for ₹5,00,000, and leaves "Amount bought" blank. The row compiles as `buy_value: '0.00'`; the 112A gain is ₹5,00,000 instead of ₹3,00,000. At 12.5% with the ₹1.25,000 exemption that is ₹46,875 + 4% cess = ₹48,750 instead of ₹21,875 + 4% cess = ₹22,750 — about ₹26,000 too much tax, with no warning. (A blank `sellValue` instead refuses, so the two amounts behave differently.) Repro output below: a ₹5,00,000 sale with a blank cost writes `AcquisitionCost: 0`, `CostAcqWithoutIndx: 0`, `Balance: 500000`, `specialTaxTotal = 4687500` paise.
- **Smallest fix:** add `"required": true` to `buyDate`, `sellDate`, `buyValue` and `sellValue` in `data/ui/sections/shares.en.json`. Require `qty` only for a 112A row (the 111A row carries no units; `CG_QTY_INVALID` already refuses a missing quantity on a 112A row). The screen then names the missing field before Continue, and no silent zero can reach the schedule.

### 2. Salary: the employer nature is hidden on ITR-1, so employer NPS is refused and the s.16(ii) allowance is lost — blocking

- **Page / field:** Salary, `salaryRows[].natureOfEmployment` ("Nature of employment").
- **UI spec:** `data/ui/sections/salary.en.json:66-82` — `required: true`, `appliesTo: ["ITR-2","ITR-3","ITR-4"]`.
- **Saved answer:** `SalaryRowAnswer.natureOfEmployment?` `answers.ts:159`.
- **Mapping:** `answers.ts:917-919` (into the certificate), `answers.ts:1030-1044` (the 80CCD(2) cap needs the answer).
- **Writer:** `src/sections/salary/index.ts:188`; `src/core/form16Set.ts:136-166` (s.16(ii) gate and 20% cap); `src/core/form16Income.ts:63` (80CCD(2)).
- **ITR path:** ITR-2/3 `ScheduleS.Salaries.NatureOfEmployment` (required, enum 8) — probe: `ITR-2 ScheduleS.Salaries.NatureOfEmployment -> OK string required enum(8)`. On ITR-1/4 the field itself is not written; it drives `EntertainmentAlw16ii` / `EntertainmntalwncUs16ii` and the 80CCD(2) cap.
- **Requirement:** conditional — needed on ITR-1/4 whenever an entertainment allowance or employer NPS is claimed; required on ITR-2/3.
- **Current behaviour:** the field is not rendered when the likely form is ITR-1 (`section/index.tsx:129-132`, render filter at `:1652` and `:1961`), so the answer is always undefined there. `answers.ts:1030-1044` then throws for employer NPS; `form16Set.ts:141-145` writes no s.16(ii) deduction.
- **Status:** missing (hidden field).
- **Severity:** blocking.
- **Failing case 1:** ITR-1, salary ₹12,00,000, employer NPS ₹10,000, basic+DA ₹6,00,000. The compile refuses: "This version cannot mix government and private employer NPS in one return; use the papers path or one employer." The person cannot say whether the employer is government or private, although the field exists in the spec.
- **Failing case 2:** ITR-1, CGOV employee, basic ₹12,00,000, entertainment allowance ₹5,000, old regime. The field is hidden, so `EntertainmentAlw16ii` is absent and `IncomeFromSal` is ₹11,50,000; with the nature answered it is ₹11,45,000. Tax ₹1,63,800 vs ₹1,62,240 — ₹1,560 too much (30% + cess). Repro output below.
- **Smallest fix:** remove `"ITR-1"` from the exclusion so the field is shown on all four forms. Keep it required on ITR-2/3/4; add a page-level check (like `houseProblem`) that requires it when `employerNps` or `entertainmentAllowance` is present on ITR-1.

### 3. Salary: the employer address trio is hidden on an ITR-1 guess that becomes ITR-2, and L2 then blocks with no way to reveal it — blocking

- **Page / field:** Salary, `employerAddress`, `employerCity`, `employerState` (and the same `natureOfEmployment` as finding 2).
- **UI spec:** `data/ui/sections/salary.en.json:44-65`.
- **Saved answer:** `answers.ts:156-158`.
- **Mapping:** `answers.ts:906-916`.
- **Writer:** `src/sections/salary/index.ts:176-179` (row skipped), `src/sections/salary/rules.ts:50-62` (L2 failure).
- **ITR path:** ITR-2/3 `ScheduleS.Salaries.AddressDetail.AddrDetail`, `.CityOrTownOrDistrict`, `.StateCode` — all required; probe: `ITR-2 ScheduleS.Salaries.AddressDetail.AddrDetail -> OK object required`, `…StateCode -> OK object required enum(38)`, `ITR-2 AddressDetail.required = ["AddrDetail","CityOrTownOrDistrict","StateCode"]`.
- **Requirement:** required on ITR-2/3.
- **Current behaviour:** `likelyForm` (`src/ui/session/form.ts:25-55`) returns ITR-1 for a truthful facts set; `_runner.tsx:1182` passes that guess to `Section`; `applies()` (`section/index.tsx:129-132`) hides the three fields; the compile then selects ITR-2 because a current-year house-property loss is carried forward (`gates.ts:136,169`; `orchestrator.ts:730-733`). The L2 sentence names fields the person has no way to reveal.
- **Status:** missing (hidden field).
- **Severity:** blocking.
- **Failing case:** salary ₹12,00,000 plus one let-out flat (rent ₹1,20,000, home-loan interest ₹4,50,000). `likelyForm` = ITR-1; the ₹1,66,000 unabsorbed house-property loss after the s.71(3A) cap makes the compile choose ITR-2. Repro: form ITR-2, L1 pass, L3 pass, L2 false with "ScheduleS: Salary: the salary total is non-zero but no employer row is present - confirm the employer address/nature.", and `ScheduleS.Salaries` is undefined.
- **Smallest fix:** do not hide a field whose need depends on a form that is still a guess. Show the three fields whenever the likely form is ITR-1 and salary or a house property exists, and require them only when the compiled form is ITR-2/3 (a `requiredFor` flag like `appliesTo`, or pass the compiled form back to the Section after a manual-review stop).
- **Note:** the "above ₹50L" trigger the orchestrator named is **not** reachable — above ₹50L the pipeline refuses for want of a Schedule AL statement before the selected form is used (`orchestrator.ts:712-716`; repro output below). The house-property-loss trigger is reachable with truthful facts.

### 4. Losses: a brought-forward loss is never set off; only the carry-forward is written — high

- **Page / field:** Losses, `losses[].amount` ("Amount still to carry forward") and `losses[].head`.
- **UI spec:** `data/ui/sections/losses.en.json:42`; the help says "Enter the amount still left to carry forward after anything you used this year" (`data/ui/copy.en.json` `section.losses.help`).
- **Saved answer:** `LossAnswer.amount` `answers.ts:136`.
- **Mapping:** `answers.ts:1278` `inputs.loss = { cylaBuckets: [], bfla: [], cfl: rows };` — `bfla` is hard-coded empty.
- **Writer:** `src/sections/lossoffset/index.ts:187` `placeBFLossesBucketed`, `:198-218` writes `ScheduleBFLA` only from `placed.bfla` (empty), `:220-247` writes `ScheduleCFL`. The engine's only set-off source is `bfla`: `src/modules/engine/losses.ts:262-345` (`applyLossSetOff` iterates `loss.bfla`), called at `src/modules/engine/compute.ts:740-742`.
- **ITR path:** ITR-2/3 `ScheduleBFLA.<head>.IncBFLA.BFlossPrevYrUndSameHeadSetoff` (probe: `ITR-2 ScheduleBFLA.IncomeOfCurrYrAftCYLABFLA -> OK integer required`) and `ScheduleCFL.<AY>.CarryFwdLossDetail` (probe: `ITR-2 ScheduleCFL.LossCFFromPrevYrToAY.CarryFwdLossDetail.DateOfFiling -> OK string required`).
- **Requirement:** a brought-forward loss set off this year must reduce the head and appear in `ScheduleBFLA`; the unabsorbed balance goes to `ScheduleCFL`.
- **Current behaviour:** the page asks for the remainder only; the engine taxes the full current-year income; no BFLA row, no warning, and the CFL line shows the typed remainder.
- **Status:** missing.
- **Severity:** high.
- **Failing case:** prior-year long-term capital loss ₹1,00,000; this year the person sells listed equity held over 12 months (a 112A gain) of ₹2,00,000 and uses ₹50,000 of the loss against it, so they enter the remainder ₹50,000 (a zero is rejected by `answers.ts:1263-1265`). The app writes no `ScheduleBFLA` row, taxes ₹2,00,000 and carries ₹50,000 forward. The correct return sets off ₹50,000: 112A taxable ₹1,50,000 − ₹1,25,000 = ₹25,000, tax ₹3,125 + 4% cess = ₹3,250; the app's ₹2,00,000 − ₹1,25,000 = ₹75,000 gives ₹9,375 + 4% cess = ₹9,750. About **₹6,500** too much, and the return shows no set-off.
- **Smallest fix:** ask for the loss brought forward in that year (not the remainder) and build `bfla` rows from it; the engine already caps the set-off at the same-head income, writes `ScheduleBFLA`, and the remaining balance can go to `cfl`. The engine/test path exists (`test/sections/lossoffset/index.test.ts:51, 66-99`).

### 5. Shares: a pre-2018 purchase cannot supply the 31-Jan-2018 FMV the writer demands — high

- **Page / field:** Shares, the row has no FMV field (`shareSales[].fmv31Jan2018` exists as a carrier but is never asked).
- **UI spec:** `data/ui/sections/shares.en.json:14-22` — no `fmv31Jan2018`.
- **Saved answer:** `ShareSaleAnswer.fmv31Jan2018?` `answers.ts:80`; only a broker seed can fill it (`seed.ts:570-578`).
- **Mapping:** `answers.ts:1010` copies `row.fmv31Jan2018` only when it is defined.
- **Writer:** `src/modules/engine/classifyCG.ts:126-132` throws `CG_112A_GRANDFATHER_MISSING`; `src/sections/capGains/index.ts:89-93` repeats the guard for 112A groups.
- **ITR path:** ITR-2/3 `Schedule112A.Schedule112ADtls.FairMktValuePerShareunit`, `TotFairMktValueCapAst`, `LTCGBeforelowerB1B2` (probe: `ITR-2 Schedule112A…LTCGBeforelowerB1B2 -> OK integer required`); ITR-1/4 `LTCG112A` aggregate.
- **Requirement:** conditional — every 112A row bought on or before 2018-01-31.
- **Current behaviour:** the writer refuses, saying "supply it, never invent it", but the page has no input to supply.
- **Status:** missing.
- **Severity:** high.
- **Failing case:** a person bought 100 Infosys shares in 2010 and sold them in September 2025. The name resolves, the dates pass, and the compile stops with `CG_112A_GRANDFATHER_MISSING`; there is no screen on which the 31-Jan-2018 price can be typed, so this ITR-2 cannot be built at all.
- **Smallest fix:** add a per-share FMV field (4 decimals) to the shares row with the help "only if bought on or before 31 Jan 2018". The spec's `visibleWhen`/`requiredWhen` compare equality only (`section/index.tsx:108-127`), so the date test needs a section/answers check (like `houseProblem`) or a new condition. The active plan names the carrier (`docs/superpowers/plans/2026-11-22-itrbridge-manual-return.md:36, 610`), but the row still has no input.

### 6. Shares: no way to say what was sold; only NSE equity is accepted — high

- **Page / field:** Shares, `shareSales[].name` ("Share or fund name"); no `segment` / `assetClass` / "kind" question.
- **UI spec:** `data/ui/sections/shares.en.json:14-22`.
- **Saved answer:** `ShareSaleAnswer.segment?`, `assetClass?` `answers.ts:74-75`, seeded only from a broker file.
- **Mapping:** `answers.ts:984-993` looks the name up in the NSE equity list and refuses when it is absent; `:1000` defaults every hand-typed row to `segment: 'EQ_DELIVERY'`.
- **Writer:** `src/ui/session/securities.ts:1-4` (the list is NSE's equity file) and `:31-37`; `src/modules/engine/classifyCG.ts:195-215` requires `assetClass` for `OTHER` rows and refuses a short-term unlisted sale.
- **ITR path:** unlisted long-term shares use ITR-2/3 `ScheduleCGFor23.LongTermCapGain23.SaleofAssetNADtls.SaleofAssetNA` (probe: `…SaleofAssetNA -> OK object optional`; the probe also prints `EquityOrUnitSec54Type props = [...]` and `EquityOrUnitSec54Type has ISIN = false`), so the s.112 row needs no code; 112A needs one (probe: `Schedule112ADtls.ISINCode -> OK object required`).
- **Requirement:** the sale's asset kind decides 111A / 112A / 112; the app cannot ask for an ISIN (D53's rule).
- **Current behaviour:** a hand-typed unlisted-share sale is refused with "not in the securities list"; a BSE-only listed scrip is refused the same way; there is no field to mark either row, and no stop on the facts screen for unlisted shares.
- **Status:** missing.
- **Severity:** high.
- **Failing case:** 100 shares of a private company bought in 2022 and sold in 2025 for ₹10,00,000. The s.112 row needs no ISIN, but the app demands one, so the return cannot be built. A BSE-only listed company hits the same message.
- **Smallest fix:** one per-row choice "listed equity / unlisted shares" stored as `segment` (`EQ_DELIVERY` / `OTHER`) plus `assetClass` (`UNLISTED_SHARES`), and skip the ISIN lookup for the unlisted row. `capGains:231-250` already writes the 112 row.

### 7. Salary on ITR-2/3: the salary composition is optional on the page but required in the schedule — medium

- **Page / field:** Salary, `salaryRows[].salary17_1`, `perquisites17_2`, `profits17_3`.
- **UI spec:** `data/ui/sections/salary.en.json:30-33` — all three have no `required`.
- **Saved answer:** `SalaryRowAnswer.salary17_1?` etc. `answers.ts:147-150`.
- **Mapping:** `answers.ts:902-905`.
- **Writer:** `src/sections/salary/index.ts:167-174` skips the employer row when any of the three is undefined; `rules.ts:50-62` then fails with "the salary total is non-zero but no employer row is present - confirm the employer address/nature".
- **ITR path:** ITR-2/3 `ScheduleS.Salaries.Salarys.Salary`, `.ValueOfPerquisites`, `.ProfitsinLieuOfSalary` — probe: `ITR-2 ScheduleS.Salaries.Salarys.Salary -> OK integer required` and the same for the other two; `ITR-2 Salaries.Salarys.required = ["GrossSalary","Salary","ValueOfPerquisites","ProfitsinLieuOfSalary","IncomeNotified89A","IncomeNotifiedOther89A"]`.
- **Requirement:** required in every ITR-2/3 employer row.
- **Current behaviour:** the page's live salary insight shows gross vs parts (`sectionInsights.ts:34-64`, rendered at sect:1779-1796) but Continue still passes; the return then stops at L2 with a sentence that blames the address, which is already filled.
- **Status:** missing.
- **Severity:** medium.
- **Failing case:** an ITR-2 filer fills employer, employer address, city, state and nature, gross ₹12,00,000 and TDS ₹40,000, but leaves the three composition fields blank because they are optional. The salary page warns "gross ₹12,00,000 / parts ₹0" but lets them go; the row is skipped for the missing composition, and L2 fails with "confirm the employer address/nature", which is already filled. The three fields are not required by ITR-1/4; only ITR-2/3 need them.
- **Smallest fix:** require the three on ITR-2/3 with a page-level check (like `houseProblem`) or a new `requiredFor` flag — not `appliesTo`, which would also hide them on ITR-1/4, where `salary/index.ts:219-221` still writes them when given — and name the composition in the `salary.rows-present` sentence.

### 8. ITR-4: employer address, city and state are required but never written — low

- **Page / field:** Salary, `employerAddress`, `employerCity`, `employerState`.
- **UI spec:** `data/ui/sections/salary.en.json:44-65` — `required: true`, `appliesTo` includes `ITR-4`.
- **Saved answer:** `answers.ts:156-158`.
- **Mapping:** `answers.ts:906-916` builds the employer address.
- **Writer:** `src/sections/salary/index.ts:215-233` (the ITR-4 branch) writes only the income block and `TDSonSalaries`; ITR-4 has no employer row. Probe: `ITR-4 has ScheduleS at root = false`; `ITR-4 TDSonSalaries props = ["TDSonSalary","TotalTDSonSalaries"]`.
- **ITR path:** none on ITR-4.
- **Requirement:** not applicable to ITR-4.
- **Current behaviour:** three required fields of typing whose values are discarded.
- **Status:** asked-not-written.
- **Severity:** low.
- **Failing case:** an ITR-4 filer cannot Continue without entering the employer's street address and choosing the city and state; none of the three appears anywhere in the ITR-4 JSON.
- **Smallest fix:** remove `"ITR-4"` from `appliesTo` on those three spec fields. Keep `natureOfEmployment`: the s.16(ii) and 80CCD(2) math uses it on ITR-4.

### 9. Salary: three field bounds the screen does not enforce — address/city length and professional tax above ₹5,000 — low

- **Page / field:** Salary, `employerAddress`, `employerCity`, `professionalTax`.
- **UI spec:** `data/ui/sections/salary.en.json:44-57` — no `maxLength` (the house fields do carry 50, `house.en.json:47-48`); `professionalTax` (`:41`) has no cap either.
- **Saved answer:** `answers.ts:156-157` (address) and `:153` (professional tax).
- **Mapping:** `answers.ts:906-916` (address) and `:920` (professional tax).
- **Writer:** `src/sections/salary/index.ts:180-185` writes the strings unchanged; `src/sections/salary/rules.ts` has no professional-tax check.
- **ITR path:** ITR-2/3 `ScheduleS.Salaries.AddressDetail.AddrDetail` (max 200) and `…CityOrTownOrDistrict` (max 50); probe: `ITR-2 ScheduleS.Salaries.AddressDetail.AddrDetail -> OK object required`, and `ITR-2 AddressDetail.required = ["AddrDetail","CityOrTownOrDistrict","StateCode"]`. ITR-1/4 `ProfessionalTaxUs16iii` max 5000; probe: `ITR-1 ProfessionalTaxUs16iii = {"type":"integer","maximum":5000,"minimum":0}`.
- **Requirement:** max 200 / max 50; professional tax at most ₹5,000.
- **Current behaviour:** `sect:293-313` checks `field.maxLength`, dates and formats, but no money maximum; the spec sets no maxLength on the two address fields and no cap on professional tax. The over-long or over-cap value compiles and fails L1 (`validateSchemaL1.ts:23-29`).
- **Status:** missing (format guard).
- **Severity:** low.
- **Failing case:** a registered office address of 220 characters (common on MCA records) is accepted by the screen, then the whole return fails L1 with `ScheduleS.Salaries.AddressDetail.AddrDetail: should NOT be longer than 200`. Likewise a professional tax of ₹6,000 (a typo for ₹600) passes the screen and fails L1 with `ProfessionalTaxUs16iii: should be <= 5000`.
- **Smallest fix:** add `"maxLength": 200` to `employerAddress`, `"maxLength": 50` to `employerCity`, and a page check or a spec bound that caps `professionalTax` at ₹5,000.

### 10. Shares: the "Charges" box is written as brokerage, so STT typed there is wrongly deducted — low

- **Page / field:** Shares, `shareSales[].charges` ("Charges").
- **UI spec:** `data/ui/sections/shares.en.json:21`; the label is `q.charges` = "Charges" (`data/ui/copy.en.json`).
- **Saved answer:** `ShareSaleAnswer.charges?` `answers.ts:71`.
- **Mapping:** `answers.ts:997`, `1005` — `brokerage: rupees(charges)`.
- **Writer:** `src/modules/engine/classifyCG.ts:160` (`deductibleTaxes = 0` when there is no STT split), `:168` `expenses: brokerage + deductibleTaxes`; `src/sections/capGains/index.ts:28`.
- **ITR path:** `Schedule112A…ExpExclCnctTransfer` and `ScheduleCGFor23…EquityMFonSTTDtls.DeductSec48.ExpOnTrans`, both in the schema's required row lists (probe: `ITR-2 Schedule112A115ADType.required = [...,"ExpExclCnctTransfer",...]`); written at `capGains:213/283`.
- **Requirement:** only brokerage and non-STT transfer charges are deductible; STT is not (s.48 proviso, and the writer's own comment at `classifyCG:158-160`).
- **Current behaviour:** whatever is typed in "Charges" is treated as brokerage. The plugin's STT leftover only fires when a broker row carries `taxes` without `stt`, which a hand-typed row never does.
- **Status:** missing (one box, two meanings).
- **Severity:** low.
- **Failing case:** a contract note shows brokerage ₹200 and STT ₹500; the person types ₹700 in "Charges". The 112A cost is ₹500 too high and the tax ₹62.50 + cess too low; the same happens on a 111A row.
- **Smallest fix:** rename the box to "Brokerage and other charges (do not include STT)" and add an STT amount field for the split the writer already supports (`classifyCG:158-160`). The active plan's Task 13 names STT for the row.

## Known cuts

Documented in `Docs/ITRBridge-deferred.md`, so not counted above:

- **D4 / D5** — only AY 2026-27 is supported; no other-year cards or notices.
- **D7** — slab-rate capital gains (`stcg_slab`) have no oracle golden; the writer refuses them (pinned in `be648cb`).
- **D17** — actual F&O/intraday business profit is refused by decision.
- **D25** — the HRA worksheet is a cross-check only; the Form 16 10(13A) figure stays authoritative, and the worksheet field descriptions still need a utility check.
- **D26** — no masked AIS/bank/FD/home-loan samples yet; readers for those papers are unproven.
- **D29** — the rupee-rounding comparison against the 2026 utility has not been run; schema units are verified, utility totals are not.

Open but with **no D number**, so not a "known cut" by the register's rule:

- Current-year capital losses are refused by `capGains:358-363` and `capitalGainsFromRows`; the refusal has no writer. Recorded as needing a founder decision in `docs/superpowers/plans/2026-11-01-itrbridge-app-flow-batches-0-1.md:2433`. It is a loud refusal, so I did not raise it as a finding.
- Slotter/game-show winnings, crypto/VDA, farm income above ₹5,000, HUF, foreign assets and debt funds are deliberately stopped on the facts screen (`src/ui/session/facts.ts:22-30`, `data/ui/facts.en.json:24-32`), not silently dropped.
- `ScheduleSI` is **not** a cut in this build: `src/core/summaries.ts:689-717` writes it, and `test/ui/scenes/section/shares.test.tsx:50` pins `SecCode '2A'`.

## Tests and schema checks run

1. Section writers and the end-to-end pipeline:

```
npx vitest run test/core/e2e.test.ts test/sections/salary test/sections/houseProperty test/sections/otherSources test/sections/capGains test/sections/lossoffset
```

Result:

```
 Test Files  9 passed (9)
      Tests  110 passed (110)
   Duration  1.99s
```

2. The five section screens and the salary/house/shares/losses/other UI tests:

```
npx vitest run test/ui/scenes/section
```

Result:

```
 Test Files  13 passed (13)
      Tests  153 passed (153)
   Duration  25.91s
```

3. Schema probe (read-only; the paths printed below are resolved from the real schema files, not from memory):

```
node C:\Users\Manisha\AppData\Local\Temp\opencode\b-schema-probe.mjs
```

Output (the probe prints every path named in this file; `required`/`optional` is the parent's requirement for the child):

```
ITR-1 ITR1_IncomeDeductions.GrossSalary -> OK integer required
ITR-1 ITR1_IncomeDeductions.Salary -> OK integer optional
ITR-1 ITR1_IncomeDeductions.PerquisitesValue -> OK integer optional
ITR-1 ITR1_IncomeDeductions.ProfitsInSalary -> OK integer optional
ITR-1 ITR1_IncomeDeductions.AllwncExemptUs10.AllwncExemptUs10Dtls.SalNatureDesc -> OK object required enum(17)
ITR-1 ITR1_IncomeDeductions.AllwncExemptUs10.TotalAllwncExemptUs10 -> OK integer required
ITR-1 ITR1_IncomeDeductions.NetSalary -> OK integer required
ITR-1 ITR1_IncomeDeductions.DeductionUs16 -> OK integer required
ITR-1 ITR1_IncomeDeductions.DeductionUs16ia -> OK integer optional
ITR-1 ITR1_IncomeDeductions.EntertainmentAlw16ii -> OK integer optional
ITR-1 ITR1_IncomeDeductions.ProfessionalTaxUs16iii -> OK integer optional
ITR-1 ITR1_IncomeDeductions.IncomeFromSal -> OK integer required
ITR-1 ITR1_IncomeDeductions.PropertyDetails -> OK array optional maxItems=2
ITR-1 ITR1_IncomeDeductions.TotalIncomeChargeableUnHP -> OK integer optional
ITR-1 ITR1_IncomeDeductions.IncomeOthSrc -> OK integer required
ITR-1 ITR1_IncomeDeductions.OthersInc.OthersIncDtlsOthSrc.OthSrcNatureDesc -> OK object required enum(10)
ITR-1 ITR1_IncomeDeductions.DeductionUs57iia -> OK integer optional
ITR-1 TDSonSalaries.TDSonSalary.TotalTDSSal -> OK integer required
ITR-1 TDSonSalaries.TotalTDSonSalaries -> OK integer required
ITR-1 ScheduleEA10_13A.Placeofwork -> OK string required enum(2)
ITR-1 ScheduleEA10_13A.BasicSalary -> OK integer required
ITR-1 ScheduleEA10_13A.EligbleExmpAllwncUs13A -> OK integer required
ITR-1 LTCG112A.TotSaleCnsdrn -> OK integer required
ITR-1 LTCG112A.TotCstAcqisn -> OK integer required
ITR-1 LTCG112A.LongCap112A -> OK integer required
ITR-2 ScheduleS.Salaries.NameOfEmployer -> OK object required
ITR-2 ScheduleS.Salaries.NatureOfEmployment -> OK string required enum(8)
ITR-2 ScheduleS.Salaries.TANofEmployer -> OK object optional
ITR-2 ScheduleS.Salaries.AddressDetail.AddrDetail -> OK object required
ITR-2 ScheduleS.Salaries.AddressDetail.StateCode -> OK object required enum(38)
ITR-2 ScheduleS.Salaries.Salarys.Salary -> OK integer required
ITR-2 ScheduleS.Salaries.Salarys.ValueOfPerquisites -> OK integer required
ITR-2 ScheduleS.Salaries.Salarys.ProfitsinLieuOfSalary -> OK integer required
ITR-2 ScheduleS.TotalGrossSalary -> OK integer required
ITR-2 ScheduleS.Section10_13A.EligbleExmpAllwncUs13A -> OK integer required
ITR-2 ScheduleTDS1.TDSonSalary.TotalTDSSal -> OK integer required
ITR-2 ScheduleHP.PropertyDetails.Rentdetails.IncomeOfHP -> OK integer required
ITR-2 ScheduleHP.PropertyDetails.CoOwners.PAN_CoOwner -> OK object optional
ITR-2 ScheduleHP.PropertyDetails.Rentdetails.Section24B.TotalInterestUs24B -> OK integer required
ITR-2 ScheduleHP.TotalIncomeChargeableUnHP -> OK integer required
ITR-2 ScheduleOS.IncOthThanOwnRaceHorse.IntrstFrmSavingBank -> OK integer required
ITR-2 ScheduleOS.IncOthThanOwnRaceHorse.IntrstFrmTermDeposit -> OK integer required
ITR-2 ScheduleOS.IncOthThanOwnRaceHorse.IntrstFrmIncmTaxRefund -> OK integer required
ITR-2 ScheduleOS.IncOthThanOwnRaceHorse.FamilyPension -> OK integer required
ITR-2 ScheduleOS.IncOthThanOwnRaceHorse.AnyOtherIncome -> OK integer required
ITR-2 ScheduleOS.IncOthThanOwnRaceHorse.Deductions.DeductionUs57iia -> OK integer required
ITR-2 ScheduleOS.IncChargeable -> OK integer required
ITR-2 ScheduleCGFor23.ShortTermCapGainFor23.EquityMFonSTT -> OK array optional maxItems=2
ITR-2 ScheduleCGFor23.LongTermCapGain23.SaleOfEquityShareUs112A -> OK object required
ITR-2 ScheduleCGFor23.LongTermCapGain23.SaleofAssetNADtls.SaleofAssetNA -> OK object optional
ITR-2 ScheduleCGFor23.SumOfCGIncm -> OK integer required
ITR-2 Schedule112A.Schedule112ADtls.ISINCode -> OK object required
ITR-2 Schedule112A.Schedule112ADtls.NumSharesUnits -> OK number optional
ITR-2 Schedule112A.Schedule112ADtls.LTCGBeforelowerB1B2 -> OK integer required
ITR-2 Schedule112A.TotalBalance112A -> OK integer required
ITR-2 ScheduleCYLA.TotalCurYr.TotHPlossCurYr -> OK integer required
ITR-2 ScheduleCYLA.TotalLossSetOff.TotHPlossCurYrSetoff -> OK integer required
ITR-2 ScheduleBFLA.TotalBFLossSetOff.TotBFLossSetoff -> OK integer required
ITR-2 ScheduleBFLA.IncomeOfCurrYrAftCYLABFLA -> OK integer required
ITR-2 ScheduleCFL.LossCFFromPrevYrToAY.CarryFwdLossDetail.DateOfFiling -> OK string required
ITR-2 ScheduleCFL.CurrentAYloss.LossSummaryDetail.TotalHPPTILossCF -> OK integer required
ITR-2 ScheduleCFL.TotalOfBFLossesEarlierYrs -> OK object required
ITR-2 ScheduleCFL.TotalLossCFSummary -> OK object required
ITR-3 Schedule112A.Schedule112ADtls.LTCGBeforelower6and11 -> OK integer required
ITR-3 ScheduleCFL.LossCFCurrentAssmntYear2026.CarryFwdLossDetail -> OK object required
ITR-4 IncomeDeductions.GrossSalary -> OK integer required
ITR-4 IncomeDeductions.EntertainmntalwncUs16ii -> OK integer optional
ITR-4 IncomeDeductions.PropertyDetails -> OK array optional maxItems=2
ITR-4 IncomeDeductions.TotalIncomeChargeableUnHP -> OK integer required
ITR-4 IncomeDeductions.IncomeOthSrc -> OK integer required
ITR-4 IncomeDeductions.DeductionUs57iia -> OK integer optional
ITR-4 LTCG112A.LongCap112A -> OK integer required
ITR-4 ScheduleEA10_13A.BasicSalary -> OK integer required
ITR-2 ScheduleS.Salaries.Salarys.GrossSalary -> OK integer required
ITR-2 ScheduleS.Salaries.AddressDetail.CityOrTownOrDistrict -> OK object required
ITR-1 TDSonSalaries.TDSonSalary.EmployerOrDeductorOrCollectDetl -> OK object required
ITR-1 ITR1_IncomeDeductions.PropertyDetails.AddressDetailWithZipCode.CountryCode -> OK object required enum(250)
ITR-1 ITR1_IncomeDeductions.PropertyDetails.AsseseeShareProperty -> OK number optional
ITR-1 ITR1_IncomeDeductions.PropertyDetails.Rentdetails.IntOnBorwCap -> OK integer required
ITR-2 ScheduleHP.PropertyDetails.CoOwners.PercentShareProperty -> OK number optional
ITR-2 ScheduleHP.PropertyDetails.Rentdetails.Section24B.Section24BDtls.LoanTknFrom -> OK string required enum(2)
ITR-1 ITR1_IncomeDeductions.OthersInc.OthersIncDtlsOthSrc.OthSrcOthAmount -> OK integer required
ITR-1 ScheduleEA10_13A.DtlsSalUsSec171 -> OK integer required
ITR-2 ScheduleCGFor23.ShortTermCapGainFor23.EquityMFonSTT.EquityMFonSTTDtls.FullConsideration -> OK integer required
ITR-2 ScheduleCGFor23.ShortTermCapGainFor23.EquityMFonSTT.EquityMFonSTTDtls.DeductSec48.AquisitCost -> OK integer required
ITR-2 ScheduleCGFor23.LongTermCapGain23.SaleofAssetNADtls.SaleofAssetNA.FullConsideration -> OK integer required
ITR-2 Schedule112A.Schedule112ADtls.AcquisitionCost -> OK number required
ITR-2 Schedule112A.Schedule112ADtls.CostAcqWithoutIndx -> OK integer required
ITR-2 Schedule112A.Schedule112ADtls.ShareOnOrBefore -> OK object required enum(2)
ITR-2 Schedule112A.Schedule112ADtls.FairMktValuePerShareunit -> OK number required
ITR-2 Schedule112A.Schedule112ADtls.TotFairMktValueCapAst -> OK integer required
ITR-2 ScheduleCFL.LossCFFromPrev2ndYearFromAY.CarryFwdLossDetail -> OK object required
ITR-2 ScheduleBFLA.LTCG12_5Per.IncBFLA.BFlossPrevYrUndSameHeadSetoff -> OK integer required
ITR-1 ITR1_IncomeDeductions.PropertyDetails.maxItems = 2
ITR-4 IncomeDeductions.PropertyDetails.maxItems = 2
ITR-2 Salaries.required = ["NameOfEmployer","NatureOfEmployment","AddressDetail","Salarys"]
ITR-2 Salaries.Salarys.required = ["GrossSalary","Salary","ValueOfPerquisites","ProfitsinLieuOfSalary","IncomeNotified89A","IncomeNotifiedOther89A"]
ITR-2 AddressDetail.required = ["AddrDetail","CityOrTownOrDistrict","StateCode"]
ITR-2 ScheduleCFL.required = ["TotalLossCFSummary","TotalOfBFLossesEarlierYrs"]
ITR-1 CoOwners.required = ["CoOwnersSNo","NameCoOwner"]
ITR-1 PropertyDetails.required = ["HPSNo","AddressDetailWithZipCode","PropertyOwner","PropCoOwnedFlg","ifLetOut"]
ITR-1 Rentdetails.required = ["AnnualLetableValue","TotalUnrealizedAndTax","BalanceALV","AnnualOfPropOwned","ThirtyPercentOfBalance","IntOnBorwCap","TotalDeduct","IncomeOfHP"]
ITR-2 Schedule112A.required = ["SaleValue112A","CostAcqWithoutIndx112A","AcquisitionCost112A","LTCGBeforelowerB1B2112A","FairMktValueCapAst112A","ExpExclCnctTransfer112A","Deductions112A","Balance112A","TotalBalance112A"]
ITR-2 Schedule112A115ADType.required = ["ShareOnOrBefore","ISINCode","ShareUnitName","TotSaleValue","CostAcqWithoutIndx","AcquisitionCost","LTCGBeforelowerB1B2","FairMktValuePerShareunit","TotFairMktValueCapAst","ExpExclCnctTransfer","TotalDeductions","Balance"]
ITR-4 has ScheduleS at root = false
ITR-4 TDSonSalaries props = ["TDSonSalary","TotalTDSonSalaries"]
ITR-1 SalNatureDesc enum = ["10(5)","10(6)","10(7)","10(10)","10(10A)","10(10AA)","10(10B)(i)","10(10B)(ii)","10(10C)","10(10CC)","10(13A)","10(14)(i)","10(14)(ii)","10(14)(i)(115BAC)","10(14)(ii)(115BAC)","EIC","10(17)"]
ITR-1 OtherSourceIncome.OthSrcNatureDesc enum = ["SAV","IFD","TAX","FAP","DIV","10(11)(iP)","10(11)(iiP)","10(12)(iP)","10(12)(iiP)","OTH"]
EquityOrUnitSec54Type props = ["FullValueConsdRecvUnqshr","FairMrktValueUnqshr","FullValueConsdSec50CA","FullValueConsdOthUnqshr","FullConsideration","DeductSec48","BalanceCG","DeductionUs54F","CapgainonAssets"]
EquityOrUnitSec54Type has ISIN = false
ITR-2 CoOwners.required = ["CoOwnersSNo","NameCoOwner"]
ITR-1 TDSonSalary.required = ["EmployerOrDeductorOrCollectDetl","IncChrgSal","TotalTDSSal"]
ITR-2 Rentdetails.required = ["AnnualLetableValue","TotalUnrealizedAndTax","BalanceALV","AnnualOfPropOwned","ThirtyPercentOfBalance","TotalDeduct","IncomeOfHP"]
ITR-1 OtherSourceIncome.required = ["OthSrcNatureDesc","OthSrcOthAmount"]
ITR-1 ProfessionalTaxUs16iii = {"type":"integer","maximum":5000,"minimum":0}
```

4. Loss-column check (the UI's AY list against the schema's own descriptions):

```
node -e "const j=require('./data/cbdt/ITR-2_2026_Main_V1.2.json');const c=j.definitions.ScheduleCFL;for(const k of ['LossCFFromPrev8thYearFromAY','LossCFFromPrevYrToAY']) console.log(k,'=>',c.properties[k].description)"
```

Output: `LossCFFromPrev8thYearFromAY => Carry forward losses for AY2018-19`; `LossCFFromPrevYrToAY => Carry forward losses for AY2025-26` (ITR-3 maps AY 2025-26 to `LossCFCurrentAssmntYear2026`, constants.ts:170-180).

5. Behavioural reproductions of findings 1, 3 and 4 (temporary test harness outside the repo, in `%TEMP%\opencode\`; no repo file was added):

```
$env:NODE_ENV='test'; npx vitest run --config C:\Users\Manisha\AppData\Local\Temp\opencode\b-repro.config.mjs --reporter=verbose
```

Output (printed by the harness):

```
rental loss: form = ITR-2, L1 = true, L2 = false ["ScheduleS: Salary: the salary total is non-zero but no employer row is present - confirm the employer address/nature."], L3 = true, Salaries = undefined, TotalGrossSalary = 1200000
60L case: ₹60,00,000 salary is refused before the form is used: "Total income above ₹50,00,000 needs a statement of assets and liabilities, and this version does not ask for one. Nothing was built."
blank buy value: row = {"BalanceCG":500000,"DeductionUs54F":0,"CapgainonAssets":500000}; 112A = [{"ShareOnOrBefore":"AE","ISINCode":"INE009A01021","ShareUnitName":"INFY","NumSharesUnits":10,"SalePricePerShareUnit":50000,"TotSaleValue":500000,"CostAcqWithoutIndx":0,"AcquisitionCost":0,"LTCGBeforelowerB1B2":0,"FairMktValuePerShareunit":0,"TotFairMktValueCapAst":0,"ExpExclCnctTransfer":0,"TotalDeductions":0,"Balance":500000}]; specialTaxTotal = 4687500, total = 21255000
brought-forward loss: plain tax = 17355000, with CFL tax = 17355000; BFLA LTCG row = {"IncBFLA":{"IncOfCurYrUndHeadFromCYLA":0,"BFlossPrevYrUndSameHeadSetoff":0,"IncOfCurYrAfterSetOffBFLosses":0}}; CFL prev2 = {"CarryFwdLossDetail":{"DateOfFiling":"2025-07-20","TotalSTCGPTILossCF":0,"TotalLTCGPTILossCF":100000,"TotalHPPTILossCF":0}}; 112A row BalanceCG = 200000
 Test Files  1 passed (1), Tests  4 passed (4)
```

6. Finding 2 reproductions (same harness, `b-repro2.config.mjs` / `b-repro3.config.mjs`):

```
no nature: EntertainmentAlw16ii = undefined, IncomeFromSal = 1150000
CGOV:      EntertainmentAlw16ii = 5000,      IncomeFromSal = 1145000
tax without = 16380000, with = 16224000 (paise)
employer NPS, no nature = "This version cannot mix government and private employer NPS in one return; use the papers path or one employer."
employer NPS, CGOV = built ITR-1
 Test Files  1 passed (1), Tests  1 passed (1)
```


## Reviewer pass

A read-only reviewer subagent checked the seven findings that existed when it started against the cited lines and the real schemas (session `ses_dd8257b9cffe1BH3k76ZAbW1Rt`). It reproduced all seven and raised evidence, wording and fix points; the file was corrected as follows:

- Finding 1: storage cite corrected to `section/index.tsx:650-661` and `1405-1410`; the case now states the ₹2,00,000 cost; the fix no longer requires `qty` on a 111A row.
- Finding 4: the case now uses a ₹50,000 partial remainder (a zero is rejected by `answers.ts:1263-1265`), says the gain is 112A, and drops the "states that nothing was set off" claim; the ₹6,500 arithmetic replaces the ₹9,750 example.
- Finding 5: the FMV seed cite corrected to `seed.ts:570-578`; the fix now says the date condition needs a section/answers check or new condition support.
- Finding 6: the no-ISIN claim is backed by the probe's `EquityOrUnitSec54Type` key list; severity raised to high on the reviewer's risk note (an unlisted-share return cannot be built at all).
- Finding 7: the case now fills the address/nature and leaves only the composition blank; the fix no longer uses `appliesTo`, which would hide the fields on ITR-1/4.
- Finding 8: the state is chosen, not typed.
- Finding 9: extended to the professional-tax cap and the `sect:293-313` wording.
- Table: the section-10 code count corrected (five codes, `form16.ts:350-354`); professional tax and charges are no longer marked compliant (findings 9 and 10).
- Known cuts: the extra plan cite for the capital-loss note removed.
- Tests: the probe now covers every path named in the file; its output was replaced with that run.
- Finding 10 was added from the reviewer's charges/STT point.
- Findings 2 and 3 (the hidden salary fields) were added after the reviewer started and are **not** part of its pass; both were reproduced independently (output above) and are recorded as self-checked, not reviewer-checked.

The reviewer's counts were re-run and match: 9 files / 110 tests; 13 files / 153 tests.


## Not checked

- **Deemed let-out (`ifLetOut: "D"`).** The house page offers only self-occupied and let-out (`house.en.json:18-21`), so a third property with no actual rent cannot be marked deemed let-out. Whether the tax treatment for AY 2026-27 needs it (s.23(2)/(4) and the two-house relief) was not verified against a government source in this session, so it is not raised as a finding.
- **Municipal taxes left blank on a let-out property** become 0 (`answers.ts:746`). 0 is a legitimate answer, so this is not called a bug, but the screen cannot tell "none" from "forgotten".
- **The s.80TTA/80TTB split from the other-income rows.** `derive80TtaTtb` (`core/otherSources.ts:67-84`) has no caller; the manual path relies on the separate `savingsInterest` answer (`answers.ts:1051-1052`). This belongs to area C (savings), so it is only recorded here.
- **The HRA worksheet's `BasicSalary`/`DearnessAllwnc` split.** The page asks basic+DA as one number (`basicPlusDa`), and the writer puts it all in `BasicSalary` with `DearnessAllwnc = 0` (`salary:124-127`). `DtlsSalUsSec171` (the 10%/40–50% base) is correct, so this is a label split only; not raised.
- **`ScheduleSI`, `ScheduleVDA`, `Schedule112A` path names** were checked only through the writer's own assignments and the probe; no live utility import was run (D29).
- **Slab-rate STCG, VDA, winnings and current-year capital losses** were not exercised beyond the existing tests/refusals listed above.
- **The browser rendering** of the five pages was not opened; the UI tests in `test/ui/scenes/section` are the only screen evidence (no dev server was started, per the brief).
